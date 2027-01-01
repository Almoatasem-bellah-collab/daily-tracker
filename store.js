'use strict';
// Saved values: a copy in memory, written to the browser's own database on this device.
globalThis.Store = (() => {
  const C = new Map(), I = new Map(), M = {}, queue = new Set();
  let db, timer, writing = Promise.resolve(), onState = () => {};
  const req = r => new Promise((ok, no) => { r.onsuccess = () => ok(r.result); r.onerror = () => no(r.error); });
  const done = t => new Promise((ok, no) => { t.oncomplete = () => ok(); t.onabort = t.onerror = () => no(t.error || new Error('not saved')); });
  const index = k => { const p = Core.pidOf(k); if (!p) return; if (!I.has(p)) I.set(p, new Set()); I.get(p).add(k); };
  const rand = n => { const a = new Uint8Array(n); crypto.getRandomValues(a); return [...a].map(x => (x % 36).toString(36)).join(''); };

  async function open(name) {
    const r = indexedDB.open(name, 2);
    r.onupgradeneeded = () => { for (const s of ['cells', 'meta', 'photos']) if (!r.result.objectStoreNames.contains(s)) r.result.createObjectStore(s); };
    db = await req(r);
    db.onversionchange = () => db.close();
    const t = db.transaction(['cells', 'meta']), cs = t.objectStore('cells'), ms = t.objectStore('meta');
    const [k, v, mk, mv] = await Promise.all([req(cs.getAllKeys()), req(cs.getAll()), req(ms.getAllKeys()), req(ms.getAll())]);
    k.forEach((x, i) => { C.set(x, v[i]); index(x); });
    mk.forEach((x, i) => M[x] = mv[i]);
    if (!M.dev) await meta({ dev: rand(10), epoch: 1, copied: 0, seen: {} });
    await sweep().catch(() => {});
  }
  async function meta(o) {
    Object.assign(M, o);
    const t = db.transaction('meta', 'readwrite', { durability: 'strict' });
    for (const k in o) t.objectStore('meta').put(o[k], k);
    await done(t);
  }
  const get = k => C.get(k)?.v ?? '';
  function put(k, c) { C.set(k, c); index(k); later(k); }
  function drop(k) { C.delete(k); I.get(Core.pidOf(k))?.delete(k); later(k); }
  function set(k, v) { const c = Core.edit(C.get(k), v, M.dev, Date.now(), M.epoch); if (c) put(k, c); return !!c; }
  function later(k) { queue.add(k); onState('saving'); clearTimeout(timer); timer = setTimeout(flush, 300); }
  function flush() {
    clearTimeout(timer);
    writing = writing.then(async () => {
      if (!queue.size) return true;
      const ks = [...queue]; queue.clear();
      try {
        const t = db.transaction('cells', 'readwrite', { durability: 'strict' }), s = t.objectStore('cells');
        for (const k of ks) C.has(k) ? s.put(C.get(k), k) : s.delete(k);
        await done(t); if (!queue.size) onState('saved'); return true;
      } catch (e) { ks.forEach(k => queue.add(k)); onState('failed', e); timer = setTimeout(flush, 3000); return false; }
    });
    return writing;
  }
  // Delete a patient's values and leave one mark, so an older file cannot bring them back.
  function purge(pid) { for (const k of [...(I.get(pid) || [])]) if (k !== `P/${pid}/x`) drop(k); }

  // Photos: kept apart from the values and read only when shown. Each is named by its own fingerprint, so a damaged one is noticed.
  // P/<patient>/h/<id>/img holds that name. A photo that no entry uses any more is removed by sweep().
  const shop = (mode, f) => { const t = db.transaction('photos', mode, mode === 'readwrite' ? { durability: 'strict' } : {}), r = f(t.objectStore('photos')); return mode === 'readwrite' ? done(t) : req(r); };
  const used = () => { const s = new Set(); for (const [k, c] of C) { const a = k.split('/'); if (a[2] === 'h' && a[4] === 'img' && c.v && C.get(`P/${a[1]}/h/${a[3]}/del`)?.v !== true) s.add(c.v); } return s; };
  const photo = id => shop('readonly', s => s.get(id));
  async function addPhoto(blob) { const id = await hash(await blob.arrayBuffer()); await shop('readwrite', s => s.put(blob, id)); return id; }
  async function sweep() { const u = used(), old = (await shop('readonly', s => s.getAllKeys())).filter(k => !u.has(k)); if (old.length) await shop('readwrite', s => old.forEach(k => s.delete(k))); }
  const to64 = b => new Promise((ok, no) => { const r = new FileReader(); r.onload = () => ok(r.result.slice(r.result.indexOf(',') + 1)); r.onerror = () => no(r.error); r.readAsDataURL(b); });

  const hash = async s => [...new Uint8Array(await crypto.subtle.digest('SHA-256', typeof s === 'string' ? new TextEncoder().encode(s) : s))].map(b => b.toString(16).padStart(2, '0')).join('');
  async function makeFile(name) {
    if (!await flush()) throw new Error('not saved');
    const n = M.epoch, cells = [...C].map(([k, c]) => [k, Core.clean(c)]), body = JSON.stringify(cells), seen = { ...M.seen };
    const parts = [];
    for (const id of used()) { const b = await photo(id); if (b) parts.push(`${parts.length ? ',' : ''}"${id}":"${await to64(b)}"`); }
    await meta({ epoch: n + 1, savedAt: Date.now(), savedN: n });
    // Files with photos say schema 2, so an app too old to know photos asks for an update instead of dropping them.
    const head = JSON.stringify({ app: 'icu-tracker', schema: parts.length ? 2 : 1, device: M.dev, name, n, made: Date.now(), seen, sum: await hash(body), cells });
    return new Blob(parts.length ? [head.slice(0, -1), ',"photos":{', ...parts, '}}'] : [head], { type: 'application/json' });
  }
  async function readFile(text) {
    let f; try { f = JSON.parse(text); } catch { return { error: 'The file could not be read. It may be incomplete. Copy it again.' }; }
    const error = Core.badFile(f); if (error) return { error };
    if (await hash(JSON.stringify(f.cells)) !== f.sum) return { error: 'The file is damaged or was changed. Copy it again.' };
    const pics = new Map();
    try {
      for (const [id, s] of Object.entries(f.photos || {})) { const b = Uint8Array.from(atob(s), c => c.charCodeAt(0)); if (await hash(b) !== id) throw 0; pics.set(id, new Blob([b], { type: 'image/jpeg' })); }
    } catch { return { error: 'A photo in the file is damaged. Copy the file again.' }; }
    f.photos = pics;
    return { f, plan: Core.plan(C, f.cells) };
  }
  async function receive(f, plan, picks, del) {
    if (f.photos?.size) await shop('readwrite', s => f.photos.forEach((b, id) => s.put(b, id)));
    for (const d of plan.deletes) {
      const k = `P/${d.pid}/x`;
      if (del[d.pid]) { purge(d.pid); put(k, Core.clean(d.r)); }
      else put(k, Core.settle(d.l || d.r, d.r, false, M.dev, Date.now(), M.epoch));
    }
    for (const [k, c] of plan.take) put(k, c);
    for (const c of plan.clash) put(c.k, Core.settle(c.l, c.r, c[picks[c.k]].v, M.dev, Date.now(), M.epoch));
    const ok = await flush();
    if (ok) await sweep().catch(() => {});
    if (ok && f.device !== M.dev) await meta({ seen: { ...M.seen, [f.device]: Math.max(f.n, M.seen[f.device] || 0) }, copied: Math.max(M.copied, Number(f.seen?.[M.dev]) || 0), lastIn: { made: f.made, name: String(f.name || 'other device'), at: Date.now() } });
    return ok;
  }
  // Oldest entry made here that is not known to be on the other device.
  const waiting = () => { let t = 0; for (const c of C.values()) if (c.d === M.dev && c.e > M.copied && (!t || c.t < t)) t = c.t; return t; };
  const unsaved = () => { for (const c of C.values()) if (c.d === M.dev && c.e === M.epoch) return true; return false; };

  return { C, I, M, open, meta, get, set, flush, purge, photo, addPhoto, sweep, makeFile, readFile, receive, waiting, unsaved, newId: () => Date.now().toString(36) + rand(4), busy: () => queue.size > 0, state: f => onState = f };
})();

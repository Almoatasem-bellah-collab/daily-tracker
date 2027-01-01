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
    const r = indexedDB.open(name, 1);
    r.onupgradeneeded = () => { r.result.createObjectStore('cells'); r.result.createObjectStore('meta'); };
    db = await req(r);
    db.onversionchange = () => db.close();
    const t = db.transaction(['cells', 'meta']), cs = t.objectStore('cells'), ms = t.objectStore('meta');
    const [k, v, mk, mv] = await Promise.all([req(cs.getAllKeys()), req(cs.getAll()), req(ms.getAllKeys()), req(ms.getAll())]);
    k.forEach((x, i) => { C.set(x, v[i]); index(x); });
    mk.forEach((x, i) => M[x] = mv[i]);
    if (!M.dev) await meta({ dev: rand(10), epoch: 1, copied: 0, seen: {} });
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

  const hash = async s => [...new Uint8Array(await crypto.subtle.digest('SHA-256', new TextEncoder().encode(s)))].map(b => b.toString(16).padStart(2, '0')).join('');
  async function makeFile(name) {
    if (!await flush()) throw new Error('not saved');
    const n = M.epoch, cells = [...C].map(([k, c]) => [k, Core.clean(c)]), body = JSON.stringify(cells), seen = { ...M.seen };
    await meta({ epoch: n + 1, savedAt: Date.now(), savedN: n });
    return JSON.stringify({ app: 'icu-tracker', schema: 1, device: M.dev, name, n, made: Date.now(), seen, sum: await hash(body), cells });
  }
  async function readFile(text) {
    let f; try { f = JSON.parse(text); } catch { return { error: 'The file could not be read. It may be incomplete. Copy it again.' }; }
    const error = Core.badFile(f); if (error) return { error };
    if (await hash(JSON.stringify(f.cells)) !== f.sum) return { error: 'The file is damaged or was changed. Copy it again.' };
    return { f, plan: Core.plan(C, f.cells) };
  }
  async function receive(f, plan, picks, del) {
    for (const d of plan.deletes) {
      const k = `P/${d.pid}/x`;
      if (del[d.pid]) { purge(d.pid); put(k, Core.clean(d.r)); }
      else put(k, Core.settle(d.l || d.r, d.r, false, M.dev, Date.now(), M.epoch));
    }
    for (const [k, c] of plan.take) put(k, c);
    for (const c of plan.clash) put(c.k, Core.settle(c.l, c.r, c[picks[c.k]].v, M.dev, Date.now(), M.epoch));
    const ok = await flush();
    if (ok && f.device !== M.dev) await meta({ seen: { ...M.seen, [f.device]: Math.max(f.n, M.seen[f.device] || 0) }, copied: Math.max(M.copied, Number(f.seen?.[M.dev]) || 0), lastIn: { made: f.made, name: String(f.name || 'other device'), at: Date.now() } });
    return ok;
  }
  // Oldest entry made here that is not known to be on the other device.
  const waiting = () => { let t = 0; for (const c of C.values()) if (c.d === M.dev && c.e > M.copied && (!t || c.t < t)) t = c.t; return t; };
  const unsaved = () => { for (const c of C.values()) if (c.d === M.dev && c.e === M.epoch) return true; return false; };

  return { C, I, M, open, meta, get, set, flush, purge, makeFile, readFile, receive, waiting, unsaved, newId: () => Date.now().toString(36) + rand(4), busy: () => queue.size > 0, state: f => onState = f };
})();

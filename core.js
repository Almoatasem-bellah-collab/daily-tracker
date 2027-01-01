'use strict';
// Rules with no screen and no storage: versions, merging, limits, dates.
// A "cell" is one saved value: {v: value, t: time, d: device, h: stamps of the versions it replaced, e: local save number}.
// Keys: P/<patient>/... for patients, L/<field> for limits, U/<field> for units. P/<patient>/x = true means deleted.
globalThis.Core = (() => {
  const stamp = c => c.t + '~' + c.d;
  const same = (a, b) => JSON.stringify(a) === JSON.stringify(b);
  const union = (...lists) => [...new Set(lists.flat())].sort();

  // New version of a value, or null when nothing changed. A value not yet saved to a file is changed in place.
  function edit(old, v, dev, now, epoch) {
    if (!old) return v === '' || v == null ? null : { v, t: now, d: dev, h: [], e: epoch };
    if (same(old.v, v)) return null;
    const inPlace = old.d === dev && old.e === epoch;
    return { v, t: Math.max(now, old.t + 1), d: dev, h: inPlace ? old.h : union(old.h, [stamp(old)]), e: epoch };
  }

  // Compare one stored cell with one from a file: 'local', 'remote', 'same', 'join' (equal values) or 'clash'.
  function compare(l, r) {
    if (!l) return 'remote';
    const ls = stamp(l), rs = stamp(r);
    if (ls === rs) return same(l.h, r.h) ? 'same' : 'join';
    if (r.h.includes(ls)) return 'remote';
    if (l.h.includes(rs)) return 'local';
    return same(l.v, r.v) ? 'join' : 'clash';
  }
  function join(l, r) {
    const ls = stamp(l), rs = stamp(r), win = l.t > r.t || (l.t === r.t && ls >= rs) ? l : r;
    const c = { v: win.v, t: win.t, d: win.d, h: union(l.h, r.h, [ls, rs]).filter(s => s !== stamp(win)) };
    if (win === l && l.e != null) c.e = l.e;
    return c;
  }
  const settle = (l, r, v, dev, now, epoch) => ({ v, t: Math.max(now, l.t + 1, r.t + 1), d: dev, h: union(l.h, r.h, [stamp(l), stamp(r)]), e: epoch });

  const pidOf = k => k.startsWith('P/') ? k.split('/')[1] : null;
  const clean = c => ({ v: c.v, t: c.t, d: c.d, h: c.h });

  // Plan a merge without changing anything. remote: [[key, cell], ...]
  function plan(local, remote) {
    const out = { take: [], clash: [], deletes: [], skipped: [], same: 0, kept: 0 };
    const rx = new Map(remote.filter(([k]) => /^P\/[^/]+\/x$/.test(k)).map(([k, c]) => [pidOf(k), c]));
    const gone = new Set(), ask = new Set();
    for (const [k, l] of local) if (/^P\/[^/]+\/x$/.test(k) && l.v === true) {
      const r = rx.get(pidOf(k));
      if (!(r && r.v === false && compare(l, r) === 'remote')) gone.add(pidOf(k));
    }
    for (const [pid, r] of rx) {
      if (r.v !== true || gone.has(pid)) continue;
      const l = local.get(`P/${pid}/x`), alive = [...local.keys()].some(k => pidOf(k) === pid && k !== `P/${pid}/x`);
      if (l && compare(l, r) === 'local') continue;
      if (alive) { ask.add(pid); out.deletes.push({ pid, l, r }); }
    }
    const skipped = new Set();
    for (const [k, r] of remote) {
      const pid = pidOf(k), x = pid && k === `P/${pid}/x`;
      if (pid && gone.has(pid)) { if (!x) { skipped.add(pid); continue; } }
      if (x && ask.has(pid)) continue;
      const l = local.get(k), c = compare(l, r);
      if (c === 'same') out.same++;
      else if (c === 'local') out.kept++;
      else if (c === 'remote') out.take.push([k, clean(r)]);
      else if (c === 'join') out.take.push([k, join(l, clean(r))]);
      else out.clash.push({ k, l, r: clean(r) });
    }
    out.skipped = [...skipped];
    return out;
  }

  // Check a file's structure before any of it is used. Returns an error text, or ''.
  function badFile(f) {
    if (!f || f.app !== 'icu-tracker') return 'This is not a file from this app.';
    if (!(f.schema >= 1)) return 'This file has no version number.';
    if (f.schema > 2) return 'This file comes from a newer version of the app. Update the app on this device first.';
    if (!Array.isArray(f.cells) || typeof f.device !== 'string' || !Number.isFinite(f.n) || !Number.isFinite(f.made)) return 'The file is incomplete.';
    const okV = v => ['string', 'boolean'].includes(typeof v) || (v && typeof v === 'object' && !Array.isArray(v) && Object.values(v).every(x => typeof x === 'string'));
    const seen = new Set();
    for (const e of f.cells) {
      if (!Array.isArray(e) || e.length !== 2) return 'The file is damaged.';
      const [k, c] = e;
      if (typeof k !== 'string' || !/^(P\/[\w-]+\/[\w\/:-]+|[LU]\/[\w-]+)$/.test(k) || seen.has(k)) return 'The file is damaged.';
      if (!c || !okV(c.v) || !Number.isFinite(c.t) || typeof c.d !== 'string' || !Array.isArray(c.h) || !c.h.every(s => typeof s === 'string')) return 'The file is damaged.';
      if (/^L\//.test(k) && typeof c.v !== 'object') return 'The file is damaged.';
      seen.add(k);
    }
    return '';
  }

  // Numbers in a typed value. Accepts ranges, unfinished values, Arabic digits and decimal commas.
  function nums(s) {
    const t = String(s ?? '')
      .replace(/[٠-٩]/g, c => c.charCodeAt(0) - 0x660).replace(/[۰-۹]/g, c => c.charCodeAt(0) - 0x6f0)
      .replace(/٫/g, '.').replace(/(\d)[,٬](\d{3})(?!\d)/g, '$1$2').replace(/(\d)[,،](\d)/g, '$1.$2');
    return (t.match(/\d+(\.\d+)?/g) || []).map(Number);
  }
  const lim = s => { const n = nums(s); return n.length ? n[0] : null; };
  // '' = inside limits or no value, 'none' = no limits set, 'nc' = could not be checked, 'hi', 'lo', 'both'
  function flag(values, limit, firstOnly) {
    const list = values.filter(x => String(x ?? '').trim());
    if (!list.length) return '';
    const lo = limit ? lim(limit.lo) : null, hi = limit ? lim(limit.hi) : null;
    if (lo == null && hi == null) return 'none';
    let H = 0, L = 0, unread = 0;
    for (const v of list) {
      let n = nums(v); if (firstOnly) n = /^\s*\//.test(v) ? [] : n.slice(0, 1);
      if (!n.length) { unread = 1; continue; }
      if (hi != null && n.some(x => x > hi)) H = 1;
      if (lo != null && n.some(x => x < lo)) L = 1;
    }
    return H && L ? 'both' : H ? 'hi' : L ? 'lo' : unread ? 'nc' : '';
  }

  const pad = n => String(n).padStart(2, '0');
  const iso = d => `${d.getFullYear()}-${pad(d.getMonth() + 1)}-${pad(d.getDate())}`;
  const hm = d => `${pad(d.getHours())}:${pad(d.getMinutes())}`;
  const at = s => { const [y, m, d] = s.split('-').map(Number); return new Date(y, m - 1, d, 12); };
  const add = (s, n) => { const d = at(s); d.setDate(d.getDate() + n); return iso(d); };
  const between = (a, b) => Math.round((at(b) - at(a)) / 864e5);
  const isDate = s => /^\d{4}-\d{2}-\d{2}$/.test(s || '') && iso(at(s)) === s;

  // A drain is counted from 8 AM to 8 AM, then emptied. A reading up to 8:00 belongs to the day before.
  const drainDay = (date, time) => time && time <= '08:00' ? add(date, -1) : date;
  return { stamp, drainDay, edit, compare, join, settle, plan, badFile, pidOf, clean, nums, flag, iso, hm, at, add, between, isDate };
})();

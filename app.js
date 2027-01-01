'use strict';
{
const { flag, iso, hm, add, between, isDate, nums } = Core, { C, I, M, get, newId } = Store;
const $ = i => document.getElementById(i);
const E = s => String(s ?? '').replace(/[&<>"']/g, c => '&#' + c.charCodeAt(0) + ';');
const today = () => iso(new Date());
const MON = ['Jan', 'Feb', 'Mar', 'Apr', 'May', 'Jun', 'Jul', 'Aug', 'Sep', 'Oct', 'Nov', 'Dec'];
const fd = s => { if (!isDate(s)) return s || ''; const [y, m, d] = s.split('-').map(Number); return `${d} ${MON[m - 1]}` + (Math.abs(between(s, today())) < 180 ? '' : ' ' + y); };
const rel = s => s === today() ? 'Today, ' + fd(s) : s === add(today(), -1) ? 'Yesterday, ' + fd(s) : fd(s);
const when = t => { const d = new Date(t); return `${fd(iso(d))} ${hm(d)}`; };

// Fields: id, label, usual unit, phone keypad
const VIT = [['bp', 'BP', 'mmHg', 'tel'], ['hr', 'HR', '/min'], ['spo2', 'SpO2', '%'], ['rr', 'RR', '/min'], ['temp', 'Temp', '°C'], ['cvp', 'CVP', 'cmH2O', 'tel']];
const URI = [['uor', 'Urine per hour', 'ml/hr'], ['uot', 'Urine 24 hours', 'ml']], BAL = [['bal', 'Balance', 'ml', 'tel']];
// No longer asked, but amounts saved this way earlier stay visible.
const OLDB = [['bl', 'Balance, Long', 'ml', 'tel'], ['bn', 'Balance, Night', 'ml', 'tel']];
const LAB = [['hb', 'Hb', 'g/dL'], ['hct', 'HCT', '%'], ['plt', 'Platelets', '×10³/µL'], ['tlc', 'TLC', '×10³/µL'], ['inr', 'INR', ''], ['na', 'Na', 'mmol/L'], ['k', 'K', 'mmol/L'], ['creat', 'Creatinine', 'mg/dL'], ['urea', 'Urea', 'mg/dL'], ['got', 'SGOT', 'U/L'], ['gpt', 'SGPT', 'U/L'], ['alb', 'Albumin', 'g/dL'], ['bil', 'Bilirubin, total', 'mg/dL'], ['crp', 'CRP', 'mg/L'], ['rbs', 'Blood sugar', 'mg/dL', 'tel']];
const ABG = [['ph', 'pH', ''], ['pco2', 'PCO2', 'mmHg'], ['po2', 'PO2', 'mmHg'], ['hco3', 'HCO3', 'mmol/L']];
const GCS = [['gcs', 'GCS', '']];
const EXM = [['con', 'Conscious level'], ['chest', 'Chest'], ['abd', 'Abdomen'], ['ul', 'Upper limbs'], ['ll', 'Lower limbs'], ['wound', 'Wound']], SUP = [['vent', 'Ventilation'], ['feed', 'Feeding'], ['fluid', 'Fluids']];
const BLD = [['rbc', 'RBCs'], ['ffp', 'Plasma'], ['pltu', 'Platelets given'], ['bo', 'Other blood products']], EVT = [['ev', 'Events']];
const LIMF = [...VIT, ...URI, ...GCS, ...LAB, ...ABG], ALL = [...LIMF, ...BAL, ...OLDB, ...EXM, ...SUP, ...BLD, ...EVT];
const NAME = Object.fromEntries(ALL.map(f => [f[0], f[1]])), UNIT = Object.fromEntries(ALL.map(f => [f[0], f[2] || '']));
const isLab = new Set(LAB.map(f => f[0])), isAbg = new Set(ABG.map(f => f[0])), isLim = new Set(LIMF.map(f => f[0])), isTxt = new Set([...EXM, ...SUP, ...BLD, ...EVT].map(f => f[0]));
// Once per patient, in sections. yn, pn and bg are quick taps; nothing chosen means not recorded.
const OPT = { yn: ['Yes', 'No'], pn: ['Positive', 'Negative'], bg: ['A+', 'A-', 'B+', 'B-', 'AB+', 'AB-', 'O+', 'O-'], loc: ['SICU', 'Ward', 'Other'] };
const WARD = new Set(['Vitals', 'Labs', 'Drains']);
const INFOS = [
  ['Patient', [['name', 'Full name'], ['age', 'Age'], ['doa', 'Date of admission', 'date'], ['opd', 'Operation date', 'date'], ['dx', 'Diagnosis', 'txt'], ['allergy', 'Allergies', 'txt'], ['blood', 'Blood group', 'bg']]],
  ['History', [['dm', 'DM', 'yn'], ['htn', 'HTN', 'yn'], ['hx', 'History of this admission', 'txt'], ['mhx', 'Medical history', 'txt'], ['shx', 'Surgical history', 'txt']]],
  ['Pre-operative investigations', [['hbv', 'HBV', 'pn'], ['hcv', 'HCV', 'pn'], ['hiv', 'HIV', 'pn'], ['pre', 'Other investigations', 'txt']]],
  ['Intraoperative', [['op', 'Intraoperative details', 'txt']]]];
const INFO = INFOS.flatMap(s => s[1]);
// Values that can be entered several times a day, each with its time. The rest have one value per day.
const isTimed = new Set([...VIT, URI[0], ...BAL, ...GCS, ...LAB].map(f => f[0])), isDr = f => /^dr:[^:]+$/.test(f);
const GROUPS = ['Antibiotics', 'Antiplatelets', 'Anticoagulant', 'B blockers', 'Diuretics', 'Others', 'Infusions'];
const unit = f => get('U/' + f) || UNIT[f] || '';
const WORD = { hi: '▲ High', lo: '▼ Low', both: '▲▼ High and low', nc: '? Not checked', none: '', '': '' }, MARK = { hi: ' ▲', lo: ' ▼', both: ' ▲▼', nc: ' ?', none: '', '': '' };

// Reading saved values
let cache = {};
const save = (k, v) => { cache = {}; return Store.set(k, v); };
const keys = (pid, kind) => { const p = `P/${pid}/${kind}/`; return [...(I.get(pid) || [])].filter(k => k.startsWith(p)).map(k => [k, k.slice(p.length).split('/')]); };
const pf = (pid, f) => get(`P/${pid}/f/${f}`);
function items(pid, kind) {
  const m = new Map();
  for (const [k, [id, f]] of keys(pid, kind)) { if (!m.has(id)) m.set(id, { id }); m.get(id)[f] = C.get(k).v; }
  return [...m.values()].filter(x => x.del !== true).sort((a, b) => a.id < b.id ? -1 : 1);
}
const tk = r => (r.on || '') + (r.at || '');
const byTime = (a, b) => tk(a) < tk(b) ? -1 : tk(a) > tk(b) ? 1 : a.rid < b.rid ? -1 : 1;
function idx(pid) {
  if (cache[pid]) return cache[pid];
  const day = {}, R = {}, G = {}, X = {}, D = d => day[d] ??= {};
  for (const [k, [d, f]] of keys(pid, 'd')) { const v = C.get(k).v; if (!String(v).trim()) continue; if (isTimed.has(f)) ((R[d] ??= {})[f] ??= []).push({ rid: 'd', x: v, at: '' }); else D(d)[f] = [v]; }
  for (const [k, [d, f, rid]] of keys(pid, 'r')) { const v = C.get(k).v; ((R[d] ??= {})[f] ??= []).push({ rid, x: v.x || '', at: v.at || '', on: v.on || '' }); }
  for (const [k, [d, rid, f]] of keys(pid, 'g')) ((G[d] ??= {})[rid] ??= { rid })[f] = C.get(k).v;
  for (const d in R) for (const f in R[d]) { R[d][f].sort(byTime); const v = R[d][f].map(r => r.x).filter(x => x.trim()); if (v.length) D(d)[f] = isDr(f) ? v.slice(-1) : v; }
  for (const d in G) { G[d] = Object.values(G[d]).sort(byTime); for (const [f] of ABG) { const v = G[d].map(s => s[f] || '').filter(x => x.trim()); if (v.length) D(d)[f] = v; } }
  for (const p of items(pid, 'h')) if (p.img) { (X[p.date] ??= []).push(p); D(p.date).xr = ['photo']; }
  for (const d in X) X[d].sort(byTime);
  return cache[pid] = { day, R, G, X, dates: Object.keys(day).sort() };
}
const vals = (pid, d, f) => idx(pid).day[d]?.[f] || [];
const show = (pid, d, f) => vals(pid, d, f).join(', ') || '–';
const fl = (pid, d, f) => isLim.has(f) ? flag(vals(pid, d, f), get('L/' + f) || null, f === 'bp') : '';
const cell = (pid, d, f) => { const g = fl(pid, d, f); return `<span class="${g}">${E(show(pid, d, f))}${MARK[g]}</span>`; };
function prev(pid, d, f) { const ds = idx(pid).dates; for (let i = ds.length - 1; i >= 0; i--) if (ds[i] < d && vals(pid, ds[i], f).length) return ds[i]; return ''; }
// One day's readings of a timed value that hold something, in time order.
const reads = (pid, d, f) => (idx(pid).R[d]?.[f] || []).filter(r => r.x.trim());
const abgs = (pid, d) => (idx(pid).G[d] || []).filter(s => ABG.some(([f]) => (s[f] || '').trim()));
const fl1 = (f, x) => isLim.has(f) ? flag([x], get('L/' + f) || null, f === 'bp') : '';
const cell1 = (f, x) => { const g = fl1(f, x); return `<span class="${g}">${E(x)}${MARK[g]}</span>`; };
const last = (pid, d, f) => vals(pid, d, f).slice(-1)[0] || '–';
// The value just before this entry: earlier the same day, or the last one of an earlier day.
function before(pid, d, t, f) {
  const a = (isAbg.has(f) ? abgs(pid, d).map(s => ({ at: s.at || '', x: s[f] || '' })).filter(r => r.x.trim()) : reads(pid, d, f)).filter(r => r.at < t).pop(); if (a) return { x: a.x, when: a.at || 'earlier today' };
  const p = prev(pid, d, f); return p ? { x: last(pid, p, f), when: p === add(d, -1) ? 'day before' : fd(p) } : null;
}
const showT = (pid, d, f) => { const a = isAbg.has(f) ? abgs(pid, d).map(s => ({ at: s.at, x: s[f] || '' })).filter(r => r.x.trim()) : isTimed.has(f) ? reads(pid, d, f) : []; return a.length ? a.map(r => `${cell1(f, r.x)}${r.at ? ` <span class="u">${r.at}</span>` : ''}`).join(', ') : cell(pid, d, f); };
// The times at which something was entered on a day. '' stands for values saved without a time.
function times(pid, d) {
  const i = idx(pid), s = new Set();
  for (const f in i.R[d] || {}) if (!isDr(f)) for (const r of reads(pid, d, f)) s.add(r.at);
  for (const D of [add(d, -1), d]) for (const f in i.R[D] || {}) if (isDr(f)) for (const r of reads(pid, D, f)) if (r.on === d) s.add(r.at);
  for (const g of abgs(pid, d)) s.add(g.at || '');
  return [...s].sort();
}
// Which drain day an entry's readings count for: where they already are, else what was chosen, else by the time.
// A morning reading soon after 8:00 still closes the day before when that day has no closing reading yet.
function drainFor(pid, d, t) {
  const y = add(d, -1), dr = D => Object.keys(idx(pid).R[D] || {}).filter(isDr).flatMap(f => reads(pid, D, f));
  for (const D of [y, d]) if (dr(D).some(r => r.on === d && r.at === t)) return D;
  if (st.dd?.k === pid + d + t) return st.dd.v;
  return t > '08:00' && t < '12:00' && dr(y).length && !dr(y).some(r => r.on === d && r.at >= '06:00') && !dr(d).length ? y : Core.drainDay(d, t);
}
function drainNote(pid, D, f, on, t, x) {
  const a = reads(pid, D, f), me = on + t, p = a.filter(r => tk(r) < me).pop(), n = nums(x)[0], m = p && nums(p.x)[0];
  if (!p || n === undefined || m === undefined) return '';
  return n < m ? `Less than ${p.x} at ${p.at}. Check it, or was the drain emptied early?` : `+${Math.round((n - m) * 10) / 10} since ${p.at || 'the last reading'}`;
}
const ago = (d, p) => p === add(d, -1) ? 'day before' : fd(p);
function drains(pid, d) {
  // Long and Night are no longer asked, but amounts saved that way earlier stay visible.
  return items(pid, 's').flatMap(s => [[`dr:${s.id}`, `${s.name} drain`, 'ml'], [`dr:${s.id}:L`, `${s.name} drain, Long`, 'ml'], [`dr:${s.id}:N`, `${s.name} drain, Night`, 'ml']]
    .filter((f, i) => vals(pid, d, f[0]).length || (!i && (!s.out || d <= s.out))));
}
// Where the patient is: one entry per move, in force from its date. No entry means the full SICU questions.
const locs = pid => keys(pid, 'l').map(([k, [d]]) => ({ k, d, ...C.get(k).v })).filter(x => x.loc).sort((a, b) => a.d < b.d ? -1 : 1);
const locAt = (pid, d) => { const a = locs(pid); return a.filter(x => x.d <= d).pop() || a[0]; };
const place = l => !l ? '' : l.loc === 'Other' ? (l.name || '').trim() || 'Other department' : l.loc;
const full = (pid, d) => { const l = locAt(pid, d); return !l || l.loc === 'SICU'; };
// Outside SICU only vitals, labs and drains are asked, but a group that already has values that day is never hidden.
const groups = (pid, d) => allGroups(pid, d).filter(([t, fs]) => full(pid, d) || WARD.has(t) || fs.some(f => vals(pid, d, f[0]).length));
const allGroups = (pid, d) => [['Vitals', VIT], ['Urine and balance', [...URI, ...BAL, ...OLDB.filter(f => vals(pid, d, f[0]).length)]], ['Drains', drains(pid, d)], ['Labs', LAB], ['ABG', ABG], ['Examination', [...GCS, ...EXM]], ['Support', SUP], ['Blood products', BLD], ['Events', EVT]];
const patients = left => [...I.keys()].filter(p => get(`P/${p}/x`) !== true && pf(p, 'name') && !!pf(p, 'left') === left).sort((a, b) => pf(a, 'name').localeCompare(pf(b, 'name')));
function drugs(pid) {
  return items(pid, 'm').filter(m => m.name).map(m => {
    const x = Object.entries(m).filter(([k, v]) => k.startsWith('x-') && v && v.gone !== '1').map(([k, v]) => ({ k, ...v })).sort((a, b) => (a.date + (a.time || '')) < (b.date + (b.time || '')) ? -1 : (a.date + (a.time || '')) > (b.date + (b.time || '')) ? 1 : a.k < b.k ? -1 : 1);
    return { ...m, x, now: x[x.length - 1] || {}, start: x[0]?.date || '' };
  });
}
const plans = (pid, d) => items(pid, 'n').filter(n => n.text && n.since <= d && (!n.done || n.done >= d));
const pod = (pid, d) => { const o = pf(pid, 'opd'); if (!isDate(o)) return 'Operation date not recorded'; const n = between(o, d); return n < 0 ? `Operation on ${fd(o)}` : n === 0 ? 'Day of operation' : `Day ${n} after operation`; };

// Building blocks
const st = { open: '', chg: '', add: false, q: '', imp: null, ent: null, dd: null };
let R = {};
const url = (...a) => '#/' + a.filter(x => x !== undefined && x !== '').join('/');
function inp(k, o = {}) {
  const v = o.o ? (get(k) || {})[o.o] || '' : get(k), a = `id="i-${E(k)}${o.o ? '-' + o.o : ''}" data-k="${E(k)}" ${o.at !== undefined ? `data-at="${o.at}"` : ''} ${o.on ? `data-on="${o.on}"` : ''} ${o.o ? `data-o="${o.o}"` : ''} ${o.f ? `data-fd="${o.f}"` : ''} aria-label="${E(o.label || '')}"`;
  if (o.type === 'txt') return `<textarea ${a} dir="auto" rows="2" autocomplete="off" spellcheck="false">${E(v)}</textarea>`;
  if (o.type === 'date' || o.type === 'time') return `<input type="${o.type}" ${a} value="${E(v)}">`;
  return `<input ${a} ${o.mode ? `inputmode="${o.mode}"` : ''} dir="auto" autocomplete="off" spellcheck="false" value="${E(v)}">`;
}
const TAP = 'Tap a choice again to clear it. Nothing chosen means not recorded.';
const chips = (f, n, t, v, key) => `<div class="pick" role="group" aria-label="${n}"><b>${n}</b><div class="chips">${OPT[t].map(o => `<button type="button" data-a="chip" data-id="${f}" ${key ? `data-key="${key}"` : ''} data-v="${o}" aria-pressed="${o === v}">${o}</button>`).join('')}</div></div>`;
const mark = (pid, d, f) => { const g = fl(pid, d, f); return `<span class="f ${g}" data-mark="${f}">${WORD[g]}</span>`; };
const dateBar = (pid, tab, d, sub) => `<div class="date"><a class="btn" href="${url('p', pid, tab, add(d, -1), sub)}" aria-label="Day before">‹</a><input type="date" id="pick" aria-label="Day" value="${d}" max="${today()}" data-tab="${tab}"><a class="btn" ${d < today() ? `href="${url('p', pid, tab, add(d, 1), sub)}"` : 'aria-disabled="true"'} aria-label="Day after">›</a></div>`;
function planBox(pid, d) {
  return `<section><h3>Plan</h3><ul>${plans(pid, d).map(n => `<li class="row"><label class="chk"><input type="checkbox" data-done="${n.id}" ${n.done ? 'checked' : ''}><span dir="auto">${E(n.text)} <span class="u">since ${fd(n.since)}${n.done ? ', done ' + fd(n.done) : ''}</span></span></label><button data-a="delplan" data-id="${n.id}" aria-label="Delete plan item">×</button></li>`).join('')}</ul><form class="row" data-f="plan"><input id="newp" dir="auto" autocomplete="off" aria-label="New plan item" placeholder="Add a plan item"><button aria-label="Add plan item">+</button></form></section>`;
}

// The entry being filled: the one chosen, or today's latest if it is under an hour old, or a new one now.
function entry(pid, d) {
  const e = st.ent; if (e && e.pid === pid && e.d === d) return e.t;
  const ts = times(pid, d), l = ts[ts.length - 1], now = hm(new Date()), min = x => x.slice(0, 2) * 60 + +x.slice(3);
  const t = d === today() ? (l && l <= now && min(now) - min(l) < 60 ? l : now) : l || '';
  st.ent = { pid, d, t, made: d === today() ? Date.now() : 0 }; return t;
}
// Photos: shown small, opened large. Pictures are read from this device after the page is drawn.
const photos = (ps, edit) => `<div class="phs">${ps.map(p => `<div><button class="ph" data-a="photo" data-id="${p.id}" aria-label="Open X-ray, ${fd(p.date)} ${p.at || ''}"><img data-ph="${E(p.img)}" alt=""></button><span class="u">${fd(p.date)}${p.at ? ', ' + p.at : ''}</span>${edit ? `${inp(`P/${R.pid}/h/${p.id}/note`, { label: 'Note on this X-ray' }).replace('<input ', '<input placeholder="Note" ')}<button data-a="delphoto" data-id="${p.id}">Remove</button>` : p.note ? `<br><span dir="auto">${E(p.note)}</span>` : ''}</div>`).join('')}</div>`;
const photoBox = (pid, d, edit) => `<section id="xr"><h3>X-ray</h3>${photos(idx(pid).X[d] || [], edit)}<div class="acts"><label class="btn">Add X-ray photo<input type="file" id="xray" accept="image/*" class="vh"></label></div></section>`;
const urls = new Map();
function pictures() {
  const on = new Set([...document.querySelectorAll('[data-ph]')].map(i => i.dataset.ph));
  for (const [k, u] of urls) if (!on.has(k)) { URL.revokeObjectURL(u); urls.delete(k); }
  document.querySelectorAll('img[data-ph]').forEach(async i => { const k = i.dataset.ph; try { if (!urls.has(k)) { const b = await Store.photo(k); if (!b) throw 0; if (!urls.has(k)) urls.set(k, URL.createObjectURL(b)); } i.src = urls.get(k); } catch { i.replaceWith('Photo not on this device'); } });
}
// Make the picture smaller and save it again as a plain photo, which also drops the place and camera details.
async function shrink(file) {
  const b = await createImageBitmap(file), k = Math.min(1, 2000 / Math.max(b.width, b.height)), c = document.createElement('canvas');
  c.width = Math.round(b.width * k); c.height = Math.round(b.height * k); c.getContext('2d').drawImage(b, 0, 0, c.width, c.height); b.close();
  return new Promise((ok, no) => c.toBlob(x => x ? ok(x) : no(new Error('photo')), 'image/jpeg', .85));
}

// The patient's status at one saved time, or for the whole day when t is null. Used by the status page, Word and Excel.
const ld = s => isDate(s) ? `${+s.slice(8)} ${MON[s.slice(5, 7) - 1]} ${s.slice(0, 4)}` : s || '';
function report(pid, d, t) {
  const ok = r => t === null || (r.at || '') <= t, blocks = [], miss = [], l = pf(pid, 'left'), lo = locAt(pid, d);
  const told = (v, f) => v + (WORD[f] ? ' ' + WORD[f] : ''), list = (f, a) => a.map(r => `${told(r.x, fl1(f, r.x))}${r.at ? ` at ${r.at}${r.on && r.on !== d ? ', ' + fd(r.on) : ''}` : ''}`).join('; ');
  const info = INFO.filter(f => f[0] !== 'name' && (f[0] === 'allergy' || String(pf(pid, f[0])).trim())).map(([f, n, k]) => [n, k === 'date' ? ld(pf(pid, f)) : String(pf(pid, f)).trim() || 'not recorded']);
  blocks.push({ h: 'Patient', pairs: [['Place', place(lo) || 'not recorded'], ['Operation', pod(pid, d)], ...(l ? [['Archive', `${l.how}, ${ld(l.date)}`]] : []), ...info] });
  const cols = ['Value', 'Latest', 'Time', 'Earlier this day', 'Before this day'], w = [26, 22, 12, 24, 20], was = (D, f) => { const p = prev(pid, D, f); return p ? `${told(last(pid, p, f), fl1(f, last(pid, p, f)))} (${fd(p)})` : ''; };
  for (const [h, fs] of groups(pid, d)) {
    const rows = [], pairs = [], D = h === 'Drains' && t !== null ? drainFor(pid, d, t) : d;
    for (const [f, n, u] of h === 'Drains' ? drains(pid, D) : fs) {
      if (isTxt.has(f)) { if (vals(pid, d, f).length) pairs.push([n, show(pid, d, f)]); else if (!BLD.some(x => x[0] === f) && f !== 'ev') miss.push(n); continue; }
      const many = isTimed.has(f) || isAbg.has(f) || isDr(f), a = isAbg.has(f) ? abgs(pid, d).map(s => ({ x: s[f] || '', at: s.at || '' })).filter(r => r.x.trim() && ok(r)) : isDr(f) ? reads(pid, D, f).filter(r => t === null || tk(r) <= d + t) : many ? reads(pid, d, f).filter(ok) : vals(pid, D, f).map(x => ({ x, at: '' }));
      const now = a.pop(), b = was(D, f), un = unit(f) || u || ''; if (!now) miss.push(n);
      if (now || b) rows.push([n + (un ? `, ${un}` : ''), now ? told(now.x, fl1(f, now.x)) : 'not recorded', now ? now.at ? now.at + (now.on && now.on !== D ? ', ' + fd(now.on) : '') : many ? 'no time' : 'whole day' : '', list(f, a), b]);
    }
    const H = h === 'Drains' ? `Drains counted for ${fd(D)}, 8 AM to 8 AM` : h;
    if (rows.length) blocks.push({ h: H, cols, w, rows }); if (pairs.length) blocks.push({ h: rows.length ? h + ' notes' : H, pairs });
  }
  const dr = drugs(pid).map(m => ({ m, x: m.x.filter(x => x.date < d || (x.date === d && (t === null || (x.time || '') <= t))) })).filter(({ m, x }) => x.length && (!m.stop || m.stop >= d)).map(({ m, x }) => { const n = x[x.length - 1]; return { g: GROUPS.indexOf(m.group || 'Others'), r: [m.name, n.dose || 'dose not recorded', n.freq || '', `${m.group || 'Others'}${m.stop === d ? ', stopped this day' : ''}`, `${ld(m.start)}${x.length > 1 ? `, last change ${fd(n.date)}${n.time ? ' ' + n.time : ''}` : ''}`] }; }).sort((a, b) => a.g - b.g);
  if (dr.length) blocks.push({ h: 'Drugs', cols: ['Drug', 'Dose or rate', 'How often', 'Group', 'Since'], w: [26, 20, 14, 20, 24], rows: dr.map(x => x.r) });
  const pl = plans(pid, d); if (pl.length) blocks.push({ h: 'Plan', pairs: pl.map(n => [n.done && n.done <= d ? 'Done' : 'Open', `${n.text} (since ${fd(n.since)})`]) });
  const cu = items(pid, 'c').filter(c => c.sample && (c.date || '') <= d); if (cu.length) blocks.push({ h: 'Cultures', pairs: cu.map(c => [c.sample, `Sent ${ld(c.date)}. ${c.status === 'Result received' && (c.rdate || '') <= d ? c.result || 'Result received' : 'Waiting for the result.'}`]) });
  const im = items(pid, 'i').filter(i => i.type && (i.date || '') <= d).sort((a, b) => a.date < b.date ? 1 : -1); if (im.length) blocks.push({ h: 'Radiology and echo reports', pairs: im.map(i => [`${i.type}, ${ld(i.date)}`, i.text || 'No text']) });
  const ph = (idx(pid).X[d] || []).filter(ok); if (ph.length) blocks.push({ h: 'X-ray', photos: ph.map(p => ({ img: p.img, text: `${ld(p.date)}${p.at ? ', ' + p.at : ''}${p.note ? '. ' + p.note : ''}` })) });
  if (miss.length) blocks.push({ h: 'Not recorded', pairs: [[fd(d), miss.join('; ')]] });
  return { title: pf(pid, 'name'), sub: `Patient status, ${ld(d)}${t === null ? ', whole day' : t ? ` at ${t}` : ', values saved without a time'}`, foot: `Made ${ld(today())} at ${hm(new Date())}. High and Low follow the limits set in the app. A value without limits is not checked.`, blocks };
}
const printAt = s => /^\d{4}$/.test(s) ? `${s.slice(0, 2)}:${s.slice(2)}` : s === 'none' ? '' : null;
const printUrl = (pid, d, t) => url('p', pid, 'print', d, t === null ? 'day' : t ? t.replace(':', '') : 'none');

const V = {
  print(pid, d0) {
    const all = idx(pid).dates.filter(x => x <= today()), d = R.day = d0 || (all.includes(today()) ? today() : all[all.length - 1] || today()), t = printAt(R.t), r = report(pid, d, t), ts = times(pid, d);
    return `<div class="noprint"><h2>Print, Word or Excel</h2>${dateBar(pid, 'print', d)}<div class="pick" role="group" aria-label="Status at"><b>Status at</b><div class="chips">${[null, ...new Set([...ts, ...(t === null ? [] : [t])])].sort((a, b) => a === null ? -1 : b === null ? 1 : a < b ? -1 : 1).map(x => `<a class="btn" href="${printUrl(pid, d, x)}" ${x === t ? 'aria-current="true"' : ''}>${x === null ? 'Whole day' : x || 'No time'}</a>`).join('')}</div></div>
      <div class="acts"><button class="pri" data-a="print">Print or PDF</button><button data-a="word">Word</button><button data-a="excel">Excel</button></div><p class="note">For a PDF, tap Print or PDF and choose Save as PDF as the printer. The file holds the patient's full name and has no password. Notes written once a day, and the patient details, are shown as they are now.</p></div>
      <div class="rep"><h2 dir="auto">${E(r.title)}</h2><p class="note">${E(r.sub)}</p>${r.blocks.map(b => `<section ${(b.pairs || b.rows || []).length < 9 && !b.photos ? 'class="keep"' : ''}><h3>${E(b.h)}</h3>${b.pairs ? `<table>${b.pairs.map(([a, v]) => `<tr><th dir="auto">${E(a)}</th><td dir="auto">${E(v)}</td></tr>`).join('')}</table>` : ''}${b.rows ? `<div class="scroll"><table class="vals"><thead><tr>${b.cols.map(c => `<th>${c}</th>`).join('')}</tr></thead><tbody>${b.rows.map(x => `<tr>${x.map((v, i) => i ? `<td dir="auto">${E(v)}</td>` : `<th dir="auto">${E(v)}</th>`).join('')}</tr>`).join('')}</tbody></table></div>` : ''}${(b.photos || []).map(p => `<figure><img data-ph="${E(p.img)}" alt="X-ray"><figcaption dir="auto">${E(p.text)}</figcaption></figure>`).join('')}</section>`).join('')}<p class="note">${E(r.foot)}</p></div>`;
  },

  list(arch) {
    const ps = patients(arch).filter(p => pf(p, 'name').toLowerCase().includes(st.q.toLowerCase())), w = Store.waiting(), days = w ? between(iso(new Date(w)), today()) : 0;
    let note = '';
    if (!arch && Store.unsaved() && !(M.savedAt && iso(new Date(M.savedAt)) === today())) note += `<div class="box">You have entries that are not in a backup yet.<div class="acts"><button class="pri" data-a="save">Save backup</button></div></div>`;
    if (!arch && days >= 3) note += `<div class="box"><b>Entries from ${fd(iso(new Date(w)))} are only on this device.</b> Copy a file to your other device.<div class="acts"><a class="btn" href="#/move">How to copy</a></div></div>`;
    return `<h2>${arch ? 'Archive' : 'Patients'}</h2><div class="box" id="offbox" ${offline === 'no' ? '' : 'hidden'}><b>Not ready to work without internet.</b> Connect to the internet, close the app and open it again.</div>${note}<div class="acts">${arch ? '<a class="btn" href="#/">Back to patients</a>' : '<a class="btn pri" href="#/new">Add patient</a><a class="btn" href="#/archive">Archive</a>'}</div>${patients(arch).length > 5 || st.q ? `<input id="q" aria-label="Search by name" placeholder="Search by name" autocomplete="off" value="${E(st.q)}">` : ''}${ps.map(p => {
      const dd = idx(p).dates.filter(x => x <= today()), d = dd[dd.length - 1], left = pf(p, 'left');
      const out = d ? LIMF.filter(f => ['hi', 'lo', 'both'].includes(fl(p, d, f[0]))).map(f => f[1]) : [], un = d ? LIMF.filter(f => ['none', 'nc'].includes(fl(p, d, f[0]))).length : 0;
      return `<a class="pt" href="${url('p', p, 'review')}"><div><b dir="auto">${E(pf(p, 'name'))}</b><br><span class="u">${left ? E(`${left.how}, ${fd(left.date)}`) : E([place(locAt(p, today())), pod(p, today())].filter(Boolean).join('. '))}</span></div><div><span class="u">Last entry</span><br>${d ? rel(d) : 'None yet'}</div><div><span class="u">Outside limits that day</span><br>${!d ? '–' : (out.join(', ') || (un ? '' : 'None')) + (un ? `${out.length ? '; ' : ''}${un} not checked` : '')}</div><div><span class="u">Plan items open</span><br>${plans(p, today()).filter(n => !n.done).length}</div></a>`;
    }).join('') || `<p class="note">${st.q ? 'No name matches.' : arch ? 'No patients in the archive.' : 'No patients yet. Add the first one, or open a file from your other device under Move data.'}</p>`}`;
  },
  new() {
    st.nw = {};
    const one = ([f, n, t]) => OPT[t] ? chips(f, n, t, '') : `<div class="${t === 'txt' || f === 'name' ? 'wide' : ''}"><label for="n-${f}">${n}</label>${t === 'txt' ? `<textarea id="n-${f}" dir="auto" rows="2" autocomplete="off" spellcheck="false" ${f === 'allergy' ? 'placeholder="Write None if you asked and there are none"' : ''}></textarea>` : `<input id="n-${f}" ${t === 'date' ? 'type="date"' : `dir="auto" autocomplete="off" ${f === 'age' ? 'inputmode="numeric"' : ''}`} ${f === 'name' ? 'required' : ''}>`}</div>`;
    return `<h2>Add patient</h2><p class="note">Only the name and the place are needed now. You can fill in the rest later under Details. ${TAP}</p><form data-f="patient">${INFOS.map(([t, fs], i) => `<section><h3>${t}</h3><div class="grid">${fs.map((f, j) => one(f) + (i || j ? '' : `${chips('loc', 'Where is the patient?', 'loc', '')}<div class="wide" id="locbox" hidden><label for="n-locn">Which department?</label><input id="n-locn" dir="auto" autocomplete="off"></div>`)).join('')}</div></section>`).join('')}<div class="acts"><button class="pri">Add patient</button><a class="btn" href="#/">Cancel</a></div></form>`;
  },

  enter(pid, d) {
    const t = entry(pid, d), ts = times(pid, d), yn = add(d, -1), R0 = idx(pid).R, key = f => `P/${pid}/d/${d}/${f}`;
    const old = f => { const p = prev(pid, d, f); return p ? `${cell(pid, p, f)}<br><span class="u">${ago(d, p)}</span>` : '–'; };
    const row = (n, u, mid, field) => `<div class="cmp"><span>${E(n)}<br><span class="u">${E(u)}</span></span><span class="y">${mid}</span><div>${field}</div></div>`;
    const daily = ([id, n, , mode]) => OLDB.some(f => f[0] === id) ? row(n, 'ml, saved earlier', '', inp(key(id), { label: n, mode, f: id })) : row(n, [unit(id) || 'ml', 'once a day'].join(', '), old(id), inp(key(id), { label: n, mode: mode || 'decimal', f: id }) + mark(pid, d, id));
    // One box per value for this entry's time. Two appear only if both devices saved the same time.
    const boxes = (D, f, n, mode, on) => { const a = (R0[D]?.[f] || []).filter(r => r.at === t && (!on || r.on === on)), live = a.filter(r => r.x.trim()); return (live.length ? live : a.length ? a.slice(0, 1) : [{ rid: fresh(D, f) }]).map(r => inp(r.rid === 'd' ? `P/${pid}/d/${D}/${f}` : `P/${pid}/r/${D}/${f}/${r.rid}`, { o: r.rid === 'd' ? '' : 'x', at: t, on, label: n, mode, f }) + `<span class="f ${fl1(f, r.x || '')}" data-mark="${f}">${on ? drainNote(pid, D, f, on, t, r.x) : WORD[fl1(f, r.x || '')]}</span>`).join(''); };
    const fresh = (D, f) => { const id = t ? 't' + t.replace(':', '') : '0'; return (R0[D]?.[f] || []).some(r => r.rid === id) ? newId() : id; };
    const timed = ([id, n, , mode]) => { const b = before(pid, d, t, id); return row(n, unit(id), b ? `${cell1(id, b.x)}<br><span class="u">${b.when}</span>` : '–', boxes(d, id, n, mode || 'decimal')); };
    const dd = drainFor(pid, d, t), closing = dd !== d;
    const drain = ([id, n, u]) => { if (!isDr(id)) return row(n, 'ml, saved earlier', '', inp(`P/${pid}/d/${dd}/${id}`, { label: n, mode: 'decimal', f: id })); const a = reads(pid, dd, id).filter(r => tk(r) < d + t).pop(), p = a ? '' : prev(pid, dd, id); return row(n, u, a ? `${E(a.x)}<br><span class="u">${a.at}${a.on === d ? '' : ', ' + fd(a.on)}</span>` : p ? `${E(last(pid, p, id))}<br><span class="u">total ${fd(p)}</span>` : '–', boxes(dd, id, n, 'decimal', d)); };
    const drainBox = () => `<p class="note">Write what the drain shows now. It counts from 8 AM to 8 AM, and the last reading is the day's total.</p>${closing || t < '12:00' ? `<div class="pick" role="group" aria-label="Count for"><b>Count for</b><div class="chips">${[yn, d].map(x => `<button data-a="dday" data-v="${x}" aria-pressed="${x === dd}">${fd(x)}${x === yn ? ', until 8 AM today' : ', from 8 AM'}</button>`.replace('today', d === today() ? 'today' : fd(d))).join('')}</div></div>` : ''}${closing ? `<p><b>These readings give the total for ${fd(yn)}.</b></p>` : ''}${drains(pid, dd).map(drain).join('')}`;
    const long = f => { const p = prev(pid, d, f[0]); return `<div class="carry"><b>${f[1]}</b>${p ? `<p><span class="u">${ago(d, p)}:</span> <span dir="auto">${E(show(pid, p, f[0]))}</span></p><div class="acts"><button data-a="same" data-id="${f[0]}" data-from="${p}">Same again</button></div>` : ''}${inp(key(f[0]), { type: 'txt', label: f[1] })}</div>`; };
    const abg = () => { const all = idx(pid).G[d] || [], here = all.filter(s => (s.at || '') === t), id = t ? 't' + t.replace(':', '') : '0', sets = here.length ? here : [{ rid: all.some(s => s.rid === id) ? newId() : id }]; return sets.map(s => ABG.map(([f, n]) => { const b = before(pid, d, t, f); return row(n, unit(f), b ? `${cell1(f, b.x)}<br><span class="u">${b.when}</span>` : '–', inp(`P/${pid}/g/${d}/${s.rid}/${f}`, { at: t, label: n, mode: 'decimal', f }) + `<span class="f ${fl1(f, s[f] || '')}" data-mark="${f}">${WORD[fl1(f, s[f] || '')]}</span>`); }).join('')).join(''); };
    const one = f => isTxt.has(f[0]) ? long(f) : isTimed.has(f[0]) ? timed(f) : daily(f);
    return `<h2>Enter ${rel(d)}</h2>${dateBar(pid, 'enter', d)}<div class="pick" role="group" aria-label="Entry time"><b>Time</b><div class="chips">${[...new Set([...ts, t])].sort().map(x => `<button data-a="ent" data-v="${x}" aria-pressed="${x === t}">${x || 'No time'}</button>`).join('')}<button data-a="newent">+ New time</button></div></div>
    <p class="note">${ts.includes(t) ? `Changing the entry of <b>${t || 'no time'}</b>.` : `New entry${t ? ` at <b>${t}</b>` : ''}. It is saved as you type.`} <button class="lnk" data-a="settime">${t ? 'Change time' : 'Set the time'}</button></p>
    <p class="note"><b dir="auto">${E(place(locAt(pid, d))) || 'Place not recorded'}</b>${full(pid, d) ? '' : ': vitals, labs, drains and plan'}. <a href="${url('p', pid, 'details')}">Change place</a></p><p class="note">The middle column is the last value before this one.</p>${groups(pid, d).map(([h, fs]) => h === 'Drains' ? (drains(pid, dd).length ? `<section><h3>Drains</h3>${drainBox()}</section>` : '') : fs.length ? `<section><h3>${h}</h3>${h === 'ABG' ? abg() : fs.map(one).join('')}</section>` : '').join('')}${photoBox(pid, d, true)}${planBox(pid, d)}<div class="acts"><a class="btn pri" href="${url('p', pid, 'review', d)}">Review this day</a><a class="btn" href="${printUrl(pid, d, t)}">Print, Word or Excel</a></div>`;
  },

  review(pid, d0, sub = 'now') {
    const all = idx(pid).dates.filter(x => x <= today()), last = all[all.length - 1], d = d0 || (all.includes(today()) ? today() : last || today());
    const seg = `<div class="seg">${[['now', 'What needs attention'], ['days', 'Days side by side'], ['charts', 'Trend charts']].map(s => `<a class="btn" href="${url('p', pid, 'review', d, s[0])}" ${s[0] === sub ? 'aria-current="true"' : ''}>${s[1]}</a>`).join('')}</div>`;
    const bar = dateBar(pid, 'review', d, sub), late = d !== today() && !all.includes(today()) ? `<div class="box">Nothing is entered for today. This is ${rel(d)}.<div class="acts"><a class="btn pri" href="${url('p', pid, 'enter', today())}">Enter today</a></div></div>` : '';
    if (!all.length) return `<h2>Review</h2><p class="note">Nothing entered yet.</p><div class="acts"><a class="btn pri" href="${url('p', pid, 'enter', today())}">Enter today</a></div>${planBox(pid, today())}`;
    const out1 = `<div class="acts"><a class="btn" href="${printUrl(pid, d, null)}">Print, Word or Excel</a></div>`;
    if (sub === 'days') {
      const ds = Array.from({ length: 4 }, (_, i) => add(d, i - 3));
      const fs = new Map(); for (const x of ds) for (const [t, a] of groups(pid, x)) { if (!fs.has(t)) fs.set(t, new Map()); for (const f of a) fs.get(t).set(f[0], f); }
      return `${seg}<h2>Four days up to ${rel(d)}</h2>${bar}${late}<p class="note">A dash means not recorded. Slide the table for earlier days.</p><div class="scroll"><table class="days"><thead><tr><th>Value</th>${ds.map(x => `<th>${fd(x)}</th>`).join('')}</tr></thead><tbody>${[...fs].map(([t, m]) => m.size ? `<tr class="g"><th>${t}</th><td colspan="4"></td></tr>${[...m.values()].map(f => `<tr><th>${E(f[1])}</th>${ds.map(x => `<td dir="auto">${cell(pid, x, f[0])}</td>`).join('')}</tr>`).join('')}` : '').join('')}</tbody></table></div>`;
    }
    if (sub === 'charts') {
      const dr = drains(pid, d), fs = [...VIT, ...URI, ...LAB, ...ABG, ...dr].filter(f => { let n = 0; for (let i = 0; i < 7; i++) if (pts(pid, add(d, -i), f[0])) n++; return n > 1; });
      return `${seg}<h2>Seven days up to ${rel(d)}</h2>${bar}${late}<p class="note">The shaded band is inside your limits. A bar between two dots shows the lowest and highest value that day. A gap means not recorded.</p><div class="charts">${fs.map(f => `<div><h3>${E(f[1])}${f[0] === 'bp' ? ', upper' : ''} <span class="u">${E(unit(f[0]) || f[2] || '')}</span></h3><svg data-c="${E(f[0])}" data-d="${d}" role="img" aria-label="${E(f[1])}: ${E(Array.from({ length: 7 }, (_, i) => add(d, i - 6)).map(x => fd(x) + ' ' + show(pid, x, f[0])).join(', '))}"></svg></div>`).join('') || '<p>Charts appear when a value is recorded on at least two days.</p>'}</div>`;
    }
    const H = f => vals(pid, d, f[0]).length, G = f => fl(pid, d, f[0]), P = f => prev(pid, d, f[0]), bad = g => ['hi', 'lo', 'both'].includes(g);
    const was = f => { const p = P(f); return p ? `${ago(d, p)} ${E(isTimed.has(f[0]) || isAbg.has(f[0]) ? last(pid, p, f[0]) : show(pid, p, f[0]))}` : 'no earlier value'; };
    const out = LIMF.filter(f => bad(G(f)) || G(f) === 'nc'), back = LIMF.filter(f => H(f) && G(f) === '' && P(f) && bad(fl(pid, P(f), f[0]))), none = LIMF.filter(f => G(f) === 'none');
    const fx = [...EXM, ...SUP].filter(f => H(f) && P(f) && show(pid, d, f[0]) !== show(pid, P(f), f[0])), once = [...BLD, ...EVT].filter(H), miss = groups(pid, d).flatMap(g => g[1]).filter(f => !H(f) && !BLD.includes(f) && !EVT.includes(f));
    const row = f => `<li><b>${f[1]}</b><br><span class="big">${showT(pid, d, f[0])}</span> <span class="u">${E(unit(f[0]))}, ${was(f)}</span></li>`;
    const dc = drugs(pid).flatMap(m => [...m.x.map((x, i) => ({ d: x.date, t: `${m.name}: ${i ? 'changed to ' : 'started, '}${[x.dose, x.freq].filter(Boolean).join(' ') || 'dose not recorded'}${x.time ? ' at ' + x.time : ''}` })), ...(m.stop ? [{ d: m.stop, t: `${m.name}: stopped` }] : [])]).filter(x => x.d === d || x.d === add(d, -1));
    const cu = items(pid, 'c').filter(c => c.sample && (c.status !== 'Result received' || (c.rdate || c.date) >= add(d, -2))), im = items(pid, 'i').filter(i => i.type && i.date >= add(d, -2) && i.date <= d);
    const drLine = (D, f) => reads(pid, D, f).map(r => `${E(r.x)} <span class="u">${r.at}${r.on && r.on !== D ? ', ' + fd(r.on) : ''}</span>`).join(', ') || cell(pid, D, f);
    const drs = [d, add(d, -1)].flatMap(D => drains(pid, D).filter(f => vals(pid, D, f[0]).length).map(f => `<li><b>${E(f[1])}, ${fd(D)}:</b> ${drLine(D, f[0])}</li>`)), drSec = drs.length ? `<section><h3>Drains, ml</h3><ul>${drs.join('')}</ul></section>` : '';
    const sec = (t, a) => `<section><h3>${t}</h3><ul>${a.join('') || '<li>None</li>'}</ul></section>`;
    return `${seg}<h2>${rel(d)}</h2>${bar}${out1}${late}${all.includes(d) ? '' : '<div class="box">Nothing is entered for this day.</div>'}<div class="two"><section><h3>Outside your limits</h3><ul>${out.map(row).join('') || (none.length ? '' : `<li>${LIMF.some(H) ? 'None' : 'No values entered'}</li>`)}${none.length ? `<li><b>No limits set, so not checked:</b> ${none.map(f => `${f[1]} ${E(show(pid, d, f[0]))}`).join('; ')}<br><a href="#/limits">Set limits</a></li>` : ''}</ul></section>${back.length ? sec('Back inside your limits', back.map(row)) : ''}${drSec}${(idx(pid).X[d] || []).length ? `<section><h3>X-ray</h3>${photos(idx(pid).X[d])}</section>` : ''}${planBox(pid, d)}${sec('Findings that changed', fx.map(f => `<li><b>${f[1]}:</b> <span dir="auto">${E(show(pid, d, f[0]))}</span><br><span class="u" dir="auto">${was(f)}</span></li>`))}${sec('Drugs changed this day or the day before', dc.map(x => `<li>${E(x.t)} <span class="u">${fd(x.d)}</span></li>`))}${once.length ? sec('Events and blood products', once.map(f => `<li><b>${f[1]}:</b> <span dir="auto">${E(show(pid, d, f[0]))}</span></li>`)) : ''}${cu.length ? sec('Cultures', cu.map(c => `<li><b>${E(c.sample)}:</b> ${c.status === 'Result received' ? 'result received' : 'waiting for the result'} <span class="u">sent ${fd(c.date)}</span>${c.result ? `<br><span dir="auto">${E(c.result)}</span>` : ''}</li>`)) : ''}${im.length ? sec('Recent reports', im.map(i => `<li><b>${E(i.type)}</b> <span class="u">${fd(i.date)}</span><br><span dir="auto">${E(i.text)}</span></li>`)) : ''}<section><h3>Not recorded this day</h3><p>${E(miss.map(f => f[1]).join('; ')) || 'Nothing missing'}</p></section></div>`;
  },

  drugs(pid) {
    const all = drugs(pid), on = all.filter(m => !m.stop), off = all.filter(m => m.stop), known = [...new Set([...I.keys()].flatMap(p => items(p, 'm').map(m => m.name)).filter(Boolean))].sort();
    const line = x => [x.dose, x.freq].filter(Boolean).join(' ') || 'dose not recorded';
    const one = m => `<li><b dir="auto">${E(m.name)}</b> ${E(line(m.now))}<br><span class="u">${m.stop ? `${fd(m.start)} to ${fd(m.stop)}` : `since ${fd(m.start)}, day ${between(m.start, today()) + 1}`}${m.now.time ? `, set ${fd(m.now.date)} ${m.now.time}` : ''}</span>${m.x.length > 1 ? `<br><span class="u">Changes: ${m.x.map(x => `${fd(x.date)}${x.time ? ' ' + x.time : ''} ${E(line(x))}`).join(' → ')}</span>` : ''}
      <div class="acts">${m.stop ? `<button data-a="again" data-id="${m.id}">Undo stop</button>` : `<button data-a="chg" data-id="${m.id}">Change dose</button><button data-a="stop" data-id="${m.id}">Stop</button>`}<button data-a="open" data-id="${m.id}">${st.open === m.id ? 'Close' : 'Correct'}</button></div>
      ${st.chg === m.id ? `<form data-f="change" data-id="${m.id}" class="grid"><label>New dose or rate<input id="cd" autocomplete="off" required value="${E(m.now.dose)}"></label><label>How often<input id="cf" autocomplete="off" value="${E(m.now.freq)}"></label><label>Date<input id="ct" type="date" required value="${today()}"></label><label>Time<input id="ch" type="time" value="${m.group === 'Infusions' ? hm(new Date()) : ''}"></label><div class="acts wide"><button class="pri">Save change</button><button type="button" data-a="chg" data-id="">Cancel</button></div></form>` : ''}
      ${st.open === m.id ? `<div class="carry"><p class="u">Use this to fix a typing mistake. It is not recorded as a change.</p><div class="grid"><label>Name${inp(`P/${pid}/m/${m.id}/name`, { label: 'Drug name' })}</label><label>Group<select data-k="P/${pid}/m/${m.id}/group">${GROUPS.map(g => `<option ${g === m.group ? 'selected' : ''}>${g}</option>`).join('')}</select></label>${m.stop ? `<label>Stopped on${inp(`P/${pid}/m/${m.id}/stop`, { type: 'date', label: 'Stop date' })}</label>` : ''}</div>${m.x.map((x, i) => { const k = `P/${pid}/m/${m.id}/${x.k}`; return `<div class="grid">${[['dose', 'Dose or rate'], ['freq', 'How often'], ['date', 'Date', 'date'], ['time', 'Time', 'time']].map(([o, l, t]) => `<label>${l}${inp(k, { o, type: t, label: `${l}, entry ${i + 1}` })}</label>`).join('')}${m.x.length > 1 ? `<div class="acts"><button data-a="delx" data-k0="${k}">Remove this entry</button></div>` : ''}</div>`; }).join('<hr>')}<div class="acts"><button class="bad" data-a="deldrug" data-id="${m.id}">Remove drug, added by mistake</button></div></div>` : ''}</li>`;
    return `<h2>Drugs</h2><p class="note">A drug stays on the list until you stop it.</p>${st.add ? `<form data-f="drug"><div class="grid"><label>Name<input id="dn" list="known" dir="auto" autocomplete="off" required></label><datalist id="known">${known.map(n => `<option value="${E(n)}">`).join('')}</datalist><label>Group<select id="dg">${GROUPS.map(g => `<option ${g === 'Others' ? 'selected' : ''}>${g}</option>`).join('')}</select></label><label>Dose or rate<input id="dd" dir="auto" autocomplete="off"></label><label>How often<input id="df" dir="auto" autocomplete="off" placeholder="/12h"></label><label>Start date<input id="ds" type="date" required value="${today()}"></label><label>Time<input id="dt" type="time"></label></div><div class="acts"><button class="pri">Add drug</button><button type="button" data-a="adddrug">Cancel</button></div></form>` : '<div class="acts"><button class="pri" data-a="adddrug">Add drug</button></div>'}${GROUPS.map(g => { const a = on.filter(m => (m.group || 'Others') === g); return a.length ? `<section><h3>${g}</h3><ul>${a.map(one).join('')}</ul></section>` : ''; }).join('')}${off.length ? `<section><h3>Stopped</h3><ul>${off.map(one).join('')}</ul></section>` : ''}`;
  },

  details(pid) {
    const left = pf(pid, 'left');
    return `<h2>Patient details</h2><p class="note">${TAP}</p>${INFOS.map(([t0, fs]) => `<section><h3>${t0}</h3><div class="grid">${fs.map(([f, n, t]) => OPT[t] ? chips(f, n, t, pf(pid, f), `P/${pid}/f/${f}`) : `<div class="${t === 'txt' || f === 'name' ? 'wide' : ''}"><label for="i-P/${pid}/f/${f}">${n}</label>${inp(`P/${pid}/f/${f}`, { type: t, label: n })}</div>`).join('')}</div></section>`).join('')}
    <section id="where"><h3>Where the patient is</h3><ul>${locs(pid).map((l, i, a) => `<li class="row"><span class="grow"><b dir="auto">${E(place(l))}</b> <span class="u">from ${fd(l.d)}</span></span>${a.length > 1 ? `<button data-a="delloc" data-k0="${l.k}" aria-label="Remove this place">×</button>` : ''}</li>`).join('') || '<li>Not recorded, so the full SICU questions are shown.</li>'}</ul><form data-f="move"><div class="grid"><label>Move to<select id="ml">${OPT.loc.map(p => `<option>${p}</option>`).join('')}</select></label><label>From<input id="md" type="date" required max="${today()}" value="${today()}"></label><label class="wide">Department, if Other<input id="mn" dir="auto" autocomplete="off"></label></div><div class="acts"><button>Save place</button></div></form><p class="note">SICU asks everything. Ward and Other ask for vitals, labs, drains and plan. Values already entered stay.</p></section>
    <section><h3>Drains</h3>${items(pid, 's').map(s => `<div class="grid"><label>Site${inp(`P/${pid}/s/${s.id}/name`, { label: 'Drain site' })}</label><label>Removed on${inp(`P/${pid}/s/${s.id}/out`, { type: 'date', label: `${s.name} removed on` })}</label><div class="acts"><button data-a="delitem" data-id="s/${s.id}">Never had this drain</button></div></div>`).join('')}<form class="row" data-f="drain"><input id="ns" aria-label="New drain site" placeholder="Add a drain site" autocomplete="off"><button aria-label="Add drain site">+</button></form></section>
    <section><h3>Cultures</h3>${items(pid, 'c').map(c => `<div class="carry"><div class="grid"><label>Sample${inp(`P/${pid}/c/${c.id}/sample`, { label: 'Sample' })}</label><label>Sent on${inp(`P/${pid}/c/${c.id}/date`, { type: 'date', label: 'Sent on' })}</label><label>Status<select data-k="P/${pid}/c/${c.id}/status">${['Sent', 'Result received'].map(s => `<option ${s === c.status ? 'selected' : ''}>${s}</option>`).join('')}</select></label><label>Result on${inp(`P/${pid}/c/${c.id}/rdate`, { type: 'date', label: 'Result on' })}</label><label class="wide">Result${inp(`P/${pid}/c/${c.id}/result`, { type: 'txt', label: 'Culture result' })}</label></div><div class="acts"><button data-a="delitem" data-id="c/${c.id}">Delete culture</button></div></div>`).join('')}<div class="acts"><button data-a="culture">Add culture</button></div></section>
    ${Object.keys(idx(pid).X).length ? `<section><h3>X-ray photos</h3>${photos(Object.keys(idx(pid).X).sort().reverse().flatMap(x => idx(pid).X[x]))}</section>` : ''}
    <section><h3>Radiology and echo reports</h3>${items(pid, 'i').map(c => `<div class="carry"><div class="grid"><label>Type${inp(`P/${pid}/i/${c.id}/type`, { label: 'Report type' })}</label><label>Date${inp(`P/${pid}/i/${c.id}/date`, { type: 'date', label: 'Report date' })}</label><label class="wide">Report${inp(`P/${pid}/i/${c.id}/text`, { type: 'txt', label: 'Report text' })}</label></div><div class="acts"><button data-a="delitem" data-id="i/${c.id}">Delete report</button></div></div>`).join('')}<div class="acts"><button data-a="report">Add report</button></div></section>
    <section><h3>Stop following this patient</h3>${left ? `<p>${E(left.how)}, ${fd(left.date)}. This patient is in the archive.</p><div class="acts"><button data-a="restore">Move back to patients</button><button class="bad" data-a="erase">Delete for good</button></div>` : `<form data-f="leave"><div class="grid"><label>Reason<select id="lh"><option>Transferred</option><option>Discharged</option><option>Died</option><option>Other</option></select></label><label>Date<input id="ld" type="date" required value="${today()}"></label></div><div class="acts"><button>Move to archive</button></div></form>`}</section>`;
  },

  limits() {
    return `<h2>Limits</h2><p class="note">Every limit starts empty, and a value without limits is not checked. Use your laboratory's ranges and your own limits for vitals. Check each unit too, and correct it if your laboratory uses another one.</p><div class="lim"><b>Value</b><b>Unit</b><b>Low below</b><b>High above</b></div>${LIMF.map(([f, n]) => `<div class="lim"><span>${n}${f === 'bp' ? ', upper' : ''}</span><input data-k="U/${f}" id="i-U/${f}" aria-label="${n}, unit" autocomplete="off" value="${E(unit(f))}">${['lo', 'hi'].map(o => inp(`L/${f}`, { o, mode: 'decimal', label: `${n}, ${o === 'lo' ? 'low below' : 'high above'}` })).join('')}<span class="f hi wide" data-lim="${f}">${limBad(f)}</span></div>`).join('')}`;
  },

  move() {
    const w = Store.waiting(), p = st.imp;
    if (p?.plan) {
      const q = p.plan, left = q.clash.filter(c => !p.pick[c.k]).length + q.deletes.filter(d => p.del[d.pid] === undefined).length;
      return `<h2>Check before adding</h2><p class="note">From ${E(p.f.name || 'other device')}, saved ${when(p.f.made)}. Nothing has changed here yet.</p><ul><li><b>${q.take.length}</b> new or newer values to add</li><li><b>${q.kept}</b> values where this device is newer and stays</li>${q.skipped.length ? `<li><b>${q.skipped.length}</b> patient(s) you deleted here will not come back</li>` : ''}</ul>
      ${q.deletes.map(d => `<section><h3 dir="auto">${E(pf(d.pid, 'name') || 'A patient')} was deleted on the other device</h3><div class="clash">${[[false, 'Keep here'], [true, 'Delete here too']].map(([v, t]) => `<button data-a="pdel" data-id="${d.pid}" data-v="${v}" aria-pressed="${p.del[d.pid] === v}">${t}</button>`).join('')}</div></section>`).join('')}
      ${q.clash.length ? `<section><h3>Changed on both devices: choose one</h3>${q.clash.length > 3 ? '<div class="acts"><button data-a="newest">Use the newest for the rest</button></div>' : ''}${q.clash.map((c, i) => `<p dir="auto"><b>${E(describe(c.k))}</b></p><div class="clash">${[['l', 'This device', c.l], ['r', 'The file', c.r]].map(([s, t, x]) => `<button data-a="pick" data-i="${i}" data-v="${s}" aria-pressed="${p.pick[c.k] === s}"><span>${t}</span><span class="big" dir="auto">${E(value(x.v))}</span><span class="u">${when(x.t)}</span></button>`).join('')}</div>`).join('')}</section>` : ''}
      <div class="acts"><button class="pri" data-a="apply" ${left ? 'disabled' : ''}>${left ? `${left} still to choose` : 'Add to this device'}</button><button data-a="cancel">Cancel</button></div>`;
    }
    return `<h2>Move data and back up</h2><p class="note">The same file does both. It holds full patient names and X-ray photos, and has no password, so delete it from both devices when you no longer need it.</p>
    <section><h3>Save a file from this device</h3><p>${M.savedAt ? `Last saved ${when(M.savedAt)}.` : 'Nothing saved yet.'} ${w ? `Entries since ${when(w)} are not known to be on your other device.` : ''}</p><div class="acts"><button class="pri" data-a="save">Save file</button>${M.savedN && M.savedN > M.copied ? '<button data-a="copied">I copied it to the other device</button>' : ''}</div><p class="note">It goes to this device's Downloads folder. Check that it is there. To copy it, connect the phone by USB cable, choose File transfer on the phone, and open its Download folder on the computer. Keep the last seven files and delete older ones.</p></section>
    <section><h3>Open a file from the other device, or a backup</h3><p>${M.lastIn ? `Last received: ${E(M.lastIn.name)}, saved ${when(M.lastIn.made)}.` : 'Nothing received yet.'}</p>${p?.error ? `<div class="box">${E(p.error)}</div>` : ''}${p?.twins?.length ? `<div class="box">Two patients have the same name: ${E(p.twins.join(', '))}. Check whether one was added on both devices.</div>` : ''}<input type="file" id="file" accept=".json,application/json" aria-label="Choose a file"></section>
    <section><h3>This device</h3><p id="off">${OFF[offline]}</p><p id="keep">Checking storage…</p><p class="u">App version ${VERSION}. Patient data is never sent anywhere by this app.</p></section>`;
  }
};
const VERSION = '1.6 test';
let offline = 'wait';
const OFF = { wait: 'Getting ready to work without internet…', yes: 'Ready to work without internet.', no: 'Not ready to work without internet. Connect, close the app and open it again.' };
function setOffline(s) { offline = s; if ($('off')) $('off').textContent = OFF[s]; if ($('offbox')) $('offbox').hidden = s !== 'no'; }
const limBad = f => { const l = get('L/' + f) || {}, a = nums(l.lo)[0], b = nums(l.hi)[0]; return (l.lo && a === undefined) || (l.hi && b === undefined) ? 'This is not a number, so it is ignored' : a !== undefined && b !== undefined && a >= b ? 'Low should be smaller than high' : ''; };
const value = v => v === true ? 'Deleted' : v === false ? 'Not deleted' : v && typeof v === 'object' ? Object.entries(v).filter(x => x[0] !== 'gone' && x[1]).map(([k, x]) => k === 'lo' ? 'low ' + x : k === 'hi' ? 'high ' + x : isDate(x) ? fd(x) : x).join(', ') || '(empty)' : isDate(v) ? fd(v) : v || '(empty)';
function describe(k) {
  const a = k.split('/'); if (a[0] !== 'P') return `${a[0] === 'L' ? 'Limits' : 'Unit'}: ${NAME[a[1]] || a[1]}`;
  const [, pid, kind, x, y, z] = a, n = pf(pid, 'name') || 'Patient', G = (kd, id, f) => get(`P/${pid}/${kd}/${id}/${f}`);
  const drain = f => { const [, id, s] = f.split(':'); return `${G('s', id, 'name')} drain${s ? s === 'L' ? ', Long' : ', Night' : ''}`; };
  const fld = { name: 'name', group: 'group', stop: 'stop date', del: 'removed', text: 'text', since: 'date', done: 'done', out: 'removed on', sample: 'sample', date: 'date', status: 'status', rdate: 'result date', result: 'result', type: 'type', note: 'note', img: 'picture', at: 'time' };
  return n + ': ' + (kind === 'f' ? (INFO.find(f => f[0] === x)?.[1] || 'leaving the unit') : kind === 'd' ? `${y.startsWith('dr:') ? drain(y) : NAME[y] || y}, ${fd(x)}` : kind === 'r' ? `${y.startsWith('dr:') ? drain(y) : NAME[y]}, ${fd(x)}` : kind === 'g' ? `ABG ${NAME[z] || 'time'}, ${fd(x)}` : kind === 'm' ? `drug ${G('m', x, 'name')}, ${y.startsWith('x-') ? 'dose' : fld[y] || y}` : kind === 'l' ? `place from ${fd(x)}` : kind === 'x' ? 'deleted' : `${{ s: 'drain', c: 'culture', i: 'report', n: 'plan', h: 'X-ray photo' }[kind]} ${G(kind, x, { s: 'name', c: 'sample', i: 'type', n: 'text', h: 'date' }[kind])}, ${fld[y] || y}`);
}

// Charts: one line, lowest to highest per day
const pts = (pid, d, f) => { const n = vals(pid, d, f).flatMap(v => f === 'bp' ? (/^\s*\//.test(v) ? [] : nums(v).slice(0, 1)) : nums(v)); return n.length ? [Math.min(...n), Math.max(...n)] : null; };
function charts() {
  document.querySelectorAll('[data-c]').forEach(s => {
    const f = s.dataset.c, w = s.clientWidth, ds = Array.from({ length: 7 }, (_, i) => add(s.dataset.d, i - 6)), p = ds.map(d => pts(R.pid, d, f)), ok = p.filter(Boolean).flat(); if (!ok.length) return;
    let a = Math.min(...ok), b = Math.max(...ok); const r = b - a || Math.abs(a) * .1 || 1; a -= r * .2; b += r * .3;
    const X = i => 20 + i * (w - 40) / 6, Y = v => 108 - (v - a) / (b - a) * 92, cl = v => Math.max(6, Math.min(108, v)), l = get('L/' + f) || {}, lo = nums(l.lo)[0], hi = nums(l.hi)[0], t = hi === undefined ? 6 : cl(Y(hi)), z = lo === undefined ? 108 : cl(Y(lo));
    let path = '', pen = 0; p.forEach((v, i) => { if (!v) { pen = 0; return; } path += `${pen ? 'L' : 'M'}${X(i)} ${Y((v[0] + v[1]) / 2)}`; pen = 1; });
    s.innerHTML = (lo !== undefined || hi !== undefined ? `<rect class="bandf" x="0" y="${t}" width="${w}" height="${Math.max(0, z - t)}"/>` : '') + `<line class="axl" x1="0" x2="${w}" y1="108" y2="108"/><path class="ln" d="${path}"/>` + p.map((v, i) => `<text class="ax" x="${X(i)}" y="128" text-anchor="middle">${Number(ds[i].slice(8))}</text>` + (v ? `${v[0] !== v[1] ? `<line class="ln" x1="${X(i)}" x2="${X(i)}" y1="${Y(v[0])}" y2="${Y(v[1])}"/><circle class="dot" cx="${X(i)}" cy="${Y(v[0])}" r="4"/>` : ''}<circle class="dot" cx="${X(i)}" cy="${Y(v[1])}" r="4"/><text x="${X(i)}" y="${Y(v[1]) - 8}" text-anchor="middle">${v[0] === v[1] ? v[0] : v[0] + '–' + v[1]}</text>` : '')).join('');
  });
}

// Screen
const TABS = [['review', 'Review'], ['enter', 'Enter'], ['drugs', 'Drugs'], ['details', 'Details']], HOME = [['#/', 'Patients', ['list', 'archive', 'new']], ['#/limits', 'Limits', ['limits']], ['#/move', 'Move data', ['move']]];
function route() {
  const a = location.hash.replace(/^#\/?/, '').split('/');
  if (a[0] === 'p' && I.has(a[1]) && get(`P/${a[1]}/x`) !== true) return { v: a[2] === 'print' || TABS.some(t => t[0] === a[2]) ? a[2] : 'review', t: a[4] || '', pid: a[1], d: isDate(a[3]) && a[3] <= today() ? a[3] : '', sub: ['now', 'days', 'charts'].includes(a[4]) ? a[4] : 'now' };
  return { v: ['archive', 'new', 'limits', 'move'].includes(a[0]) ? a[0] : 'list' };
}
function render(top) {
  cache = {}; R = route(); document.title = 'Patient tracker';
  const { v, pid } = R, d = R.d || (v === 'enter' ? today() : ''); R.day = d;
  $('head').innerHTML = pid ? `<div class="top"><div><h1 dir="auto">${E(pf(pid, 'name'))}</h1><p>${E([place(locAt(pid, today())), pod(pid, today()), pf(pid, 'dx')].filter(Boolean).join('. '))}<br><b>Allergies:</b> <span dir="auto">${E(pf(pid, 'allergy').trim()) || 'not recorded'}</span></p></div><a class="btn" href="${pf(pid, 'left') ? '#/archive' : '#/'}">Patients</a></div><nav aria-label="Patient">${TABS.map(t => `<a href="${url('p', pid, t[0], ['review', 'enter'].includes(t[0]) && R.d ? R.d : '')}" ${t[0] === v ? 'aria-current="page"' : ''}>${t[1]}</a>`).join('')}</nav>`
    : `<div class="top"><div><h1>Patient tracker</h1><p id="state">Saved on this device only</p></div></div><nav aria-label="App">${HOME.map(h => `<a href="${h[0]}" ${h[2].includes(v) ? 'aria-current="page"' : ''}>${h[1]}</a>`).join('')}</nav>`;
  $('main').innerHTML = pid ? V[v](pid, d, R.sub) : v === 'list' ? V.list(false) : v === 'archive' ? V.list(true) : V[v]();
  document.querySelectorAll('[data-pre]').forEach(s => s.textContent && (s.textContent = s.dataset.pre + s.textContent));
  charts(); pictures(); document.querySelectorAll('main > .scroll').forEach(x => x.scrollLeft = x.scrollWidth);
  if (v === 'move') storage();
  if (top) scrollTo(0, 0);
}
const again = id => { const y = scrollY; render(); scrollTo(0, y); if (id) $(id)?.focus(); };
async function storage() { let ok = false; try { ok = await navigator.storage.persisted() || await navigator.storage.persist(); } catch {} if ($('keep')) $('keep').textContent = ok ? 'Lasting storage is on. The browser will not clear the records by itself.' : 'Lasting storage is not on. The browser could clear the records if space runs low. Install the app, open it from its icon, and keep backups.'; }
let tid; function say(t, undo) { const s = $('say'); s.textContent = t; if (undo) { const b = document.createElement('button'); b.textContent = 'Undo'; b.onclick = () => { undo(); s.textContent = ''; again(); }; s.append(b); } clearTimeout(tid); tid = setTimeout(() => s.textContent = '', undo ? 7000 : 3000); }
function ask(t, text, yes, run) { const d = $('dlg'); d.innerHTML = `<h3>${E(t)}</h3><p>${E(text)}</p><div class="acts"><button data-x="1" class="bad">${E(yes)}</button><button data-x="">Cancel</button></div>`; d.onclick = e => { const b = e.target.closest('button'); if (!b) return; d.close(); if (b.dataset.x) run(); }; d.showModal(); }
function askTime(title, t, run) { const d = $('dlg'); d.innerHTML = `<h3>${title}</h3><label>Time<input type="time" id="newt" value="${t}"></label><div class="acts"><button class="pri" data-x="1">Save</button><button data-x="">Cancel</button></div>`; d.onclick = e => { const b = e.target.closest('button'); if (!b) return; const v = $('newt').value; if (b.dataset.x && !v) return $('newt').focus(); d.close(); if (b.dataset.x) run(v); }; d.showModal(); }
// Give every value of one entry another time.
function moveTime(t, n) {
  const pid = R.pid, d = R.day, i = idx(pid); if (n === t) return;
  if (times(pid, d).includes(n)) return say(`There is already an entry at ${n}`);
  if (d === today() && n > hm(new Date())) return say('That time has not come yet');
  for (const f in i.R[d] || {}) if (!isDr(f)) for (const r of reads(pid, d, f)) if (r.at === t) { if (r.rid === 'd') { save(P('r', d, f, newId()), { x: r.x, at: n }); save(P('d', d, f), ''); } else save(P('r', d, f, r.rid), { ...get(P('r', d, f, r.rid)), at: n }); }
  for (const D of [add(d, -1), d]) for (const f in i.R[D] || {}) if (isDr(f)) for (const r of reads(pid, D, f)) if (r.on === d && r.at === t) save(P('r', D, f, r.rid), { ...get(P('r', D, f, r.rid)), at: n });
  for (const g of abgs(pid, d)) if ((g.at || '') === t) save(P('g', d, g.rid, 'at'), n);
  st.ent = { pid, d, t: n, made: 0 }; st.dd = null; again(); say(`Time is now ${n}`);
}
const fileName = (pid, d, t) => `${pf(pid, 'name').replace(/[\\/:*?"<>|\u0000-\u001f]+/g, ' ').trim().slice(0, 60)} ${d}${t ? ' ' + t.replace(':', '') : ''}`;
function download(blob, name) { const a = document.createElement('a'); a.href = URL.createObjectURL(blob); a.download = name; document.body.append(a); a.click(); a.remove(); setTimeout(() => URL.revokeObjectURL(a.href), 60000); }
async function made(b, kind) {
  const pid = R.pid, d = R.day, t = printAt(R.t); b.disabled = true;
  try {
    const r = report(pid, d, t); for (const x of r.blocks) if (x.photos && kind === 'docx') x.photos = (await Promise.all(x.photos.map(async p => ({ ...p, blob: await Store.photo(p.img) })))).filter(p => p.blob);
    download(kind === 'docx' ? await Export.word(r) : Export.excel(r), `${fileName(pid, d, t)}.${kind}`); say('File sent to Downloads');
  } catch { say('The file could not be made. Try again.'); }
  b.disabled = false;
}
const P = (...a) => `P/${R.pid}/${a.join('/')}`;
const gone = (k, t) => { save(k + '/del', true); again(); say(t, () => save(k + '/del', false)); };

const act = {
  chip(b) { const { id, key, v } = b.dataset, x = b.getAttribute('aria-pressed') === 'true' ? '' : v; if (key) save(key, x); else st.nw[id] = x; if (id === 'loc') $('locbox').hidden = x !== 'Other'; for (const c of b.parentNode.children) c.setAttribute('aria-pressed', c.dataset.v === x); },
  delloc(b) { const k = b.dataset.k0, old = get(k); save(k, { ...old, loc: '' }); again(); say('Place removed', () => save(k, old)); },
  async print() {
    await Promise.all([...document.querySelectorAll('.rep img')].map(i => i.src ? i.decode().catch(() => {}) : new Promise(r => { i.onload = i.onerror = r; setTimeout(r, 4000); })));
    const old = document.title; document.title = fileName(R.pid, R.day, printAt(R.t)); addEventListener('afterprint', () => document.title = old, { once: true }); print();
  },
  word: b => made(b, 'docx'), excel: b => made(b, 'xlsx'),
  ent(b) { st.ent = { pid: R.pid, d: R.day, t: b.dataset.v, made: 0 }; st.dd = null; again(); },
  newent() { if (R.day !== today()) return askTime('New entry', '', t => { act.ent({ dataset: { v: t } }); }); st.ent = { pid: R.pid, d: R.day, t: hm(new Date()), made: Date.now() }; st.dd = null; again(); },
  settime() { const t = entry(R.pid, R.day); askTime(t ? 'Change the time' : 'Set the time', t, n => moveTime(t, n)); },
  dday(b) {
    const pid = R.pid, d = R.day, t = entry(pid, d), D = b.dataset.v, from = drainFor(pid, d, t); if (D === from) return;
    for (const f of Object.keys(idx(pid).R[from] || {}).filter(isDr)) for (const r of reads(pid, from, f)) if (r.on === d && r.at === t) { save(P('r', D, f, newId()), { x: r.x, at: t, on: d }); save(P('r', from, f, r.rid), { x: '', at: t, on: d }); }
    st.dd = { k: pid + d + t, v: D }; again();
  },
  delphoto: b => gone(P('h', b.dataset.id), 'Photo removed'),
  photo(b) { const d = $('dlg'); d.className = 'big-ph'; d.innerHTML = `<div class="acts"><button data-x="">Close</button><span class="u">Tap the picture to make it larger</span></div><div class="zoom"><img data-ph="${E(get(P('h', b.dataset.id, 'img')))}" alt="X-ray"></div>`; d.onclick = e => { if (e.target.closest('button')) d.close(); else if (e.target.tagName === 'IMG') e.target.classList.toggle('full'); }; d.onclose = () => { d.className = ''; d.innerHTML = ''; d.onclose = null; }; d.showModal(); pictures(); },
  same(b) { const k = P('d', R.day, b.dataset.id); save(k, show(R.pid, b.dataset.from, b.dataset.id)); $('i-' + k).value = get(k); say('Kept from ' + fd(b.dataset.from)); },
  delplan: b => gone(P('n', b.dataset.id), 'Plan item deleted'), delitem: b => gone(P(b.dataset.id), 'Removed'), deldrug: b => { st.open = ''; gone(P('m', b.dataset.id), 'Drug removed'); },
  delx(b) { const k = b.dataset.k0, old = get(k); save(k, { ...old, gone: '1' }); again(); say('Entry removed', () => save(k, { ...old, gone: '' })); },
  adddrug() { st.add = !st.add; again('dn'); }, chg(b) { st.chg = b.dataset.id; st.open = ''; again('cd'); }, open(b) { st.open = st.open === b.dataset.id ? '' : b.dataset.id; st.chg = ''; again(); },
  stop(b) { const k = P('m', b.dataset.id, 'stop'); save(k, today()); again(); say('Stopped today', () => save(k, '')); }, again(b) { save(P('m', b.dataset.id, 'stop'), ''); again(); },
  culture() { const id = newId(); save(P('c', id, 'date'), today()); save(P('c', id, 'status'), 'Sent'); again(`i-${P('c', id, 'sample')}`); }, report() { const id = newId(); save(P('i', id, 'date'), today()); again(`i-${P('i', id, 'type')}`); },
  restore() { save(P('f', 'left'), ''); again(); say('Moved back to patients'); },
  erase() { const pid = R.pid; ask('Delete for good?', `${pf(pid, 'name')} and every entry will be removed from this device. This cannot be undone. Files you saved earlier still contain this patient until you delete them.`, 'Delete for good', async () => { Store.purge(pid); Store.set(`P/${pid}/x`, true); await Store.flush(); await Store.sweep().catch(() => {}); location.hash = '#/archive'; say('Deleted'); }); },
  async save() {
    try {
      const file = await Store.makeFile(/Android/i.test(navigator.userAgent) ? 'phone' : 'computer'), a = document.createElement('a'), d = new Date();
      a.href = URL.createObjectURL(file); a.download = `tracker-${/Android/i.test(navigator.userAgent) ? 'phone' : 'computer'}-${iso(d)}-${hm(d).replace(':', '')}.json`; document.body.append(a); a.click(); a.remove(); setTimeout(() => URL.revokeObjectURL(a.href), 60000);
      again(); say(`File sent to Downloads (${file.size < 1e6 ? 'under 1' : Math.round(file.size / 1e6)} MB). Check that it is there.`);
    } catch { say('The file could not be made. Try again.'); }
  },
  async copied() { await Store.meta({ copied: M.savedN }); again(); say('Noted'); },
  cancel() { st.imp = null; render(1); }, pick(b) { st.imp.pick[st.imp.plan.clash[b.dataset.i].k] = b.dataset.v; again(); }, pdel(b) { st.imp.del[b.dataset.id] = b.dataset.v === 'true'; again(); },
  newest() { for (const c of st.imp.plan.clash) st.imp.pick[c.k] ??= c.r.t > c.l.t ? 'r' : 'l'; again(); },
  async apply(b) {
    b.disabled = true; const { f, plan, pick, del } = st.imp, n = plan.take.length, ok = await Store.receive(f, plan, pick, del).catch(() => null); cache = {}; if (ok === null) { again(); return say('Nothing was added. The photos could not be saved, so free some space and try again.'); }
    const names = [...patients(false), ...patients(true)].map(p => pf(p, 'name').trim().toLowerCase().replace(/\s+/g, ' ')), twins = [...new Set(names.filter((x, i) => names.indexOf(x) !== i))];
    st.imp = { twins }; render(1); say(ok ? `Added from the file: ${n}.` : 'Not saved yet. See the message at the top.');
  }
};
const forms = {
  plan() { const t = $('newp').value.trim(); if (!t) return; const id = newId(); save(P('n', id, 'text'), t); save(P('n', id, 'since'), R.day || reviewDay()); again('newp'); },
  patient() { if (!$('n-name').value.trim()) return; const l = st.nw.loc, doa = $('n-doa').value; if (!l) { document.querySelector('[data-id=loc]').focus(); return say('Choose where the patient is'); } const id = newId(); save(`P/${id}/l/${isDate(doa) && doa <= today() ? doa : today()}`, { loc: l, name: l === 'Other' ? $('n-locn').value.trim() : '' }); for (const [f, , t] of INFO) save(`P/${id}/f/${f}`, OPT[t] ? st.nw[f] || '' : $('n-' + f).value.trim()); [['a-left', 'Left'], ['b-med', 'Mediastinal'], ['c-right', 'Right']].forEach(([s, t]) => save(`P/${id}/s/${s}/name`, t)); navigator.storage?.persist?.(); location.hash = url('p', id, 'enter'); },
  move() { const l = $('ml').value, d = $('md').value; if (!isDate(d) || d > today()) return say('Choose today or an earlier date'); save(P('l', d), { loc: l, name: l === 'Other' ? $('mn').value.trim() : '' }); again(); say('Place saved'); },
  drug() { const id = newId(), n = $('dn').value.trim(); if (!n) return; save(P('m', id, 'name'), n); save(P('m', id, 'group'), $('dg').value); save(P('m', id, 'x-' + newId()), { date: $('ds').value, time: $('dt').value, dose: $('dd').value.trim(), freq: $('df').value.trim() }); st.add = false; again(); say('Drug added'); },
  change(f) { save(P('m', f.dataset.id, 'x-' + newId()), { date: $('ct').value, time: $('ch').value, dose: $('cd').value.trim(), freq: $('cf').value.trim() }); st.chg = ''; again(); say('Change saved'); },
  drain() { const t = $('ns').value.trim(); if (t) { save(P('s', newId(), 'name'), t); again('ns'); } },
  leave() { save(P('f', 'left'), { how: $('lh').value, date: $('ld').value }); location.hash = '#/'; say('Moved to the archive'); }
};
const reviewDay = () => { const a = idx(R.pid).dates.filter(x => x <= today()); return a.includes(today()) || !a.length ? today() : a[a.length - 1]; };

function events() {
  document.addEventListener('click', e => { const b = e.target.closest('[data-a]'); if (b && !b.disabled) act[b.dataset.a](b); });
  document.addEventListener('submit', e => { e.preventDefault(); forms[e.target.dataset.f]?.(e.target); });
  const typed = e => {
    const t = e.target, { k, o, fd: f, done } = t.dataset;
    if (k) {
      const { at, on } = t.dataset, old = get(k) || null, v = o ? { ...(old || {}), [o]: t.value, ...(at !== undefined && !old?.at ? { at } : {}), ...(on ? { on } : {}) } : t.value; if (!(o && !old && !t.value)) save(k, v);
      if (k.split('/')[2] === 'g' && at && t.value) { const a = k.slice(0, k.lastIndexOf('/')) + '/at'; if (!get(a)) save(a, at); }
      if (f && on) { const s = t.nextElementSibling, x = k.split('/'); if (s) s.textContent = drainNote(R.pid, x[3], f, on, at, t.value); }
      else if (f && at !== undefined) { const g = fl1(f, t.value), s = t.nextElementSibling; if (s) { s.className = 'f ' + g; s.textContent = WORD[g]; } }
      else if (f) { const g = fl(R.pid, R.day, f); document.querySelectorAll(`[data-mark="${f}"]`).forEach(s => { s.className = 'f ' + g; s.textContent = (WORD[g] && s.dataset.pre || '') + WORD[g]; }); }
      if (k.startsWith('L/')) document.querySelector(`[data-lim="${k.slice(2)}"]`).textContent = limBad(k.slice(2));
    } else if (done) { save(P('n', done, 'done'), t.checked ? today() : ''); }
    else if (t.id === 'q') { st.q = t.value; again('q'); const q = $('q'); q.setSelectionRange(q.value.length, q.value.length); }
    else if (t.id === 'pick' && e.type === 'change' && isDate(t.value) && t.value <= today()) location.hash = url('p', R.pid, t.dataset.tab, t.value, R.v === 'review' ? R.sub : '');
  };
  document.addEventListener('input', typed);
  document.addEventListener('change', async e => {
    const t = e.target;
    if (t.id === 'pick') typed(e);
    if (t.tagName === 'SELECT' && t.dataset.k) typed(e);
    if (t.id === 'dn') { const m = [...I.keys()].flatMap(p => items(p, 'm')).reverse().find(x => x.name === t.value); if (m?.group) $('dg').value = m.group; }
    if (t.id === 'xray' && t.files[0]) {
      const f = t.files[0], d = R.day, pid = R.pid, at = entry(pid, d); say('Saving the photo…');
      try { const img = await Store.addPhoto(await shrink(f)), p = `P/${pid}/h/${newId()}/`; save(p + 'date', d); save(p + 'at', at); save(p + 'img', img); if (R.pid === pid && R.v === 'enter') again(); say(await Store.flush() ? 'X-ray photo saved' : 'Not saved yet. See the message at the top.'); } catch { say('This photo could not be read or saved. Nothing was added.'); }
    }
    if (t.id === 'file' && t.files[0]) { const r = await Store.readFile(await t.files[0].text()); t.value = ''; st.imp = r.error ? r : { ...r, pick: {}, del: {} }; render(1); }
  });
  addEventListener('hashchange', () => { st.open = st.chg = ''; st.ent = st.dd = null; st.add = false; if ($('dlg').open) $('dlg').close(); render(1); });
  addEventListener('resize', charts);
  let day = today();
  document.addEventListener('visibilitychange', () => { if (document.hidden) { Store.flush(); return; }
    // Coming back much later starts a new entry, so new values do not land under the old time.
    if (R.v === 'enter' && R.day === today() && st.ent?.made && Date.now() - st.ent.made > 36e5) { st.ent = null; again(); say(`New entry at ${st.ent.t}`); }
    if (day !== today()) { day = today(); if (R.v !== 'new') render(); } });
  addEventListener('pagehide', () => Store.flush());
  addEventListener('beforeunload', e => { if (Store.busy()) { Store.flush(); e.preventDefault(); } });
}
Store.state((s, err) => { const w = $('warn'); if (s === 'failed') w.textContent = 'NOT SAVED. Your last entries are not stored yet. Keep the app open' + (err?.name === 'QuotaExceededError' ? ' and free some space on this device.' : '. Trying again.'); else if (s === 'saved') w.textContent = ''; });

async function updates() {
  if (!('serviceWorker' in navigator)) return setOffline('no');
  navigator.serviceWorker.ready.then(() => setOffline('yes'));
  const r = await navigator.serviceWorker.register('sw.js'), had = !!navigator.serviceWorker.controller;
  const offer = w => { if (!had || !w) return; const s = $('say'); clearTimeout(tid); s.textContent = 'A new version is ready.'; const b = document.createElement('button'); b.textContent = 'Update'; b.onclick = async () => { await Store.flush(); w.postMessage('update'); }; s.append(b); };
  offer(r.waiting); r.addEventListener('updatefound', () => { const w = r.installing; w.addEventListener('statechange', () => w.state === 'installed' && offer(w)); });
  let once; navigator.serviceWorker.addEventListener('controllerchange', () => { if (had && !once) { once = 1; location.reload(); } });
}
async function start() {
  // A second copy for testing two devices on one computer; only works on this computer's own address.
  const test = ['localhost', '127.0.0.1'].includes(location.hostname) ? new URLSearchParams(location.search).get('device') || '' : '', name = 'patient-tracker' + (test ? '-test-' + test : '');
  try { await Store.open(name); } catch (e) { $('main').innerHTML = '<h2>The records could not be opened</h2><p>Nothing was deleted. Close the app and open it again. If you use a private window, use a normal one.</p>'; return; }
  events(); render(); updates().catch(() => { if (offline !== 'yes') setOffline(navigator.serviceWorker?.controller ? 'yes' : 'no'); });
}
const busy = () => { $('main').innerHTML = '<h2>The app is already open</h2><p>It is open in another window or tab. Close that one, and this one will open by itself.</p>'; };
if (navigator.locks) {
  const id = 'tracker' + location.search, hold = () => new Promise(() => { start(); });
  navigator.locks.request(id, { ifAvailable: true }, l => l ? hold() : (busy(), void navigator.locks.request(id, () => location.reload())));
} else start();
}

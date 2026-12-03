// DOORS 3D — Oda planlayıcı (SAF VERİ: THREE yok, Node'da test edilebilir).
// Odalar -z yönünde art arda dizilir; bir odanın uzak duvarı sonrakinin yakın duvarıdır (ışınlanma yok).
// Koordinatlar: x yanlara, z ileri = azalan. Dikdörtgenler {x0,x1,z0,z1} (z0<z1). lvl: 0 üst, 1 mahzen, 2 ikisi.
(function (root) {
'use strict';
const H = 3.2, DW = 1.8, DH = 2.6, PR = 0.36, LAST = 50, SEEKS = [15, 30, 42], CELLAR_Y = -3.2, SLOTS = [-3, 0, 3];
const THEMES = ['lounge', 'bedroom', 'dining', 'study', 'storage', 'hall'];
const SYM = ['☾', '☀', '★', '♣', '♥', '♦', '♠', '✿'];

function mulberry32(a) { return function () { a |= 0; a = a + 0x6D2B79F5 | 0; let t = Math.imul(a ^ a >>> 15, 1 | a); t = t + Math.imul(t ^ t >>> 7, 61 | t) ^ t; return ((t ^ t >>> 14) >>> 0) / 4294967296; }; }

let SEED = 1, wind = [], kinds = [], evs = [], dims = [], zN = [], cache = {};
const rngFor = (n, salt) => mulberry32((SEED ^ Math.imul(n + 1, 0x9E3779B1) ^ Math.imul((salt || 0) + 7, 0x85EBCA6B)) >>> 0);
const rc = (x, z, hw, hd) => ({ x0: x - hw, x1: x + hw, z0: z - hd, z1: z + hd });
const hit = (a, b, m) => { m = m || 0; return !(a.x1 + m <= b.x0 || b.x1 + m <= a.x0 || a.z1 + m <= b.z0 || b.z1 + m <= a.z0); };
const clamp = (v, a, b) => Math.max(a, Math.min(b, v));

function setSeed(s) {
  SEED = (s >>> 0) || 1; cache = {}; kinds = []; evs = []; dims = []; zN = [0];
  const R = mulberry32(SEED ^ 0xABCDEF);
  for (let n = 0; n <= LAST; n++) kinds[n] = n === 0 ? 'start' : n === LAST ? 'library' : SEEKS.includes(n) ? 'seek' : 'normal';
  const free = m => m >= 1 && m < LAST && kinds[m] === 'normal' && !evs[m];
  function place(kind, first, step) {
    for (let b = first; b < LAST; b += step) {
      const hi = Math.min(b + step - 1, LAST - 1), span = hi - b + 1, o = Math.floor(R() * span);
      for (let k = 0; k < span; k++) { const m = b + (o + k) % span; if (free(m)) { evs[m] = kind; break; } }
    }
  }
  place('iron', 3, 8);       // mahzen + şalter + demir kapı
  place('eyes', 5, 9);       // Eyes
  place('ambush', 12, 10);   // Ambush
  place('lock', 2, 6);       // anahtarlı kapı
  place('rush', 3, 7);       // Rush: ~7 odada bir
  wind = [];
  for (let n = 0; n <= LAST; n++) wind[n] = kinds[n] === 'normal' && evs[n] !== 'iron' && n >= 2 && rngFor(n, 3)() < 0.4;
  for (let n = 0; n <= LAST; n++) {
    const r = rngFor(n, 1), k = kinds[n], e = evs[n] || '';
    let W, D;
    if (k === 'start') { W = 10; D = 14; }
    else if (k === 'library') { W = 36; D = 64; }
    else if (k === 'seek') { W = 26; D = 46; }
    else if (wind[n]) { W = 26; D = 40; }
    else if (e === 'iron') { W = 12; D = 20; }
    else { W = 10 + 2 * Math.floor(r() * 3); D = 14 + Math.floor(r() * 7); }
    dims[n] = { W, D, doorX: 0 };
    zN[n + 1] = zN[n] - D;
  }
  for (let n = 0; n <= LAST; n++) {
    const r = rngFor(n, 2), nw = dims[n + 1] ? dims[n + 1].W : dims[n].W, lim = Math.max(1, Math.min(dims[n].W, nw) / 2 - 2.6);
    dims[n].doorX = kinds[n] === 'library' ? 0 : kinds[n] === 'seek' ? Math.round((r() * 2 - 1) * lim) : SLOTS[Math.floor(r() * 3)];
  }
}
const zNear = n => zN[n], zFar = n => zN[n + 1];
const kindOf = n => kinds[n], evOf = n => evs[n] || '';
const dimOf = n => dims[n];
const entX = n => n === 0 ? 0 : dims[n - 1].doorX;

// ---------- erişilebilirlik (BFS) ----------
function reach(p, lvl, sx, sz, targets, bounds) {
  const g = 0.3, x0 = bounds.x0, z0 = bounds.z0, nx = Math.ceil((bounds.x1 - x0) / g), nz = Math.ceil((bounds.z1 - z0) / g);
  const sol = p.solids.filter(s => (s.lvl === 2 || s.lvl === lvl) && !s.dyn);
  const blocked = new Uint8Array(nx * nz);
  for (let i = 0; i < nx; i++) for (let j = 0; j < nz; j++) {
    const x = x0 + (i + .5) * g, z = z0 + (j + .5) * g; let b = 0;
    for (const s of sol) { const dx = Math.max(s.x0 - x, 0, x - s.x1), dz = Math.max(s.z0 - z, 0, z - s.z1); if (dx * dx + dz * dz < PR * PR) { b = 1; break; } }
    blocked[i * nz + j] = b;
  }
  const si = clamp(Math.floor((sx - x0) / g), 0, nx - 1), sj = clamp(Math.floor((sz - z0) / g), 0, nz - 1);
  const seen = new Uint8Array(nx * nz), q = [si * nz + sj]; seen[q[0]] = 1;
  for (let h = 0; h < q.length; h++) {
    const c = q[h], i = (c / nz) | 0, j = c % nz;
    for (const [a, b] of [[1, 0], [-1, 0], [0, 1], [0, -1]]) { const ni = i + a, nj = j + b; if (ni < 0 || nj < 0 || ni >= nx || nj >= nz) continue; const id = ni * nz + nj; if (seen[id] || blocked[id]) continue; seen[id] = 1; q.push(id); }
  }
  return targets.every(t => {
    for (let i = 0; i < nx; i++) for (let j = 0; j < nz; j++) {
      if (!seen[i * nz + j]) continue; const x = x0 + (i + .5) * g, z = z0 + (j + .5) * g;
      if ((x - t.x) ** 2 + (z - t.z) ** 2 <= (t.r || 1.3) ** 2) return true;
    } return false;
  });
}

// ---------- ortak: duvarlar + kapı ----------
function frame(p) {
  const { W, zN: a, zF: b } = p, t = 0.3, mw = p.bW / 2, ds = p.doors.slice().sort((q, r) => q.x - r.x);
  p.solids.push({ x0: -W / 2 - t, x1: -W / 2, z0: b, z1: a, lvl: 2 }, { x0: W / 2, x1: W / 2 + t, z0: b, z1: a, lvl: 2 });
  let prev = -mw - t;
  ds.forEach((d, i) => {
    const d0 = d.x - DW / 2, d1 = d.x + DW / 2;
    p.solids.push({ x0: prev, x1: d0, z0: b - t, z1: b, lvl: 2 }, { x0: d0, x1: d1, z0: b - t, z1: b, lvl: 2, id: d.real ? 'door' : 'fake' + p.doors.indexOf(d), dyn: true });
    prev = d1;
  });
  p.solids.push({ x0: prev, x1: mw + t, z0: b - t, z1: b, lvl: 2 });
  if (p.n === 0) {      // asansör girişi (yakın duvar)
    const e0 = -1.1, e1 = 1.1;
    p.solids.push({ x0: -W / 2 - t, x1: e0, z0: a, z1: a + t, lvl: 2 }, { x0: e1, x1: W / 2 + t, z0: a, z1: a + t, lvl: 2 }, { x0: e0, x1: e1, z0: a, z1: a + t, lvl: 2, id: 'elev', dyn: true });
    // asansör kabini
    p.solids.push({ x0: -1.3, x1: -1.1, z0: a, z1: a + 2.7, lvl: 2 }, { x0: 1.1, x1: 1.3, z0: a, z1: a + 2.7, lvl: 2 }, { x0: -1.3, x1: 1.3, z0: a + 2.7, z1: a + 2.9, lvl: 2 });
  }
}

// ---------- normal / başlangıç odası ----------
function makeDoors(n, doorX, R) {
  const D = n + 1, ds = SLOTS.map(x => ({ x, real: x === doorX, num: D }));
  if (!ds.some(d => d.real)) ds[1] = { x: doorX, real: true, num: D };
  const pool = [D - 2, D - 1, D + 1, D + 2].filter(v => v >= 1 && v !== D).sort(() => R() - .5);
  ds.forEach(d => { if (!d.real) d.num = pool.pop() || D + 3; });
  return ds;
}
function genNormal(n, salt) {
  const k = kinds[n], e = evs[n] || '', { W, D, doorX } = dims[n], a = zN[n], b = zN[n + 1];
  const R = rngFor(n, 10 + salt);
  const p = { n, kind: k, ev: e, theme: k === 'start' ? 'hall' : THEMES[Math.floor(R() * THEMES.length)], W, D, zN: a, zF: b, doorX, entX: entX(n), bW: Math.max(W, dims[n + 1] ? dims[n + 1].W : W), solids: [], closets: [], drawers: [], props: [], lights: [], inter: [], paintings: [], ok: true };
  p.dark = e === 'eyes' || (k === 'normal' && n > 3 && R() < 0.16 && e !== 'iron');
  p.spawn = { x: p.entX, z: a - 1.3 };
  p.doors = makeDoors(n, doorX, R);
  frame(p);
  const zm = a - D * (0.4 + R() * 0.2), lane = [
    rc(p.entX, (a + zm) / 2, 1.4, (a - zm) / 2), rc((p.entX + doorX) / 2, zm, Math.abs(p.entX - doorX) / 2 + 1.4, 1.4), rc(doorX, (zm + b) / 2, 1.4, (zm - b) / 2)];
  const occ = [], inRoom = r => r.x0 >= -W / 2 - 0.001 && r.x1 <= W / 2 + 0.001 && r.z0 >= b - 0.001 && r.z1 <= a + 0.001;
  p.doors.forEach(d => { if (!d.real) occ.push(rc(d.x, b + 1.0, 1.2, 1.0)); });
  const okSolid = (r, m) => inRoom(r) && !lane.some(l => hit(r, l)) && !occ.some(o => hit(r, o, m == null ? 0.12 : m));
  const okKeep = r => inRoom(r) && !occ.some(o => hit(r, o));
  const wallRect = (wall, w, d, t) => wall === 'L' ? { r: rc(-W / 2 + d / 2, t, d / 2, w / 2), face: '+x', kr: rc(-W / 2 + d + 0.55, t, 0.55, w / 2) }
    : wall === 'R' ? { r: rc(W / 2 - d / 2, t, d / 2, w / 2), face: '-x', kr: rc(W / 2 - d - 0.55, t, 0.55, w / 2) }
    : wall === 'N' ? { r: rc(t, a - d / 2, w / 2, d / 2), face: '-z', kr: rc(t, a - d - 0.55, w / 2, 0.55) }
    : { r: rc(t, b + d / 2, w / 2, d / 2), face: '+z', kr: rc(t, b + d + 0.55, w / 2, 0.55) };
  function onWall(walls, w, d, solid) {
    for (let i = 0; i < 40; i++) {
      const wall = walls[Math.floor(R() * walls.length)], side = wall === 'L' || wall === 'R';
      const t = side ? b + 1.2 + R() * (D - 2.4) : -W / 2 + 1.2 + R() * (W - 2.4), o = wallRect(wall, w, d, t);
      if (okSolid(o.r) && okKeep(o.kr)) { occ.push(o.r, o.kr); if (solid) p.solids.push(Object.assign({ lvl: 0 }, o.r)); return Object.assign(o, { x: (o.r.x0 + o.r.x1) / 2, z: (o.r.z0 + o.r.z1) / 2, wall }); }
    } return null;
  }
  function free(w, d, solid) {
    for (let i = 0; i < 40; i++) {
      const x = -W / 2 + 1 + w / 2 + R() * (W - 2 - w), z = b + 1 + d / 2 + R() * (D - 2 - d), r = rc(x, z, w / 2, d / 2);
      if (okSolid(r, 0.5)) { occ.push(r); if (solid) p.solids.push(Object.assign({ lvl: 0 }, r)); return { x, z, r }; }
    } return null;
  }
  // dolaplar (saklanma)
  const nCl = e === 'rush' || e === 'ambush' ? 3 : e === 'eyes' ? 1 : 1 + (R() < .6 ? 1 : 0);
  for (let i = 0; i < nCl; i++) { const o = onWall(['L', 'R'], 1.2, 0.9, true); if (o) p.closets.push({ id: 'c' + p.closets.length, x: o.x, z: o.z, face: o.face, w: 1.2, d: 0.9 }); }
  if (!p.closets.length && k !== 'start') p.ok = false;
  // çekmece / komodinler
  const nDr = e === 'lock' ? 3 : 1 + Math.floor(R() * 2); let keyPut = false;
  for (let i = 0; i < nDr; i++) {
    const o = onWall(['L', 'R', 'F', 'N'], 1.1, 0.5, true); if (!o) continue;
    let loot = ''; if (e === 'lock' && !keyPut && (i === nDr - 1 || R() < .5)) { loot = 'key'; keyPut = true; } else if (R() < 0.045) loot = 'bandage';
    p.drawers.push({ id: 'd' + p.drawers.length, x: o.x, z: o.z, face: o.face, loot });
  }
  if (e === 'lock' && !keyPut) p.ok = false;
  // dekor
  const th = p.theme, want = th === 'storage' ? ['crate', 'crate', 'crate', 'shelf'] : th === 'bedroom' ? ['bed', 'armchair', 'lamp', 'plant'] : th === 'dining' ? ['dtable', 'lamp', 'plant', 'shelf'] : th === 'study' ? ['shelf', 'shelf', 'table', 'armchair', 'lamp'] : th === 'lounge' ? ['sofa', 'table', 'armchair', 'lamp', 'plant'] : ['plant', 'table', 'lamp', 'armchair'];
  if (k === 'start') want.length = 0;
  for (const kind of want) {
    const sz = { crate: [1, 1], shelf: [2, .45], bed: [2, 1.5], armchair: [.9, .9], lamp: [.4, .4], plant: [.55, .55], dtable: [2.2, 1.1], table: [1.5, .8], sofa: [2, .9] }[kind];
    const wallKind = kind === 'shelf' || kind === 'bed' || kind === 'sofa';
    const o = wallKind ? onWall(['L', 'R', 'F'], sz[0], sz[1], true) : free(sz[0], sz[1], kind !== 'lamp' || true);
    if (!o) continue;
    const pr = { k: kind, x: o.x, z: o.z, w: sz[0], d: sz[1], face: o.face || '+z', rot: o.face ? 0 : (R() < .5 ? 0 : Math.PI / 2), seed: R() };
    p.props.push(pr);
    if (kind === 'lamp' && !(p.dark && R() < .6)) p.lights.push({ x: o.x, y: 1.55, z: o.z, c: 0xffd29a, i: p.dark ? .5 : .75, d: 10 });
  }
  if (k !== 'start') { const rg = free(2.4, 1.8, false); if (rg) p.props.push({ k: 'rug', x: rg.x, z: rg.z, w: 2.4, d: 1.8, rot: 0, seed: R() }); }
  p.windows = [];
  const busy = (side, z, hw) => p.solids.some(q => q.lvl !== 1 && (side < 0 ? (q.x0 <= -W / 2 + .05 && q.x1 > -W / 2 + .05) : (q.x1 >= W / 2 - .05 && q.x0 < W / 2 - .05)) && z > q.z0 - hw && z < q.z1 + hw)
    || p.closets.concat(p.drawers).some(q => (side < 0 ? q.x < -W / 2 + 1.2 : q.x > W / 2 - 1.2) && Math.abs(q.z - z) < hw + .9);
  const taken = (side, z, hw) => p.windows.concat(p.paintings).some(q => q.side === side && Math.abs(q.z - z) < hw + q.w / 2 + .9);
  const nW = k === 'start' ? 1 : 1 + Math.floor(R() * 2), nP = 1 + Math.floor(R() * 2);
  for (let i = 0; i < 40 && (p.windows.length < nW || p.paintings.length < nP); i++) {
    const side = R() < .5 ? -1 : 1, z = b + 1.6 + R() * (D - 3.2), isW = p.windows.length < nW, w = isW ? 1.5 : .9 + R() * .5;
    if (busy(side, z, w / 2) || taken(side, z, w / 2)) continue;
    (isW ? p.windows : p.paintings).push({ side, z, y: isW ? 1.6 : 1.7, w, h: isW ? 1.55 : .7 + R() * .4, seed: R() });
  }
  // ışıklar
  if (!p.dark) { p.lights.push({ x: (p.entX + doorX) / 4, y: H - .6, z: (a + b) / 2, c: 0xffe0b0, i: 1.15, d: 20 }); }
  else if (e !== 'eyes') p.lights.push({ x: 0, y: H - .8, z: (a + b) / 2, c: 0xffb070, i: .35, d: 12 });
  // Eyes
  if (e === 'eyes') { p.eyes = { x: clamp((R() - .5) * (W - 4), -W / 2 + 2, W / 2 - 2), y: 1.9, z: b + D * (0.25 + R() * 0.2) }; p.lights.push({ x: p.eyes.x, y: 1.9, z: p.eyes.z, c: 0x8a6bff, i: .9, d: 11 }); }
  // mahzen
  if (e === 'iron') {
    const sx0 = -W / 2 + 0.5, sx1 = sx0 + 1.8, zt = a - 3.2, L = 6.4, zb = zt - L;
    p.solids.push({ x0: -W / 2 - .3, x1: W / 2 + .3, z0: a, z1: a + .3, lvl: 1 }, { x0: -p.bW / 2 - .3, x1: p.bW / 2 + .3, z0: b - .3, z1: b, lvl: 1 });
    p.cellar = { y: CELLAR_Y, stair: { x0: sx0, x1: sx1, zTop: zt, zBot: zb, len: L } };
    const f0 = o => { occ.push(o); };
    f0(rc((sx0 + sx1) / 2, (zt + zb) / 2, 1.4, L / 2 + .6)); f0(rc((sx0 + sx1) / 2, zt + 1, 1.2, 1.1));
    p.solids.push({ x0: sx0 - .3, x1: sx0, z0: zb, z1: zt, lvl: 2 }, { x0: sx1, x1: sx1 + .3, z0: zb, z1: zt, lvl: 2 },
      { x0: sx0, x1: sx1, z0: zb - .3, z1: zb, lvl: 0 }, { x0: sx0, x1: sx1, z0: zt, z1: zt + .3, lvl: 1 });
    const cs = [];  // mahzen engelleri
    const cz = b + D * 0.42;
    cs.push({ x0: -W / 2, x1: -W / 2 + 6.5, z0: cz - .15, z1: cz + .15, lvl: 1 });                  // soldan bölme
    cs.push({ x0: W / 2 - 5.5, x1: W / 2, z0: cz - 6.2, z1: cz - 5.9, lvl: 1 });                     // sağdan bölme
    for (let i = 0; i < 4; i++) { const x = -W / 2 + 3 + R() * (W - 6), z = b + 2 + R() * (D - 6); cs.push(rc(x, z, .5, .5)); cs[cs.length - 1].lvl = 1; }
    cs.forEach(r => p.solids.push(r));
    const bx = clamp(R() * (W - 5) - (W - 5) / 2, -W / 2 + 2, W / 2 - 2); p.cellar.breaker = { x: bx, z: b + .4, y: CELLAR_Y + 1.4 };
    p.cellar.lights = [{ x: (sx0 + sx1) / 2, y: CELLAR_Y + 2.2, z: zb - 1, c: 0xffa860, i: .6, d: 9 }, { x: 0, y: CELLAR_Y + 2.3, z: cz + 3, c: 0xffa860, i: .5, d: 10 }, { x: bx, y: CELLAR_Y + 2.3, z: b + 3, c: 0xff7a40, i: .6, d: 9 }];
    p.cellar.lights.forEach(l => p.lights.push(Object.assign({ cellar: 1 }, l)));
    p.inter.push({ id: 'breaker', kind: 'breaker', x: bx, y: CELLAR_Y + 1.4, z: b + .5, r: 1.8 });
    p.ok = p.ok && reach(p, 1, (sx0 + sx1) / 2, zb - .8, [{ x: bx, z: b + .5, r: 1.8 }], { x0: -W / 2, x1: W / 2, z0: b, z1: a }) && reach(p, 0, p.entX, a - 1.3, [{ x: (sx0 + sx1) / 2, z: zt + .9, r: 1 }], { x0: -W / 2, x1: W / 2, z0: b, z1: a });
  }
  // etkileşimler
  p.closets.forEach(c => p.inter.push({ id: c.id, kind: 'closet', x: c.x, z: c.z, y: 1.1, r: 1.9 }));
  p.drawers.forEach(d => p.inter.push({ id: d.id, kind: 'drawer', x: d.x, z: d.z, y: .7, r: 1.7, loot: d.loot }));
  p.inter.push({ id: 'door', kind: 'door', x: doorX, z: b, y: 1.2, r: 2.1, iron: e === 'iron', locked: e === 'lock' });
  // erişilebilirlik testi (üst kat)
  const T = [{ x: doorX, z: b + .6, r: 1 }]; p.closets.forEach(c => T.push({ x: c.x, z: c.z, r: 2.2 })); p.drawers.forEach(d => T.push({ x: d.x, z: d.z, r: 1.9 }));
  if (!reach(p, 0, p.entX, a - 1.3, T, { x0: -W / 2, x1: W / 2, z0: b, z1: a })) p.ok = false;
  return p;
}

// ---------- ızgara tabanlı koridorlar (Seek ve kıvrımlı odalar) ----------
function carve(grid, W, D, u0, v0, u1, v1, hw) { const ua = Math.min(u0, u1) - hw, ub = Math.max(u0, u1) + hw, va = Math.min(v0, v1) - hw, vb = Math.max(v0, v1) + hw; for (let r = 0; r < D; r++) for (let c = 0; c < W; c++) { const cu = c + .5, cv = r + .5; if (cu >= ua && cu <= ub && cv >= va && cv <= vb) grid[r * W + c] = 1; } }
function gridWalls(p) {
  const W = p.gridW, D = p.gridD, a = p.zN, grid = p.grid, cell = (c, r) => (c < 0 || r < 0 || c >= W || r >= D) ? 0 : grid[r * W + c];
  const wx = u => -W / 2 + u, wz = v => a - v, runs = [];
  for (let r = 1; r < D; r++) { let st = -1, kind = 0;
    for (let c = 0; c <= W; c++) { const up = c < W ? cell(c, r - 1) : 0, dn = c < W ? cell(c, r) : 0, e = (c < W && up !== dn) ? (up ? 1 : 2) : 0;
      if (e && e === kind) continue; if (st >= 0 && kind) runs.push({ h: 1, r, c0: st, c1: c, side: kind }); if (e) { st = c; kind = e; } else { st = -1; kind = 0; } } }
  for (let c = 0; c <= W; c++) { let st = -1, kind = 0;
    for (let r = 0; r <= D; r++) { const lf = r < D ? cell(c - 1, r) : 0, rt = r < D ? cell(c, r) : 0, e = (r < D && lf !== rt) ? (lf ? 1 : 2) : 0;
      if (e && e === kind) continue; if (st >= 0 && kind) runs.push({ h: 0, c, r0: st, r1: r, side: kind }); if (e) { st = r; kind = e; } else { st = -1; kind = 0; } } }
  // nz / nx: koridor (açık) tarafın yönü
  p.walls = runs.map(q => q.h ? { x0: wx(q.c0), x1: wx(q.c1), z0: wz(q.r), z1: wz(q.r), nz: q.side === 1 ? 1 : -1 } : { x0: wx(q.c), x1: wx(q.c), z0: wz(q.r1), z1: wz(q.r0), nx: q.side === 1 ? -1 : 1 });
  p.walls.forEach(w => {
    if (w.nz != null) { const z = w.z0; p.solids.push(w.nz > 0 ? { x0: w.x0, x1: w.x1, z0: z - .3, z1: z, lvl: 2 } : { x0: w.x0, x1: w.x1, z0: z, z1: z + .3, lvl: 2 }); }
    else { const x = w.x0; p.solids.push(w.nx < 0 ? { x0: x, x1: x + .3, z0: w.z0, z1: w.z1, lvl: 2 } : { x0: x - .3, x1: x, z0: w.z0, z1: w.z1, lvl: 2 }); }
  });
}
function mkPath(p, pts, ue) {
  const W = p.W, a = p.zN, b = p.zF, wx = u => -W / 2 + u, wz = v => a - v;
  p.path = [{ x: wx(pts[0][0]), z: a + 14 }].concat(pts.map(q => ({ x: wx(q[0]), z: wz(q[1]) })), [{ x: wx(ue), z: b - 1.5 }]);
  let acc = 0; p.path.forEach((q, i) => { if (i) acc += Math.hypot(q.x - p.path[i - 1].x, q.z - p.path[i - 1].z); q.s = acc; }); p.pathLen = acc;
}
function genSeek(n, salt) {
  const { W, D, doorX } = dims[n], a = zN[n], b = zN[n + 1], R = rngFor(n, 20 + salt);
  const p = { n, kind: 'seek', ev: 'seek', theme: 'hall', W, D, zN: a, zF: b, doorX, entX: entX(n), bW: Math.max(W, dims[n + 1].W), solids: [], closets: [], drawers: [], props: [], lights: [], inter: [], paintings: [], windows: [], dark: true, ok: true };
  p.spawn = { x: p.entX, z: a - 1.3 }; p.doors = [{ x: doorX, real: true, num: n + 1 }];
  frame(p);
  const us = p.entX + W / 2, ue = doorX + W / 2, f = [7, 8, 7, 7], pts = [[us, 0]], stubs = [];
  let u = us, v = 0;
  for (let k = 0; k < 4; k++) {
    v += f[k]; pts.push([u, v]);
    let nu; if (k === 3) nu = ue; else { for (let t = 0; t < 40; t++) { nu = 4 + Math.floor(R() * (W - 8)); if (Math.abs(nu - u) >= 8) break; } }
    if (Math.abs(nu - u) < 6) { p.ok = false; nu = clamp(u + (u > W / 2 ? -9 : 9), 4, W - 4); }
    pts.push([nu, v]);
    const dir = Math.sign(nu - u) || 1;
    if (k < 3) { const end = nu + dir * 6; if (end > 3 && end < W - 3) stubs.push({ u: nu, v, dir, end }); }
    u = nu;
  }
  pts.push([ue, D]);
  if (!stubs.length) p.ok = false;
  const grid = new Uint8Array(W * D);
  for (let i = 0; i + 1 < pts.length; i++) carve(grid, W, D, pts[i][0], pts[i][1], pts[i + 1][0], pts[i + 1][1], 2);
  const kills = []; stubs.forEach(s => { carve(grid, W, D, s.u, s.v, s.end, s.v, 2); const ka = s.dir > 0 ? s.u + 4.6 : s.end - 2, kb = s.dir > 0 ? s.end + 2 : s.u - 4.6; kills.push({ x0: -W / 2 + ka, x1: -W / 2 + kb, z0: a - (s.v + 2), z1: a - (s.v - 2) }); });
  p.grid = grid; p.gridW = W; p.gridD = D; p.kills = kills; gridWalls(p); mkPath(p, pts, ue);
  for (let s = 6; s < p.pathLen - 14; s += 7) { const q = pathAt(p, s + 14); p.lights.push({ x: q.x, y: H - .5, z: q.z, c: 0xffd9a0, i: .7, d: 11, fl: 1 }); }
  stubs.forEach(s => p.lights.push({ x: -W / 2 + s.u + s.dir * 3, y: H - .6, z: a - s.v, c: 0xff2a1a, i: .5, d: 7 }));
  p.stubs = stubs.map(s => ({ x: -W / 2 + s.u + s.dir * 4, z: a - s.v, dir: s.dir }));
  p.inter.push({ id: 'door', kind: 'door', x: doorX, z: b, y: 1.2, r: 2.1 });
  return p;
}
function genWinding(n, salt) {
  const { W, D, doorX } = dims[n], a = zN[n], b = zN[n + 1], R = rngFor(n, 40 + salt), e = evs[n] || '';
  const p = { n, kind: 'normal', ev: e, theme: 'hall', W, D, zN: a, zF: b, doorX, entX: entX(n), bW: Math.max(W, dims[n + 1] ? dims[n + 1].W : W), solids: [], closets: [], drawers: [], props: [], lights: [], inter: [], paintings: [], windows: [], ok: true, winding: true };
  p.dark = e === 'eyes' || R() < .2; p.spawn = { x: p.entX, z: a - 1.3 }; p.doors = makeDoors(n, doorX, R);
  frame(p);
  const us = p.entX + W / 2, pts = [[us, 0]]; let u = us, v = 0;
  for (let k = 0; k < 3; k++) { v += 7; pts.push([u, v]); let nu = u; for (let t = 0; t < 40; t++) { nu = 4 + Math.floor(R() * (W - 8)); if (Math.abs(nu - u) >= 7) break; } if (Math.abs(nu - u) < 7) p.ok = false; pts.push([nu, v]); u = nu; }
  pts.push([u, D - 7], [W / 2, D - 7], [W / 2, D]);
  const grid = new Uint8Array(W * D);
  for (let i = 0; i + 1 < pts.length; i++) carve(grid, W, D, pts[i][0], pts[i][1], pts[i + 1][0], pts[i + 1][1], 2);
  for (let r = D - 6; r < D; r++) for (let c = 7; c < 19; c++) grid[r * W + c] = 1;
  p.grid = grid; p.gridW = W; p.gridD = D; gridWalls(p); mkPath(p, pts, W / 2);
  const carvedAt = (x, z) => { const c = Math.floor(x + W / 2), r = Math.floor(a - z); return c >= 0 && r >= 0 && c < W && r < D && grid[r * W + c]; };
  const rectCarved = r => [[r.x0 + .05, r.z0 + .05], [r.x1 - .05, r.z0 + .05], [r.x0 + .05, r.z1 - .05], [r.x1 - .05, r.z1 - .05], [(r.x0 + r.x1) / 2, (r.z0 + r.z1) / 2]].every(q => carvedAt(q[0], q[1]));
  const occ = [rc(p.entX, a - 1, 1.4, 1.4)]; p.doors.forEach(d => occ.push(rc(d.x, b + 1, 1.4, 1.3)));
  function onRun(w, d) {
    for (let i = 0; i < 120; i++) {
      const q = p.walls[Math.floor(R() * p.walls.length)], horiz = q.z0 === q.z1; let rect, keep, face;
      if (horiz) { const L = Math.abs(q.x1 - q.x0); if (L < w + .6) continue; const t = Math.min(q.x0, q.x1) + w / 2 + .3 + R() * (L - w - .6), z = q.z0;
        if (q.nz > 0) { face = '+z'; rect = { x0: t - w / 2, x1: t + w / 2, z0: z, z1: z + d }; keep = { x0: rect.x0, x1: rect.x1, z0: rect.z1, z1: rect.z1 + .9 }; }
        else { face = '-z'; rect = { x0: t - w / 2, x1: t + w / 2, z0: z - d, z1: z }; keep = { x0: rect.x0, x1: rect.x1, z0: rect.z0 - .9, z1: rect.z0 }; } }
      else { const L = Math.abs(q.z1 - q.z0); if (L < w + .6) continue; const t = Math.min(q.z0, q.z1) + w / 2 + .3 + R() * (L - w - .6), x = q.x0;
        if (q.nx > 0) { face = '+x'; rect = { x0: x, x1: x + d, z0: t - w / 2, z1: t + w / 2 }; keep = { x0: rect.x1, x1: rect.x1 + .9, z0: rect.z0, z1: rect.z1 }; }
        else { face = '-x'; rect = { x0: x - d, x1: x, z0: t - w / 2, z1: t + w / 2 }; keep = { x0: rect.x0 - .9, x1: rect.x0, z0: rect.z0, z1: rect.z1 }; } }
      if (rectCarved(rect) && rectCarved(keep) && !occ.some(o => hit(rect, o, .12) || hit(keep, o, 0))) { occ.push(rect, keep); p.solids.push(Object.assign({ lvl: 0 }, rect)); return { x: (rect.x0 + rect.x1) / 2, z: (rect.z0 + rect.z1) / 2, face }; }
    } return null;
  }
  const nCl = e === 'rush' || e === 'ambush' ? 3 : 2;
  for (let i = 0; i < nCl; i++) { const o = onRun(1.2, .9); if (o) p.closets.push({ id: 'c' + p.closets.length, x: o.x, z: o.z, face: o.face, w: 1.2, d: .9 }); }
  if (!p.closets.length) p.ok = false;
  const nDr = e === 'lock' ? 3 : 1 + Math.floor(R() * 2); let keyPut = false;
  for (let i = 0; i < nDr; i++) { const o = onRun(1.1, .5); if (!o) continue; let loot = ''; if (e === 'lock' && !keyPut && (i === nDr - 1 || R() < .5)) { loot = 'key'; keyPut = true; } else if (R() < .045) loot = 'bandage'; p.drawers.push({ id: 'd' + p.drawers.length, x: o.x, z: o.z, face: o.face, loot }); }
  if (e === 'lock' && !keyPut) p.ok = false;
  [[-5.3, b + .8], [5.3, b + .8]].forEach(q => { p.props.push({ k: 'plant', x: q[0], z: q[1], w: .6, d: .6, face: '+z', rot: 0, seed: R() }); p.solids.push(Object.assign({ lvl: 0 }, rc(q[0], q[1], .3, .3))); });
  for (let s = 5; s < p.pathLen - 12; s += 8) { const q = pathAt(p, s + 14); p.lights.push({ x: q.x, y: H - .6, z: q.z, c: 0xffe0b0, i: p.dark ? .5 : .95, d: 13 }); }
  p.lights.push({ x: 0, y: H - .6, z: b + 3, c: 0xffe0b0, i: p.dark ? .5 : 1, d: 14 });
  if (e === 'eyes') { const q = pathAt(p, p.pathLen * .55); p.eyes = { x: q.x, y: 1.9, z: q.z }; p.lights.push({ x: q.x, y: 1.9, z: q.z, c: 0x8a6bff, i: .9, d: 11 }); }
  p.closets.forEach(c => p.inter.push({ id: c.id, kind: 'closet', x: c.x, z: c.z, y: 1.1, r: 1.9 }));
  p.drawers.forEach(d => p.inter.push({ id: d.id, kind: 'drawer', x: d.x, z: d.z, y: .7, r: 1.7, loot: d.loot }));
  p.inter.push({ id: 'door', kind: 'door', x: doorX, z: b, y: 1.2, r: 2.1, locked: e === 'lock' });
  const T = [{ x: doorX, z: b + .6, r: 1 }]; p.closets.forEach(c => T.push({ x: c.x, z: c.z, r: 2.2 })); p.drawers.forEach(d => T.push({ x: d.x, z: d.z, r: 1.9 }));
  if (!reach(p, 0, p.entX, a - 1.3, T, { x0: -W / 2, x1: W / 2, z0: b, z1: a })) p.ok = false;
  return p;
}
function pathAt(p, s) { const P = p.path; s = clamp(s, 0, p.pathLen); for (let i = 1; i < P.length; i++) if (s <= P[i].s) { const t = (s - P[i - 1].s) / Math.max(1e-6, P[i].s - P[i - 1].s); return { x: P[i - 1].x + (P[i].x - P[i - 1].x) * t, z: P[i - 1].z + (P[i].z - P[i - 1].z) * t, i }; } const q = P[P.length - 1]; return { x: q.x, z: q.z, i: P.length - 1 }; }
function project(p, x, z) {
  const P = p.path; let best = { s: 0, d: 1e9 };
  for (let i = 1; i < P.length; i++) {
    const ax = P[i - 1].x, az = P[i - 1].z, bx = P[i].x, bz = P[i].z, dx = bx - ax, dz = bz - az, L2 = dx * dx + dz * dz || 1;
    const t = clamp(((x - ax) * dx + (z - az) * dz) / L2, 0, 1), px = ax + dx * t, pz = az + dz * t, d = Math.hypot(x - px, z - pz);
    if (d < best.d) best = { s: P[i - 1].s + Math.sqrt(L2) * t, d };
  }
  return best;
}

// ---------- Kütüphane (oda 50): büyük, raflı labirent + Figure ağı ----------
function genLibrary(n, salt) {
  const { W, D } = dims[n], a = zN[n], b = zN[n + 1], R = rngFor(n, 30 + salt);
  const p = { n, kind: 'library', ev: 'library', theme: 'library', W, D, zN: a, zF: b, doorX: 0, entX: entX(n), bW: W, solids: [], closets: [], drawers: [], props: [], lights: [], inter: [], paintings: [], windows: [], dark: false, ok: true };
  p.spawn = { x: p.entX, z: a - 1.3 }; p.doors = [{ x: 0, real: true, num: 51 }];
  frame(p);
  const shelves = [rc(-W / 2 + .25, (a + b) / 2, .25, D / 2 - 5), rc(W / 2 - .25, (a + b) / 2, .25, D / 2 - 5)], rows = [], len = 22;
  for (let i = 0; i < 9; i++) { const z = a - 9 - i * 6; if (z < b + 8) break; const left = i % 2 === 0, x0 = left ? -W / 2 + .5 : W / 2 - .5 - len; const r = { x0, x1: x0 + len, z0: z - .25, z1: z + .25 }; shelves.push(r); rows.push(r); }
  shelves.forEach(s => { p.solids.push(Object.assign({ lvl: 0 }, s)); p.props.push({ k: 'bigshelf', x: (s.x0 + s.x1) / 2, z: (s.z0 + s.z1) / 2, w: s.x1 - s.x0, d: s.z1 - s.z0 }); });
  const digs = [0, 1, 2, 3, 4, 5, 6, 7, 8, 9].sort(() => R() - .5).slice(0, 8), pool = [0, 1, 2, 3, 4, 5, 6, 7].sort(() => R() - .5), bookSyms = pool.slice(0, 5);
  p.lib = { symbols: SYM, digits: digs, bookSyms, code: bookSyms.map(s => digs[s]).join('') };
  const ri = rows.map((_, i) => i).sort(() => R() - .5).slice(0, 5); p.books = [];
  ri.forEach((i, o) => { const r = rows[i], front = R() < .5 ? 1 : -1, x = r.x0 + 3 + R() * (len - 6), zc = (r.z0 + r.z1) / 2, z = zc + front * .29; p.books.push({ id: 'b' + o, order: o, sym: bookSyms[o], x, z, face: front > 0 ? '+z' : '-z', y: 1.3 + R() * .5 }); p.inter.push({ id: 'b' + o, kind: 'book', x, z: zc + front * 1.3, y: 1.4, r: 1.9, order: o }); });
  p.poster = { x: W / 2, z: a - 3, wall: 'R' };
  p.inter.push({ id: 'poster', kind: 'poster', x: W / 2 - 1.2, z: a - 3, y: 1.6, r: 2.4 });
  p.inter.push({ id: 'door', kind: 'door', x: 0, z: b, y: 1.2, r: 2.4, keypad: true });
  for (let z = a - 6; z > b + 4; z -= 10) [-9, 0, 9].forEach(x => p.lights.push({ x, y: H - .7, z, c: 0xffd9a0, i: .9, d: 14 }));
  // Figure gezinti ağı
  const free = (x, z) => { for (const s of p.solids) { if (s.lvl === 1 || s.dyn) continue; const dx = Math.max(s.x0 - x, 0, x - s.x1), dz = Math.max(s.z0 - z, 0, z - s.z1); if (dx * dx + dz * dz < 1.0) return false; } return true; };
  const pts = [], idx = {};
  for (let x = -W / 2 + 2; x <= W / 2 - 2; x += 3) for (let z = a - 2; z >= b + 2; z -= 3) if (free(x, z)) { idx[x + ',' + z] = pts.length; pts.push({ x, z }); }
  const adj = pts.map(() => []);
  pts.forEach((q, i) => [[3, 0], [0, -3]].forEach(([dx, dz]) => { const j = idx[(q.x + dx) + ',' + (q.z + dz)]; if (j != null && free(q.x + dx / 2, q.z + dz / 2)) { adj[i].push(j); adj[j].push(i); } }));
  p.nav = { pts, adj }; let bi = 0, bd = 1e9; pts.forEach((q, i) => { const d = Math.abs(q.z - (b + 12)) + Math.abs(q.x) * .2; if (d < bd) { bd = d; bi = i; } }); p.figure = { x: pts[bi].x, z: pts[bi].z };
  const T = p.inter.filter(i => i.kind !== 'door').map(i => ({ x: i.x, z: i.z, r: i.r })); T.push({ x: 0, z: b + .8, r: 1.2 });
  p.ok = pts.length > 50 && reach(p, 0, p.entX, a - 1.3, T, { x0: -W / 2, x1: W / 2, z0: b, z1: a });
  return p;
}

function room(n) {
  if (cache[n]) return cache[n];
  const k = kinds[n]; let p = null;
  for (let s = 0; s < 150; s++) { p = k === 'seek' ? genSeek(n, s) : k === 'library' ? genLibrary(n, s) : wind[n] && s < 100 ? genWinding(n, s) : genNormal(n, s); if (p.ok) break; }
  p.final = p.ok; return (cache[n] = p);
}

// ---------- otel lobisi (menü modu; oda 0'ın yerine) ----------
function hotel() {
  const W = 14, D = 18, a = 0, b = -D, p = { n: 0, kind: 'hotel', ev: '', theme: 'hotel', W, D, zN: a, zF: b, doorX: 0, entX: 0, bW: W, solids: [], closets: [], drawers: [], props: [], lights: [], inter: [], paintings: [], windows: [], dark: false, ok: true };
  p.spawn = { x: 0, z: b + 3.2 }; p.doors = [{ x: 0, real: true, num: 0, hotel: true }];
  frame(p);
  // dış mekân: teras, çim, göl, iskele
  p.out = { x0: -16, x1: 16, zT: b, zLake: -44, zEnd: -61, pier: 1.3 };
  p.windows.push({ side: 1, z: -8, y: 1.6, w: 1.5, h: 1.55, seed: .1 }, { side: -1, z: -9.5, y: 1.6, w: 1.5, h: 1.55, seed: .3 }, { side: 1, z: -14.5, y: 1.6, w: 1.5, h: 1.55, seed: .5 }, { side: -1, z: -15.5, y: 1.6, w: 1.5, h: 1.55, seed: .7 });
  p.solids.push({ x0: -17, x1: -16, z0: -62, z1: b - .3, lvl: 2 }, { x0: 16, x1: 17, z0: -62, z1: b - .3, lvl: 2 }, { x0: -17, x1: 17, z0: -62, z1: -61, lvl: 2 }, { x0: -16, x1: -1.3, z0: -61, z1: -44, lvl: 2 }, { x0: 1.3, x1: 16, z0: -61, z1: -44, lvl: 2 });
  [[-9, -27], [9, -30], [-12, -36], [11, -22], [-6, -40], [13, -40]].forEach(q => { p.props.push({ k: 'tree', x: q[0], z: q[1], w: 1, d: 1, face: '+z', rot: 0, seed: (q[0] * 7 + q[1]) % 1 }); p.solids.push(Object.assign({ lvl: 2 }, rc(q[0], q[1], .35, .35))); });
  [[-4, -22], [4, -22], [-4, -34], [4, -34]].forEach(q => p.lights.push({ x: q[0], y: 3.4, z: q[1], c: 0xffd8a0, i: .8, d: 12, out: 1 }));
  p.props.push({ k: 'bench', x: -6, z: -30, w: 1.8, d: .6, face: '+z', rot: 0, seed: .3 }); p.solids.push(Object.assign({ lvl: 2 }, rc(-6, -30, .9, .3)));
  const S = (r, face) => { p.solids.push(Object.assign({ lvl: 0 }, r)); };
  const add = (k, x, z, w, d, rot, solid) => { p.props.push({ k, x, z, w, d, rot: rot || 0, face: '+z', seed: .5 }); if (solid) S(rc(x, z, rot ? d / 2 : w / 2, rot ? w / 2 : d / 2)); };
  add('desk', -4.2, -6.2, 3.6, 1.1, 0, true);
  add('sofa', 4.6, -6, 2.2, .95, Math.PI / 2, true); add('sofa', 4.6, -9.4, 2.2, .95, Math.PI / 2, true); add('table', 3.3, -7.7, .9, .9, 0, true);
  [[-6.2, -1.2], [6.2, -1.2], [-6.2, -16.8], [6.2, -16.8]].forEach(q => add('plant', q[0], q[1], .6, .6, 0, true));
  add('rug', 0, -9, 5, 7, 0, false);
  add('armchair', -5.3, -11.5, .95, .95, 0, true);
  p.lights.push({ x: 0, y: H - .6, z: -4, c: 0xffe3b5, i: 1.3, d: 20 }, { x: 0, y: H - .6, z: -12.5, c: 0xffe3b5, i: 1.2, d: 20 }, { x: -4.2, y: 1.7, z: -6.2, c: 0xffcf90, i: .6, d: 9 });
  p.paintings.push({ side: -1, z: -4.5, y: 1.8, w: 1.4, h: 1, seed: .2 }, { side: 1, z: -3.5, y: 1.8, w: 1.2, h: .9, seed: .7 }, { side: -1, z: -13, y: 1.8, w: 1.2, h: .9, seed: .4 });
  p.inter.push({ id: 'elev', kind: 'elev', x: 0, z: -1.1, y: 1.2, r: 3.2 }, { id: 'door', kind: 'door', x: 0, z: b, y: 1.2, r: 2.1, hotel: true });
  return p;
}

const api = { H, DW, DH, PR, LAST, SEEKS, CELLAR_Y, SYM, mulberry32, setSeed, zNear, zFar, kindOf, evOf, dimOf, entX, room, hotel, SLOTS, pathAt, project, reach };
if (typeof module !== 'undefined' && module.exports) module.exports = api; else root.Plan = api;
})(typeof window !== 'undefined' ? window : globalThis);

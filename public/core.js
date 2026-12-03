// DOORS 3D — Çekirdek: ayarlar, girdi, renderer, oyuncu hareketi/çarpışma, oda yöneticisi, ışık havuzu.
'use strict';
const G = window.G = {
  scene: null, cam: null, rend: null, rooms: new Map(), cur: 0, hotel: true, elev: null,
  keys: {}, locked: false, yaw: Math.PI, pitch: 0, shake: 0, dmgFlash: 0,
  pl: { x: 0, y: 0, z: -12, vx: 0, vz: 0, lvl: 0, hp: 100, dead: false, spec: false, noise: 0, bob: 0, dist: 0 },
  hidden: null, freeRun: false, tick: null, onKey: null, evlog: new Map(), solids: [],
};
const $ = id => document.getElementById(id);
G.$ = $;
const clamp = (v, a, b) => Math.max(a, Math.min(b, v));
G.clamp = clamp;

// ---------- ayarlar ----------
const DEF = { master: .9, sfx: 1, music: .6, sens: 1, expo: 1.1, fov: 75, gfx: 1, binds: { fwd: 'KeyW', back: 'KeyS', left: 'KeyA', right: 'KeyD', sneak: 'KeyC', use: 'KeyE', item1: 'Digit1' } };
G.BIND_NAMES = { fwd: 'İleri', back: 'Geri', left: 'Sol', right: 'Sağ', sneak: 'Çömel (sessiz)', use: 'Etkileşim', item1: 'Eşya 1 (anahtar)' };
function loadS() { try { const o = JSON.parse(localStorage.getItem('doors3d.settings') || '{}'); return Object.assign({}, DEF, o, { binds: Object.assign({}, DEF.binds, o.binds || {}) }); } catch (e) { return JSON.parse(JSON.stringify(DEF)); } }
G.S = loadS();
G.saveS = () => { try { localStorage.setItem('doors3d.settings', JSON.stringify(G.S)); } catch (e) {} };
G.keyName = c => c.replace('Key', '').replace('Digit', '').replace('Arrow', '↔').replace('ShiftLeft', 'Sol Shift').replace('ShiftRight', 'Sağ Shift').replace('Space', 'Boşluk');
G.applySettings = () => {
  const S = G.S; if (window.Snd) Snd.setVol({ master: S.master, sfx: S.sfx, music: S.music });
  if (!G.rend) return;
  G.rend.toneMappingExposure = S.expo; G.cam.fov = S.fov; G.cam.updateProjectionMatrix();
  G.rend.setPixelRatio([.6, .85, Math.min(window.devicePixelRatio || 1, 1.75)][S.gfx | 0]); G.resize();
  G.torch.visible = S.gfx > 0;
};

// ---------- girdi ----------
const ALT = { fwd: 'ArrowUp', back: 'ArrowDown', left: 'ArrowLeft', right: 'ArrowRight', sneak: 'ControlLeft' };
G.down = a => !!(G.keys[G.S.binds[a]] || (ALT[a] && G.keys[ALT[a]]));
addEventListener('keydown', e => {
  if (e.target && e.target.tagName === 'INPUT') return;
  if (G.rebind) { e.preventDefault(); G.rebind(e.code); return; }
  if (!e.repeat) { G.keys[e.code] = true; if (G.onKey) G.onKey(e.code, e); }
  if (['Space', 'ArrowUp', 'ArrowDown', 'ArrowLeft', 'ArrowRight', 'Tab'].includes(e.code)) e.preventDefault();
});
addEventListener('keyup', e => { G.keys[e.code] = false; });
addEventListener('blur', () => { G.keys = {}; });
addEventListener('mousemove', e => {
  if (!G.locked) return;
  const k = .0022 * G.S.sens; G.yaw -= e.movementX * k; G.pitch = clamp(G.pitch - e.movementY * k, -1.45, 1.45);
  if (G.hidden) { const b = G.hidden.yaw; G.yaw = b + clamp(G.yaw - b, -.75, .75); G.pitch = clamp(G.pitch, -.35, .35); }
});
document.addEventListener('pointerlockchange', () => {
  G.locked = document.pointerLockElement === G.rend.domElement;
  if (G.onLockChange) G.onLockChange(G.locked);
});
G.lock = () => { try { const p = G.rend.domElement.requestPointerLock(); if (p && p.catch) p.catch(() => {}); } catch (e) {} };
G.unlock = () => { try { document.exitPointerLock(); } catch (e) {} };

// ---------- renderer ----------
G.initGL = () => {
  if (G.rend) return;
  const r = G.rend = new THREE.WebGLRenderer({ canvas: $('gl'), antialias: true, powerPreference: 'high-performance' });
  r.outputEncoding = THREE.sRGBEncoding; r.toneMapping = THREE.ACESFilmicToneMapping;
  G.scene = new THREE.Scene(); G.scene.background = new THREE.Color(0x050403); G.scene.fog = new THREE.FogExp2(0x0a0705, .045);
  G.cam = new THREE.PerspectiveCamera(75, 1, .1, 200); G.cam.rotation.order = 'YXZ'; G.scene.add(G.cam);
  G.amb = new THREE.AmbientLight(0x3a2c20, .8); G.scene.add(G.amb);
  G.pool = []; for (let i = 0; i < 6; i++) { const l = new THREE.PointLight(0xffd9a0, 0, 12, 1.6); G.scene.add(l); G.pool.push({ l, src: null }); }
  G.torch = new THREE.PointLight(0xffe2b8, .3, 8, 1.8); G.cam.add(G.torch); G.torch.position.set(0, -.1, .2);
  Gfx.init(r); G.initRain(); G.resize(); G.applySettings();
  addEventListener('resize', G.resize);
};
G.resize = () => { if (!G.rend) return; G.rend.setSize(innerWidth, innerHeight, false); G.cam.aspect = innerWidth / innerHeight; G.cam.updateProjectionMatrix(); };

// ---------- oda yöneticisi ----------
G.applyEvLog = R => { (G.evlog.get(R.n) || []).forEach(ev => G.applyEv(R, ev, true)); };
G.ensure = n => {
  if (n < 0 || n > Plan.LAST || G.rooms.has(n)) return;
  const R = World.build(n, n === 0 && G.hotel ? 'hotel' : 'game'); R.st = { open: false, power: false, key: false, drawers: {}, books: {} };
  G.scene.add(R.group); G.rooms.set(n, R); G.applyEvLog(R); G.solidsDirty = true;
};
G.drop = n => { const R = G.rooms.get(n); if (!R) return; G.scene.remove(R.group); World.dispose(R); G.rooms.delete(n); G.solidsDirty = true; };
G.clearRooms = () => { [...G.rooms.keys()].forEach(G.drop); };
G.sync = () => {
  if (G.hotel) { G.ensure(0); return; }
  for (let k = G.cur - 1; k <= G.cur + 2; k++) G.ensure(k);
  [...G.rooms.keys()].forEach(k => { if (k < G.cur - 1 || k > G.cur + 2) G.drop(k); });
};
G.room = () => G.rooms.get(G.cur);
G.locateCur = () => {
  if (G.hotel) { G.cur = 0; return; }
  const z = G.pl.z; let c = G.cur;
  while (c < Plan.LAST && z < Plan.zFar(c) - .15) c++;
  while (c > 0 && z > Plan.zNear(c) + .15) c--;
  if (c !== G.cur) { const up = c > G.cur; G.cur = c; G.sync(); if (G.onRoomChange) G.onRoomChange(c, up); }
};
G.updateRooms = dt => {
  for (const R of G.rooms.values()) {
    for (const d of R.doors) { const t = d.open ? 1.65 : 0; d.ang += (t - d.ang) * Math.min(1, dt * (d.real ? 3.2 : 7)); d.hinge.rotation.y = d.ang; if (d.back) d.back.visible = d.open && G.cur <= R.n; }
    if (R.water) { const m = Gfx.M.water.map; m.offset.x += dt * .004; m.offset.y += dt * .002; }
    for (const id in R.props) { const o = R.props[id]; if (o.userData && o.userData.drawer) { const tz = R.st.drawers[id] ? .3 : 0, dr = o.userData.drawer; dr.position.z += (tz - dr.position.z) * Math.min(1, dt * 6); } }
    if (R.breaker) { const t = R.st.power ? -.9 : .9; R.breaker.lever.rotation.z += (t - R.breaker.lever.rotation.z) * Math.min(1, dt * 8); R.breaker.lamp.material.color.setHex(R.st.power ? 0x33ff66 : 0xff2a1a); }
    if (R.ironLamp) R.ironLamp.material.color.setHex(R.st.power ? 0x33ff66 : 0xff2a1a);
    if (R.eyes) R.eyes.update(G.time || 0);
  }
};

// ---------- yağmur + şimşek ----------
G.initRain = () => {
  const N = 1400, pos = new Float32Array(N * 6), vel = new Float32Array(N);
  for (let i = 0; i < N; i++) { vel[i] = 14 + Math.random() * 6; const x = (Math.random() - .5) * 36, y = Math.random() * 16, z = (Math.random() - .5) * 36; pos.set([x, y, z, x - .02, y + .55, z + .02], i * 6); }
  const g = new THREE.BufferGeometry(); g.setAttribute('position', new THREE.BufferAttribute(pos, 3));
  G.rain = { m: new THREE.LineSegments(g, new THREE.LineBasicMaterial({ color: 0x9fb4cc, transparent: true, opacity: .45, fog: false })), pos, vel, N, on: false };
  G.rain.m.frustumCulled = false; G.rain.m.visible = false; G.scene.add(G.rain.m);
  G.moon = new THREE.DirectionalLight(0x7f9bd0, 0); G.moon.position.set(-20, 40, -30); G.scene.add(G.moon);
  G.flash = { t: 0, next: 8 + Math.random() * 14 };
};
G.updateRain = (dt, outdoors) => {
  const r = G.rain; if (!r) return; r.on = outdoors; r.m.visible = outdoors;
  const cx = G.pl.x, cz = G.pl.z, p = r.pos;
  if (outdoors) for (let i = 0; i < r.N; i++) {
    const k = i * 6; let y = p[k + 1] - r.vel[i] * dt; const dx = -.9 * dt;
    if (y < 0) { y += 16; p[k] = cx + (Math.random() - .5) * 36; p[k + 2] = cz + (Math.random() - .5) * 36; } else p[k] += dx;
    p[k + 1] = y; p[k + 3] = p[k] - .03; p[k + 4] = y + .55; p[k + 5] = p[k + 2] + .02;
  }
  if (outdoors) r.m.geometry.attributes.position.needsUpdate = true;
  // şimşek
  const f = G.flash; f.t = Math.max(0, f.t - dt); f.next -= dt;
  if (f.next <= 0) { f.next = 9 + Math.random() * 18; f.t = .35; if (window.Snd) setTimeout(() => Snd.S.thunder(), 500 + Math.random() * 1400); }
  const k = f.t > 0 ? (Math.random() < .6 ? 1 : .2) * Math.min(1, f.t * 4) : 0;
  Gfx.M.night.color.setScalar(1 + k * 3.2); G.moon.intensity = outdoors ? .35 + k * 1.6 : 0;
};

// ---------- çarpışma / hareket ----------
G.collect = () => {
  if (!G.solidsDirty && G.solids) return; G.solids = [];
  for (const R of G.rooms.values()) for (const s of R.solids) G.solids.push(s);
  if (G.elevSolids) for (const s of G.elevSolids) G.solids.push(s);
  G.solidsDirty = false;
};
function collide(p, r) {
  const L = p.lvl;
  for (let it = 0; it < 3; it++) for (const s of G.solids) {
    if (s.off || (s.lvl !== 2 && s.lvl !== L)) continue;
    if (p.x + r < s.x0 || p.x - r > s.x1 || p.z + r < s.z0 || p.z - r > s.z1) continue;
    const cx = clamp(p.x, s.x0, s.x1), cz = clamp(p.z, s.z0, s.z1), dx = p.x - cx, dz = p.z - cz, d2 = dx * dx + dz * dz;
    if (d2 >= r * r) continue;
    if (d2 > 1e-8) { const d = Math.sqrt(d2), k = (r - d) / d; p.x += dx * k; p.z += dz * k; }
    else { const l = p.x - s.x0, rr = s.x1 - p.x, t = p.z - s.z0, b = s.z1 - p.z, m = Math.min(l, rr, t, b); if (m === l) p.x = s.x0 - r; else if (m === rr) p.x = s.x1 + r; else if (m === t) p.z = s.z0 - r; else p.z = s.z1 + r; }
  }
}
G.movePlayer = dt => {
  const p = G.pl; G.collect();
  let fx = 0, fz = 0; if (G.down('fwd')) fz -= 1; if (G.down('back')) fz += 1; if (G.down('left')) fx -= 1; if (G.down('right')) fx += 1;
  const moving = fx || fz, sneak = G.down('sneak') && moving;
  const sp = sneak ? 1.9 : 4.4, l = Math.hypot(fx, fz) || 1; fx /= l; fz /= l;
  const sy = Math.sin(G.yaw), cy = Math.cos(G.yaw);
  const tx = (fx * cy + fz * sy) * sp, tz = (-fx * sy + fz * cy) * sp, a = Math.min(1, dt * 12);
  p.vx += (tx - p.vx) * a; p.vz += (tz - p.vz) * a;
  const ox = p.x, oz = p.z;
  p.x += p.vx * dt; p.z += p.vz * dt; collide(p, Plan.PR);
  const mv = Math.hypot(p.x - ox, p.z - oz); p.dist += mv; p.bob += mv * 3.4;
  const R = G.room(); let gy = 0; if (R) gy = World.groundAt(R, p.x, p.z, p.lvl);
  const prevY = p.y; p.y += (gy - p.y) * Math.min(1, dt * 16);
  if (R && R.plan.cellar) { const half = R.plan.cellar.y / 2; if (p.lvl === 0 && p.y < half - .05 && gy < half) p.lvl = 1; else if (p.lvl === 1 && p.y > half + .05 && gy > half) p.lvl = 0; }
  p.noise = mv > .002 ? (sneak ? .12 : 1) : 0; p.crouch = (p.crouch || 0) + ((sneak ? 1 : 0) - (p.crouch || 0)) * Math.min(1, dt * 9);
  return { moving: mv > .002, sneak, mv, onStairs: Math.abs(p.y - prevY) > .004 };
};
G.camUpdate = dt => {
  const p = G.pl, c = G.cam; let x = p.x, y = p.y + 1.6, z = p.z;
  if (G.specView) { x = G.specView.x; y = G.specView.y + 1.55; z = G.specView.z; }
  else if (G.hidden) { x = G.hidden.x; z = G.hidden.z; y = 1.55; }
  else { y -= (p.crouch || 0) * .42; y += Math.sin(p.bob) * .03 * Math.min(1, Math.hypot(p.vx, p.vz) / 3); }
  G.shake = Math.max(0, G.shake - dt * .8);
  if (G.shake > 0) { x += (Math.random() - .5) * .05 * G.shake; y += (Math.random() - .5) * .05 * G.shake; z += (Math.random() - .5) * .05 * G.shake; }
  c.position.set(x, y, z); if (G.specView) c.rotation.set(G.specView.pitch || 0, G.specView.yaw, 0); else c.rotation.set(G.pitch, G.yaw, 0);
  if (window.Snd) Snd.listener(x, y, z, G.yaw, G.pitch);
};

// ---------- ışık havuzu ----------
G.updateLights = (dt, flick) => {
  const p = G.pl, c = [];
  for (const R of G.rooms.values()) for (const l of R.lights) {
    if (l.cellar ? p.lvl !== 1 : p.lvl === 1) continue;
    if (!l.cellar && R.plan.cellar && p.lvl === 1) continue;
    c.push(l);
  }
  if (G.elev && G.rooms.has(0)) c.push(G.elev.light);
  const cur = G.pool.map(s => s.src);
  c.forEach(l => { const d = (l.x - p.x) ** 2 + (l.z - p.z) ** 2 + ((l.y - p.y - 1.6) ** 2) * .3; l._d = cur.includes(l) ? d * .7 : d; });
  c.sort((a, b) => a._d - b._d);
  const top = c.slice(0, 6), keep = new Set(top);
  G.pool.forEach(s => { if (s.src && !keep.has(s.src)) s.src = null; });
  const have = new Set(G.pool.map(s => s.src).filter(Boolean));
  top.forEach(l => { if (!have.has(l)) { const s = G.pool.find(q => !q.src); if (s) { s.src = l; s.cur = 0; s.l.position.set(l.x, l.y, l.z); s.l.color.setHex(l.c); s.l.distance = l.d; } } });
  const t = G.time || 0;
  G.pool.forEach(s => {
    if (!s.src) { s.cur = (s.cur || 0) - dt * 3; s.l.intensity = Math.max(0, s.cur); return; }
    const l = s.src; let k = l.base || l.i || 1; if (l.i && !l.base) k = l.i;
    let f = 1; if (flick) f = Math.random() < .5 ? .08 : .9; else if (l.fl) f = .8 + .2 * Math.sin(t * 7 + l.x) * Math.sin(t * 3.1 + l.z);
    const target = k * f * 1.5; s.cur += (target - s.cur) * Math.min(1, dt * (flick ? 40 : 4)); s.l.intensity = s.cur;
  });
};
G.setAtmos = (dark, out) => {
  const a = out ? .55 : dark ? .32 : .8; G.amb.intensity += (a - G.amb.intensity) * .06;
  G.amb.color.setHex(out ? 0x3a4a68 : 0x3a2c20); G.scene.fog.color.setHex(out ? 0x0b1220 : 0x0a0705); G.scene.background.setHex(out ? 0x070b14 : 0x050403);
  G.torch.intensity = (G.S.gfx > 0 ? (dark ? .75 : .28) : 0);
  G.scene.fog.density += ((out ? .022 : dark ? .075 : .045) - G.scene.fog.density) * .05;
};

// ---------- ana döngü ----------
G.time = 0; let last = performance.now();
function frame(now) {
  requestAnimationFrame(frame);
  const dt = Math.min(.05, (now - last) / 1000); last = now; G.time += dt;
  if (G.rend && G.tick) { G.tick(dt); G.rend.render(G.scene, G.cam); }
}
requestAnimationFrame(frame);

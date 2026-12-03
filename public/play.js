// DOORS 3D — Oyun içi mantık: otomatik kapılar, envanter, sahte kapılar, olaylar, Rush/Ambush, Seek, Eyes, Figure, hasar/ölüm.
'use strict';
(() => {
const $ = G.$, Pl = G.pl, clamp = G.clamp, F = { '+x': [1, 0], '-x': [-1, 0], '+z': [0, 1], '-z': [0, -1] };
const YAW = { '+x': -Math.PI / 2, '-x': Math.PI / 2, '-z': 0, '+z': Math.PI };
let msgT = 0;
G.msg = (t, ms) => { const m = $('msg'); m.textContent = t; m.style.opacity = 1; clearTimeout(msgT); msgT = setTimeout(() => m.style.opacity = 0, ms || 3200); };
G.fired = {}; G.notes = [null, null, null, null, null]; G.inv = []; G.hand = -1; G.noises = [];
G.makeNoise = (x, z, r) => G.noises.push({ x, z, r, t: 1.4 });

// ---------- envanter ----------
let keyMesh = null;
function mkKeyMesh() {
  const g = new THREE.Group(), m = Gfx.M.brass;
  const ring = new THREE.Mesh(new THREE.TorusGeometry(.04, .012, 8, 16), m); ring.position.y = .09; g.add(ring);
  Gfx.bx(g, .016, .17, .016, m, 0, -.08, 0); Gfx.bx(g, .035, .016, .016, m, .02, -.07, 0); Gfx.bx(g, .028, .016, .016, m, .017, -.1, 0);
  g.position.set(.26, -.2, -.48); g.rotation.set(.3, -.5, -.5); return g;
}
G.drawInv = () => {
  const el = $('inv'); if (!el) return; let h = '';
  for (let i = 0; i < 4; i++) { const it = G.inv[i]; h += '<div class="slot' + (i === G.hand ? ' on' : '') + '"><b>' + (i + 1) + '</b>' + (it ? '<span>🗝️</span><i>' + (it.num != null ? World.pad(it.num) : '') + '</i>' : '') + '</div>'; }
  el.innerHTML = h; el.style.display = G.mode === 'play' && !Pl.dead ? 'flex' : 'none';
  if (G.cam) { if (!keyMesh) { keyMesh = mkKeyMesh(); G.cam.add(keyMesh); } keyMesh.visible = G.hand >= 0 && !!G.inv[G.hand] && G.inv[G.hand].k === 'key' && !G.hidden; }
};
G.toggleSlot = i => { if (Pl.dead) return; if (!G.inv[i]) return; G.hand = G.hand === i ? -1 : i; Snd.S.click(); G.drawInv(); };
G.addItem = it => { if (G.inv.length < 4) G.inv.push(it); G.drawInv(); };
G.removeItem = k => { const i = G.inv.findIndex(q => q.k === k); if (i >= 0) { G.inv.splice(i, 1); G.hand = -1; G.drawInv(); } };
G.holding = k => G.hand >= 0 && G.inv[G.hand] && G.inv[G.hand].k === k;

// ---------- olaylar (yerel + ağ) ----------
G.applyEv = (R, ev, silent) => {
  const p = R.plan;
  if (ev.k === 'door') { R.st.open = true; R.door.open = true; const s = R.solids.find(q => q.id === 'door'); if (s) s.off = true; if (!silent) { (p.ev === 'iron' ? Snd.S.iron : Snd.S.door)({ x: p.doorX, y: 1.2, z: p.zF }); G.makeNoise(p.doorX, p.zF, 14); } G.solidsDirty = true; }
  else if (ev.k === 'close') { R.st.open = false; R.door.open = false; const s = R.solids.find(q => q.id === 'door'); if (s) s.off = false; G.solidsDirty = true; }
  else if (ev.k === 'power') { R.st.power = true; if (!silent) Snd.S.power(p.cellar ? { x: p.cellar.breaker.x, y: 0, z: p.cellar.breaker.z } : null); }
  else if (ev.k === 'key') R.st.key = true;
  else if (ev.k === 'drawer') { R.st.drawers[ev.id] = true; if (!silent) { const d = p.drawers.find(q => q.id === ev.id); if (d) { Snd.S.drawer({ x: d.x, y: .8, z: d.z }); G.makeNoise(d.x, d.z, 10); } } }
  else if (ev.k === 'book') { R.st.books[ev.o] = ev.sym; G.notes[ev.o] = ev.sym; const m = R.props['b' + ev.o]; if (m) { m.visible = false; if (m.userData.glow) m.userData.glow.visible = false; } G.drawNotes(); if (!silent) { const b = p.books.find(q => q.order === ev.o); if (b) G.makeNoise(b.x, b.z, 12); } }
};
G.doEv = ev => {
  ev.n = G.cur; const R = G.room(); if (!R) return;
  let l = G.evlog.get(ev.n); if (!l) G.evlog.set(ev.n, l = []); l.push(ev);
  G.applyEv(R, ev, false); if (G.send) G.send({ t: 'ev', ev });
};
G.remoteEv = ev => {
  let l = G.evlog.get(ev.n); if (!l) G.evlog.set(ev.n, l = []); l.push(ev);
  const R = G.rooms.get(ev.n); if (R) G.applyEv(R, ev, false);
  if (ev.k === 'book') { G.notes[ev.o] = ev.sym; G.drawNotes(); }
};
G.drawNotes = () => {
  const lib = G.rooms.get(Plan.LAST) && G.rooms.get(Plan.LAST).plan.lib; if (!lib) return;
  $('nbS').innerHTML = G.notes.map(s => s == null ? '<span class="q">?</span>' : '<span>' + lib.symbols[s] + '</span>').join('');
};

// ---------- hedef / etkileşim (kapılar otomatik; E: dolap, çekmece, şalter, kitap, afiş, asansör, şifre) ----------
function itemState(R, it) {
  const st = R.st;
  switch (it.kind) {
    case 'door': return (it.keypad && !st.open) ? { t: 'E: Kilidi aç (şifre)' } : null;
    case 'closet': return { t: 'E: Dolaba gir' };
    case 'drawer': return st.drawers[it.id] ? null : { t: 'E: Çekmeceyi aç' };
    case 'breaker': return st.power ? null : { t: 'E: Şalteri çek' };
    case 'book': return st.books[it.order] != null ? null : { t: 'E: Parlayan kitabı al' };
    case 'poster': return { t: 'E: Afişe bak' };
    case 'elev': return G.elevCanCall && G.elevCanCall() ? { t: 'E: Asansörü çağır' } : null;
  }
  return null;
}
G.target = () => {
  if (Pl.dead) return null;
  if (G.hidden) return { exit: 1, t: 'E: Dolaptan çık' };
  const fx = -Math.sin(G.yaw), fz = -Math.cos(G.yaw); let best = null, bs = 1e9;
  for (let k = G.cur - 1; k <= G.cur + 1; k++) {
    const R = G.rooms.get(k); if (!R) continue;
    for (const it of R.inter) {
      if ((it.kind === 'breaker') !== (Pl.lvl === 1)) continue;
      const dx = it.x - Pl.x, dz = it.z - Pl.z, d = Math.hypot(dx, dz); if (d > it.r) continue;
      const dot = d > .3 ? (dx * fx + dz * fz) / d : 1; if (dot < .35 && d > 1) continue;
      const s = itemState(R, it); if (!s) continue; const sc = d * (2 - dot); if (sc < bs) { bs = sc; best = { R, it, t: s.t, deny: s.deny }; }
    }
  }
  return best;
};
G.heal = n => { Pl.hp = Math.min(100, Pl.hp + n); Snd.S.heal(); };
G.use = () => {
  if (Pl.dead) return;
  if (G.hidden) return G.exitCloset();
  const tg = G.target(); if (!tg) return; const { R, it } = tg, p = R.plan, pos = { x: it.x, y: it.y || 1, z: it.z };
  if (tg.deny) { Snd.S.ironLocked(pos); G.msg(tg.t); return; }
  switch (it.kind) {
    case 'door': if (it.keypad) return G.openKeypad(R); break;
    case 'closet': G.enterCloset(R, it); break;
    case 'drawer': {
      G.doEv({ k: 'drawer', id: it.id });
      if (it.loot === 'key') { G.doEv({ k: 'key' }); Snd.S.key(pos); const rd = p.doors.find(d => d.real); G.addItem({ k: 'key', num: rd ? rd.num : null }); G.msg('Anahtar buldun! [1] ile eline al, kilitli kapıya yaklaş.', 4500); }
      else if (it.loot === 'bandage') { G.heal(40); G.msg('Sargı bezi buldun (+can)'); }
      else G.msg('Çekmece boş', 1500);
      break; }
    case 'breaker': Snd.S.lever(pos); G.doEv({ k: 'power' }); G.msg('Şalter açıldı — demir kapı artık açılabilir'); break;
    case 'book': { const b = p.books.find(q => q.id === it.id); Snd.S.paper(pos); G.doEv({ k: 'book', o: it.order, sym: b.sym }); G.msg('Kitabı aldın: ' + p.lib.symbols[b.sym] + '  (' + (G.notes.filter(x => x != null).length) + '/5)'); break; }
    case 'poster': G.showPoster(p.lib); break;
    case 'elev': G.onElev && G.onElev(); break;
  }
};
G.enterCloset = (R, it) => {
  const c = R.plan.closets.find(q => q.id === it.id); if (!c) return;
  G.hidden = { R, x: c.x, z: c.z, yaw: YAW[c.face], face: c.face }; G.yaw = YAW[c.face]; G.pitch = 0; Pl.vx = Pl.vz = 0; Snd.S.closetOpen({ x: c.x, y: 1, z: c.z });
  Pl.x = c.x; Pl.z = c.z; G.drawInv();
};
G.exitCloset = () => {
  const h = G.hidden; if (!h) return; const f = F[h.face]; Snd.S.closetClose({ x: h.x, y: 1, z: h.z });
  Pl.x = h.x + f[0] * 1.25; Pl.z = h.z + f[1] * 1.25; G.hidden = null; G.shake = 0; G.drawInv();
};

// ---------- afiş / şifre ----------
G.modalOpen = false;
G.closeModal = () => { $('modal').style.display = 'none'; G.modalOpen = false; G.modalKey = null; if (G.mode === 'play') G.lock(); };
G.showPoster = lib => {
  let h = '<h3>ŞİFRE ANAHTARI</h3><p>Her simge bir rakamı gösterir.</p><div class="leg">' + lib.symbols.map((s, i) => '<span>' + s + ' = ' + lib.digits[i] + '</span>').join('') + '</div><p>Parlayan kitaplardaki simgeler sırayla şifreyi verir (1→5).</p><p style="opacity:.6">E / ESC: kapat</p>';
  $('modal').innerHTML = h; $('modal').style.display = 'block'; G.modalOpen = true; G.unlock(); G.modalKey = c => { if (c === 'KeyE' || c === 'Escape' || c === 'Enter') G.closeModal(); };
};
G.openKeypad = R => {
  const lib = R.plan.lib; let buf = '';
  const draw = (err) => { $('modal').innerHTML = '<h3>KİLİT</h3><p>5 haneli şifre</p><div class="lk">' + [0, 1, 2, 3, 4].map(i => '<span>' + (buf[i] || '·') + '</span>').join('') + '</div><p style="color:#a22;min-height:18px">' + (err || '') + '</p><p style="opacity:.6">Rakamlara bas · Enter: dene · Backspace: sil · ESC: kapat</p>'; };
  draw(); $('modal').style.display = 'block'; G.modalOpen = true; G.unlock();
  G.modalKey = (c) => {
    if (c === 'Escape') return G.closeModal();
    if (/^(Digit|Numpad)\d$/.test(c)) { if (buf.length < 5) { buf += c.slice(-1); Snd.S.click(); draw(); } }
    else if (c === 'Backspace') { buf = buf.slice(0, -1); draw(); }
    else if (c === 'Enter' && buf.length === 5) {
      if (buf === lib.code) { Snd.S.unlock(); G.closeModal(); G.doEv({ k: 'door' }); setTimeout(() => G.send && G.send({ t: 'reach', n: Plan.LAST + 1 }), 1600); G.msg('Kilit açıldı!'); }
      else { buf = ''; Snd.S.wrong(); draw('Yanlış şifre'); }
    }
  };
};

// ---------- hasar / ölüm (kalıcı: solo = oyun biter, çok oyunculu = izleyici) ----------
G.damage = (n, cause) => {
  if (Pl.dead || G.state === 'wait') return; Pl.hp -= n; G.dmgFlash = 1; Snd.S.hurt(); G.shake = Math.max(G.shake, .6);
  if (Pl.hp <= 0) G.die(cause);
};
G.die = cause => {
  if (Pl.dead) return; Pl.dead = true; Pl.hp = 0; G.hidden = null; G.inv = []; G.hand = -1; delete G.fired['s' + G.cur]; Snd.S.death(); if (G.send) G.send({ t: 'dead' });
  G.endEntities(); G.drawInv(); $('eyesov').style.opacity = 0;
  $('deadTxt').textContent = cause || ''; $('deadov').style.display = 'flex';
  if ((G.mySize || 1) > 1) setTimeout(() => { if (Pl.dead && G.mode === 'play') { $('deadov').style.display = 'none'; G.startSpectate && G.startSpectate(); } }, 3200);
  else setTimeout(() => { if (Pl.dead && G.mode === 'play' && G.endLocal) G.endLocal(); }, 4200);
};

// ---------- yaratıklar ----------
let ent = null, pend = null, seek = null, fig = null, lurk = null, eyesLvl = 0, eyesMsg = false, figMsg = false, lockMsgT = 0;
G.flicker = false;
G.endEntities = () => {
  if (ent) { G.scene.remove(ent.model.group); Snd.voiceStop(ent.v); ent = null; }
  if (seek) { G.scene.remove(seek.m.group); seek = null; if (G.mode === 'play') Snd.setMusicMode('game'); }
  if (lurk) { G.scene.remove(lurk.m.group); lurk = null; }
  pend = null; G.flicker = false; Snd.eyesSet(0, false);
};
G.armRoom = n => {
  if (G.fired[n]) return; const e = Plan.evOf(n); if (e !== 'rush' && e !== 'ambush') return;
  G.fired[n] = true; pend = { n, kind: e, t: 3 + Math.random() * 3.5 };
};
function startEnt(kind) {
  const model = Ents.mkRush(kind); model.group.position.set(0, 1.6, Pl.z + 70); G.scene.add(model.group);
  ent = { kind, model, phase: 'warn', t: 0, dur: kind === 'ambush' ? 6.5 : 5.2, z: Pl.z + 70, v: Snd.voiceStart(kind), passes: kind === 'ambush' ? 2 + (Math.random() * 3 | 0) : 1, done: 0, dir: -1, zA: Pl.z + 70, zB: Pl.z - 80, gap: 0 };
  G.flicker = true; G.msg(kind === 'ambush' ? 'Işıklar titriyor… Ambush geliyor — dolaba gir!' : 'Işıklar titriyor… Rush geliyor — dolaba gir!', 4500);
}
function updEnt(dt) {
  const e = ent; e.t += dt;
  if (e.phase === 'warn') {
    const p = Math.min(1, e.t / e.dur); Snd.voiceSet(e.v, 'warn', p, { x: Pl.x, y: 1.6, z: Pl.z + 70 - 50 * p });
    if (e.t >= e.dur) { e.phase = 'pass'; e.z = e.zA; e.dir = -1; e.prev = e.z; G.flicker = true; }
  } else if (e.phase === 'pass') {
    const sp = e.kind === 'ambush' ? 46 : 60; e.prev = e.z; e.z += e.dir * sp * dt; e.model.group.position.set(0, 1.6, e.z);
    const dist = Math.abs(e.z - Pl.z), prox = clamp(1 - dist / 70, 0, 1);
    Snd.voiceSet(e.v, 'pass', prox, { x: 0, y: 1.6, z: e.z }, e.dir * sp * Math.sign(Pl.z - e.z));
    if ((e.prev - Pl.z) * (e.z - Pl.z) <= 0 && !Pl.dead) { if (G.hidden) { G.shake = 1.2; Snd.S.thud({ x: Pl.x, y: 1, z: Pl.z }); } else if (Pl.lvl === 0) G.damage(100, (e.kind === 'ambush' ? 'Ambush' : 'Rush') + ' seni yakaladı — dolaba girmeliydin'); }
    if ((e.dir < 0 && e.z < e.zB) || (e.dir > 0 && e.z > e.zA)) { e.done++; if (e.done >= e.passes) { e.phase = 'end'; e.t = 0; } else { e.phase = 'gap'; e.gap = 1.2; e.t = 0; } }
  } else if (e.phase === 'gap') { e.gap -= dt; Snd.voiceSet(e.v, 'warn', .85, { x: 0, y: 1.6, z: e.z }); if (e.gap <= 0) { e.phase = 'pass'; e.dir = -e.dir; e.prev = e.z; } }
  else if (e.phase === 'end') { G.flicker = false; Snd.voiceStop(e.v); G.scene.remove(e.model.group); ent = null; if (G.hidden) G.msg('Geçti — dolaptan çıkabilirsin', 2500); return; }
  e.model && e.model.update(G.time);
  G.flicker = e.phase !== 'end' && (e.phase === 'warn' ? e.t > e.dur * .35 : true);
}

function updSeek(dt) {
  const R = G.room(); if (!R || R.plan.kind !== 'seek') { if (seek && G.cur !== seek.n) { G.endEntities(); } return; }
  const p = R.plan, pr = Plan.project(p, Pl.x, Pl.z);
  if (!seek && !G.fired['s' + p.n] && !Pl.dead && Pl.z < p.zN - 2.2) {
    G.fired['s' + p.n] = true; const m = Ents.mkSeek(); G.scene.add(m.group); seek = { n: p.n, m, s: 0, t: 0, step: 0, R };
    if (!R.st.open) G.doEv({ k: 'door' }); Snd.setMusicMode('chase'); Snd.S.seekRoar({ x: p.entX, y: 1.5, z: p.zN + 10 }); G.msg('SEEK! Sıcak ışıkları takip et, kırmızı çıkmazdan uzak dur! (Seek senden yavaş — durma!)', 5000); G.shake = 1;
  }
  if (!seek) return;
  seek.t += dt;
  for (const k of p.kills) if (Pl.x > k.x0 && Pl.x < k.x1 && Pl.z > k.z0 && Pl.z < k.z1 && !Pl.dead) { seek.s = Math.max(seek.s, pr.s - 1); Snd.S.seekCatch(); G.damage(100, 'Yanlış yola saptın — Seek seni yakaladı'); break; }
  if (!seek) return;
  const wrong = pr.d > 2.8, spd = (3.3 + Math.min(.9, seek.t * .03)) * (wrong ? 2.6 : 1);
  if (!Pl.dead) seek.s += spd * dt;
  const q = Plan.pathAt(p, seek.s), q2 = Plan.pathAt(p, seek.s + .5); seek.m.group.position.set(q.x, 0, q.z); seek.m.group.rotation.y = Math.atan2(q2.x - q.x, q2.z - q.z); seek.m.update(G.time, 1);
  seek.step -= dt; if (seek.step <= 0) { seek.step = .34; const d = Math.hypot(q.x - Pl.x, q.z - Pl.z); Snd.S.seekStep(clamp(1.2 - d / 40, .15, 1), { x: q.x, y: .2, z: q.z }); }
  if (!Pl.dead && seek.s >= pr.s - .9) { Snd.S.seekCatch(); G.damage(100, 'Seek seni yakaladı'); if (!seek) return; }
  if (Pl.z < p.zF - 1.2 || Pl.dead && seek.t > 1) { if (!Pl.dead) { G.msg('Seek\'ten kurtuldun!', 2500); } G.endEntities(); }
}

function updEyes(dt) {
  const R = G.room(); let lvl = 0, gaze = false;
  if (R && R.eyes && R.plan.ev === 'eyes' && !Pl.dead) {
    const e = R.plan.eyes, cx = Pl.x, cy = Pl.y + 1.6, cz = Pl.z;
    const dx = e.x - cx, dy = e.y - cy, dz = e.z - cz, d = Math.hypot(dx, dy, dz);
    const fx = -Math.sin(G.yaw) * Math.cos(G.pitch), fy = Math.sin(G.pitch), fz = -Math.cos(G.yaw) * Math.cos(G.pitch), dot = (dx * fx + dy * fy + dz * fz) / (d || 1);
    if (d < 22 && !G.hidden && Pl.lvl === 0) { lvl = clamp(1.1 - d / 22, .15, 1); if (dot > .82) gaze = true; }
    if (!eyesMsg && d < 16) { eyesMsg = true; G.msg('EYES! Ona bakma — gözlerini başka yöne çevir!', 4500); }
    if (gaze) { Pl.hp -= 17 * dt; G.dmgFlash = Math.max(G.dmgFlash, .45); G.shake = Math.max(G.shake, .25); if (Pl.hp <= 0) G.die('Eyes\'a baktın'); }
  }
  eyesLvl += (lvl - eyesLvl) * Math.min(1, dt * 4); if (eyesLvl < .02 && !lvl) eyesLvl = 0;
  Snd.eyesSet(eyesLvl, gaze); $('eyesov').style.opacity = gaze ? .8 : 0;
}

// ---------- Figure: gözsüz, kör; yalnızca ses duyunca koşar ----------
function nearestNode(nav, x, z) { let b = 0, bd = 1e9; nav.pts.forEach((q, i) => { const d = (q.x - x) ** 2 + (q.z - z) ** 2; if (d < bd) { bd = d; b = i; } }); return b; }
function bfsPath(nav, a, b) {
  if (a === b) return [b]; const prev = new Int32Array(nav.pts.length).fill(-1); prev[a] = a; const q = [a];
  for (let h = 0; h < q.length; h++) { const c = q[h]; if (c === b) break; for (const n of nav.adj[c]) if (prev[n] < 0) { prev[n] = c; q.push(n); } }
  if (prev[b] < 0) return [b]; const out = []; for (let c = b; c !== a; c = prev[c]) out.push(c); out.reverse(); return out;
}
function startFigure(R) {
  const p = R.plan, m = Ents.mkFigure(); m.group.position.set(p.figure.x, 0, p.figure.z); G.scene.add(m.group);
  fig = { R, m, x: p.figure.x, z: p.figure.z, state: 'wander', path: [], target: null, huntT: 0, step: 0, groan: 4, repath: 0, yaw: 0, hearT: 0 };
  if (!figMsg) { figMsg = true; G.msg('Kütüphanede gözsüz bir şey dolaşıyor… Sesle avlanıyor. Çömel (C) ve yavaş git — yürümek ses çıkarır!', 7000); }
}
function updFigure(dt) {
  const R = G.rooms.get(Plan.LAST);
  if (!fig && R && G.cur === Plan.LAST && R.plan.nav && G.mode === 'play') startFigure(R);
  if (!fig) return; if (!G.rooms.get(Plan.LAST)) { G.scene.remove(fig.m.group); fig = null; return; }
  const nav = fig.R.plan.nav, f = fig;
  // duyma
  let heard = null;
  const hear = (x, z, r) => { const d = Math.hypot(x - f.x, z - f.z); if (d < r && (!heard || d < heard.d)) heard = { x, z, d }; };
  if (!Pl.dead && G.cur === Plan.LAST) { const r = Pl.noise > .5 ? 21 : Pl.noise > 0 ? 3.4 : 0; if (r) hear(Pl.x, Pl.z, r); }
  (G.remoteInfo ? G.remoteInfo() : []).forEach(q => { if (q.dead || q.n !== Plan.LAST) return; const r = q.v > 3.2 ? 21 : q.v > .5 ? 3.4 : 0; if (r) hear(q.x, q.z, r); });
  G.noises.forEach(q => { hear(q.x, q.z, q.r * Math.min(1, q.t * 2)); });
  if (heard) { if (f.state !== 'hunt') { Snd.S.figGroan({ x: f.x, y: 1.6, z: f.z }); } f.state = 'hunt'; f.target = { x: heard.x, z: heard.z }; f.huntT = 3.2; f.repath -= dt; if (f.repath <= 0 || !f.path.length) { f.repath = .45; f.path = bfsPath(nav, nearestNode(nav, f.x, f.z), nearestNode(nav, heard.x, heard.z)); } }
  let sp = 1.5;
  if (f.state === 'hunt') {
    sp = 5.0; f.huntT -= dt;
    if (!f.path.length) { const dx = f.target.x - f.x, dz = f.target.z - f.z; if (Math.hypot(dx, dz) < .5 || f.huntT <= 0) { f.state = 'wander'; f.path = []; } }
  }
  if (f.state === 'wander' && !f.path.length) { const to = Math.floor(Math.random() * nav.pts.length); f.path = bfsPath(nav, nearestNode(nav, f.x, f.z), to); }
  let tx, tz;
  if (f.path.length) { const n = nav.pts[f.path[0]]; tx = n.x; tz = n.z; if (Math.hypot(tx - f.x, tz - f.z) < .35) { f.path.shift(); } }
  else if (f.state === 'hunt' && f.target) { tx = f.target.x; tz = f.target.z; }
  if (tx != null) { const dx = tx - f.x, dz = tz - f.z, d = Math.hypot(dx, dz) || 1, st = Math.min(d, sp * dt); f.x += dx / d * st; f.z += dz / d * st; let dy = Math.atan2(dx, dz) - f.yaw; while (dy > Math.PI) dy -= 6.283; while (dy < -Math.PI) dy += 6.283; f.yaw += dy * Math.min(1, dt * 6); }
  f.m.group.position.set(f.x, 0, f.z); f.m.group.rotation.y = f.yaw; f.m.update(dt, sp, f.state === 'hunt');
  f.step -= dt; if (f.step <= 0) { f.step = f.state === 'hunt' ? .28 : .62; Snd.S.figStep(f.state === 'hunt' ? 1 : .55, { x: f.x, y: .2, z: f.z }); }
  f.groan -= dt; if (f.groan <= 0) { f.groan = 6 + Math.random() * 7; Snd.S.figGroan({ x: f.x, y: 1.8, z: f.z }); }
  if (!Pl.dead && G.cur === Plan.LAST && Math.hypot(Pl.x - f.x, Pl.z - f.z) < 1.5) { Snd.S.figScream({ x: f.x, y: 1.8, z: f.z }); G.damage(100, 'Figure seni yakaladı — çok ses çıkardın'); }
}

// ---------- kapılar: otomatik açılma, kilit, sahte kapı ----------
function autoDoors(dt) {
  const R = G.room(); if (!R || Pl.dead || Pl.lvl === 1) return; const p = R.plan, zf = p.zF;
  // gerçek kapı
  if (R.door) {
    const rd = p.doors.find(d => d.real), dist = Math.hypot(Pl.x - rd.x, Pl.z - zf), near = dist < 2.4 && Pl.z > zf - .2;
    if (p.kind === 'hotel') {
      if (near && !R.st.open) G.doEv({ k: 'door' });
      else if (R.st.open && dist > 4.2) G.doEv({ k: 'close' });
    } else if (near && !R.st.open && !G.hidden) {
      const it = p.inter.find(q => q.id === 'door');
      if (it && it.keypad) { /* şifre: E ile */ }
      else if (p.ev === 'iron' && !R.st.power) { if (G.time > lockMsgT) { lockMsgT = G.time + 4; Snd.S.ironLocked({ x: rd.x, y: 1.2, z: zf }); G.msg('Demir kapı kilitli — mahzendeki şalteri bul'); } }
      else if (p.ev === 'lock' && !R.st.keyUsed) {
        if (G.holding('key')) { R.st.keyUsed = true; G.removeItem('key'); Snd.S.unlock({ x: rd.x, y: 1.2, z: zf }); G.doEv({ k: 'door' }); G.msg('Kilit açıldı', 2200); }
        else if (G.time > lockMsgT) { lockMsgT = G.time + 4; Snd.S.ironLocked({ x: rd.x, y: 1.2, z: zf }); G.msg(G.inv.some(q => q.k === 'key') ? 'Anahtarı eline al — [1]' : 'Kilitli — bu odada bir anahtar var'); }
      } else G.doEv({ k: 'door' });
    }
  }
  // sahte kapılar
  R.fakes.forEach(m => {
    if (m.done || G.mode !== 'play') return;
    if (Math.hypot(Pl.x - m.x, Pl.z - zf) < 2.0 && Pl.z > zf) {
      m.done = true; m.open = true; Snd.S.doorFast({ x: m.x, y: 1.2, z: zf }); Snd.S.lurk({ x: m.x, y: 1.4, z: zf - .5 });
      const mdl = Ents.mkLurker(); mdl.group.position.set(m.x, 0, zf - .6); G.scene.add(mdl.group); lurk = { m: mdl, t: 0, sx: m.x, sz: zf - .6, hit: false }; G.shake = 1; G.flicker = true;
    }
  });
}
function updLurk(dt) {
  const l = lurk; if (!l) return; l.t += dt; const g = l.m.group;
  const dx = Pl.x - l.sx, dz = Pl.z - l.sz, d = Math.hypot(dx, dz) || 1;
  let k; if (l.t < .5) k = l.t / .5; else k = Math.max(0, 1 - (l.t - .5) / .6);
  const reach = Math.max(0, d - .9); g.position.set(l.sx + dx / d * reach * k, 0, l.sz + dz / d * reach * k); g.rotation.y = Math.atan2(dx, dz); l.m.update(G.time);
  if (!l.hit && l.t >= .45) { l.hit = true; G.flicker = false; if (!Pl.dead) G.damage(50, 'Sahte kapının ardındaki karanlık seni yakaladı'); }
  if (l.t >= 1.1) { G.scene.remove(g); lurk = null; G.flicker = false; if (!Pl.dead) G.msg('Yanlış kapı! Canının yarısını kaybettin.', 3000); }
}

// ---------- oda değişimi ----------
G.onRoomChange = (c, up) => {
  if (G.mode !== 'play') return;
  if (up) {
    if (G.send && !Pl.dead) G.send({ t: 'reach', n: c }); G.armRoom(c);
    const prev = G.rooms.get(c - 1); if (prev && prev.blankPlaques) prev.blankPlaques();      // önceki kapıların numaraları silinir
    G.inv.forEach(q => { if (q.k === 'key') q.num = null; }); G.drawInv();                    // anahtar numarası da silinir
  }
  const R = G.rooms.get(c); if (R) { Snd.setRoom(R.plan.D, R.plan.dark, R.plan.kind === 'hotel' ? 'tile' : 'carpet'); }
  if (c === Plan.LAST) $('notebook').style.display = 'block';
};

// ---------- her karede ----------
G.playTick = dt => {
  G.noises = G.noises.filter(q => (q.t -= dt) > 0);
  if (G.mode === 'hotel') { autoDoors(dt); return; }
  if (G.mode !== 'play') return;
  if (pend && !Pl.dead) { pend.t -= dt; if (pend.t <= 0) { const k = pend.kind; pend = null; startEnt(k); } }
  autoDoors(dt);
  if (ent) updEnt(dt); updSeek(dt); updEyes(dt); updFigure(dt); updLurk(dt);
};
G.resetPlay = () => {
  G.endEntities(); if (fig) { G.scene.remove(fig.m.group); fig = null; } figMsg = false; G.fired = {}; G.notes = [null, null, null, null, null]; G.inv = []; G.hand = -1; G.noises = []; G.evlog.clear(); eyesMsg = false; $('notebook').style.display = 'none'; G.drawInv && G.drawInv();
};
})();

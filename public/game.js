// DOORS 3D — Akış: başlık, otel lobisi, asansör diyaloğu (1-4 kişi), ağ, iniş, oyun, ayarlar menüsü.
'use strict';
(() => {
const $ = G.$, Pl = G.pl, clamp = G.clamp;
const SLOTS = [[-.5, 1.0], [.5, 1.0], [-.5, 2.0], [.5, 2.0]], COLORS = [0x9a3a3a, 0x3a6a9a, 0x3a8a4a, 0x9a8a3a];
let lob = new Map(), myId = -1, lobT = 0, ws = null, my = null, names = [], remotes = new Map(), pending = null, elevTarget = 0, dlgOpen = false, dlgShown = false, descT = 0, sendT = 0, stride = 0, lastCount = '', myName = 'Oyuncu', chosenSize = 2;
const setMode = m => { G.mode = m; G.state = m; };
setMode('title');
G.paused = false;

// ---------- ağ ----------
G.send = o => { if (ws && ws.readyState === 1) ws.send(JSON.stringify(o)); };
function connect(first) {
  if (ws && ws.readyState === 0) { const o = ws.onopen; ws.onopen = () => { if (o) o(); G.send(first); }; return; }
  if (ws && ws.readyState === 1) { G.send(first); return; }
  try { ws = new WebSocket((location.protocol === 'https:' ? 'wss://' : 'ws://') + location.host); } catch (e) { dlgErr('Sunucuya bağlanılamadı.'); return; }
  ws.onopen = () => G.send(first);
  ws.onmessage = e => { let m; try { m = JSON.parse(e.data); } catch (x) { return; } onNet(m); };
  ws.onclose = () => { ws = null; clearLobby(); if (['wait', 'descend', 'play', 'over'].includes(G.mode)) { G.msg('Bağlantı koptu — otele dönüldü', 4000); toHotel(); } else if (dlgOpen) dlgErr('Sunucuya bağlanılamadı.'); else if (G.mode === 'hotel') setTimeout(() => { if (G.mode === 'hotel' && !ws) joinLobby(); }, 2500); };
}
function joinLobby() { connect({ t: 'hello', name: myName }); }
G.lobbyCount = () => lob.size;
function clearLobby() { lob.forEach(l => G.scene.remove(l.av.group)); lob.clear(); }
function lobAdd(o) { if (o.id === myId || lob.has(o.id)) return; const av = Ents.mkHuman(o.name, COLORS[o.id % 4]); av.group.position.set(o.x || 0, 0, o.z || -4); G.scene.add(av.group); lob.set(o.id, { av, tx: o.x || 0, tz: o.z || -4, yaw: o.yaw || 0, ysm: o.yaw || 0 }); }
function updLobby(dt) {
  lob.forEach(l => { const g = l.av.group; g.visible = G.mode === 'hotel'; g.position.x += (l.tx - g.position.x) * Math.min(1, dt * 9); g.position.z += (l.tz - g.position.z) * Math.min(1, dt * 9); let dy = l.yaw - l.ysm; while (dy > Math.PI) dy -= 6.283; while (dy < -Math.PI) dy += 6.283; l.ysm += dy * Math.min(1, dt * 9); g.rotation.y = l.ysm + Math.PI; l.av.update(dt, 0); });
}
function dlgErr(t) { $('dlgErr').textContent = t || ''; }
function slotOf(i) { return SLOTS[i] || SLOTS[0]; }
function syncRemotes() {
  names.forEach((nm, i) => {
    if (!nm || i === my.idx) { if (i !== my.idx && remotes.has(i)) { G.scene.remove(remotes.get(i).av.group); remotes.delete(i); } return; }
    if (!remotes.has(i)) { const av = Ents.mkHuman(nm, COLORS[i % 4]); const s = slotOf(i); av.group.position.set(s[0], 0, s[1]); G.scene.add(av.group); remotes.set(i, { av, name: nm, tx: s[0], ty: 0, tz: s[1], yaw: 0, ysm: 0, pitch: 0, hp: 100, n: 0, h: 0, seen: false, dead: false, v: 0, px: s[0], pz: s[1] }); }
  });
  [...remotes.keys()].forEach(i => { if (!names[i]) { G.scene.remove(remotes.get(i).av.group); remotes.delete(i); } });
}
function statusWait() {
  const have = names.filter(Boolean).length, el = $('status'); el.style.display = 'block';
  el.innerHTML = my.size === 1 ? 'Asansör kapanıyor…' : (my.code ? 'Oda kodu: <b style="color:#e9c46a;letter-spacing:6px;font-size:26px">' + my.code + '</b><br>' : '') + 'Oyuncular: ' + have + ' / ' + my.size + (have < my.size ? ' — bekleniyor…' : '') + '<br><small style="opacity:.7">Oda dolunca asansör kendiliğinden iner · ESC: ayarlar / çıkış</small>';
}
function onNet(m) {
  switch (m.t) {
    case 'welcome': myId = m.id; break;
    case 'll': m.list.forEach(lobAdd); break;
    case 'lj': lobAdd(m); break;
    case 'lx': { const l = lob.get(m.id); if (l) { G.scene.remove(l.av.group); lob.delete(m.id); } break; }
    case 'lp': { const l = lob.get(m.id); if (l) { l.tx = m.x; l.tz = m.z; l.yaw = m.yaw; } break; }
    case 'queued': clearLobby(); G.mySize = m.size; $('dlg').style.display = 'none'; dlgOpen = false; setMode('wait'); $('status').style.display = 'block'; $('status').innerHTML = 'Eşleşme aranıyor (' + m.size + ' kişilik)…<br><small style="opacity:.7">ESC: ayarlar / çıkış</small>'; enterCar(0); G.lock(); break;
    case 'joined':
      clearLobby(); my = m; G.mySize = m.size; names = []; $('dlg').style.display = 'none'; dlgOpen = false; setMode('wait'); enterCar(m.idx); G.lock(); statusWait(); break;
    case 'players': names = m.names; if (my) { syncRemotes(); if (G.mode === 'wait') statusWait(); } break;
    case 'full': if (G.mode === 'wait') { $('status').innerHTML = 'Herkes hazır — asansör kapanıyor…'; Snd.S.elevDoorClose(); } break;
    case 'descend': setMode('descend'); descT = 0; $('status').style.display = 'none'; Snd.setMusicMode('off'); Snd.elevStart(); Snd.S.elevClick(); break;
    case 'begin': startGame(); break;
    case 'reopen': setMode('wait'); Snd.elevStop(); statusWait(); break;
    case 'left': { const r = remotes.get(m.i); if (r) { G.msg(r.name + ' ayrıldı'); G.scene.remove(r.av.group); remotes.delete(m.i); } break; }
    case 'state': { const r = remotes.get(m.i); if (r) { r.tx = m.x; r.ty = m.y; r.tz = m.z; r.yaw = m.yaw; r.pitch = m.p || 0; r.hp = m.hp; r.n = m.n; r.h = m.h; r.seen = true; } break; }
    case 'ev': G.remoteEv(m.ev); break;
    case 'dead': { const r = remotes.get(m.i); if (r) { r.dead = true; G.msg(r.name + ' öldü', 2500); if (Pl.spec && G.spec && G.spec.i === m.i) pickSpec(1); } break; }
    case 'over': endScreen(m.win, m.reason); break;
    case 'err': dlgErr(m.msg); if (!dlgOpen) { openDlg(); dlgErr(m.msg); } break;
  }
}

// ---------- otel lobisi / asansör ----------
function toHotel() {
  G.endEntities && G.resetPlay(); Snd.elevStop(); Snd.setMusicMode('lobby');
  remotes.forEach(r => G.scene.remove(r.av.group)); remotes.clear(); my = null; names = [];
  G.clearRooms(); G.hotel = true; G.cur = 0; G.fired = {}; G.freeRun = false; G.hidden = null; G.sync();
  elevTarget = 0; G.elev.setOpen(0); G.elev.setNumber('G'); dlgOpen = false; dlgShown = false; G.paused = false;
  const R = G.room(); Pl.x = R.plan.spawn.x; Pl.z = R.plan.spawn.z; Pl.y = 0; Pl.lvl = 0; Pl.vx = Pl.vz = 0; Pl.hp = 100; Pl.dead = false; Pl.spec = false; G.specView = null; G.spec = null; G.mySize = 0; G.inv = []; G.hand = -1;
  G.yaw = Math.PI; G.pitch = 0; setMode('hotel'); Snd.setRoom(18, false, 'tile');
  ['status', 'dlg', 'end', 'pause', 'deadov'].forEach(i => $(i).style.display = 'none'); $('plate').textContent = 'OTEL'; $('plate').style.display = 'block'; $('spec').style.display = 'none'; $('notebook').style.display = 'none'; $('hud').style.display = 'block'; $('vig').style.display = 'block';
  G.msg('Otele hoş geldin — asansöre git (arka kapıdan göl kıyısına çıkabilirsin)', 4500); G.lock(); G.drawInv(); joinLobby();
}
G.elevCanCall = () => G.mode === 'hotel' && G.elev.open < .3 && elevTarget === 0;
G.onElev = () => { elevTarget = 1; Snd.S.elevDing(); setTimeout(() => Snd.S.elevSlide(null, 1.4), 400); };
function enterCar(idx) {
  const s = slotOf(idx); Pl.x = s[0]; Pl.z = s[1]; Pl.vx = Pl.vz = 0; G.yaw = 0; G.pitch = 0; elevTarget = 0; Snd.S.elevDoorClose();
}
function openDlg() { dlgOpen = true; $('dlgMain').style.display = 'block'; $('dlgMode').style.display = 'none'; $('dlg').style.display = 'flex'; G.unlock(); }
$('dlg').querySelectorAll('.sizes button').forEach(b => b.onclick = () => {
  Snd.S.click(); chosenSize = +b.dataset.n; dlgErr('');
  if (chosenSize === 1) { connect({ t: 'create', name: myName, size: 1 }); return; }
  $('dlgMain').style.display = 'none'; $('dlgMode').style.display = 'block'; $('dlgModeT').textContent = chosenSize + ' kişilik oda';
});
$('bPriv').onclick = () => { Snd.S.click(); connect({ t: 'create', name: myName, size: chosenSize }); };
$('bRand').onclick = () => { Snd.S.click(); connect({ t: 'queue', name: myName, size: chosenSize }); };
$('bBack').onclick = () => { $('dlgMain').style.display = 'block'; $('dlgMode').style.display = 'none'; };
$('bJoin').onclick = () => { const c = $('inCode').value.trim().toUpperCase(); if (c.length !== 4) return dlgErr('4 harfli kodu gir.'); Snd.S.click(); connect({ t: 'join', name: myName, code: c }); };
$('bLeave').onclick = () => { $('dlg').style.display = 'none'; dlgOpen = false; dlgShown = true; G.lock(); };

// ---------- oyun başlangıcı ----------
function startGame() {
  Snd.elevStop(); Snd.S.elevDing(); G.resetPlay(); Plan.setSeed(my.seed); G.hotel = false; G.clearRooms(); G.cur = 0; G.sync();
  G.rooms.get(0).solids.forEach(s => { if (s.id === 'elev') s.off = true; }); G.solidsDirty = true;
  Pl.hp = 100; Pl.dead = false; Pl.spec = false; G.specView = null; elevTarget = 1; setMode('play'); $('plate').style.display = 'none'; G.drawInv(); $('status').style.display = 'none'; Snd.setMusicMode('game'); Snd.setRoom(14, false, 'carpet');
  G.msg('Asansör kapıları açıldı — 001. kapıya ilerle', 4500);
}
function endScreen(win, reason) {
  if (G.mode === 'over') return; G.specView = null; $('spec').style.display = 'none'; G.drawInv(); setMode('over'); G.unlock(); Snd.setMusicMode('off'); G.endEntities(); Snd.elevStop();
  $('endT').textContent = win ? 'KAZANDINIZ' : 'OYUN BİTTİ'; $('endS').textContent = win ? 'Kütüphanenin kapısını birlikte açtınız.' : (reason === 'left' ? 'Bir oyuncu ayrıldı.' : reason === 'dead' ? ((G.mySize || 1) > 1 ? 'Hepiniz öldünüz.' : 'Öldün.') : 'Oyun sona erdi.');
  if (win) Snd.S.win(); $('end').style.display = 'flex'; $('deadov').style.display = 'none';
}
G.endLocal = () => endScreen(false, 'dead');
$('bAgain').onclick = () => { G.send({ t: 'cancel' }); toHotel(); };

// ---------- başlık ----------
$('title').style.display = 'flex';
try { $('inName').value = localStorage.getItem('doors3d.name') || ''; } catch (e) {}
$('bStart').onclick = () => {
  myName = ($('inName').value || 'Oyuncu').replace(/[^\p{L}\p{N} _.-]/gu, '').slice(0, 14) || 'Oyuncu'; try { localStorage.setItem('doors3d.name', myName); } catch (e) {}
  if (typeof THREE === 'undefined') { alert('3D motoru yüklenemedi (internet / CDN). Sayfayı yenile.'); return; }
  $('title').style.display = 'none'; Snd.init(); G.initGL(); G.elev = Ents.buildElevator(); G.scene.add(G.elev.group); Snd.setVol({ master: G.S.master, sfx: G.S.sfx, music: G.S.music });
  toHotel();
};
$('inName').addEventListener('keydown', e => { if (e.key === 'Enter') $('bStart').click(); });

// ---------- ayarlar menüsü ----------
const SL = [['sMaster', 'master', 'vMaster', v => Math.round(v * 100) + '%'], ['sSfx', 'sfx', 'vSfx', v => Math.round(v * 100) + '%'], ['sMusic', 'music', 'vMusic', v => Math.round(v * 100) + '%'], ['sSens', 'sens', 'vSens', v => (+v).toFixed(2)], ['sExpo', 'expo', 'vExpo', v => (+v).toFixed(2)], ['sFov', 'fov', 'vFov', v => Math.round(v)]];
SL.forEach(([id, key, vid, fmt]) => { const el = $(id); el.oninput = () => { G.S[key] = +el.value; $(vid).textContent = fmt(+el.value); G.saveS(); G.applySettings(); }; });
$('sGfx').onchange = e => { G.S.gfx = +e.target.value; G.saveS(); G.applySettings(); };
function drawKeys() {
  const box = $('keysBox'); box.innerHTML = '';
  for (const a in G.BIND_NAMES) { const d = document.createElement('div'); d.className = 'row'; d.style.margin = '2px 0'; d.innerHTML = '<span>' + G.BIND_NAMES[a] + '</span>'; const b = document.createElement('button'); b.textContent = G.keyName(G.S.binds[a]);
    b.onclick = () => { b.textContent = '…tuşa bas'; G.rebind = code => { G.rebind = null; if (code !== 'Escape') { G.S.binds[a] = code; G.saveS(); } drawKeys(); }; }; d.appendChild(b); box.appendChild(d); }
}
function showPause() {
  SL.forEach(([id, key, vid, fmt]) => { $(id).value = G.S[key]; $(vid).textContent = fmt(G.S[key]); }); $('sGfx').value = G.S.gfx; drawKeys();
  $('pause').style.display = 'flex'; G.paused = true;
}
function hidePause() { $('pause').style.display = 'none'; G.paused = false; G.rebind = null; }
G.onLockChange = locked => {
  if (locked) { hidePause(); return; }
  if (['hotel', 'wait', 'descend', 'play'].includes(G.mode) && !G.modalOpen && !dlgOpen) showPause();
};
$('bResume').onclick = () => { hidePause(); G.lock(); };
$('bQuit').onclick = () => { G.send({ t: 'cancel' }); hidePause(); toHotel(); };

G.onKey = (code, e) => {
  if (G.modalOpen && G.modalKey) { G.modalKey(code); return; }
  if (G.paused || dlgOpen || G.mode === 'title') return;
  if (Pl.dead && Pl.spec) { if (code === G.S.binds.use || code === 'ArrowRight' || code === 'ArrowLeft') pickSpec(code === 'ArrowLeft' ? -1 : 1); return; }
  if (G.mode === 'play' && !Pl.dead) { if (code === G.S.binds.item1) G.toggleSlot(0); else if (code === 'Digit2') G.toggleSlot(1); else if (code === 'Digit3') G.toggleSlot(2); else if (code === 'Digit4') G.toggleSlot(3); }
  if (code === G.S.binds.use && !Pl.dead) G.use();
};

// ---------- ana tick ----------
function aliveRemotes() { return [...remotes.entries()].filter(e => !e[1].dead).map(e => e[0]); }
function pickSpec(dir) {
  const a = aliveRemotes(); if (!a.length) { G.spec = null; return; }
  let k = G.spec ? a.indexOf(G.spec.i) : -1; k = k < 0 ? 0 : (k + dir + a.length) % a.length; G.spec = { i: a[k] };
}
G.startSpectate = () => { Pl.spec = true; G.spec = null; pickSpec(1); $('spec').style.display = 'block'; G.msg('Arkadaşlarını izliyorsun — E / ← →: oyuncu değiştir', 4000); };
G.remoteInfo = () => [...remotes.values()].map(r => ({ x: r.av.group.position.x, z: r.av.group.position.z, n: r.n, v: r.v, dead: r.dead }));
function updRemotes(dt) {
  remotes.forEach((r, i) => {
    const g = r.av.group, ox = g.position.x, oz = g.position.z;
    g.position.x += (r.tx - g.position.x) * Math.min(1, dt * 10); g.position.z += (r.tz - g.position.z) * Math.min(1, dt * 10); g.position.y = Math.max(0, r.ty);
    r.v += (Math.hypot(g.position.x - ox, g.position.z - oz) / Math.max(dt, 1e-3) - r.v) * Math.min(1, dt * 6);
    let dy = r.yaw - r.ysm; while (dy > Math.PI) dy -= 6.283; while (dy < -Math.PI) dy += 6.283; r.ysm += dy * Math.min(1, dt * 10); g.rotation.y = r.ysm + Math.PI;
    r.av.update(dt, r.pitch); r.av.setDead(r.dead);
    g.visible = !r.h && !(Pl.spec && G.spec && G.spec.i === i) && !(G.mode === 'play' && r.seen && Math.abs(r.n - G.cur) > 2);
  });
}
function hud(dt) {
  $('hp').firstElementChild.style.width = clamp(Pl.hp, 0, 100) + '%';
  G.dmgFlash = Math.max(0, G.dmgFlash - dt * 1.6); $('flash').style.opacity = Math.min(1, G.dmgFlash);
  let h = ''; remotes.forEach(r => { h += '<div class="m">' + r.name + (r.dead ? ' ☠' : '') + '<div class="bar"><div style="width:' + (r.dead ? 0 : clamp(r.hp, 0, 100)) + '%"></div></div></div>'; });
  if (h !== lastCount) { $('team').innerHTML = h; lastCount = h; }
  if (Pl.dead && Pl.spec) { const t = G.spec && remotes.get(G.spec.i); $('spec').textContent = t ? 'İZLİYORSUN: ' + t.name + '  ·  E / ← →: sonraki oyuncu' : 'Herkes öldü…'; }
}
G.tick = dt => {
  const mode = G.mode; if (mode === 'title') return;
  // asansör animasyonu
  const el = G.elev; if (el) { const cur = el.open, nx = cur + clamp(elevTarget - cur, -dt * .7, dt * .7); if (nx !== cur) el.setOpen(nx); }
  const R0 = G.rooms.get(0); if (R0 && (mode === 'hotel' || mode === 'wait' || mode === 'descend')) { const s = R0.solids.find(q => q.id === 'elev'); if (s) { const off = el.open > .5; if (s.off !== off) { s.off = off; G.solidsDirty = true; } } }
  // asansör içindeyken diyalog
  if (mode === 'hotel' && el.open > .9 && Pl.z > .9 && Math.abs(Pl.x) < 1 && !dlgShown && !dlgOpen && !G.paused) { dlgShown = true; openDlg(); }
  if (mode === 'hotel' && el.open > .9 && Pl.z < -4 && elevTarget === 1) { elevTarget = 0; dlgShown = false; Snd.S.elevDoorClose(); }
  if (mode === 'descend') { descT += dt; G.shake = Math.max(G.shake, .35 + .1 * Math.sin(descT * 3)); const f = Math.min(9, Math.floor(descT / 1.1)); const tx = f < 1 ? 'G' : 'B' + f; if (el.txt !== tx) { el.txt = tx; el.setNumber(tx); if (f > 0) Snd.S.elevClick(); } }
  const can = ['hotel', 'wait', 'descend', 'play'].includes(mode) && !Pl.dead && !G.hidden && !G.paused && !G.modalOpen && !dlgOpen;
  let mv = { moving: false };
  if (can) mv = G.movePlayer(dt); else { Pl.vx = Pl.vz = 0; }
  if (mode === 'play') G.locateCur();
  if (mv.moving && !G.hidden) { stride += mv.mv; const lim = mv.sneak ? 2.6 : 1.7; if (stride > lim) { stride = 0; const R = G.room(), tile = R && (R.plan.kind === 'hotel' || R.plan.kind === 'library' || Pl.lvl === 1 || (R.outdoor && Pl.z < R.plan.zF)); if (!mv.sneak) { if (mv.onStairs) Snd.S.stairStep(false); else Snd.S.step(tile ? 'tile' : 'carpet', false); } } }
  G.playTick(dt); G.updateRooms(dt);
  // izleyici: ölü oyuncu seçili arkadaşın kamerasına bağlanır
  if (Pl.dead && Pl.spec && mode === 'play') {
    if (!G.spec || !remotes.get(G.spec.i) || remotes.get(G.spec.i).dead) pickSpec(1);
    const t = G.spec && remotes.get(G.spec.i);
    if (t) { const g = t.av.group; Pl.x = g.position.x; Pl.z = g.position.z; Pl.y = g.position.y; Pl.lvl = g.position.y < -1.5 ? 1 : 0; G.specView = { x: g.position.x, y: g.position.y, z: g.position.z, yaw: t.ysm, pitch: t.pitch }; } else G.specView = null;
  }
  const R = G.room(), dark = !!(R && (R.plan.dark || R.plan.kind === 'seek')) || Pl.lvl === 1;
  const out = !!(R && R.outdoor && Pl.z < R.plan.zF + .8 && Pl.lvl === 0);
  G.setAtmos(dark && !out, out); G.updateRain(dt, out); Snd.setRain(out ? 1 : (R && R.plan.windows && R.plan.windows.length) ? .2 : mode === 'hotel' ? .14 : 0);
  G.updateLights(dt, G.flicker); G.camUpdate(dt); lobT -= dt; if (mode === 'hotel' && lobT <= 0) { lobT = .1; G.send({ t: 'lpos', x: +Pl.x.toFixed(2), z: +Pl.z.toFixed(2), yaw: +G.yaw.toFixed(2) }); }
  updLobby(dt);
  // etkileşim ipucu
  const pr = $('prompt'); const tg = can || G.hidden ? G.target() : null;
  if (tg && !G.modalOpen) { pr.textContent = tg.t.replace('E:', G.keyName(G.S.binds.use) + ':'); pr.style.display = 'block'; } else pr.style.display = 'none';
  updRemotes(dt); hud(dt);
  if (mode === 'play' && !Pl.dead) { sendT -= dt; if (sendT <= 0) { sendT = .08; G.send({ t: 'state', x: +Pl.x.toFixed(2), y: +Pl.y.toFixed(2), z: +Pl.z.toFixed(2), yaw: +G.yaw.toFixed(2), p: +G.pitch.toFixed(2), hp: Math.round(Pl.hp), n: G.cur, h: G.hidden ? 1 : 0 }); } }
};
$('gl').addEventListener('click', () => { if (!G.locked && !G.paused && !dlgOpen && !G.modalOpen && ['hotel', 'wait', 'descend', 'play'].includes(G.mode)) G.lock(); });
// hata ayıklama
window.__DOORS = { G, Plan, World };
})();

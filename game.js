{
const $ = id => document.getElementById(id), cv = $('cv'), c = cv.getContext('2d');
const calm = matchMedia('(prefers-reduced-motion: reduce)').matches;
const load = k => { try { return localStorage.getItem(k); } catch { return null; } };
const save = (k, v) => { try { localStorage.setItem(k, v); } catch {} };
const num = (n, d = 0) => n.toFixed(d); // con punto decimal
// Textos: txt tiene los del idioma elegido. La primera vez se usa el del teléfono.
let lang = load('periapsis.idioma') || (/^es/i.test(navigator.language) ? 'es' : 'en'), txt = TEXT[lang] || TEXT.en;
const ly = n => `${num(n, 1)} <small>${txt.lightYears}</small>`;
const INK = '#fbeed3', BG = '#1f242f', HOT = '#ff6f4e', GAS = '#8fe0c8';
let W = 1, H = 1, z = 1, dpr = 1, g, mode = 'menu', cam = { x: 0, y: 0 }, bits = [], eggs = [], waves = [], acc = 0, last = 0, msgT = 0, overAt = 0;
let best = +load('periapsis.al') || 0, mute = load('periapsis.mute') === '1';
let mis = {}; try { mis = JSON.parse(load('periapsis.misiones')) || {}; } catch {}
const starRow = n => [1, 2, 3].map(i => `<svg viewBox="0 0 24 24" class="${i > n ? 'no' : ''}"><path d="M12 2l3 6.6 7.2.8-5.4 4.8 1.6 7.1L12 17.7l-6.4 3.6 1.6-7.1L1.8 9.4 9 8.6z"/></svg>`).join('');
const inp = { l: 0, r: 0, f: 0, b: 0 };

const stars = Array.from({ length: 130 }, (_, i) => ({ x: Math.random(), y: Math.random(), r: .5 + Math.random() * 1.3, d: .05 + (i % 3) * .09 }));
function size() {
  dpr = Math.min(2, devicePixelRatio || 1); W = $('stage').clientWidth; H = $('stage').clientHeight;
  const w = Math.round(W * dpr), h = Math.round(H * dpr); if (cv.width !== w || cv.height !== h) { cv.width = w; cv.height = h; } // cambiar el tamaño borra el dibujo
}
const ro = new ResizeObserver(size); ro.observe($('stage')); size();

/* ---- Sonido ---- */
let au, hiss;
function audio() {
  if (au) { au.resume?.(); return; }
  try {
    au = new (window.AudioContext || window.webkitAudioContext)();
    const n = au.createBuffer(1, au.sampleRate, au.sampleRate), d = n.getChannelData(0);
    for (let i = 0; i < d.length; i++) d[i] = Math.random() * 2 - 1;
    const src = au.createBufferSource(); src.buffer = n; src.loop = true;
    const f = au.createBiquadFilter(); f.type = 'bandpass'; f.frequency.value = 2600; f.Q.value = .6;
    hiss = au.createGain(); hiss.gain.value = 0; src.connect(f).connect(hiss).connect(au.destination); src.start();
  } catch { au = null; }
}
function tone(fr, at = 0, len = .16, type = 'triangle', v = .12) {
  if (!au || mute) return;
  const o = au.createOscillator(), q = au.createGain(), t = au.currentTime + at;
  o.type = type; o.frequency.setValueAtTime(fr, t); if (type === 'sawtooth') o.frequency.exponentialRampToValueAtTime(30, t + len);
  q.gain.setValueAtTime(v, t); q.gain.exponentialRampToValueAtTime(.001, t + len); o.connect(q).connect(au.destination); o.start(t); o.stop(t + len);
}
// "Chirp" de dos astros que caen en espiral: la frecuencia sube como (tiempo que falta)^(-3/8), igual que en la señal de LIGO.
function chirp() {
  if (!au || mute) return;
  const o = au.createOscillator(), q = au.createGain(), t = au.currentTime + .4, T = 1.3, N = 200, F = new Float32Array(N), V = new Float32Array(N);
  for (let i = 0; i < N; i++) { const k = (1.004 - i / (N - 1)) ** -.375; F[i] = 130 * k; V[i] = .035 * k; }
  o.type = 'triangle'; o.frequency.setValueCurveAtTime(F, t, T); q.gain.setValueAtTime(0, au.currentTime); q.gain.setValueCurveAtTime(V, t, T); q.gain.setTargetAtTime(0, t + T + .01, .03);
  o.connect(q).connect(au.destination); o.start(t); o.stop(t + T + .3);
}
const beethoven = () => [[392, 0], [392, .2], [392, .4], [311, .6, .7], [349, 1.5], [349, 1.7], [349, 1.9], [294, 2.1, .9]].forEach(([f, at, len = .17]) => tone(f, at, len, 'triangle', .1)); // la Quinta va en el disco de las Voyager
const sfx = { found: () => { tone(587, 0, .3, 'sine', .1); tone(880, .12, .45, 'sine', .08); }, warn: () => { tone(330); tone(330, .16); }, pass: () => tone(520), tank: () => { tone(620); tone(830, .08); }, lap: () => [523, 659, 784, 1046].forEach((f, i) => tone(f, i * .08, .25)), dead: () => tone(190, 0, .6, 'sawtooth', .2) };

/* ---- Estado ---- */
function say(t, bad, secs = 1.8) { $('msg').textContent = t; $('msg').className = bad ? 'bad' : ''; msgT = secs; }
// Consejos: cada uno sale cuando sirve, una vez por viaje, y deja de salir después de tres viajes.
let seen = {}; try { seen = JSON.parse(load('periapsis.consejos')) || {}; } catch {}
const TIPS = [
  ['mantener', () => true],
  ['puntos', () => true],
  ['vuelta', () => !g.m && !g.laps && g.gas < .6],
  ['aro', () => !g.m && g.dom.i && Math.hypot(g.s.x - g.dom.x, g.s.y - g.dom.y) < Math.sqrt(g.dom.gm / Core.JET)]];
function teach() {
  g.told ??= {}; const t = TIPS.find(([id, when]) => !g.told[id] && !(seen[id] >= 3) && when()); if (!t) return;
  g.told[t[0]] = true; seen[t[0]] = (seen[t[0]] || 0) + 1; save('periapsis.consejos', JSON.stringify(seen)); say(txt.tip[t[0]], false, 3.2);
}
function show() {
  const h = H; $('pad').hidden = mode === 'menu' || mode === 'list'; size(); // los controles aparecen recién al arrancar
  if (mode === 'play') cam.y += (h - H) / 2 / z; // al achicarse la vista, el planeta no salta
  $('menu').hidden = mode !== 'menu'; $('over').hidden = mode !== 'over'; $('paused').hidden = mode !== 'pause'; $('list').hidden = mode !== 'list'; $('brief').hidden = mode !== 'brief';
  $('hud').hidden = mode === 'list'; $('info').style.visibility = mode === 'menu' || mode === 'over' ? 'hidden' : ''; $('bpause').style.visibility = mode === 'play' ? '' : 'hidden'; $('blang').hidden = mode !== 'menu';
}
function fresh(open) { g = Core[open ? 'newFree' : 'newGame'](Math.random() * 2 ** 31 | 0); g.mark = open ? 0 : best; cam.x = 0; cam.y = 0; bits = []; eggs = []; waves = []; acc = 0; clearInput(); }
function start() { audio(); if (g.m || mode !== 'menu') fresh(); mode = 'play'; show(); say(txt.msg.launch, false, 4); }
function roam() { audio(); fresh(true); mode = 'play'; show(); say(txt.msg.roam, false, 4); } // mundo libre
function home() { fresh(); mode = 'menu'; $('msg').textContent = ''; show(); }
function list() {
  if (g.m || g.dead) fresh();
  $('ms').innerHTML = Core.MISSIONS.map((m, k) => `<button data-m="${k}"><b>${txt.mission[m.id].name}</b><span>${txt.mission[m.id].goal}</span><div class="st" role="img" aria-label="${txt.over.stars(mis[m.id] || 0)}">${starRow(mis[m.id] || 0)}</div></button>`).join('');
  $('msg').textContent = ''; mode = 'list'; show();
}
function brief(k) {
  const m = Core.MISSIONS[k]; g = Core.newMission(k); bits = []; eggs = []; waves = []; acc = 0; clearInput(); $('msg').textContent = ''; [cam.x, cam.y] = m.view;
  const q = txt.mission[m.id]; $('bn').textContent = q.name; $('bg1').textContent = q.goal; $('bh').textContent = q.hint; mode = 'brief'; show();
}
function go() { audio(); mode = 'play'; show(); } // arranca la misión
function retry() { const k = g.k; if (g.m) { brief(k); go(); } else if (g.open) roam(); else start(); }
function win() {
  const m = g.m, n = g.won, left = Math.round(g.gas * 100); mode = 'over'; overAt = performance.now(); clearInput(); m.id === 'soles' ? chirp() : sfx.lap();
  if (n > (mis[m.id] || 0)) { mis[m.id] = n; save('periapsis.misiones', JSON.stringify(mis)); }
  $('why').textContent = txt.over.won; $('fst').innerHTML = starRow(n);
  $('sum').textContent = txt.over.gasLeft(left) + (n < 3 ? ' ' + txt.over.nextStar(Math.round(m.stars[n - 1] * 100)) : '') + (m.id === 'soles' ? '\n' + txt.egg.wave : '');
  finish();
}
function finish() { // qué botones van en la pantalla final
  const w = !!g.won, m = !!g.m;
  $('fst').hidden = !w; $('fin').hidden = m; $('bnext').hidden = !w || g.k + 1 >= Core.MISSIONS.length;
  $('bagain').className = w && !$('bnext').hidden ? 'go alt' : 'go'; $('bout').textContent = m ? txt.menu.missions : txt.menu.home;
  setTimeout(() => { if (mode === 'over') show(); }, 650);
}
function pause() { if (mode === 'play') { mode = 'pause'; $('bquit').textContent = g.m ? txt.menu.missions : txt.menu.home; clearInput(); show(); } }
function resume() { if (mode === 'pause') { audio(); mode = 'play'; last = 0; show(); } }
function clearInput() {  for (const k in inp) inp[k] = 0; document.querySelectorAll('#keys button').forEach(b => b.classList.remove('on')); }
const found = () => `${g.found} <small>${txt.over.found(g.found)}</small>`;
const reached = () => Math.floor(Core.dist(g) * 10) / 10;
const markY = () => (g.mark + .1) * Core.LY + 90; // recién ahí el número en pantalla lo supera
function record() { // guarda la distancia si es récord; también al salir o reiniciar desde la pausa
  const far = reached(); if (g.m || g.open || far <= best) return false;
  best = far; save('periapsis.al', best); return true;
}
function die() {
  mode = 'over'; overAt = performance.now(); clearInput(); sfx.dead(); try { navigator.vibrate?.(120); } catch {}
  const far = reached(), rec = record();
  if (g.deadKind !== 'lost') for (let i = 0; i < 46; i++) { const a = Math.random() * 6.28, v = 15 + Math.random() * 95; bits.push({ x: g.s.x, y: g.s.y, vx: Math.cos(a) * v, vy: Math.sin(a) * v, l: 1.3, m: 1.3, r: 1 + Math.random() * 3, c: i % 3 ? HOT : INK }); }
  $('why').textContent = txt.crash[g.dead];
  $('fin').innerHTML = ly(far);
  $('sum').innerHTML = txt.over.trip(g.passed, g.laps) + '\n' + (rec ? `<b>${txt.over.newRecord}</b>` : txt.over.record(num(best, 1)));
  if (g.m) $('sum').textContent = txt.mission[g.m.id].goal + '.';
  if (g.open) { $('fin').innerHTML = found(); $('sum').textContent = txt.over.farthest(num(Math.max(0, g.top - 90) / Core.LY, 1)); }
  finish(); $('msg').textContent = '';
}

/* ---- Controles ---- */
function press(k, on, el) {
  if (on && mode === 'menu') start(); else if (on && mode === 'brief') go();
  if (on && mode !== 'play') return;
  if (on) audio(); // iOS puede suspender el audio
  inp[k] = on ? 1 : 0; (el || document.querySelector(`[data-k=${k}]`)).classList.toggle('on', !!on);
}
document.querySelectorAll('#keys button').forEach(b => {
  b.addEventListener('pointerdown', e => { e.preventDefault(); try { b.setPointerCapture(e.pointerId); } catch {} press(b.dataset.k, 1, b); });
  for (const n of ['pointerup', 'pointercancel', 'lostpointercapture']) b.addEventListener(n, () => press(b.dataset.k, 0, b));
});
const KEY = { ArrowLeft: 'l', a: 'l', ArrowRight: 'r', d: 'r', ArrowUp: 'f', w: 'f', ArrowDown: 'b', s: 'b' };
addEventListener('keydown', e => {
  const k = KEY[e.key] || KEY[e.key.toLowerCase()];
  if (k) { e.preventDefault(); if (!e.repeat) press(k, 1); return; }
  if (e.key === 'Escape' || e.key === 'p') mode === 'pause' ? resume() : pause();
  if ((e.key === ' ' || e.key === 'Enter') && !e.repeat && e.target.tagName !== 'BUTTON') { e.preventDefault(); if (mode === 'pause') resume(); else if (mode === 'menu') start(); else if (mode === 'brief') go(); else if (mode === 'over') $('bnext').hidden ? again() : next(); }
});
addEventListener('keyup', e => { const k = KEY[e.key] || KEY[e.key.toLowerCase()]; if (k) press(k, 0); });
const late = () => performance.now() - overAt > 800;
const again = () => { if (late()) retry(); }, next = () => { if (late()) brief(g.k + 1); };
$('bgo').onclick = start; $('bfree').onclick = roam; $('bmis').onclick = list; $('bback').onclick = home; $('bstart').onclick = go;
$('ms').onclick = e => { const b = e.target.closest('button'); if (b) brief(+b.dataset.m); };
$('bagain').onclick = again; $('bnext').onclick = next; $('bout').onclick = () => { if (late()) g.m ? list() : home(); };
$('bres').onclick = resume; $('bretry').onclick = () => { record(); retry(); }; $('bquit').onclick = () => { record(); g.m ? list() : home(); }; $('bpause').onclick = pause; $('blist').onclick = list;
const drawMute = () => { $('wave').style.display = mute ? 'none' : ''; $('bsnd').setAttribute('aria-label', mute ? txt.button.unmute : txt.button.mute); };
$('bsnd').onclick = () => { mute = !mute; save('periapsis.mute', mute ? 1 : 0); drawMute(); }; drawMute();
// Idioma: escribe los textos fijos de la página. Los demás se piden a txt cuando hacen falta.
function speak() {
  const at = k => k.split('.').reduce((o, q) => o[q], txt);
  document.documentElement.lang = lang; $('blang').textContent = lang === 'es' ? 'EN' : 'ES'; drawMute();
  for (const e of document.querySelectorAll('[data-t]')) e.textContent = at(e.dataset.t);
  for (const e of document.querySelectorAll('[data-aria]')) e.setAttribute('aria-label', at(e.dataset.aria));
}
$('blang').onclick = () => { lang = lang === 'es' ? 'en' : 'es'; txt = TEXT[lang]; save('periapsis.idioma', lang); speak(); if (isFull()) $('bfull').setAttribute('aria-label', txt.button.exitFullscreen); }; speak();
// Pantalla completa: los iPhone no la permiten en páginas web, ahí el botón no aparece.
const root = document.documentElement, askFull = root.requestFullscreen || root.webkitRequestFullscreen;
const isFull = () => document.fullscreenElement || document.webkitFullscreenElement;
const installed = matchMedia('(display-mode: fullscreen)').matches; // abierta como app ya ocupa toda la pantalla
$('bfull').hidden = !(!installed && askFull && (document.fullscreenEnabled || document.webkitFullscreenEnabled));
const noFull = () => say(txt.msg.noFullscreen, true, 3);
$('bfull').onclick = async () => {
  if (!isFull()) setTimeout(() => isFull() || noFull(), 1500); // algunos navegadores ignoran el pedido sin avisar
  try { await (isFull() ? (document.exitFullscreen || document.webkitExitFullscreen).call(document) : askFull.call(root)); }
  catch { noFull(); }
};
for (const n of ['fullscreenerror', 'webkitfullscreenerror']) document.addEventListener(n, noFull);
for (const n of ['fullscreenchange', 'webkitfullscreenchange']) document.addEventListener(n, () => {
  $('fpath').setAttribute('d', isFull() ? 'M9 4v5H4M20 9h-5V4M15 20v-5h5M4 15h5v5' : 'M4 9V4h5M15 4h5v5M20 15v5h-5M9 20H4v-5');
  $('bfull').setAttribute('aria-label', isFull() ? txt.button.exitFullscreen : txt.button.fullscreen);
});
addEventListener('blur', pause); document.addEventListener('visibilitychange', () => document.hidden && pause());
addEventListener('contextmenu', e => e.preventDefault());
document.addEventListener('touchmove', e => e.target.closest?.('#ms') || e.preventDefault(), { passive: false });

/* ---- Dibujo ---- */
const PAL = { rock: [['#e2714f', '#b34a3a', '#f3a277'], ['#5fa8a0', '#3b7d80', '#a6d6bf'], ['#d99a4a', '#a96a34', '#f2c983'], ['#c97b86', '#96505f', '#eeb0ac']],
  gas: [['#e8b56a', '#c9803f', '#f7dca4'], ['#e59a86', '#bf6457', '#f8cdb4'], ['#8fbcb0', '#5c8f8c', '#cfe6d2'], ['#d8a7a0', '#a86a70', '#f3d6c4']],
  moon: [['#d8ceb8', '#a89d8c', '#f2ead6']], ast: [['#a78f7c', '#7a6558', '#cdb7a0']], comet: [['#cfe3e6', '#8fb0ba', '#ffffff']],
  earth: [['#3f86b5', '#7fb573', '#a9d8ea']], luna: [['#f4f2ec', '#d3d0c8', '#ffffff']] };
// Contornos muy simplificados, en [longitud, latitud], para ver la Tierra con Sudamérica de frente.
const LAND = [
  [[-80, 0], [-77, 8], [-72, 12], [-62, 10], [-51, 4], [-44, -2], [-35, -6], [-39, -15], [-41, -22], [-48, -26], [-54, -34], [-58, -38], [-65, -42], [-67, -50], [-68, -55], [-74, -51], [-73, -38], [-70, -20], [-77, -13]],
  [[-77, 8], [-83, 9], [-92, 15], [-105, 20], [-112, 28], [-122, 37], [-125, 49], [-150, 60], [-125, 70], [-95, 72], [-80, 64], [-64, 60], [-56, 52], [-66, 44], [-75, 36], [-81, 30], [-83, 29], [-90, 30], [-97, 26], [-96, 19], [-88, 21], [-84, 12]],
  [[-17, 14], [-13, 27], [-6, 35], [10, 37], [30, 31], [40, 14], [50, 11], [40, -4], [34, -22], [20, -35], [13, -22], [9, 0], [5, 5], [-8, 5]],
  [[-45, 60], [-52, 68], [-60, 76], [-35, 83], [-20, 75]], [[-9, 38], [-2, 44], [-4, 48], [8, 54], [30, 60], [40, 45], [20, 38], [0, 38]]];
const globe = ([lon, lat], R) => { // proyección ortográfica centrada en 52° O, 14° S; lo que queda del otro lado se apoya en el borde
  const q = Math.PI / 180, l = (lon + 52) * q, f = lat * q, f0 = -14 * q, x = Math.cos(f) * Math.sin(l), y = Math.cos(f0) * Math.sin(f) - Math.sin(f0) * Math.cos(f) * Math.cos(l), front = Math.sin(f0) * Math.sin(f) + Math.cos(f0) * Math.cos(f) * Math.cos(l) > 0, k = front ? R : R * 1.05 / Math.hypot(x, y);
  return [x * k, -y * k];
};
const cache = new WeakMap();
function sprite(b) { // cada astro se pinta una sola vez y después se copia
  const q = 3, R = b.R, S = Math.ceil(R * 2 + 6), k = document.createElement('canvas'); k.width = k.height = S * q;
  const x = k.getContext('2d'); x.scale(q, q); x.translate(S / 2, S / 2);
  const P = PAL[b.is && PAL[b.is] ? b.is : b.kind] || PAL.rock, p = P[b.hue % P.length], rnd = n => { const v = Math.sin((b.id + n) * 9173.3) * 4375.5; return v - Math.floor(v); };
  const disc = (X, Y, r, f) => { x.fillStyle = f; x.beginPath(); x.arc(X, Y, r, 0, 7); x.fill(); };
  if (b.kind === 'ast' || b.kind === 'comet') { x.beginPath(); for (let i = 0; i < 9; i++) { const a = i / 9 * 6.283, r = R * (.85 + rnd(i) * .28); x.lineTo(Math.cos(a) * r, Math.sin(a) * r); } x.closePath(); x.fillStyle = p[0]; x.fill(); x.clip(); }
  else { disc(0, 0, R, p[0]); x.save(); x.beginPath(); x.arc(0, 0, R, 0, 7); x.clip(); }
  if (b.is === 'earth') {
    x.fillStyle = x.strokeStyle = p[1]; x.lineWidth = R * .05; x.lineJoin = 'round'; for (const m of LAND) { x.beginPath(); for (const q of m) x.lineTo(...globe(q, R)); x.closePath(); x.fill(); x.stroke(); }
    x.fillStyle = '#f4f2ec'; for (const [y, w, h] of [[-R, .42, .1], [R * .99, .62, .14]]) { x.beginPath(); x.ellipse(0, y, R * w, R * h, 0, 0, 7); x.fill(); }
    x.strokeStyle = '#ffffffb8'; x.lineCap = 'round'; x.lineWidth = R * .075; for (const [i, j, w] of [[-.72, -.12, .3], [.12, -.42, .4], [.28, .5, .42], [-.6, .52, .26]]) { x.beginPath(); x.moveTo(i * R, j * R); x.quadraticCurveTo((i + w / 2) * R, (j - .07) * R, (i + w) * R, j * R); x.stroke(); } x.lineCap = 'butt';
  } else if (b.kind === 'gas') for (let i = 0; i < 7; i++) {
    const y = -R + (i + .3 + rnd(i) * .5) * R * 2 / 7, h = R * (.06 + rnd(i + 9) * .13);
    x.fillStyle = i % 2 ? p[1] : p[2]; x.globalAlpha = .75; x.beginPath(); x.moveTo(-R, y); x.bezierCurveTo(-R / 3, y + h, R / 3, y - h, R, y); x.lineTo(R, y + h); x.bezierCurveTo(R / 3, y + h * .4, -R / 3, y + h * 2, -R, y + h); x.fill(); x.globalAlpha = 1;
    if (i === 4) { x.fillStyle = p[1]; x.beginPath(); x.ellipse(-R * .25, y, R * .2, R * .1, 0, 0, 7); x.fill(); }
  } else {
    for (let i = 0; i < 6; i++) { const a = rnd(i) * 6.28, r = rnd(i + 7) * R * .8, s = R * (.1 + rnd(i + 3) * .2); if (b.kind === 'rock') { x.fillStyle = i % 2 ? p[1] : p[2]; x.globalAlpha = .7; x.beginPath(); x.ellipse(Math.cos(a) * r, Math.sin(a) * r, s * 1.9, s, rnd(i + 5) - .5, 0, 7); x.fill(); x.globalAlpha = 1; } else { disc(Math.cos(a) * r, Math.sin(a) * r, s, p[1]); } }
    if (b.kind === 'rock') { x.fillStyle = '#fbeed3cc'; x.beginPath(); x.ellipse(0, -R, R * .5, R * .17, 0, 0, 7); x.fill(); }
  }
  x.fillStyle = '#0a1f2399'; x.beginPath(); x.rect(-S, -S, 2 * S, 2 * S); x.moveTo(R * .78, -R * .3); x.arc(-R * .3, -R * .3, R * 1.08, 0, 2 * Math.PI); x.fill('evenodd');
  x.strokeStyle = p[2]; x.lineWidth = Math.max(1, R * .05); x.beginPath(); x.arc(0, 0, R - x.lineWidth / 2, 2.7, 5.1); x.stroke();
  return { k, S };
}
const X = x => W / 2 + (x - cam.x) * z, Y = y => H / 2 - (y - cam.y) * z;
const circ = (x, y, r) => { c.beginPath(); c.arc(x, y, Math.max(0, r), 0, 7); };
function halo(b) { // aro: ahí la gravedad iguala a un chorro
  const r = Math.sqrt(b.gm / Core.JET) * z, x = X(b.x), y = Y(b.y); if (r < b.R * z * 1.15) return;
  const col = b.kind === 'star' || b.kind === 'dwarf' ? '255,205,120' : b.kind === 'hole' ? '255,111,78' : '143,224,200';
  c.strokeStyle = `rgba(${col},.32)`; c.lineWidth = 1; circ(x, y, r); c.stroke();
}
// Pozos de gravedad: el fondo se oscurece según la gravedad de cada punto (suma de GM/r², en escala logarítmica).
// Se calcula en una imagen chica, un punto cada WELL píxeles, y se agranda suavizada.
const WELL = 6, well = document.createElement('canvas'), wx = well.getContext('2d'); let wi;
function wells() {
  const w = Math.ceil(W / WELL) + 1, h = Math.ceil(H / WELL) + 1, ms = g.bodies.filter(b => b.gm).map(b => [X(b.x) / WELL, Y(b.y) / WELL, b.gm * (z / WELL) ** 2, (b.R * z / WELL) ** 2]);
  if (!wi || wi.width !== w || wi.height !== h) { well.width = w; well.height = h; wi = wx.createImageData(w, h); }
  for (let j = 0, o = 3; j < h; j++) for (let i = 0; i < w; i++, o += 4) {
    let a = 0; for (const m of ms) { const dx = m[0] - i - .5, dy = m[1] - j - .5; a += m[2] / Math.max(dx * dx + dy * dy, m[3]); }
    wi.data[o] = 158 * Math.max(0, Math.min(1, Math.log2(a / (Core.JET * .1)) / 5.6)); // empieza a 0,1 de la fuerza de un chorro y llega al máximo a unas 5 veces
  }
  wx.putImageData(wi, 0, 0); c.drawImage(well, 0, 0, w * WELL, h * WELL);
}
// Cometa: las colas crecen al acercarse a la estrella. La de gas apunta siempre en contra de ella; la de polvo se curva hacia atrás.
function tail(b) {
  const dx = b.x - b.sys.x, dy = b.y - b.sys.y, r = Math.hypot(dx, dy), k = Core.tailLen(b) / 190; if (!k) return;
  const x = X(b.x), y = Y(b.y), ux = dx / r, uy = -dy / r, s = Math.sign(b.o.w), L = 190 * k * z, R = b.R * z; // (sx, sy): sentido contrario al avance
  const sx = s * uy * -1, sy = s * ux, plume = (len, bend, wide, col, al) => {
    const ex = x + ux * len + sx * bend, ey = y + uy * len + sy * bend, mx = x + ux * len * .55 + sx * bend * .2, my = y + uy * len * .55 + sy * bend * .2;
    const q = c.createLinearGradient(x, y, ex, ey); q.addColorStop(0, `rgba(${col},${al * k})`); q.addColorStop(1, `rgba(${col},0)`); c.fillStyle = q;
    c.beginPath(); c.moveTo(x + sx * R, y + sy * R); c.quadraticCurveTo(mx + sx * wide * .6, my + sy * wide * .6, ex + sx * wide, ey + sy * wide); c.lineTo(ex - sx * wide, ey - sy * wide); c.quadraticCurveTo(mx - sx * wide * .6, my - sy * wide * .6, x - sx * R, y - sy * R); c.fill();
  };
  plume(L * .8, L * .38, 13 * z, '251,226,180', .5); plume(L, 0, 6 * z, '150,215,240', .75);
  const q = c.createRadialGradient(x, y, 0, x, y, R * 2.8); q.addColorStop(0, `rgba(215,245,250,${.7 * k})`); q.addColorStop(1, 'rgba(215,245,250,0)'); c.fillStyle = q; circ(x, y, R * 2.8); c.fill();
}
// Nebulosa: nubes de gas de color y vetas de polvo oscuro, pintadas una sola vez. Va por encima de la nave y de la trayectoria.
const FOG = [['143,88,122', '196,120,120'], ['58,120,128', '120,170,150'], ['88,84,150', '150,110,160']];
function cloud(n) {
  const x = X(n.x), y = Y(n.y), S = n.R * 2.7; if (y < -S * z / 2 || y > H + S * z / 2) return;
  let k = cache.get(n);
  if (!k) {
    k = document.createElement('canvas'); k.width = k.height = Math.ceil(S); cache.set(n, k); const q = k.getContext('2d'); q.translate(S / 2, S / 2);
    const rnd = i => { const v = Math.sin((n.id + i) * 9173.3) * 4375.5; return v - Math.floor(v); };
    const blob = (i, far, r, flat, col, al) => { // mancha difusa y estirada
      const a = rnd(i) * 6.283, d = Math.sqrt(rnd(i + 200)) * far * n.R, f = q.createRadialGradient(0, 0, 0, 0, 0, r * n.R);
      f.addColorStop(0, `rgba(${col},${al})`); f.addColorStop(.5, `rgba(${col},${al * .5})`); f.addColorStop(1, `rgba(${col},0)`);
      q.save(); q.translate(Math.cos(a) * d * 1.05, Math.sin(a) * d * .85); q.rotate(n.id * 6 + (rnd(i + 600) - .5) * 1.4); q.scale(1, flat); q.fillStyle = f; q.beginPath(); q.arc(0, 0, r * n.R, 0, 7); q.fill(); q.restore();
    };
    const [A, B] = FOG[n.hue];
    for (let i = 0; i < 34; i++) blob(i, .68, .4 + .25 * rnd(i + 400), .6, i % 3 ? A : B, .3);
    for (let i = 50; i < 66; i++) blob(i, .62, .3 + .25 * rnd(i + 400), .22, '20,18,30', .38);
    for (let i = 80; i < 92; i++) blob(i, .6, .28 + .2 * rnd(i + 400), .2, B, .3);
  }
  c.globalAlpha = .97;
  c.drawImage(k, x - S * z / 2, y - S * z / 2, S * z, S * z);
  c.globalAlpha = 1;
}
// Agujero negro: la sombra, la luz del disco doblada a su alrededor y el disco de canto por delante. Todo difuso y más
// brillante de un lado, el que gira hacia nosotros, como en la foto de M87. Se pinta una sola vez.
function hole(b) {
  const k = document.createElement('canvas'), q = k.getContext('2d'); k.width = k.height = 520; q.scale(52, 52); q.translate(5, 5); q.rotate(-.1); // unidad: el radio del agujero
  const blur = (r, stops) => { const f = q.createRadialGradient(0, 0, 0, 0, 0, r); for (const [p, col] of stops) f.addColorStop(p / r, col); q.fillStyle = f; q.beginPath(); q.arc(0, 0, r, 0, 7); q.fill(); };
  const streak = (r, flat, stops) => { q.save(); q.scale(1, flat); blur(r, stops); q.restore(); };
  const dim = a => { const f = q.createLinearGradient(-3, 0, 3, 0); f.addColorStop(0, 'rgba(0,0,0,0)'); f.addColorStop(1, `rgba(0,0,0,${a})`); q.globalCompositeOperation = 'destination-out'; q.fillStyle = f; q.fillRect(-5, -5, 10, 10); q.globalCompositeOperation = 'source-over'; };
  blur(4.6, [[0, 'rgba(255,120,60,.5)'], [2, 'rgba(255,110,55,.26)'], [4.6, 'rgba(200,60,30,0)']]);
  blur(2.7, [[1.2, 'rgba(255,225,170,0)'], [1.42, 'rgba(255,236,196,1)'], [1.62, 'rgba(255,170,90,.95)'], [1.95, 'rgba(240,95,45,.6)'], [2.7, 'rgba(180,50,30,0)']]);
  dim(.55);
  blur(1.42, [[0, '#000'], [1.24, '#000'], [1.42, 'rgba(0,0,0,0)']]);
  streak(4.7, .2, [[0, 'rgba(255,120,55,.75)'], [2.4, 'rgba(240,95,45,.5)'], [4.7, 'rgba(180,50,30,0)']]);
  streak(4.4, .085, [[0, 'rgba(255,246,224,1)'], [1.8, 'rgba(255,214,150,1)'], [3.2, 'rgba(255,150,75,.7)'], [4.4, 'rgba(230,80,40,0)']]);
  cache.set(b, k); return k;
}
/* ---- Sorpresas ---- Solo adornos: pasan por detrás de todo y no se chocan. */
const GUIDE = 42, VOYAGER = 80, isTwin = d => d.bodies[0].kind === 'star' && !!d.bodies[0].o;
function surprise(kind, vx, vy, up) { const side = Math.random() < .5 ? -1 : 1; eggs.push({ kind, x: cam.x + side * (W / 2 / z + 30), y: g.s.y + up, vx: -side * vx, vy, t: 0 });
  if (g.open) { const e = eggs[eggs.length - 1]; e.y = cam.y + 60; e.vx += g.s.vx * .6; e.vy = g.s.vy * .6; } } // ahí se puede ir para cualquier lado
function hatch(dt) {
  const far = Core.dist(g);
  if (far >= GUIDE && !g.guide) { g.guide = true; surprise('guide', 42, 60, 150); say(txt.egg.guide, false, 4); }
  if (far >= VOYAGER && !g.voyager) { g.voyager = true; surprise('voyager', 38, 62, 160); say(txt.egg.voyager, false, 4); beethoven(); }
  for (const e of eggs) { e.t += dt; e.x += e.vx * dt; e.y += e.vy * dt; } eggs = eggs.filter(e => e.t < 25);
  for (const w of waves) w.t += dt; waves = waves.filter(w => w.t < 3.5);
}
function egg(e) {
  c.save(); c.translate(X(e.x), Y(e.y)); c.scale(z, z);
  if (e.kind === 'guide') { // la Guía del autoestopista galáctico, con su consejo en la tapa
    c.rotate(-.18 + Math.sin(e.t * .7) * .22); const box = (x, y, w, h, r, f) => { c.fillStyle = f; c.beginPath(); c.roundRect ? c.roundRect(x, y, w, h, r) : c.rect(x, y, w, h); c.fill(); };
    box(-15, -20, 36, 46, 3, '#16263f'); box(-15, -19, 33, 43, 2, '#f4ead2'); c.strokeStyle = '#c9b896'; c.lineWidth = .7; for (const k of [0, 1.8, 3.6]) { c.beginPath(); c.moveTo(-14, 20.2 + k); c.lineTo(17.4, 20.2 + k); c.stroke(); } // contratapa y hojas
    box(-19, -23, 36, 42, 3, '#2f6fa3'); box(-19, -23, 6, 42, 2, '#234f7a'); // tapa y lomo
    c.font = '400 8.8px Righteous, system-ui, sans-serif'; c.textAlign = 'center'; c.fillStyle = '#ffd45e'; c.fillText("DON'T", 2, -10); c.fillText('PANIC', 2, 0);
    c.fillStyle = '#7fb573'; circ(2, 10, 5.2); c.fill(); c.strokeStyle = '#ffd45e'; c.lineWidth = 1.3; c.beginPath(); c.ellipse(2, 10, 9, 2.6, -.3, 0, 7); c.stroke(); // un planetita
  } else { // Voyager: antena, instrumentos y el disco de oro
    c.rotate(-.5 + e.t * .05); c.strokeStyle = '#c9b896'; c.lineWidth = 1.6; c.beginPath(); c.moveTo(0, 4); c.lineTo(-34, 14); c.moveTo(0, 4); c.lineTo(26, 16); c.moveTo(4, 4); c.lineTo(14, 26); c.stroke();
    c.fillStyle = '#8fa3ad'; c.fillRect(-38, 11, 8, 6); c.fillStyle = '#7a6558'; c.fillRect(22, 12, 11, 7);
    c.fillStyle = '#c9b896'; c.beginPath(); c.moveTo(-9, 0); c.lineTo(9, 0); c.lineTo(8, 9); c.lineTo(-8, 9); c.fill(); c.fillStyle = '#f2c44e'; circ(0, 4.8, 3.6); c.fill(); c.fillStyle = '#a97a1e'; circ(0, 4.8, .9); c.fill();
    c.fillStyle = INK; c.beginPath(); c.ellipse(0, -4, 17, 6, 0, 0, 7); c.fill(); c.fillStyle = '#d8ceb8'; c.beginPath(); c.ellipse(0, -5, 13, 3.8, 0, 0, 7); c.fill(); c.strokeStyle = '#c9b896'; c.lineWidth = 1.2; c.beginPath(); c.moveTo(-8, -5); c.lineTo(0, -14); c.lineTo(8, -5); c.stroke(); c.fillStyle = HOT; circ(0, -14, 1.8); c.fill();
  }
  c.restore();
}
function rose(x, y, R) { // la del Principito, bajo su campana
  c.save(); c.translate(x, y - R * .85); c.scale(R / 11, R / 11); c.strokeStyle = '#7fbf8a'; c.lineWidth = 1.5; c.beginPath(); c.moveTo(0, 1); c.lineTo(0, -8); c.moveTo(0, -3); c.lineTo(3.2, -5.5); c.stroke();
  c.fillStyle = '#e8364f'; circ(0, -10.5, 3.6); c.fill(); c.fillStyle = '#ff8b96'; circ(-.8, -11.2, 1.6); c.fill();
  c.fillStyle = '#d9f1f522'; c.strokeStyle = '#d9f1f5a0'; c.lineWidth = 1; c.beginPath(); c.moveTo(-6.5, 1); c.lineTo(-6.5, -10); c.arc(0, -10, 6.5, Math.PI, 0); c.lineTo(6.5, 1); c.closePath(); c.fill(); c.stroke(); c.restore();
}
function body(b, now) {
  const x = X(b.x), y = Y(b.y), R = b.R * z;
  const far = b.kind === 'comet' ? 220 * z : R * 3; if (y < -far || y > H + far || x < -far || x > W + far) return;
  if (b.kind === 'star' || b.kind === 'dwarf') {
    const col = b.kind === 'dwarf' ? ['#ffffff', '#cfeee6'] : ['#ffe3a0', '#ffb454'];
    if (b.kind === 'star') { c.fillStyle = '#ff8f4a'; c.beginPath(); for (let i = 0; i <= 48; i++) { const a = i / 48 * 6.2832, r = R * (1.03 + .035 * Math.sin(a * 9 + now * (calm ? 0 : 1.3)) + .02 * Math.sin(a * 5 - now * (calm ? 0 : .9))); c.lineTo(x + Math.cos(a) * r, y + Math.sin(a) * r); } c.fill(); }
    c.fillStyle = col[1]; circ(x, y, R * .97); c.fill(); c.fillStyle = col[0]; circ(x - R * .08, y - R * .08, R * .76); c.fill();
    if (b.kind === 'dwarf') { c.strokeStyle = '#ffffff88'; c.lineWidth = 1.5; for (const a of [0, 1.571]) { c.beginPath(); c.moveTo(x - Math.cos(a) * R * 3, y - Math.sin(a) * R * 3); c.lineTo(x + Math.cos(a) * R * 3, y + Math.sin(a) * R * 3); c.stroke(); } }
    return;
  }
  if (b.kind === 'hole') { const k = cache.get(b) || hole(b), S = R * 10; c.drawImage(k, x - S / 2, y - S / 2, S, S); return; }
  if (b.kind === 'sat' || b.kind === 'station') {
    c.save(); c.translate(x, y); c.scale(z, z); c.rotate(calm ? .5 : now * .6 + b.id * 6);
    if (b.kind === 'sat') { c.fillStyle = '#5b8fb0'; c.fillRect(-13, -4, 9, 8); c.fillRect(4, -4, 9, 8); c.strokeStyle = BG; c.lineWidth = .8; c.beginPath(); c.moveTo(-8.5, -4); c.lineTo(-8.5, 4); c.moveTo(8.5, -4); c.lineTo(8.5, 4); c.stroke(); c.fillStyle = INK; c.fillRect(-4, -5, 8, 10); c.fillStyle = HOT; circ(0, 0, 2); c.fill(); }
    else { // estación: rueda con cuatro rayos, módulo central y dos paneles
      c.fillStyle = '#5b8fb0'; c.fillRect(-25, -4, 10, 8); c.fillRect(15, -4, 10, 8);
      c.strokeStyle = '#c9b896'; c.lineWidth = 2; c.beginPath(); for (const [i, j] of [[1, 0], [0, 1]]) { c.moveTo(-12 * i, -12 * j); c.lineTo(12 * i, 12 * j); } c.stroke();
      c.strokeStyle = INK; c.lineWidth = 4; circ(0, 0, 12); c.stroke(); c.fillStyle = INK; circ(0, 0, 5); c.fill(); c.fillStyle = HOT; circ(0, 0, 2); c.fill();
    }
    c.restore(); return;
  }
  if (b.kind === 'comet') tail(b);
  let s = cache.get(b); if (!s) cache.set(b, s = sprite(b));
  const ring = front => { c.save(); c.translate(x, y); c.rotate(-.3); c.lineWidth = R * .16; c.strokeStyle = '#f7dca4b0'; c.beginPath(); c.ellipse(0, 0, R * 1.55, R * .4, 0, front ? 0 : Math.PI, front ? Math.PI : 6.2832); c.stroke(); c.restore(); };
  if (b.ring) ring(false);
  c.drawImage(s.k, x - s.S * z / 2, y - s.S * z / 2, s.S * z, s.S * z);
  if (b.ring) ring(true);
  if (b.is === 'b612') rose(x, y, R);
}
function ship() {
  const x = X(g.s.x), y = Y(g.s.y);
  c.save(); c.translate(x, y); c.rotate(Math.atan2(g.hx, g.hy)); c.scale(z * 1.15, z * 1.15);
  c.fillStyle = HOT; c.beginPath(); c.moveTo(-3, 1); c.lineTo(-8, 9); c.lineTo(-3, 7); c.moveTo(3, 1); c.lineTo(8, 9); c.lineTo(3, 7); c.fill();
  c.fillStyle = INK; c.beginPath(); c.moveTo(0, -12); c.bezierCurveTo(6, -6, 5, 3, 3.5, 8); c.lineTo(-3.5, 8); c.bezierCurveTo(-5, 3, -6, -6, 0, -12); c.fill();
  c.fillStyle = '#c9b896'; c.beginPath(); c.moveTo(0, -12); c.bezierCurveTo(6, -6, 5, 3, 3.5, 8); c.lineTo(1, 8); c.bezierCurveTo(3, 1, 3, -6, 0, -12); c.fill();
  c.fillStyle = '#2f7f86'; circ(0, -3, 2.3); c.fill(); c.restore();
}
function puff(ux, uy, f) { // el gas sale para el lado contrario al empuje; f = intensidad
  if (Math.random() > .25 + f) return;
  const a = (Math.random() - .5) * .5, cx = ux * Math.cos(a) - uy * Math.sin(a), cy = ux * Math.sin(a) + uy * Math.cos(a), v = (110 + Math.random() * 60) * (.45 + .55 * f);
  bits.push({ x: g.s.x + ux * 8, y: g.s.y + uy * 8, vx: g.s.vx + cx * v, vy: g.s.vy + cy * v, l: .4, m: .4, r: (1.5 + Math.random() * 2) * (.5 + .6 * f), c: '#e9f7ef' });
}
// Regiones del modo infinito: cada 25 años luz el fondo termina de pasar, muy de a poco, al color siguiente.
const SKY = [[31, 36, 47], [15, 43, 48], [15, 35, 62], [36, 30, 66], [54, 26, 46]], REGION = 25;
function sky() {
  const u = g.m ? 0 : Core.dist(g) / REGION, i = Math.floor(u), q = u - i, k = q * q * (3 - 2 * q), a = SKY[i % SKY.length], b = SKY[(i + 1) % SKY.length];
  return a.map((v, n) => Math.round(v + (b[n] - v) * k));
}
let shown = '';
function paint() { // el fondo tiñe también la parte de abajo y los botones
  const s = sky(), rgb = k => s.map(v => Math.round(v * k)), css = `rgb(${s})`; if (css === shown) return css;
  const set = (n, v) => document.documentElement.style.setProperty(n, v);
  set('--bg', css); set('--dark', rgb(.7).join(' ')); set('--key', `rgb(${rgb(1.55)})`); set('--edge', `rgb(${rgb(1.22)})`);
  document.querySelector('meta[name=theme-color]').content = css;
  return shown = css;
}
function compass() { // mundo libre: hacia dónde queda la Tierra, cuando no se ve
  const b = g.home.bodies[0], x = X(b.x), y = Y(b.y), r = b.R * z; if (x > -r && x < W + r && y > -r && y < H + r) return;
  const x0 = 34, y0 = 176, x1 = W - 34, y1 = H - 40, mx = W / 2, my = (y0 + y1) / 2, dx = x - mx, dy = y - my, k = Math.min((x1 - mx) / Math.abs(dx || 1e-9), (y1 - my) / Math.abs(dy || 1e-9)), a = Math.atan2(dy, dx);
  let s = cache.get(b); if (!s) cache.set(b, s = sprite(b)); const S = s.S * 7 / b.R;
  c.save(); c.translate(mx + dx * k, my + dy * k); c.fillStyle = `rgba(${sky().map(v => Math.round(v * .6))},.7)`; circ(0, 0, 25); c.fill(); c.drawImage(s.k, -S / 2, -S / 2, S, S);
  c.font = '700 12px Barlow, system-ui, sans-serif'; c.textAlign = 'center'; c.fillStyle = INK; c.fillText(num(Core.dist(g), 1), 0, Math.sin(a) > .5 ? -10 : 19);
  c.rotate(a); c.beginPath(); c.moveTo(19, 0); c.lineTo(11, -5); c.lineTo(11, 5); c.fill(); c.restore();
}
function draw(now) {
  c.setTransform(dpr, 0, 0, dpr, 0, 0); c.fillStyle = paint(); c.fillRect(0, 0, W, H);
  for (const s of stars) { const m = (v, n) => (v % n + n) % n; c.globalAlpha = .25 + s.d * 2.2; c.fillStyle = INK; c.fillRect(m(s.x * W - cam.x * z * s.d, W), m(s.y * H + cam.y * z * s.d, H), s.r, s.r); }
  c.globalAlpha = 1; wells();
  c.setLineDash([3, 12]); c.strokeStyle = '#ff6f4e88'; c.lineWidth = 2; // bordes del corredor
  if (!g.m && !g.open) for (const x of [-Core.LANE, Core.LANE]) { c.beginPath(); c.moveTo(X(x), 0); c.lineTo(X(x), H); c.stroke(); }
  if (!g.m && !g.open) { c.beginPath(); c.moveTo(0, Y(g.top - Core.BACK)); c.lineTo(W, Y(g.top - Core.BACK)); c.stroke(); }
  c.setLineDash([]);
  if (g.mark && mode !== 'menu') { // hasta dónde llegaste en tu mejor viaje
    const y = Y(markY());
    if (y > -20 && y < H + 20) {
      c.globalAlpha = g.beat ? .6 : 1; c.strokeStyle = c.fillStyle = '#f2c983'; c.lineWidth = 2; c.setLineDash([12, 8]); c.beginPath(); c.moveTo(0, y); c.lineTo(W, y); c.stroke(); c.setLineDash([]);
      c.font = '700 14px Barlow, system-ui, sans-serif'; c.textAlign = 'right'; c.fillText(g.beat ? txt.hud.recordBeaten : txt.hud.record(num(g.mark, 1)), W - 12, y - 7); c.globalAlpha = 1;
    }
  }

  for (const b of g.bodies) if (b.gm && b.kind !== 'moon') halo(b);
  if (g.m) for (const k of g.m.marks) { // objetivos de la misión
    const o = k.body != null ? g.systems[k.sys].bodies[k.body] : g.systems[k.sys], x = X(o.x), y = Y(o.y);
    if (k.beam) { // antena del planeta que gira, con su haz
      const { a, w, half, r } = k.beam, t = -a - w * g.s.t, R0 = o.R * z; c.fillStyle = '#8fe0c826'; c.beginPath(); c.arc(x, y, r * z, t - half, t + half); c.arc(x, y, R0, t + half, t - half, true); c.fill();
      c.strokeStyle = GAS; c.lineWidth = 3; c.beginPath(); c.moveTo(x + Math.cos(t) * R0 * .9, y + Math.sin(t) * R0 * .9); c.lineTo(x + Math.cos(t) * (R0 + 12 * z), y + Math.sin(t) * (R0 + 12 * z)); c.stroke(); continue;
    }
    if (k.r2) { c.strokeStyle = '#f2c98326'; c.lineWidth = (k.r2 - k.r) * z; circ(x, y, (k.r + k.r2) / 2 * z); c.stroke(); }
    c.strokeStyle = '#f2c983'; c.lineWidth = 2; c.setLineDash([7, 7]); for (const q of [k.r, k.r2]) if (q) { circ(x, y, q * z); c.stroke(); } c.setLineDash([]);
  }
  const d = g.dom; // vuelta en curso
  if (mode !== 'menu' && d.i && (!g.m || g.systems[g.m.lap - 1] === d && !(g.m.dir * d.turn < 0)) && Math.abs(d.turn) > .5) {
    const r = (d.bodies[0].rs ? 58 : d.R + 14) * z, end = -g.ang, st = end + d.turn; c.lineWidth = 4; c.lineCap = 'round'; c.strokeStyle = '#8fe0c833'; circ(X(d.x), Y(d.y), r); c.stroke();
    c.strokeStyle = GAS; c.beginPath(); c.arc(X(d.x), Y(d.y), r, st, end, d.turn > 0); c.stroke(); c.lineCap = 'butt';
  }
  for (const w of waves) for (let i = 0; i < 4; i++) { const t = w.t - i * .28; if (t > 0) { c.globalAlpha = Math.max(0, .5 - t * .2); c.strokeStyle = '#cfeee6'; c.lineWidth = 2; circ(X(w.x), Y(w.y), (60 + t * 190) * z); c.stroke(); } } c.globalAlpha = 1;
  for (const e of eggs) egg(e);
  for (const b of g.bodies) body(b, now);
  if (!g.dead) for (const b of g.rocks || []) { // aviso en el borde: por acá entra un asteroide
    const x = X(b.x), y = Y(b.y); if (y < 0 || y > H || (b.from < 0 ? x > -b.R * z : x < W + b.R * z)) continue;
    c.save(); c.translate(b.from < 0 ? 8 : W - 8, y); c.scale(-b.from, 1); c.fillStyle = HOT; c.beginPath(); c.moveTo(10, 0); c.lineTo(-3, -8); c.lineTo(-3, 8); c.fill(); c.restore();
  }
  if (!g.dead) {
    const p = Core.predict(g, g.m ? 12 : 5.5), n = p.pts.length / 2; c.fillStyle = p.hit ? HOT : INK;
    for (let i = 0; i < n; i++) { c.globalAlpha = .95 - .75 * i / (g.m ? 120 : 55); circ(X(p.pts[2 * i]), Y(p.pts[2 * i + 1]), 1.9); c.fill(); }
    c.globalAlpha = 1;
    if (p.hit) { const x = X(p.hit[0]), y = Y(p.hit[1]); c.strokeStyle = HOT; c.lineWidth = 3; c.beginPath(); c.moveTo(x - 6, y - 6); c.lineTo(x + 6, y + 6); c.moveTo(x + 6, y - 6); c.lineTo(x - 6, y + 6); c.stroke(); }
  }
  for (const b of bits) { c.globalAlpha = Math.max(0, b.l / b.m) * .8; c.fillStyle = b.c; circ(X(b.x), Y(b.y), b.r * z * (1.6 - .6 * b.l / b.m)); c.fill(); }
  c.globalAlpha = 1;
  if (!g.dead) ship();
  for (const n of g.clouds || []) cloud(n);
  if (g.open && !g.dead) compass();
  if (!g.dead) {
    const x = X(g.s.x), y = Y(g.s.y); // flecha si la nave quedó fuera de la vista
    if (x < 0 || x > W || y < 0 || y > H) { const u = Math.max(18, Math.min(W - 18, x)), v = Math.max(18, Math.min(H - 18, y)); c.save(); c.translate(u, v); c.rotate(Math.atan2(y - v, x - u)); c.fillStyle = HOT; c.beginPath(); c.moveTo(12, 0); c.lineTo(-7, -9); c.lineTo(-7, 9); c.fill(); c.restore(); }
  }
}

function frame(ms) {
  requestAnimationFrame(frame);
  const dt = Math.min(.05, last ? (ms - last) / 1000 : 0); last = ms;
  if (mode === 'play' || mode === 'menu') {
    acc += dt;
    while (acc >= Core.DT && !g.dead && !g.won) { Core.tick(g, inp); acc -= Core.DT; }
    if (mode === 'menu' && g.dead) fresh();
    for (const [key, k, data] of g.ev.splice(0)) if (mode === 'play') {
      if (k === 'lap' && isTwin(g.dom)) { waves.push({ x: g.dom.x, y: g.dom.y, t: 0 }); chirp(); say(txt.egg.binary, false, 3.5); }
      else if (k === 'lap' && g.dom.bodies[0].rs) { sfx.lap(); say(txt.egg.hole, false, 4.5); }
      else { sfx[k](); const t = txt.event[key]; if (t) say(data ? t(data) : t, false, k === 'found' ? 3 : 1.8); }
    }
    if (mode === 'play' && g.mark && !g.beat && g.top >= markY()) {
      g.beat = true; sfx.lap(); say(txt.msg.newRecord, false, 2.5);
      for (let i = 0; i < 40; i++) { const a = Math.random() * 6.28, v = 40 + Math.random() * 110; bits.push({ x: g.s.x, y: g.s.y, vx: g.s.vx + Math.cos(a) * v, vy: g.s.vy + Math.sin(a) * v, l: 1.1, m: 1.1, r: 1.5 + Math.random() * 2, c: ['#f2c983', GAS, INK][i % 3] }); }
    }
    if (mode === 'play') {
      if (!g.m) hatch(dt);
      const p = [g.hx, g.hy];
      if (g.jf) { const q = Math.sign(g.jf); puff(-p[0] * q, -p[1] * q, Math.abs(g.jf)); }
      if (g.jl) { const q = Math.sign(g.jl); puff(p[1] * q, -p[0] * q, Math.abs(g.jl)); }
      const tip = Core.tip(g);
      if (g.lost) say(txt.msg.lost[g.m ? 'mission' : Math.abs(g.s.x) > Core.LANE ? g.s.x > 0 ? 'left' : 'right' : 'up'](Math.ceil(Core.LOST - g.lost)), true, .2);
      else if (tip === 'l' || tip === 'r') say(txt.msg.steer(tip === 'l' ? '◀' : '▶'), true, .3);
      else if (tip === 'brake' && g.gas > 0) say(txt.msg.brakeNow, false, .3);
      else if (tip === 'wait' && msgT < .3) say(txt.msg.inOrbit, false, .3);
      else if (g.gas <= 0 && (inp.l || inp.r || inp.f || inp.b)) say(g.m ? txt.msg.gas.empty : g.open ? txt.msg.gas.emptyRoam : txt.msg.gas.emptyTrip, true, .6);
      else if (g.hold > .1) say(txt.msg.hold, false, .2);
      else if (!tip && msgT <= 0) teach();
      if (g.dead) die(); else if (g.won) win();
    }
  }
  if (hiss) hiss.gain.setTargetAtTime(mode === 'play' && !mute && (g.jf || g.jl) ? .02 + .08 * Math.max(Math.abs(g.jf), Math.abs(g.jl)) : 0, au.currentTime, .03);
  if (mode !== 'pause') { for (const b of bits) { b.x += b.vx * dt; b.y += b.vy * dt; b.l -= dt; } bits = bits.filter(b => b.l > 0); }
  if (msgT > 0 && mode !== 'pause' && (msgT -= dt) <= 0) $('msg').textContent = '';
  // Cámara: mira hacia adelante; si estás en órbita cerrada, encuadra el astro.
  const el = Core.elements(g), bound = el.E < 0 && el.r < 260, d = g.dom;
  const tx = mode === 'menu' ? 0 : g.open && !bound ? g.s.x + g.hx * 70 : bound ? d.x * .65 + g.s.x * .35 : g.s.x * .8 + d.x * .2;
  const ty = mode === 'menu' ? 0 : g.open && !bound ? g.s.y + g.hy * 130 : (bound ? d.y * .65 + g.s.y * .35 + (g.open ? 0 : 110) : g.s.y + 130);
  if (g.m) { const [vx, vy, vw, vh] = g.m.view; z = Math.min(W / vw, H / vh); cam.x = vx; cam.y = vy; } else z = Math.max(.55, Math.min(W / 430, H / 620));
  const k = g.m ? 0 : 1 - Math.exp(-dt * 2.6); cam.x += (tx - cam.x) * k; cam.y += (ty - cam.y) * k;
  $('score').style.display = g.m ? 'none' : ''; $('score').innerHTML = g.open ? `${g.found} <small>${txt.hud.found(g.found)}</small>` : ly(Math.floor(Core.dist(g) * 10) / 10);
  $('read').innerHTML = (g.m ? `<b>${txt.mission[g.m.id].goal}</b>` : '') + `${txt.hud.speed} = ${num(Core.inC(Math.hypot(g.s.vx, g.s.vy)), 1)} c`
    + `<div class="gas${g.gas < .25 ? ' low' : ''}">${txt.hud.gas} <div><i style="width:${g.gas * 100}%"></i></div></div>`;
  const ecc = !!g.m && g.m.id === 'circular' && mode !== 'over'; $('ecc').hidden = !ecc; $('stage').classList.toggle('ecc', ecc); // en esa misión, e va grande y al centro
  if (ecc) { $('ecc').textContent = `e = ${num(el.e, 2)}`; $('ecc').className = el.e < .1 ? 'ok' : ''; }
  draw(ms / 1000);
}
fresh(); show(); requestAnimationFrame(frame);
if (/github\.io$|^localhost$/.test(location.hostname)) navigator.serviceWorker?.register('sw.js').catch(() => {}); // para jugar sin internet
}

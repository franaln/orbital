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
let W = 1, H = 1, V = 1, padH = 0, msgY = 150, z = 1, dpr = 1, g, mode = 'menu', cam = { x: 0, y: 0 }, eye = { x: 0, y: 0 }, lift = 0, bits = [], eggs = [], waves = [], wreck = null, acc = 0, last = 0, msgT = 0, overAt = 0;
let best = +load('periapsis.lejos') || 0, mute = load('periapsis.mute') === '1';
let mis = {}; try { mis = JSON.parse(load('periapsis.misiones')) || {}; } catch {}
let padMode = ['auto', 'show', 'hide'].includes(load('periapsis.controles')) ? load('periapsis.controles') : 'auto', keyboardUsed = false;
const padModeText = () => txt.menu['controls' + ({ auto: 'Auto', show: 'Show', hide: 'Hide' }[padMode])];
const starRow = n => [1, 2, 3].map(i => `<svg viewBox="0 0 24 24" class="${i > n ? 'no' : ''}"><path d="M12 2l3 6.6 7.2.8-5.4 4.8 1.6 7.1L12 17.7l-6.4 3.6 1.6-7.1L1.8 9.4 9 8.6z"/></svg>`).join('');
const inp = { l: 0, r: 0, f: 0, b: 0 };

const stars = Array.from({ length: 130 }, (_, i) => ({ x: Math.random(), y: Math.random(), r: .5 + Math.random() * 1.3, d: .05 + (i % 3) * .09 }));
function size() {
  dpr = Math.min(2, devicePixelRatio || 1); W = $('stage').clientWidth; V = $('stage').clientHeight; msgY = $('msg').offsetTop;
  // V es todo el alto que se dibuja; H, la parte libre arriba de los botones: ahí se centra el juego. En la pantalla final los botones se van, pero la imagen no se mueve.
  padH = $('pad').offsetHeight || padH; H = V - (mode === 'menu' || mode === 'list' ? 0 : padH); $('stage').style.setProperty('--pad', $('pad').offsetHeight + 'px');
  const w = Math.round(W * dpr), h = Math.round(V * dpr); if (cv.width !== w || cv.height !== h) { cv.width = w; cv.height = h; } // cambiar el tamaño borra el dibujo
}
const ro = new ResizeObserver(size); ro.observe($('stage')); ro.observe($('pad')); size();

/* ---- Sonido ---- */
let au, hiss, grain;
function audio() {
  if (au) { au.resume?.(); return; }
  try {
    au = new (window.AudioContext || window.webkitAudioContext)();
    const n = au.createBuffer(1, au.sampleRate, au.sampleRate), d = n.getChannelData(0);
    for (let i = 0; i < d.length; i++) d[i] = Math.random() * 2 - 1; grain = n;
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
function rumble(fr, len, v, at = 0) { // ruido grave o agudo según fr, que se apaga
  if (!au || mute || !grain) return;
  const s = au.createBufferSource(), f = au.createBiquadFilter(), q = au.createGain(), t = au.currentTime + at; s.buffer = grain; s.loop = true; f.type = 'lowpass'; f.frequency.setValueAtTime(fr, t); f.frequency.exponentialRampToValueAtTime(fr / 5, t + len);
  q.gain.setValueAtTime(v, t); q.gain.exponentialRampToValueAtTime(.001, t + len); s.connect(f).connect(q).connect(au.destination); s.start(t); s.stop(t + len);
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
const sfx = { ray: () => tone(1500 + Math.random() * 500, 0, .07, 'square', .05), found: () => { tone(587, 0, .3, 'sine', .1); tone(880, .12, .45, 'sine', .08); }, warn: () => { tone(330); tone(330, .16); }, pass: () => tone(520), tank: () => { tone(620); tone(830, .08); }, lap: () => [523, 659, 784, 1046].forEach((f, i) => tone(f, i * .08, .25)), dead: () => tone(190, 0, .6, 'sawtooth', .2),
  blast: () => { rumble(1800, .9, .5); tone(150, 0, .5, 'sawtooth', .16); }, burn: () => { rumble(4500, 1.1, .3); tone(120, 0, .5, 'sawtooth', .07); }, sink: () => { rumble(420, 1.3, .5); tone(150, 0, .9, 'sine', .1); }, gulp: () => [420, 330, 250, 180, 120, 75].forEach((f, i) => tone(f, i * .13, .26, 'sine', .14)) };

/* ---- Estado ---- */
let fact = null; // lo que se cuenta de un lugar: si lo tapa un aviso, después vuelve
function tell(t) { fact = { t, left: 3 + t.length * .055 }; say(t, false, fact.left); }
function say(t, bad, secs = 1.8) { $('msg').textContent = t; $('msg').className = bad ? 'bad' : ''; msgT = secs; }

// Consejos: cada uno sale cuando sirve, una vez por viaje, y deja de salir después de tres viajes.
let seen = {}; try { seen = JSON.parse(load('periapsis.consejos')) || {}; } catch {}
const TIPS = [
  ['mantener', () => true],
  ['puntos', () => true],
  ['vuelta', () => !g.m && !g.laps && g.gas < .6],
  ['aro', () => !g.m && g.dom.i && !g.dom.core && Math.hypot(g.s.x - g.dom.x, g.s.y - g.dom.y) < Math.sqrt(g.dom.gm / Core.JET)]];

// Los consejos salen solo las primeras veces: tres en Despegar y en las misiones, una en Explorar. Se recuerda entre partidas.
const tipKey = id => g.open ? 'x-' + id : id, fresher = id => !((seen[tipKey(id)] || 0) >= (g.open ? 1 : 3));
function noted(id) { seen[tipKey(id)] = (seen[tipKey(id)] || 0) + 1; save('periapsis.consejos', JSON.stringify(seen)); }
function hint(id) { // para los que duran mientras hagan falta: seguido cuenta como una sola vez
  const h = g.hints ??= {}, on = g.s.t - (h[id] ?? -9) < 1.5; if (!on) { if (!fresher(id)) return false; noted(id); } h[id] = g.s.t; return true;
}
function teach() {
  g.told ??= {}; const t = TIPS.find(([id, when]) => !g.told[id] && fresher(id) && when()); if (!t) return;
  g.told[t[0]] = true; noted(t[0]); say(txt.tip[t[0]], false, 3.2);
}
function show() {
  const h = H; $('pad').hidden = mode === 'menu' || mode === 'list' || mode === 'over'; $('pad').classList.toggle('keyboard', padMode === 'hide' || padMode === 'auto' && keyboardUsed); size(); // los controles aparecen recién al arrancar
  if (mode === 'play') { cam.y += (h - H) / 2 / z; eye.y += (h - H) / 2 / z; } // al achicarse la vista, el planeta no salta
  $('menu').hidden = mode !== 'menu'; $('over').hidden = mode !== 'over'; $('paused').hidden = mode !== 'pause'; $('list').hidden = mode !== 'list'; $('brief').hidden = mode !== 'brief';
  $('bfree').querySelector('small').textContent = trip ? txt.menu.exploreOn : txt.menu.exploreSub; $('padmode').textContent = padModeText(); $('hud').hidden = mode === 'list'; $('info').style.visibility = mode === 'menu' || mode === 'over' ? 'hidden' : ''; $('bpause').style.visibility = mode === 'play' ? '' : 'hidden'; $('blang').hidden = mode !== 'menu';
}

// Explorar se guarda solo: al visitar un lugar, cada cinco segundos, al pausar, al salir y al chocar (ahí, para volver al último lugar).
let trip = null; try { const d = JSON.parse(load('periapsis.viaje')); if (d && Array.isArray(d.visited) && d.angles) trip = d; } catch {}
function keep() { if (g.open && !(g.dead && g.kept)) { g.kept = !!g.dead; trip = Core.snap(g); save('periapsis.viaje', JSON.stringify(trip)); } }
addEventListener('pagehide', () => keep());
function fresh(open) { g = Core[open ? 'newFree' : 'newGame'](Math.random() * 2 ** 31 | 0, open ? trip : undefined); g.mark = open ? 0 : best; cam.x = open ? g.s.x : 0; cam.y = open ? g.s.y : 0; eye.x = cam.x; eye.y = cam.y; lift = 0; bits = []; eggs = []; waves = []; wreck = null; fact = null; acc = 0; clearInput(); }
function start() { audio(); fresh(); /* también desde el inicio, para salir siempre del mismo lugar */ mode = 'play'; show(); say('', false, 0); if (hint('salir')) say(txt.msg.launch, false, 4); }
function roam() { audio(); const on = !!trip; fresh(true); mode = 'play'; show(); say('', false, 0); if (on && g.last) say(txt.msg.back, false, 4); else if (hint('pasear')) say(txt.msg.roam, false, 4); } // Explorar: sigue el viaje guardado, si hay
let sure = -1e9; // volver a la Tierra pide un segundo toque
function restart() {
  if (!g.open) { record(); retry(); return; }
  if (performance.now() - sure > 4000) { sure = performance.now(); $('bretry').textContent = txt.button.sure; return; }
  sure = -1e9; trip = Core.goHome(Core.snap(g)); save('periapsis.viaje', JSON.stringify(trip)); roam();
}
function home() { fresh(); mode = 'menu'; $('msg').textContent = ''; show(); }
function list() {
  if (g.m || g.dead) fresh();
  $('ms').innerHTML = Core.MISSIONS.map((m, k) => `<button data-m="${k}"><b>${txt.mission[m.id].name}</b><span>${txt.mission[m.id].goal}</span><div class="st" role="img" aria-label="${txt.over.stars(mis[m.id] || 0)}">${starRow(mis[m.id] || 0)}</div></button>`).join('');
  $('msg').textContent = ''; mode = 'list'; show();
}
function brief(k) {
  const m = Core.MISSIONS[k]; g = Core.newMission(k); bits = []; eggs = []; waves = []; wreck = null; acc = 0; clearInput(); $('msg').textContent = ''; [cam.x, cam.y] = m.view;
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
  $('bagain').textContent = g.open ? txt.button.resume : txt.button.again; $('fst').hidden = !w; $('fin').hidden = m; $('bnext').hidden = !w || g.k + 1 >= Core.MISSIONS.length;
  $('bagain').className = w && !$('bnext').hidden ? 'go alt' : 'go'; $('bout').textContent = m ? txt.menu.missions : txt.menu.home;
  setTimeout(() => { if (mode === 'over') show(); }, wreck ? 1050 : 650); // con un choque, espera a que se vea
}
function pause() { if (mode === 'play') { mode = 'pause'; keep(); sure = -1e9; $('bretry').textContent = g.open ? txt.button.toEarth : txt.button.restart; $('clock').textContent = g.open ? clocks() : ''; $('bquit').textContent = g.m ? txt.menu.missions : txt.menu.home; clearInput(); show(); } }
function resume() { if (mode === 'pause') { audio(); mode = 'play'; last = 0; show(); } }
function clearInput() {  for (const k in inp) inp[k] = 0; document.querySelectorAll('#keys button').forEach(b => b.classList.remove('on')); }
function speed() {
  const v = Math.hypot(g.s.vx, g.s.vy); if (g.m) return `${num(Core.kms(v), 1)} km/s`; if (!g.open) return `${num(Core.inC(v), 1)} c`;
  const u = Core.proper(g), b = u / Math.hypot(1, u); if (b < .1) return `${num(b * 299792)} km/s`;
  const gap = 1 / (Math.hypot(1, u) * (Math.hypot(1, u) + u)), n = Math.max(2, Math.min(9, Math.ceil(-Math.log10(gap)) + 1)); // gap = 1 − b; se cortan los decimales sin redondear, para que nunca diga 1
  return `${num(Math.floor((1 - Math.max(gap, 1e-9)) * 10 ** n + 1e-6) / 10 ** n, n)} c`;
}
function lapse(y) { // años a un texto con la unidad que convenga
  const d = y * 365.25, f = n => num(n, n < 10 ? 1 : 0);
  return d < 2 ? `${f(d * 24)} ${txt.time.hours}` : y < 1 ? `${f(d)} ${txt.time.days}` : y < 1000 ? `${num(y, y < 100 ? 1 : 0)} ${txt.time.years}` : y < 1e6 ? `${f(y / 1e3)} ${txt.time.kyears}` : y < 1e9 ? `${f(y / 1e6)} ${txt.time.myears}` : `${num(y / 1e9, 1)} ${txt.time.gyears}`;
}
const clocks = () => g.years ? txt.over.clocks(lapse(g.years.ship), lapse(g.years.earth)) : '';
function away(r) { // Explorar: distancia real a la Tierra, [número, unidad]
  const au = Core.real(r), km = au * 149597.87, l = au / Core.MAP.LYR, short = n => num(n, n < 10 ? 1 : 0); // km: miles de kilómetros
  if (km < 1000) return [num(km), txt.unit.km]; if (au < 1) return [num(au, 2), txt.unit.au]; if (au < 1000) return [short(au), txt.unit.au];
  if (l < 1) return [num(au / 1000), txt.unit.kau]; return l < 1000 ? [short(l), txt.lightYears] : l < 1e6 ? [short(l / 1000), txt.unit.kly] : l < 1e9 ? [short(l / 1e6), txt.unit.mly] : [num(l / 1e9, 1), txt.unit.gly];
}
const reached = () => Math.floor(Core.dist(g) * 10) / 10;
const markR = () => (g.mark + .1) * Core.LY + 90; // recién ahí el número en pantalla lo supera
function record() { // guarda la distancia si es récord; también al salir o reiniciar desde la pausa
  const far = reached(); if (g.m || g.open || far <= best) return false;
  best = far; save('periapsis.lejos', best); return true;
}
function die() {
  mode = 'over'; overAt = performance.now(); clearInput(); smash(); try { navigator.vibrate?.(120); } catch {}
  const far = reached(), rec = record();
  $('why').textContent = txt.crash[g.dead] || txt.over[g.deadKind === 'hole' ? 'swallowed' : g.deadKind === 'galaxy' ? 'center' : 'crashed'](txt.place[g.dead]);
  $('fin').innerHTML = `${num(far, 1)} <small>${txt.over.farthest}</small>`;
  $('sum').innerHTML = txt.over.trip(g.passed, g.laps) + '\n' + (rec ? `<b>${txt.over.newRecord}</b>` : txt.over.record(num(best, 1)));
  if (g.m) $('sum').textContent = txt.mission[g.m.id].goal + '.';
  if (g.open) { const [n, u] = away(g.top); $('fin').innerHTML = `${n} <small>${txt.over.fromEarth(u.replace('\n', ' '))}</small>`; keep(); const at = g.last && Core.MAP.PLACES.find(p => p.id === g.last); $('sum').textContent = clocks() + '\n' + txt.over.backTo(!at ? txt.place.earth : at.secret ? txt.over.unknown : txt.place[at.pair ? at.pair.name : at.id]); }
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
  if (k) { e.preventDefault(); if (!e.repeat) { keyboardUsed = true; show(); press(k, 1); } return; }
  if (e.key === 'Escape' || e.key === 'p') mode === 'pause' ? resume() : pause();
  if ((e.key === ' ' || e.key === 'Enter') && !e.repeat && e.target.tagName !== 'BUTTON') { e.preventDefault(); if (mode === 'pause') resume(); else if (mode === 'menu') start(); else if (mode === 'brief') go(); else if (mode === 'over') $('bnext').hidden ? again() : next(); }
});
addEventListener('keyup', e => { const k = KEY[e.key] || KEY[e.key.toLowerCase()]; if (k) press(k, 0); });
const late = () => performance.now() - overAt > 800;
const again = () => { if (late()) retry(); }, next = () => { if (late()) brief(g.k + 1); };
$('bgo').onclick = start; $('bfree').onclick = roam; $('bmis').onclick = list; $('bback').onclick = home; $('bstart').onclick = go;
$('bpad').onclick = () => { padMode = ({ auto: 'show', show: 'hide', hide: 'auto' })[padMode]; if (padMode === 'auto') keyboardUsed = false; save('periapsis.controles', padMode); show(); };
$('ms').onclick = e => { const b = e.target.closest('button'); if (b) brief(+b.dataset.m); };
$('bagain').onclick = again; $('bnext').onclick = next; $('bout').onclick = () => { if (late()) g.m ? list() : home(); };
$('bres').onclick = resume; $('bretry').onclick = restart; $('bquit').onclick = () => { record(); g.m ? list() : home(); }; $('bpause').onclick = pause; $('blist').onclick = list;
const drawMute = () => { $('wave').style.display = mute ? 'none' : ''; $('bsnd').setAttribute('aria-label', mute ? txt.button.unmute : txt.button.mute); };
$('bsnd').onclick = () => { mute = !mute; save('periapsis.mute', mute ? 1 : 0); drawMute(); }; drawMute();
// Idioma: escribe los textos fijos de la página. Los demás se piden a txt cuando hacen falta.
function speak() {
  const at = k => k.split('.').reduce((o, q) => o[q], txt);
  document.documentElement.lang = lang; $('blang').textContent = lang === 'es' ? 'EN' : 'ES'; drawMute(); $('padmode').textContent = padModeText();
  for (const e of document.querySelectorAll('[data-t]')) e.textContent = at(e.dataset.t);
  if (trip) $('bfree').querySelector('small').textContent = txt.menu.exploreOn;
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
  moon: [['#d8ceb8', '#a89d8c', '#f2ead6']], ast: [['#a78f7c', '#7a6558', '#cdb7a0']], lump: [['#8f8378', '#675d55', '#b5a99b'], ['#7d7f86', '#595b62', '#a3a6ad'], ['#94745f', '#6b5243', '#bb9a82'], ['#7f8a80', '#5a645c', '#a6b1a6']], comet: [['#cfe3e6', '#8fb0ba', '#ffffff']],
  earth: [['#3f86b5', '#7fb573', '#a9d8ea']], luna: [['#f4f2ec', '#d3d0c8', '#ffffff']] };
Object.assign(PAL, { venus: [['#e6c98a', '#c9a05c', '#f6e6bd']], mars: [['#d9643f', '#a8432e', '#f0987a']], mercury: [['#a89c90', '#7b7068', '#cfc5b8']], ceres: [['#9c9288', '#716860', '#c6bcb0']], jupiter: [['#e0b48a', '#b57a55', '#f5dfc2']],
  saturn: [['#e6cd92', '#c2a062', '#f7e8bf']], uranus: [['#9fd6d8', '#86c3c8', '#d3f0ee']], neptune: [['#4a78c9', '#345ba6', '#8fb3ee']], pluto: [['#cfae90', '#9c7a62', '#efdcc6']], sedna: [['#c0604a', '#8f4336', '#e09a84']], eris: [['#dfe3e6', '#b3bcc4', '#ffffff']],
  vesta: [['#b8ada0', '#887c70', '#ded5c8']], psyche: [['#a79a86', '#74695a', '#d8c9a8']], hygiea: [['#77736f', '#55514e', '#a19c96']], bennu: [['#6f6c69', '#4c4a48', '#97928c']], eros: [['#b3906c', '#83664a', '#dcbd98']], churyumov: [['#6d6660', '#4a4541', '#9a928a']], hektor: [['#8f5a48', '#673e33', '#bd8570']], chiron: [['#8d8f92', '#66686c', '#b9bcc0']], chariklo: [['#8a7a70', '#62554d', '#b5a498']], quaoar: [['#b07a62', '#815444', '#d9a78e']], arrokoth: [['#b0563e', '#7f3c2d', '#d98a6c']], orcus: [['#b9bec4', '#888e96', '#e6eaee']], haumea: [['#e3e4e2', '#b4b9bb', '#ffffff']], halebopp: [['#a9c3cc', '#7793a0', '#e4f2f4']], makemake: [['#c98a66', '#985f45', '#ecbd9c']], gonggong: [['#b8543f', '#83392d', '#dd8a70']], farout: [['#c58a94', '#935f6b', '#e6b6bc']], farfarout: [['#8f8a96', '#66626e', '#b9b4c0']], europa: [['#e3d6c0', '#b99a7c', '#f7efe0']], callisto: [['#8b7b6b', '#625548', '#b7a692']], enceladus: [['#eef4f6', '#c0d2da', '#ffffff']], deimos: [['#a99480', '#7a6959', '#cdb9a3']],
  io: [['#e8cf6a', '#c0933c', '#f7ebac']], titan: [['#dda24c', '#b57a30', '#f2cd8a']], tatooine: [['#dfb06c', '#c48f4c', '#f3d6a0']], deathstar: [['#9aa3ab', '#7f8890', '#c3cad0']], ice: [['#a9bcc6', '#7690a0', '#e4f0f4']], chip: [['#a9bcc6', '#7690a0', '#e4f0f4']] });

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
  const P = b.lump ? PAL.lump : PAL[b.is && PAL[b.is] ? b.is : b.kind] || PAL.rock, p = P[b.hue % P.length], rnd = n => { const v = Math.sin((b.id + n) * 9173.3) * 4375.5; return v - Math.floor(v); };
  const disc = (X, Y, r, f) => { x.fillStyle = f; x.beginPath(); x.arc(X, Y, r, 0, 7); x.fill(); };
  if (b.lump) { // peñasco: contorno abollado y alargado, nunca más grande que su círculo de choque
    const f1 = rnd(1) * 6.28, f2 = rnd(2) * 6.28; x.beginPath(); for (let i = 0; i < 22; i++) { const a = i / 22 * 6.283, r = R * (.79 + .13 * Math.sin(2 * a + f1) + .05 * Math.sin(3 * a + f2) + .05 * (rnd(i + 20) - .5)); x.lineTo(Math.cos(a) * r, Math.sin(a) * r); }
    x.closePath(); x.fillStyle = p[0]; x.fill(); x.strokeStyle = p[2]; x.lineWidth = R * .07; x.stroke(); x.clip();
    for (let i = 0; i < 5; i++) { const a = rnd(i + 50) * 6.28, r = rnd(i + 60) * R * .55, s = R * (.07 + rnd(i + 70) * .1); disc(Math.cos(a) * r + s * .18, Math.sin(a) * r + s * .18, s, p[2]); disc(Math.cos(a) * r, Math.sin(a) * r, s, p[1]); }
  } else if (b.kind === 'ast' || b.kind === 'comet') { x.beginPath(); for (let i = 0; i < 9; i++) { const a = i / 9 * 6.283, r = R * (.85 + rnd(i) * .28); x.lineTo(Math.cos(a) * r, Math.sin(a) * r); } x.closePath(); x.fillStyle = p[0]; x.fill(); x.clip(); }
  else { disc(0, 0, R, p[0]); x.save(); x.beginPath(); x.arc(0, 0, R, 0, 7); x.clip(); }
  if (b.is === 'earth') {
    x.fillStyle = x.strokeStyle = p[1]; x.lineWidth = R * .05; x.lineJoin = 'round'; for (const m of LAND) { x.beginPath(); for (const q of m) x.lineTo(...globe(q, R)); x.closePath(); x.fill(); x.stroke(); }
    x.fillStyle = '#f4f2ec'; for (const [y, w, h] of [[-R, .42, .1], [R * .99, .62, .14]]) { x.beginPath(); x.ellipse(0, y, R * w, R * h, 0, 0, 7); x.fill(); }
    x.strokeStyle = '#ffffffb8'; x.lineCap = 'round'; x.lineWidth = R * .075; for (const [i, j, w] of [[-.72, -.12, .3], [.12, -.42, .4], [.28, .5, .42], [-.6, .52, .26]]) { x.beginPath(); x.moveTo(i * R, j * R); x.quadraticCurveTo((i + w / 2) * R, (j - .07) * R, (i + w) * R, j * R); x.stroke(); } x.lineCap = 'butt';
  } else if (b.is === 'deathstar') { // no es una luna: paneles, la trinchera del ecuador y el plato del láser
    for (let i = 0; i < 90; i++) { const y = (rnd(i) * 2 - 1) * R, w = R * (.08 + rnd(i + 100) * .3); x.fillStyle = i % 2 ? p[1] : p[2]; x.globalAlpha = .12 + .25 * rnd(i + 200); x.fillRect((rnd(i + 300) * 2 - 1) * R, y, w, R * (.02 + rnd(i + 400) * .05)); }
    x.globalAlpha = 1; x.fillStyle = '#3c434a'; x.fillRect(-R, -R * .03, 2 * R, R * .075); x.fillStyle = p[2]; x.fillRect(-R, -R * .045, 2 * R, R * .015);
    disc(-R * .3, -R * .45, R * .29, '#4d555d'); disc(-R * .275, -R * .425, R * .255, p[1]); disc(-R * .28, -R * .43, R * .13, '#6f7880'); disc(-R * .3, -R * .45, R * .035, '#9dffb0');
  } else if (b.kind === 'gas') for (let i = 0; i < 7; i++) {
    const y = -R + (i + .3 + rnd(i) * .5) * R * 2 / 7, h = R * (.06 + rnd(i + 9) * .13);
    x.fillStyle = i % 2 ? p[1] : p[2]; x.globalAlpha = .75; x.beginPath(); x.moveTo(-R, y); x.bezierCurveTo(-R / 3, y + h, R / 3, y - h, R, y); x.lineTo(R, y + h); x.bezierCurveTo(R / 3, y + h * .4, -R / 3, y + h * 2, -R, y + h); x.fill(); x.globalAlpha = 1;
    if (i === 4) { x.fillStyle = p[1]; x.beginPath(); x.ellipse(-R * .25, y, R * .2, R * .1, 0, 0, 7); x.fill(); }
  } else {
    for (let i = 0; i < 6; i++) { const a = rnd(i) * 6.28, r = rnd(i + 7) * R * .8, s = R * (.1 + rnd(i + 3) * .2); if (b.kind === 'rock') { x.fillStyle = i % 2 ? p[1] : p[2]; x.globalAlpha = .7; x.beginPath(); x.ellipse(Math.cos(a) * r, Math.sin(a) * r, s * 1.9, s, rnd(i + 5) - .5, 0, 7); x.fill(); x.globalAlpha = 1; } else { disc(Math.cos(a) * r, Math.sin(a) * r, s, p[1]); } }
    if (b.kind === 'rock') { x.fillStyle = '#fbeed3cc'; x.beginPath(); x.ellipse(0, -R, R * .5, R * .17, 0, 0, 7); x.fill(); }
  }
  x.fillStyle = '#0a1f2399'; x.beginPath(); x.rect(-S, -S, 2 * S, 2 * S); x.moveTo(R * .78, -R * .3); x.arc(-R * .3, -R * .3, R * 1.08, 0, 2 * Math.PI); x.fill('evenodd');
  if (b.lump) return { k, S };
  x.strokeStyle = p[2]; x.lineWidth = Math.max(1, R * .05); x.beginPath(); x.arc(0, 0, R - x.lineWidth / 2, 2.7, 5.1); x.stroke();
  return { k, S };
}
const X = x => W / 2 + (x - cam.x) * z, Y = y => H / 2 - (y - cam.y) * z;
const circ = (x, y, r) => { c.beginPath(); c.arc(x, y, Math.max(0, r), 0, 7); };
const hues = b => (P => P[b.hue % P.length])(b.lump ? PAL.lump : PAL[b.is] || PAL[b.kind] || PAL.rock); // [color, sombra, luz] de un astro
// Atmósferas: un brillo del color del astro. Adentro, el giro suma gas y las ráfagas no llegan.
const DIM = .6; // brillo del fondo general: más chico, más oscuro (1 = los colores de SKY y DEEP tal cual)
const AIR_IN = .3, AIR_OUT = .1, AIR_ON = 1.1; // brillo pegado al astro, brillo en el borde, y cuánto se prende cuando estás adentro
function air(q) { // el borde es Core.reach: donde la gravedad del astro iguala a un chorro, con un mínimo para los astros chicos
  const R = Core.reach(q) * z, x = X(q.x), y = Y(q.y); if (x < -R || x > W + R || y < -R || y > V + R) return;
  const b = q.bodies[0], hot = b.kind === 'star' || b.kind === 'dwarf', hex = hot ? { blue: '#96beff', red: '#ff7a50' }[b.tint] || '#ffcd78' : b.kind === 'hole' || b.rs ? '#ff6f4e' : hues(b)[2];
  const rgb = [1, 3, 5].map(i => parseInt(hex.slice(i, i + 2), 16)), here = mode !== 'menu' && !g.dead && Math.hypot(g.s.x - q.x, g.s.y - q.y) < Core.reach(q);
  q.lit = (q.lit || 0) + ((here ? 1 : 0) - (q.lit || 0)) * .12; const k = 1 + (AIR_ON - 1) * q.lit, f = c.createRadialGradient(x, y, b.o ? 0 : Math.min(q.R * z, R * .9), x, y, R), top = b.o ? AIR_IN * .6 : AIR_IN; // en una estrella doble brilla desde el centro, más suave
  for (let i = 0; i <= 4; i++) f.addColorStop(i / 4 * .97, `rgba(${rgb},${k * (AIR_OUT + (top - AIR_OUT) * (1 - i / 4) ** 2)})`);
  f.addColorStop(1, `rgba(${rgb},0)`); c.fillStyle = f; circ(x, y, R); c.fill();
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
const FOG = [['143,88,122', '196,120,120'], ['58,120,128', '120,170,150'], ['88,84,150', '150,110,160'], ['176,58,72', '226,112,104'], ['196,104,62', '92,150,170'], ['190,96,92', '84,140,160']];
const puff2 = (q, x, y, r, col, al, flat = 1, rot = 0) => { q.save(); q.translate(x, y); q.rotate(rot); q.scale(1, flat); const f = q.createRadialGradient(0, 0, 0, 0, 0, r); f.addColorStop(0, `rgba(${col},${al})`); f.addColorStop(.5, `rgba(${col},${al * .45})`); f.addColorStop(1, `rgba(${col},0)`); q.fillStyle = f; q.beginPath(); q.arc(0, 0, r, 0, 7); q.fill(); q.restore(); };
const band2 = (q, r0, r1, col, al, flat = 1, rot = 0) => { q.save(); q.rotate(rot); q.scale(1, flat); const m = (r0 + r1) / 2 / r1, f = q.createRadialGradient(0, 0, 0, 0, 0, r1); f.addColorStop(0, `rgba(${col},0)`); f.addColorStop(r0 / r1, `rgba(${col},0)`); f.addColorStop(m, `rgba(${col},${al})`); f.addColorStop(1, `rgba(${col},0)`); q.fillStyle = f; q.beginPath(); q.arc(0, 0, r1, 0, 7); q.fill(); q.restore(); };
const spark = (q, x, y, r) => { puff2(q, x, y, r * 4, '190,215,255', .5); q.fillStyle = '#f6faff'; q.beginPath(); q.arc(x, y, r, 0, 7); q.fill(); };
const wisps = (q, rnd, n, r0, r1, cols, from = 0, span = 6.283) => { q.lineCap = 'round'; for (let i = 0; i < n; i++) { const a = from + rnd(i) * span, w = .15 + rnd(i + 40) * .4, r = r0 + rnd(i + 80) * (r1 - r0); q.strokeStyle = cols[i % cols.length]; q.lineWidth = .006 + rnd(i + 120) * .014; q.beginPath(); for (let k = 0; k <= 8; k++) { const b = a + w * k / 8, d = r + .018 * Math.sin(k * .75 + i) + .022 * (rnd(i + 160) - .5) * k; q.lineTo(Math.cos(b) * d, Math.sin(b) * d); } q.stroke(); } };
const ART = { // lo que hace reconocible a cada nebulosa famosa; unidad: su radio
  none() {},
  helix(q, rnd) { puff2(q, 0, 0, .5, '90,190,200', .5); band2(q, .3, .72, '240,120,70', .75, .8, .5); band2(q, .4, .86, '214,70,60', .55, .66, -.6); wisps(q, rnd, 60, .34, .6, ['#ffd0a050', '#ff9a7050']); },
  ring(q) { puff2(q, 0, 0, .55, '80,190,210', .75, .78, .5); band2(q, .3, .64, '130,220,170', .7, .78, .5); band2(q, .42, .78, '245,150,70', .9, .78, .5); band2(q, .62, .92, '200,60,60', .45, .8, .5); },
  dumbbell(q, rnd) { q.rotate(.5); for (const s of [-1, 1]) { puff2(q, s * .3, 0, .5, '110,215,190', .75, 1.05); puff2(q, s * .52, 0, .34, '230,110,90', .6, 1.7); } band2(q, .55, .82, '220,90,80', .35, .8); puff2(q, 0, 0, .3, '200,240,220', .5); wisps(q, rnd, 26, .3, .6, ['#e8fff044', '#ffb09a44']); },
  catseye(q) { for (let i = 0; i < 6; i++) band2(q, .5 + i * .065, .58 + i * .065, '110,170,200', .24); for (const [r, w, f, a, col, al] of [[.3, .52, .5, .7, '235,90,80', .8], [.26, .46, .52, -.6, '240,150,90', .75], [.14, .33, .7, .2, '110,230,200', .95], [.07, .2, .8, 1.2, '190,250,235', .9]]) band2(q, r, w, col, al, f, a); },
  veil(q, rnd) { wisps(q, rnd, 90, .62, .84, ['#7fd8e090', '#ff8a7890', '#a8c4ff80'], .5, 2); wisps(q, rnd, 90, .6, .84, ['#7fd8e090', '#ff8a7890', '#a8c4ff80'], 3.5, 2.1); wisps(q, rnd, 40, .2, .6, ['#7fd8e040', '#ff8a7840']); band2(q, .5, .92, '90,150,180', .22); },
  casa(q, rnd) { band2(q, .36, .74, '110,150,230', .4); wisps(q, rnd, 150, .42, .7, ['#ff9a5ab0', '#8fd0ffa0', '#ff6a6aa0', '#ffe09aa0']); for (let i = 0; i < 90; i++) { const a = rnd(i + 300) * 6.283, d = .4 + rnd(i + 400) * .42; q.fillStyle = ['#ffc98a', '#9fd8ff', '#ff8f7a'][i % 3]; q.globalAlpha = .7; q.beginPath(); q.arc(Math.cos(a) * d, Math.sin(a) * d, .006 + rnd(i + 500) * .012, 0, 7); q.fill(); } q.globalAlpha = 1; },
  orion(q, rnd) { puff2(q, 0, .02, .62, '255,150,150', .5, .8); puff2(q, .02, 0, .36, '255,225,215', .85, .8); puff2(q, -.1, -.5, .3, '150,170,240', .5); puff2(q, -.2, -.16, .3, '40,22,34', .85, .4, .5); wisps(q, rnd, 40, .3, .7, ['#ffd0c84a', '#c89ae040'], 0, 3.4); for (const [x, y] of [[-.03, -.02], [.04, -.05], [.05, .03], [-.01, .05]]) spark(q, x, y, .015); },
  california(q, rnd) { q.rotate(-.4); puff2(q, 0, 0, .9, '226,70,70', .7, .34); puff2(q, -.3, -.06, .4, '255,140,120', .6, .4); puff2(q, .35, .08, .4, '255,120,110', .5, .4); for (let i = 0; i < 7; i++) puff2(q, -.6 + i * .2, (rnd(i) - .5) * .3, .2, '40,18,30', .5, .3, rnd(i + 9)); },
  lagoon(q, rnd) { puff2(q, .05, 0, .6, '255,120,130', .6, .7); puff2(q, .12, .02, .26, '255,220,210', .85, .7); q.strokeStyle = '#22121ecc'; q.lineCap = 'round'; q.shadowColor = '#22121e'; q.shadowBlur = 10; for (const [w, d] of [[.09, 0], [.05, .1]]) { q.lineWidth = w; q.beginPath(); q.moveTo(-.55, -.42 + d); q.bezierCurveTo(-.2, -.1 + d, -.25, .15, .2, .55 + d); q.stroke(); } q.shadowBlur = 0; for (let i = 0; i < 14; i++) spark(q, -.4 + rnd(i) * .3, -.05 + rnd(i + 20) * .35, .007 + rnd(i + 40) * .009); },
  trifid(q) { puff2(q, 0, 0, .56, '255,110,130', .85); puff2(q, 0, -.52, .42, '110,160,255', .7); q.strokeStyle = '#25121ce6'; q.lineCap = 'round'; q.shadowColor = '#25121c'; q.shadowBlur = 9; for (const a of [.4, 2.5, 4.5]) { q.lineWidth = .065; q.beginPath(); q.moveTo(0, 0); q.quadraticCurveTo(Math.cos(a + .25) * .25, Math.sin(a + .25) * .25, Math.cos(a) * .55, Math.sin(a) * .55); q.stroke(); } q.shadowBlur = 0; spark(q, .06, -.03, .018); },
  rosette(q, rnd) { band2(q, .16, .84, '235,70,90', .95); band2(q, .22, .5, '255,170,150', .6); puff2(q, 0, 0, .24, '30,18,38', .85); for (let i = 0; i < 16; i++) { const a = rnd(i) * 6.283; puff2(q, Math.cos(a) * .52, Math.sin(a) * .52, .15, '40,16,30', .55, .4, a); } for (let i = 0; i < 11; i++) spark(q, (rnd(i + 60) - .5) * .28, (rnd(i + 80) - .5) * .28, .01 + rnd(i + 99) * .009); },
  swan(q, rnd) { // el cuerpo es una barra brillante; el cuello sale de una punta y se curva hacia atrás
    puff2(q, .12, .26, .66, '255,140,130', .8, .34, -.08); puff2(q, .1, .24, .5, '255,236,220', .9, .2, -.08);
    for (let k = 0; k <= 26; k++) { const u = k / 26, v = 1 - u, x = v * v * v * -.22 + 3 * v * v * u * -.72 + 3 * v * u * u * -.62 + u * u * u * -.2, y = v * v * v * .26 + 3 * v * v * u * .2 + 3 * v * u * u * -.5 + u * u * u * -.34; puff2(q, x, y, .15 - .04 * u, '255,205,190', .3); }
    puff2(q, -.18, -.32, .12, '255,225,210', .6, .7, .5); wisps(q, rnd, 24, .35, .6, ['#ffd8c830']); },
  horse(q) { q.fillStyle = q.shadowColor = '#170d16'; q.shadowBlur = 9; q.beginPath(); q.moveTo(-.95, .8); q.quadraticCurveTo(-.5, .42, -.27, .4); q.bezierCurveTo(-.3, .15, -.26, -.12, -.1, -.3); q.lineTo(-.07, -.45); q.lineTo(.03, -.36); q.bezierCurveTo(.16, -.36, .24, -.26, .3, -.16); q.bezierCurveTo(.4, -.08, .46, 0, .41, .07); q.bezierCurveTo(.34, .14, .27, .08, .2, .04); q.bezierCurveTo(.1, .05, .08, .16, .12, .32); q.quadraticCurveTo(.4, .42, .95, .74); q.lineTo(.95, 1.2); q.lineTo(-.95, 1.2); q.fill(); },
  pillars(q) { for (const [x, top, w, lean] of [[-.3, -.62, .13, .06], [.06, -.3, .1, .05], [.34, -.08, .09, .02]]) {
    q.fillStyle = '#2b1c1d'; q.shadowColor = '#e0b27a'; q.shadowBlur = 12; q.beginPath(); q.moveTo(x - w * 1.5, 1.2); q.bezierCurveTo(x - w * 1.1, .4, x - w * 1.3, top + .3, x - w + lean, top + .08); q.quadraticCurveTo(x + lean, top - .1, x + w + lean, top + .06); q.bezierCurveTo(x + w * .7, top + .35, x + w * 1.4, .4, x + w * 1.6, 1.2); q.fill();
    q.shadowBlur = 0; q.strokeStyle = '#f0c890a0'; q.lineWidth = .018; q.beginPath(); q.moveTo(x - w + lean, top + .1); q.quadraticCurveTo(x + lean, top - .08, x + w + lean, top + .07); q.stroke(); } },
  crab(q, rnd) { q.lineCap = 'round'; for (let i = 0; i < 46; i++) { const a = i / 46 * 6.283 + rnd(i) * .3, r0 = .3 + rnd(i + 50) * .25, r1 = .62 + rnd(i + 90) * .32, b = a + (rnd(i + 130) - .5) * .9; q.strokeStyle = i % 3 ? '#f0955a80' : '#a9dce070'; q.lineWidth = .008 + rnd(i + 170) * .012; q.beginPath(); q.moveTo(Math.cos(a) * r0, Math.sin(a) * r0 * .8); q.quadraticCurveTo(Math.cos(b) * (r0 + r1) / 2, Math.sin(b) * (r0 + r1) * .4, Math.cos((a + b) / 2) * r1, Math.sin((a + b) / 2) * r1 * .8); q.stroke(); } },
};
function cloud(n) {
  const x = X(n.x), y = Y(n.y), S = n.R * 2.7; if (y < -S * z / 2 || y > V + S * z / 2) return;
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
    if (!n.clean) {
    for (let i = 0; i < 34; i++) blob(i, .68, .4 + .25 * rnd(i + 400), .6, i % 3 ? A : B, .3);
    for (let i = 50; i < 66; i++) blob(i, .62, .3 + .25 * rnd(i + 400), .22, '20,18,30', .38);
    for (let i = 80; i < 92; i++) blob(i, .6, .28 + .2 * rnd(i + 400), .2, B, .3);
    }
    if (n.art) { // la figura va en una hoja aparte, para que los bordes se pierdan de a poco
      const p = document.createElement('canvas'), w = p.getContext('2d'); p.width = p.height = k.width; w.translate(S / 2, S / 2); w.scale(n.R, n.R); ART[n.art](w, rnd);
      const f = w.createRadialGradient(0, 0, 0, 0, 0, .95); f.addColorStop(.5, '#000'); f.addColorStop(1, 'rgba(0,0,0,0)'); w.globalCompositeOperation = 'destination-in'; w.shadowBlur = 0; w.fillStyle = f; w.fillRect(-2, -2, 4, 4); q.drawImage(p, -S / 2, -S / 2);
    }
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
const GUIDE = 42, VOYAGER = 80, // en años luz; en Explorar, a 42 y a 170 unidades astronómicas, donde anda de verdad
  isTwin = d => ['star', 'dwarf'].includes(d.bodies[0].kind) && !!d.bodies[0].o;
function surprise(kind, vx) { const side = Math.random() < .5 ? -1 : 1; eggs.push({ kind, x: cam.x + side * (W / 2 / z + 30), y: 0, vx: -side * vx, vy: 0, t: 0 });
  const e = eggs[eggs.length - 1]; e.y = cam.y + 60; e.vx += g.s.vx * .6; e.vy = g.s.vy * .6; } // se puede ir para cualquier lado

// Visitas: cada una sale en algunos viajes, una sola vez y en un momento al azar. El número es la probabilidad.
const VISITS = [['box', .5], ['falcon', .35], ['roci', .35]];
function visit(kind) {
  const q = Core.elements(g), k = q.E < 0 && q.r < 260 ? 0 : .7, side = g.s.x > cam.x ? -1 : 1, vx = g.s.vx * k, vy = g.s.vy * k; // si la nave no está en órbita, la acompañan un poco
  if (kind === 'box') eggs.push({ kind, x: cam.x + side * W * .3 / z, y: cam.y + H * .12 / z, vx: vx - side * 7, vy: vy + 5, t: 0, end: 10 }); // del lado contrario a la nave
  else { const ox = -side * (kind === 'falcon' ? 125 : 92), oy = kind === 'falcon' ? 38 : 16; eggs.push({ kind, x: cam.x + side * (W / 2 / z + 45), y: cam.y + H * .1 / z, vx: vx + ox, vy: vy + oy, ox, oy, t: 0, end: kind === 'falcon' ? 9 : 18 }); }
  say(txt.egg[kind], false, 4);
}
function hatch(dt) {
  const far = g.open ? Core.real(g.top) : Core.dist(g);
  if (far >= GUIDE && !g.guide) { g.guide = true; surprise('guide', 42); say(txt.egg.guide, false, 4); }
  if (far >= (g.open ? 170 : VOYAGER) && !g.voyager) { g.voyager = true; surprise('voyager', 38); say(txt.egg.voyager, false, 4); beethoven(); }
  g.visits ??= VISITS.filter(v => v[0] !== craft && Math.random() < v[1]).map(v => ({ kind: v[0], t: 20 + Math.random() * 100 }));
  const n = eggs.length || msgT > 0 ? -1 : g.visits.findIndex(v => g.s.t > v.t);
  if (n >= 0) visit(g.visits.splice(n, 1)[0].kind);
  for (const e of eggs) if (e.kind === 'roci') { // a mitad de camino da media vuelta y frena con el motor, como en The Expanse
    const q = Math.max(0, Math.min(1, (e.t - 1.9) / 1)); e.turn = Math.PI * q * q * (3 - 2 * q); e.burn = e.t < 1.8 || e.t > 3 && e.t < 4.6; if (e.t > 3 && e.burn) { e.vx -= e.ox * .42 * dt; e.vy -= e.oy * .42 * dt; }
  }
  for (const e of eggs) { e.t += dt; e.x += e.vx * dt; e.y += e.vy * dt; } eggs = eggs.filter(e => e.t < (e.end || 25));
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
  } else if (e.kind === 'box') { // la cabina de Doctor Who: aparece y desaparece titilando, mientras gira
    c.scale(.75, .75);
    const k = Math.min(1, e.t / 2.5, (e.end - e.t) / 2.5), box = (x, y, w, h, f) => { c.fillStyle = f; c.fillRect(x, y, w, h); };
    c.globalAlpha = Math.max(0, k < 1 ? k * (.65 + .35 * Math.sin(e.t * 7)) : 1); c.rotate(calm ? .12 : Math.sin(e.t * .8) * .35);
    const f = c.createRadialGradient(0, -25, 0, 0, -25, 20); f.addColorStop(0, `rgba(220,240,255,${.45 + .35 * Math.sin(e.t * 5)})`); f.addColorStop(1, 'rgba(220,240,255,0)'); c.fillStyle = f; circ(0, -25, 20); c.fill(); // farol
    box(-1.8, -27, 3.6, 5, '#eaf6ff'); box(-9, -23, 18, 3, '#1c3f7d'); box(-11, -20.5, 22, 3, '#234c93'); box(-12, -18, 24, 38, '#234c93'); box(-14, 20, 28, 3.5, '#173467');
    box(-10.5, -17, 21, 4, '#0f1c36'); c.fillStyle = '#f2f7ff'; c.font = '700 2.7px Barlow, system-ui, sans-serif'; c.textAlign = 'center'; c.fillText('POLICE BOX', 0, -14);
    for (const s of [-10, .8]) { box(s, -11.5, 9.2, 30.5, '#1b3d7a'); box(s + 1.2, -10.3, 6.8, 6.6, '#fff3c4'); for (const y of [-2, 5.3, 12.6]) box(s + 1.2, y, 6.8, 5.6, '#2b5aa8'); box(s + 3.2, -10.3, .6, 6.6, '#1b3d7a'); box(s + 5.4, -10.3, .6, 6.6, '#1b3d7a'); box(s + 1.2, -7.3, 6.8, .6, '#1b3d7a'); }
    box(-8.6, -1.6, 6.4, 4.8, '#f2f7ff'); box(1.6, 3.4, .9, 3, '#e6d9a8');
  } else if (e.kind === 'falcon') { // el Halcón Milenario, visto desde arriba; adelante es hacia arriba
    c.rotate(Math.atan2(e.ox, e.oy)); c.scale(1.9, 1.9); const f = c.createLinearGradient(0, 9, 0, 21); f.addColorStop(0, 'rgba(150,215,255,.9)'); f.addColorStop(1, 'rgba(110,180,255,0)');
    c.fillStyle = f; c.fill(path('M-6.5 8L6.5 8L4.5 21L-4.5 21Z')); SHIPS.falcon(); // motores
  } else if (e.kind === 'roci') { // la Rocinante: casco angosto, franja naranja y el chorro del motor Epstein
    c.rotate(Math.atan2(e.ox, e.oy) + (e.turn || 0)); c.scale(1.2, 1.2); const poly = (f, ...p) => { c.fillStyle = f; c.beginPath(); for (let i = 0; i < p.length; i += 2) c.lineTo(p[i], p[i + 1]); c.fill(); };
    if (e.burn) { const l = 62 + 5 * Math.sin(e.t * 40), f = c.createLinearGradient(0, 19, 0, 19 + l); f.addColorStop(0, 'rgba(255,255,255,1)'); f.addColorStop(.2, 'rgba(170,220,255,.8)'); f.addColorStop(1, 'rgba(90,160,255,0)'); poly(f, -2.6, 19, 2.6, 19, 5, 19 + l, -5, 19 + l); }
    rocinante(poly);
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

// Cúmulos de estrellas: las Pléyades, pocas y azules; Omega Centauri, una bola de miles.
// Cúmulos de galaxias con algo propio. gal: una galaxia chica; swarm: n galaxias repartidas en un óvalo.
const gal = (q, glow, x, y, w, a, flat, col) => { q.save(); q.translate(x, y); q.rotate(a); q.scale(1, flat); glow(0, 0, w, col, .95); glow(0, 0, w * .4, '255,248,228', 1); q.restore(); };
const swarm = (q, rnd, glow, o, n, x, y, rx, ry, big = 9) => { for (let i = o; i < o + n; i++) { const a = rnd(i) * 6.283, d = rnd(i + 300) ** .8; gal(q, glow, x + Math.cos(a) * d * rx, y + Math.sin(a) * d * ry, 3 + rnd(i + 600) ** 2 * big, rnd(i + 900) * 3, .35 + rnd(i + 1200) * .65, i % 5 ? '255,218,170' : '170,195,255'); } };
const arcs = (q, rnd, n, r0, r1, col) => { q.lineCap = 'round'; q.strokeStyle = col; for (let i = 0; i < n; i++) { const a = rnd(i + 2000) * 6.283, w = .15 + rnd(i + 2100) * .4; q.lineWidth = .7 + rnd(i + 2200) * 1.5; q.beginPath(); q.arc(0, 0, r0 + rnd(i + 2300) * (r1 - r0), a, a + w); q.stroke(); } }; // galaxias de más atrás, estiradas por la gravedad del cúmulo
const CROWD = {
  fornaxcluster(q, rnd, glow) { swarm(q, rnd, glow, 11, 30, 0, 0, 115, 100, 10); gal(q, glow, 0, 0, 24, 0, .9, '255,222,180'); gal(q, glow, 58, 46, 26, .6, .4, '170,195,255'); },
  norma(q, rnd, glow) { swarm(q, rnd, glow, 83, 60, 0, 0, 125, 70, 11); gal(q, glow, -14, 4, 24, .3, .8, '255,214,165'); for (let i = 0; i < 160; i++) { q.fillStyle = `rgba(255,240,215,${.2 + rnd(i + 70) * .5})`; q.fillRect((rnd(i) - .5) * 280, (rnd(i + 500) - .5) * 280, 1, 1); } },
  perseus(q, rnd, glow) { glow(0, 0, 120, '150,110,220', .35); swarm(q, rnd, glow, 151, 50, 0, 0, 125, 60, 9); q.lineCap = 'round'; for (let i = 0; i < 34; i++) { const a = rnd(i + 40) * 6.283, d = 26 + rnd(i + 90) * 30; q.strokeStyle = '#ff7a8a66'; q.lineWidth = .8 + rnd(i) * 1.2; q.beginPath(); q.moveTo(Math.cos(a) * 10, Math.sin(a) * 10); q.quadraticCurveTo(Math.cos(a + .4) * d * .6, Math.sin(a + .4) * d * .6, Math.cos(a) * d, Math.sin(a) * d); q.stroke(); } gal(q, glow, 0, 0, 30, 0, .9, '255,214,165'); },
  stephan(q, rnd, glow) { glow(8, 0, 80, '150,120,220', .3); for (const [x, y, w, a, f, col] of [[-46, 34, 34, .5, .75, '160,195,255'], [-6, -22, 28, -.4, .6, '255,214,170'], [22, 6, 30, .9, .55, '255,196,170'], [34, -14, 24, .2, .8, '255,224,186'], [-50, -46, 22, 0, .95, '255,226,190']]) gal(q, glow, x, y, w, a, f, col); q.strokeStyle = '#a8c4ff66'; q.lineWidth = 5; q.lineCap = 'round'; q.beginPath(); q.moveTo(28, 14); q.quadraticCurveTo(70, 34, 78, 76); q.stroke(); },
  greatwall(q, rnd, glow) { for (let i = 0; i < 130; i++) { const u = rnd(i + 20) * 2 - 1, x = u * 140, y = Math.sin(u * 2.4) * 46 + (rnd(i + 320) + rnd(i + 620) - 1) * 34; gal(q, glow, x, y, 2 + rnd(i + 920) ** 3 * 7, rnd(i) * 3, .6, i % 4 ? '255,206,150' : '180,200,255'); } },
  abell1689(q, rnd, glow) { glow(0, 0, 120, '150,120,230', .32); swarm(q, rnd, glow, 211, 70, 0, 0, 78, 70, 9); gal(q, glow, 0, 0, 24, 0, .9, '255,220,170'); arcs(q, rnd, 34, 58, 104, '#9fd0ffb0'); },
  bullet(q, rnd, glow) { glow(-62, 0, 62, '90,120,255', .6); glow(66, 0, 48, '90,120,255', .6); glow(-20, 0, 52, '255,90,140', .6); glow(30, 0, 30, '255,90,140', .85); swarm(q, rnd, glow, 257, 34, -62, 0, 52, 50, 8); swarm(q, rnd, glow, 307, 18, 66, 0, 34, 34, 8); }, // azul: donde está casi toda la masa; rosa: el gas, que quedó en el medio
  abell2744(q, rnd, glow) { for (const [x, y, r] of [[-40, 22, 66], [34, -26, 60], [20, 48, 48]]) glow(x, y, r, '90,130,255', .4); glow(0, 8, 70, '255,110,130', .3); swarm(q, rnd, glow, 353, 34, -40, 22, 52, 46); swarm(q, rnd, glow, 401, 26, 34, -26, 46, 42); swarm(q, rnd, glow, 443, 16, 20, 48, 36, 30); arcs(q, rnd, 14, 70, 110, '#a8dcff90'); },
  elgordo(q, rnd, glow) { glow(-26, 20, 80, '90,120,255', .4); glow(30, -24, 74, '90,120,255', .35); glow(0, 0, 74, '255,90,120', .42); swarm(q, rnd, glow, 499, 44, -28, 22, 60, 48, 7); swarm(q, rnd, glow, 557, 36, 32, -26, 54, 44, 7); arcs(q, rnd, 9, 60, 95, '#ff9a7a90'); },
};
function hollow(m) { // un gran vacío: el fondo se apaga hacia el centro
  const x = X(m.x), y = Y(m.y), f = c.createRadialGradient(x, y, 0, x, y, m.R * z), s = sky().map(v => Math.round(v * .55)); f.addColorStop(0, `rgba(${s},.96)`); f.addColorStop(.6, `rgba(${s},.8)`); f.addColorStop(1, `rgba(${s},0)`); c.fillStyle = f; c.fillRect(0, 0, W, H);
}
function cluster(m) {
  let k = cache.get(m);
  if (!k) {
    const D = 300; k = document.createElement('canvas'); k.width = k.height = D * 2; cache.set(m, k); const q = k.getContext('2d'); q.scale(2, 2); q.translate(D / 2, D / 2);
    const rnd = i => { const v = Math.sin((i + 1) * 9173.3) * 4375.5; return v - Math.floor(v); };
    const glow = (x, y, r, col, al) => { const f = q.createRadialGradient(x, y, 0, x, y, r); f.addColorStop(0, `rgba(${col},${al})`); f.addColorStop(1, `rgba(${col},0)`); q.fillStyle = f; q.beginPath(); q.arc(x, y, r, 0, 7); q.fill(); };
    if (m.id === 'pleiades') for (const [x, y, r] of [[0, 0, 7], [40, -8, 6.5], [72, 14, 6], [18, 38, 5.5], [-34, -22, 5.5], [82, -14, 4.5], [-8, -40, 4.5], [-60, 26, 3], [44, 60, 3], [-30, 58, 2.5]]) { glow(x - 14, y, r * 7, '130,175,255', .42); q.fillStyle = '#eef5ff'; q.beginPath(); q.arc(x - 14, y, r, 0, 7); q.fill(); }
    else if (m.soft === 'open') { // cúmulos abiertos: cada uno con su forma y sus colores
      const [n, wide, cols, two] = { hyades: [26, 95, ['255,214,150', '255,240,215', '200,220,255']], beehive: [48, 88, ['200,220,255', '255,244,225', '255,190,130']], double: [90, 46, ['150,190,255', '200,220,255', '255,150,110'], 62], arches: [130, 62, ['140,180,255', '190,212,255']] }[m.id] || [40, 90, ['200,220,255']];
      for (let i = 0; i < n; i++) { const a = rnd(i) * 6.283, d = wide * rnd(i + 200) ** .8, x = Math.cos(a) * d + (two ? (i % 2 ? two : -two) : 0), y = Math.sin(a) * d, r = 1.2 + 3 * rnd(i + 400) ** 3; glow(x, y, r * 6, cols[i % cols.length], .4); q.fillStyle = `rgb(${cols[i % cols.length]})`; q.beginPath(); q.arc(x, y, r, 0, 7); q.fill(); }
      if (m.id === 'arches') glow(0, 0, 80, '150,180,255', .35);
    } else if (CROWD[m.id]) CROWD[m.id](q, rnd, glow);
    else if (m.soft === 'galaxies') for (let i = 0; i < 46; i++) { const a = rnd(i) * 6.283, d = 128 * rnd(i + 60) ** .8, w = i < 2 ? 20 : 4 + rnd(i + 120) * 8; q.save(); q.translate(i < 2 ? i * 44 - 22 : Math.cos(a) * d, i < 2 ? i * 12 : Math.sin(a) * d); q.rotate(rnd(i + 180) * 3); q.scale(1, .4 + rnd(i + 240) * .6); glow(0, 0, w, i % 5 ? '255,218,170' : '170,195,255', .95); glow(0, 0, w * .4, '255,248,228', 1); q.restore(); }
    else { // cúmulos globulares: cuántas estrellas y qué tan juntas
      const [n, tight] = { m4: [500, 1.4], m22: [900, 1.5], m13: [1200, 1.9], tuc47: [1500, 2.3], m15: [1100, 3.2], m54: [900, 2.7] }[m.id] || [1500, 2], o = m.id.length * 37 + n;
      glow(0, 0, 110, '255,226,170', n / 3000); glow(0, 0, 90 / tight, '255,240,205', .25 + tight * .17); for (let i = 0; i < n; i++) { const a = rnd(i + o) * 6.283, r = 125 * rnd(i + 2000 + o) ** tight; q.globalAlpha = .35 + .65 * rnd(i + 5000); q.fillStyle = ['#fff', '#ffe3a0', '#ffc9a0', '#cfe0ff'][i % 4]; q.beginPath(); q.arc(Math.cos(a) * r, Math.sin(a) * r, .5 + rnd(i + 8000) * .9, 0, 7); q.fill(); } }
  }
  const S = 300 * z; c.drawImage(k, X(m.x) - S / 2, Y(m.y) - S / 2, S, S);
}

// La Vía Láctea vista desde adentro: una banda de luz con polvo oscuro. Se ve cada vez más hasta el centro y se apaga al salir.
let band;
function milky() {
  const r = Math.hypot(g.s.x, g.s.y), al = Math.min(1, .15 + Math.max(0, r - Core.MAP.END) / 220000) * Math.max(0, Math.min(1, (r - Core.MAP.END + 800) / 1600, (Core.MAP.EDGE + 1700 - r) / 2400)); if (!al) return;
  const D = 900; if (!band) {
    band = document.createElement('canvas'); band.width = band.height = D; const q = band.getContext('2d'); q.translate(D / 2, D / 2); q.rotate(-.95); let n = 7; const rnd = () => { n = n * 16807 % 2147483647; return n / 2147483647; };
    const f = q.createLinearGradient(0, -190, 0, 190); f.addColorStop(0, 'rgba(214,190,170,0)'); f.addColorStop(.5, 'rgba(214,190,170,.3)'); f.addColorStop(1, 'rgba(214,190,170,0)'); q.fillStyle = f; q.fillRect(-D, -190, 2 * D, 380);
    for (let i = 0; i < 60; i++) { q.save(); q.translate((rnd() - .5) * 1400, (rnd() - .5) * 80); q.scale(1, .3); const w = 45 + rnd() * 70, h = q.createRadialGradient(0, 0, 0, 0, 0, w); h.addColorStop(0, 'rgba(22,18,26,.36)'); h.addColorStop(1, 'rgba(22,18,26,0)'); q.fillStyle = h; q.beginPath(); q.arc(0, 0, w, 0, 7); q.fill(); q.restore(); }
    for (let i = 0; i < 1500; i++) { q.globalAlpha = .15 + rnd() * .45; q.fillStyle = ['#fff', '#ffe3a0', '#ffc9a0', '#cfe0ff'][i % 4]; const w = .6 + rnd() * 1.2; q.fillRect((rnd() - .5) * 1400, (rnd() + rnd() + rnd() - 1.5) * 210, w, w); }
  }
  const S = Math.max(W, V) * 1.35, k = .006 * z, lim = (S - Math.max(W, V)) / 2, off = v => Math.max(-lim, Math.min(lim, v)); // se corre apenas, como algo muy lejano
  c.globalAlpha = al; c.drawImage(band, W / 2 - S / 2 - off(cam.x * k), V / 2 - S / 2 + off(cam.y * k), S, S); c.globalAlpha = 1;
}

// Galaxia: se pinta de frente una sola vez; al copiarla se inclina y gira muy despacio.
const discs = {};
function galaxy(b, x, y, now) {
  const m = b.look, key = [m.form, m.seed, m.blue, m.red].join(); let k = discs[key];
  if (!k) {
    k = discs[key] = document.createElement('canvas'); k.width = k.height = 460; const q = k.getContext('2d'); q.scale(230, 230); q.translate(1, 1); // unidad: el tamaño de la galaxia más un margen
    let n = m.seed * 7919; const rnd = () => { n = n * 16807 % 2147483647; return n / 2147483647; }; rnd();
    const glow = (x, y, r, col, al) => { const f = q.createRadialGradient(x, y, 0, x, y, r); f.addColorStop(0, `rgba(${col},${al})`); f.addColorStop(.45, `rgba(${col},${al * .38})`); f.addColorStop(1, `rgba(${col},0)`); q.fillStyle = f; q.beginPath(); q.arc(x, y, r, 0, 7); q.fill(); };
    const dot = (x, y, r, col, al) => { q.globalAlpha = al; q.fillStyle = col; q.beginPath(); q.arc(x, y, r, 0, 7); q.fill(); q.globalAlpha = 1; };
    const col = m.red ? '255,120,80' : m.blue ? '150,190,240' : '180,190,236', core = m.red ? '255,170,120' : '255,222,175';
    if (m.form === 'spiral') {
      glow(0, 0, 1, col, .45);
      for (let a = 0; a < 2; a++) for (let i = 0; i < 520; i++) { const t = rnd() ** .75, an = a * Math.PI + t * 6.6 + (rnd() - .5) * .85, d = .1 + .78 * t; dot(Math.cos(an) * d, Math.sin(an) * d, .03 * (1.6 - t) * (.4 + rnd()), rnd() < .1 ? '#f39ab0' : rnd() < .4 ? '#fff' : `rgb(${col})`, .1 + .4 * (1 - t) * rnd() + .1); }
      glow(0, 0, .38, core, 1); glow(0, 0, .17, '255,250,232', 1);
    } else if (m.form === 'round') { glow(0, 0, .98, '236,214,184', .95); glow(0, 0, .4, '255,248,228', .9); }
    else if (m.form === 'bar') { // espiral barrada: los brazos salen de las puntas de la barra
      glow(0, 0, .95, col, .3); q.save(); q.scale(1, .24); glow(0, 0, .62, core, 1); q.restore(); for (const s of [0, Math.PI]) for (let i = 0; i < 420; i++) { const t = rnd(), an = s + t * 2.9 + (rnd() - .5) * .22, d = .52 + .26 * t + (rnd() - .5) * .1; dot(Math.cos(an) * d, Math.sin(an) * d, .012 + rnd() * .022, i % 9 ? i % 2 ? '#fff' : '#a8c0f4' : '#f39ab0', (.15 + .4 * rnd()) * (1.15 - t)); } glow(0, 0, .2, '255,250,232', 1);
    } else if (m.form === 'ring') { // un núcleo amarillo y un anillo azul, separados
      glow(0, 0, .36, '255,220,150', 1); glow(0, 0, .16, '255,250,230', 1); for (let i = 0; i < 1100; i++) { const an = rnd() * 6.283, d = .74 + (rnd() + rnd() - 1) * .17; dot(Math.cos(an) * d, Math.sin(an) * d, .008 + rnd() * .022, i % 3 ? '#a9c6ff' : '#e8f0ff', .12 + .4 * rnd()); }
    } else if (m.form === 'wheel') { // la Rueda de Carro: un choque dejó un anillo con rayos
      glow(0, 0, .8, '170,150,210', .25); glow(0, 0, .26, '255,214,165', 1); for (let i = 0; i < 26; i++) { const a = i / 26 * 6.283 + rnd() * .2; q.strokeStyle = `rgba(200,200,240,${.12 + rnd() * .2})`; q.lineWidth = .012; q.beginPath(); q.moveTo(Math.cos(a) * .24, Math.sin(a) * .24); q.quadraticCurveTo(Math.cos(a + .15) * .5, Math.sin(a + .15) * .5, Math.cos(a + .1) * .74, Math.sin(a + .1) * .74); q.stroke(); }
      for (let i = 0; i < 900; i++) { const an = rnd() * 6.283, d = .8 + (rnd() + rnd() - 1) * .1; dot(Math.cos(an) * d, Math.sin(an) * d, .008 + rnd() * .022, i % 6 ? '#a9c6ff' : '#f39ab0', .15 + .45 * rnd()); }
    } else if (m.form === 'merge') { // las Antenas: dos galaxias que se están juntando, con dos colas largas
      for (const [s, x] of [[1, -.14], [-1, .14]]) { glow(x, s * .05, .36, s > 0 ? '255,205,160' : '180,195,245', .9); for (let i = 0; i < 260; i++) { const t = rnd() ** .8, px = x + s * (.62 * t) * -1.1, py = -.1 - s * .02 - .9 * t * (1 - .35 * t); dot(px + (rnd() - .5) * .07, py + .12 + (rnd() - .5) * .07, .008 + rnd() * .016, i % 4 ? '#a9c0f0' : '#fff', .5 * (1.05 - t) * rnd() + .08); } }
      for (let i = 0; i < 90; i++) { const a = rnd() * 6.283, d = .3 * rnd(); dot(Math.cos(a) * d, Math.sin(a) * d + .02, .012 + rnd() * .02, i % 2 ? '#ff8aa8' : '#8a4a4a', .5); }
    } else if (m.form === 'tail') { // el Renacuajo: una espiral con una cola larguísima
      for (let i = 0; i < 520; i++) { const t = rnd() ** .8, x = -.5 + 1.42 * t, y = .12 - .22 * Math.sin(t * 2.6); dot(x, y + (rnd() - .5) * .06, .007 + rnd() * .016, i % 5 ? '#a9c6ff' : '#fff', .6 * (1.1 - t) * rnd() + .1); }
      q.save(); q.translate(-.52, .1); q.scale(1, .7); glow(0, 0, .42, col, .7); for (let i = 0; i < 260; i++) { const t = rnd(), an = (i % 2) * Math.PI + t * 5, d = .06 + .3 * t; dot(Math.cos(an) * d, Math.sin(an) * d, .008 + rnd() * .014, i % 6 ? '#c8d6ff' : '#f39ab0', .5); } glow(0, 0, .16, core, 1); q.restore();
    } else if (m.form === 'cigar') { // M82, de canto: forma tantas estrellas que expulsa gas rojo hacia los costados
      for (let i = 0; i < 40; i++) { const s = i % 2 ? 1 : -1, x = (rnd() - .5) * .34, h = .3 + rnd() * .5; q.strokeStyle = `rgba(255,74,74,${.12 + rnd() * .2})`; q.lineWidth = .02 + rnd() * .03; q.lineCap = 'round'; q.beginPath(); q.moveTo(x * .5, 0); q.quadraticCurveTo(x, s * h * .5, x * 1.9 + (rnd() - .5) * .1, s * h); q.stroke(); }
      q.save(); q.scale(1, .24); glow(0, 0, .95, '190,205,250', 1); glow(0, 0, .5, '255,235,210', 1); q.restore(); q.fillStyle = 'rgba(56,28,26,.6)'; for (let i = 0; i < 12; i++) { q.beginPath(); q.ellipse((rnd() - .5) * 1, (rnd() - .5) * .1, .05 + rnd() * .09, .018, rnd() - .5, 0, 7); q.fill(); }
    } else if (m.form === 'needle') { // de canto, finita
      q.save(); q.scale(1, .07); glow(0, 0, .98, '214,218,246', 1); glow(0, 0, .8, '255,238,212', 1); q.restore(); q.save(); q.scale(1, .6); glow(0, 0, .2, '255,236,200', 1); q.restore(); q.strokeStyle = 'rgba(50,28,24,.85)'; q.lineWidth = .018; q.beginPath(); q.moveTo(-.8, .008); q.lineTo(.8, .008); q.stroke();
    } else if (m.form === 'lane') { // Centaurus A: redonda, cruzada por una banda de polvo
      glow(0, 0, .9, '240,214,180', 1); glow(0, 0, .45, '255,246,226', .9); q.lineCap = 'round'; for (let i = 0; i < 16; i++) { const y = (i / 15 - .5) * .22; q.strokeStyle = i % 4 ? `rgba(58,32,28,${.3 + rnd() * .35})` : 'rgba(210,90,80,.35)'; q.lineWidth = .02 + rnd() * .03; q.beginPath(); q.moveTo(-.72, y + .06 + rnd() * .05); q.quadraticCurveTo(0, y - .06, .72, y + .03 + rnd() * .06); q.stroke(); }
    } else if (m.form === 'blackeye') { // Ojo Negro: el polvo tapa un lado del centro
      glow(0, 0, .98, '225,210,205', .85); for (let i = 0; i < 380; i++) { const a = rnd() * 6.283, d = .3 + .6 * rnd(); dot(Math.cos(a) * d, Math.sin(a) * d, .006 + rnd() * .012, i % 2 ? '#fff' : '#a9c0f0', .3 * rnd() + .08); } glow(0, 0, .34, '255,240,208', 1); q.lineCap = 'round'; q.strokeStyle = 'rgba(44,24,22,.32)'; for (let i = 0; i < 9; i++) { q.lineWidth = .1 - i * .006; q.beginPath(); q.arc(0, .04, .2 + i * .022, 3.4 + i * .04, 6 - i * .05); q.stroke(); }
    } else if (m.form === 'irregular') {
      for (let i = 0; i < 9; i++) glow((rnd() - .5) * .9, (rnd() - .5) * .55, .22 + rnd() * .22, i % 3 ? col : m.red ? '255,80,60' : '240,170,190', .5); q.save(); q.rotate(.3); q.scale(1, .3); glow(0, 0, .7, core, .8); q.restore();
      for (let i = 0; i < 420; i++) { const a = rnd() * 6.283, d = .85 * rnd() ** 1.1; dot(Math.cos(a) * d, Math.sin(a) * d * .7, .006 + rnd() * .012, i % 7 ? '#fff' : m.red ? '#ffb090' : '#f39ab0', .25 + rnd() * .6); }
    } else { // Sombrero, casi de canto: bulbo enorme y una franja de polvo por delante
      glow(0, 0, .62, '255,226,180', 1); q.save(); q.scale(1, .16); glow(0, 0, .97, '255,232,196', .95); q.restore(); glow(0, 0, .26, '255,250,232', 1);
      q.strokeStyle = 'rgba(58,34,26,.85)'; q.lineWidth = .035; q.beginPath(); q.ellipse(0, 0, .86, .1, 0, .06, Math.PI - .06); q.stroke();
    }
  }
  const S = b.size * 2.3 * z; c.save(); c.translate(x, y); c.rotate(m.tilt || 0); if (m.flat) { c.scale(1, m.flat); c.rotate(calm ? 0 : -now * .04); } c.drawImage(k, -S / 2, -S / 2, S, S); c.restore();
  if (b.R > 0) { const h = cache.get(b) || hole(b), w = b.R * 10 * z; c.drawImage(h, x - w / 2, y - w / 2, w, w); } // el agujero negro central: lo único que se choca
}
function jets(b, x, y) { // chorros de un agujero negro que está tragando mucho gas; M87 muestra uno solo
  c.save(); c.translate(x, y); c.rotate(-.1); for (const s of b.jet > 1 ? [-1, 1] : [-1]) { const f = c.createLinearGradient(0, 0, 0, s * 240 * z); f.addColorStop(0, 'rgba(190,215,255,.75)'); f.addColorStop(1, 'rgba(190,215,255,0)'); c.fillStyle = f; c.beginPath(); c.moveTo(-3 * z, 0); c.lineTo(-17 * z, s * 240 * z); c.lineTo(17 * z, s * 240 * z); c.lineTo(3 * z, 0); c.fill(); } c.restore();
}

// Red cósmica: filamentos de galaxias, de fondo. Se pinta por baldosas que encajan entre sí y se guardan las últimas.
const TILE = 320, KNOT = 64, tiles = new Map();
function tile(i, j) {
  const key = i + ',' + j; let k = tiles.get(key); if (k) return k; if (tiles.size > 40) tiles.delete(tiles.keys().next().value);
  k = document.createElement('canvas'); k.width = k.height = TILE; tiles.set(key, k); const q = k.getContext('2d'); q.translate(-i * TILE, -j * TILE); q.lineCap = 'round';
  const h = (a, b, n) => { const v = Math.sin(a * 127.1 + b * 311.7 + n * 74.7) * 43758.5; return v - Math.floor(v); }, knot = (a, b) => [(a + h(a, b, 1)) * KNOT, (b + h(a, b, 2)) * KNOT];
  const a0 = Math.floor(i * TILE / KNOT) - 2, b0 = Math.floor(j * TILE / KNOT) - 2, n = TILE / KNOT + 4;
  for (let a = a0; a < a0 + n; a++) for (let b = b0; b < b0 + n; b++) {
    const p = knot(a, b), w = 9 + h(a, b, 3) * 20, f = q.createRadialGradient(...p, 0, ...p, w); f.addColorStop(0, 'rgba(255,170,84,.36)'); f.addColorStop(1, 'rgba(255,170,84,0)'); q.fillStyle = f; q.fillRect(p[0] - w, p[1] - w, 2 * w, 2 * w);
    [[1, 0], [0, 1], [1, 1]].forEach(([u, v], e) => {
      if (h(a, b, 4 + e) > (e < 2 ? .72 : .3)) return; const s = knot(a + u, b + v), mx = (p[0] + s[0]) / 2 + (h(a, b, 7 + e) - .5) * 26, my = (p[1] + s[1]) / 2 + (h(a, b, 10 + e) - .5) * 26;
      for (const [l, o] of [[12, .05], [5, .08], [1.1, .16]]) { q.strokeStyle = `rgba(226,112,58,${o})`; q.lineWidth = l; q.beginPath(); q.moveTo(...p); q.quadraticCurveTo(mx, my, ...s); q.stroke(); }
      for (let m = 0; m < 9; m++) { const t = h(a + m, b, 13 + e), t1 = 1 - t; q.globalAlpha = .12 + .34 * h(a, b + m, 16 + e); q.fillStyle = '#ffd9a8'; q.beginPath(); q.arc(t1 * t1 * p[0] + 2 * t * t1 * mx + t * t * s[0] + (h(a, m, 19) - .5) * 6, t1 * t1 * p[1] + 2 * t * t1 * my + t * t * s[1] + (h(m, b, 20) - .5) * 6, .6 + h(a, b, 21 + m), 0, 7); q.fill(); } q.globalAlpha = 1;
    });
  }
  return k;
}
let fire;
function cosmos() { // fondo de afuera de la Vía Láctea: galaxias lejanas, la red y, al final, el resplandor del universo recién nacido
  const r = Math.hypot(g.s.x, g.s.y), M = Core.MAP, part = (a, b) => Math.max(0, Math.min(1, (r - a) / (b - a))), mod = (v, n) => (v % n + n) % n;
  const smudge = part(M.EDGE + 200, M.EDGE + 1800) * (1 - part(M.WEB + 500, M.WEB + 9500)), web = part(M.WEB - 1500, M.WEB + 9500) * .8 * (1 - .6 * part(M.LAST - 9000, M.LAST)), al = part(M.LAST - 10000, M.LAST);
  if (smudge) for (let i = 0; i < 34; i++) { const s = stars[i], d = .08 + (i % 4) * .05; c.save(); c.translate(mod(s.x * (W + 20) - cam.x * z * d, W + 20) - 10, mod(s.y * (V + 20) + cam.y * z * d, V + 20) - 10); c.rotate(i * 1.7); c.scale(1, .3 + (i % 5) * .13); c.fillStyle = ['#cfd8ff', '#ffe6c4', '#ffd0b0'][i % 3]; for (const [w, o] of [[2.2, .16], [1.2, .3], [.5, .6]]) { c.globalAlpha = o * smudge; circ(0, 0, w * (1 + s.r)); c.fill(); } c.restore(); }
  if (web) { const S = TILE * z, ox = cam.x * .5 * z - W / 2, oy = -cam.y * .5 * z - H / 2; c.globalAlpha = web; for (let i = Math.floor(ox / S); i * S < ox + W; i++) for (let j = Math.floor(oy / S); j * S < oy + V; j++) c.drawImage(tile(i, j), i * S - ox, j * S - oy, S + .5, S + .5); }
  c.globalAlpha = 1; if (!al) return;
  if (!fire) { // manchas apenas más calientes y más frías, como en los mapas de esa luz
    fire = document.createElement('canvas'); fire.width = fire.height = 512; const q = fire.getContext('2d'); let n = 11; const rnd = () => { n = n * 16807 % 2147483647; return n / 2147483647; };
    for (let i = 0; i < 420; i++) { const x = rnd() * 512, y = rnd() * 512, w = 9 + rnd() * 30, col = i % 2 ? '255,196,96' : '130,22,30'; for (const u of [-512, 0, 512]) for (const v of [-512, 0, 512]) { if (x + u < -w || x + u > 512 + w || y + v < -w || y + v > 512 + w) continue; const f = q.createRadialGradient(x + u, y + v, 0, x + u, y + v, w); f.addColorStop(0, `rgba(${col},.3)`); f.addColorStop(1, `rgba(${col},0)`); q.fillStyle = f; q.fillRect(x + u - w, y + v - w, 2 * w, 2 * w); } }
  }
  const R = Math.hypot(cam.x, cam.y) || 1, ux = cam.x / R, uy = -cam.y / R, at = v => [W / 2 + ux * (v - R) * z, H / 2 + uy * (v - R) * z], p = at(M.LAST - 750), e = at(M.LAST + 350), f = c.createLinearGradient(...p, ...e);
  f.addColorStop(0, 'rgba(120,24,26,0)'); f.addColorStop(.55, 'rgba(178,52,32,.75)'); f.addColorStop(1, 'rgba(222,98,40,.95)'); c.fillStyle = f; c.fillRect(0, 0, W, V);
  c.globalAlpha = al * al * .75; const S = 512 * z, ox = mod(cam.x * .5 * z, S), oy = mod(-cam.y * .5 * z, S); for (let i = -ox; i < W; i += S) for (let j = -oy; j < V; j += S) c.drawImage(fire, i, j, S + .5, S + .5); c.globalAlpha = 1;
}
const TINT = { sun: ['#ffe3a0', '#ffb454', '#ff8f4a'], blue: ['#f4f9ff', '#bcd6ff', '#8fb8ff'], red: ['#ff9468', '#ea5c3c', '#c4402a'], dwarf: ['#ffffff', '#cfeee6'], brown: ['#c9705a', '#8f4338', '#6b2f33'] };
function body(b, now) {
  if (b.kind === 'dark') return; // se pinta en el fondo (gloomy)
  const x = X(b.x), y = Y(b.y), R = b.R * z;
  const far = b.kind === 'comet' ? 220 * z : b.kind === 'galaxy' ? b.size * 1.3 * z : b.jet ? 260 * z : R * 3; if (y < -far || y > V + far || x < -far || x > W + far) return;
  if (b.kind === 'star' || b.kind === 'dwarf') {
    const col = TINT[b.kind === 'dwarf' ? 'dwarf' : b.tint || 'sun'];
    if (b.tint) { const f = c.createRadialGradient(x, y, R * .8, x, y, R * 2), v = b.tint === 'blue' ? '150,190,255' : '255,96,56'; f.addColorStop(0, `rgba(${v},.42)`); f.addColorStop(1, `rgba(${v},0)`); c.fillStyle = f; circ(x, y, R * 2); c.fill(); }
    if (b.pulsar) { c.save(); c.translate(x, y); c.rotate(calm ? .6 : now * 2.4); for (const s of [-1, 1]) { const f = c.createLinearGradient(0, 0, 0, s * 130 * z); f.addColorStop(0, 'rgba(200,232,255,.8)'); f.addColorStop(1, 'rgba(200,232,255,0)'); c.fillStyle = f; c.beginPath(); c.moveTo(-2, 0); c.lineTo(-15 * z, s * 130 * z); c.lineTo(15 * z, s * 130 * z); c.lineTo(2, 0); c.fill(); } c.restore(); }
    if (b.kind === 'star') { c.fillStyle = col[2]; c.beginPath(); for (let i = 0; i <= 48; i++) { const a = i / 48 * 6.2832, r = R * (1.03 + .035 * Math.sin(a * 9 + now * (calm ? 0 : 1.3)) + .02 * Math.sin(a * 5 - now * (calm ? 0 : .9))); c.lineTo(x + Math.cos(a) * r, y + Math.sin(a) * r); } c.fill(); }
    c.fillStyle = col[1]; circ(x, y, R * .97); c.fill(); c.fillStyle = col[0]; circ(x - R * .08, y - R * .08, R * .76); c.fill();
    if (b.kind === 'dwarf' && !b.pulsar) { c.strokeStyle = '#ffffff88'; c.lineWidth = 1.5; for (const a of [0, 1.571]) { c.beginPath(); c.moveTo(x - Math.cos(a) * R * 3, y - Math.sin(a) * R * 3); c.lineTo(x + Math.cos(a) * R * 3, y + Math.sin(a) * R * 3); c.stroke(); } }
    return;
  }
  if (b.jet) jets(b, x, y);
  if (b.kind === 'galaxy') { galaxy(b, x, y, now); return; }
  if (b.kind === 'hole') { const k = cache.get(b) || hole(b), S = R * 10; c.drawImage(k, x - S / 2, y - S / 2, S, S); return; }
  if (b.kind === 'probe') { // sondas y telescopios de verdad
    c.save(); c.translate(x, y); c.scale(z * 1.3, z * 1.3); c.rotate(calm ? .4 : .4 + .15 * Math.sin(now * .5 + b.id * 6));
    if (b.is === 'webb') { // parasol de varias capas y espejo de hexágonos dorados
      for (const [k, f] of [[0, '#8a7fa8'], [2, '#b3a9cc'], [4, '#d9d2e8']]) { c.fillStyle = f; c.beginPath(); c.moveTo(-17, 9 - k); c.lineTo(0, 14 - k); c.lineTo(17, 9 - k); c.lineTo(0, 5 - k); c.fill(); }
      for (const [i, j] of [[0, 0], [1, 0], [-1, 0], [.5, 1], [-.5, 1], [.5, -1], [-.5, -1]]) { c.fillStyle = '#f0c04f'; c.beginPath(); for (let k = 0; k < 6; k++) c.lineTo(i * 7 + 3.7 * Math.sin(k * Math.PI / 3), -7 + j * 6 + 3.7 * Math.cos(k * Math.PI / 3)); c.fill(); }
    } else { // antena parabólica, cuerpo y el brazo con el generador
      c.strokeStyle = '#c9b896'; c.lineWidth = 1.4; c.beginPath(); c.moveTo(4, 3); c.lineTo(17, 9); c.moveTo(-4, 3); c.lineTo(-19, 6); c.stroke(); c.fillStyle = '#7a6558'; c.fillRect(13, 6, 7, 5);
      c.fillStyle = '#d8b25a'; c.fillRect(-6, -1, 12, 8); c.fillStyle = INK; c.beginPath(); c.ellipse(0, -3, 11, 4.5, 0, 0, 7); c.fill(); c.fillStyle = '#cfc5b0'; c.beginPath(); c.ellipse(0, -3.6, 7.5, 2.6, 0, 0, 7); c.fill(); c.strokeStyle = INK; c.lineWidth = 1; c.beginPath(); c.moveTo(0, -4); c.lineTo(0, -10); c.stroke();
    }
    c.restore(); return;
  }
  if (b.kind === 'point') return;
  if (b.is === 'lifeboat') { // la nave sin gas del rescate: una cápsula que da tumbos y pide auxilio
    c.save(); c.translate(x, y); c.scale(z * 1.5, z * 1.5); c.save(); c.rotate(calm ? .5 : now * .9); SHIPS.capsule(); c.restore();
    const k = calm ? .3 : now * .8 % 1; c.globalAlpha = 1 - k * .8; c.strokeStyle = HOT; c.lineWidth = 2.2; circ(0, 0, 14 + 14 * k); c.stroke(); c.restore(); return;
  }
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
  if (b.kind === 'junk') { c.save(); c.translate(x, y); c.rotate(b.id * 6 + (calm ? 0 : now * (b.id < .5 ? -1 : 1) * (.7 + b.id))); c.scale(R / 9, R / 9); JUNK[Math.floor(b.id * 37) % JUNK.length](); c.restore(); return; }
  if (b.kind === 'comet') tail(b);
  let s = cache.get(b); if (!s) cache.set(b, s = sprite(b));
  const ring = front => { c.save(); c.translate(x, y); c.rotate(-.3); c.lineWidth = R * .16; c.strokeStyle = '#f7dca4b0'; c.beginPath(); c.ellipse(0, 0, R * 1.55, R * .4, 0, front ? 0 : Math.PI, front ? Math.PI : 6.2832); c.stroke(); c.restore(); };
  if (b.ring) ring(false);
  c.drawImage(s.k, x - s.S * z / 2, y - s.S * z / 2, s.S * z, s.S * z);
  if (b.ring) ring(true);
  if (b.is === 'b612') rose(x, y, R);
}

// Basura espacial: pedazos de satélites y cohetes. Miden unas 9 unidades para cada lado, como el choque.
const JUNK = [
  () => { slab('#35648a', -9, -5, 8, 10); fill('#35648a', 'M1-5L8-5L5-1L8.5 1L4 5L1 5Z'); c.strokeStyle = '#8fc0dd'; c.lineWidth = .7; c.stroke(path('M-5-5L-5 5M-9 0L-1 0M4-5L4 4M1 0L6 0')); slab('#aeb5ba', -1.4, -6.5, 2.8, 13); }, // panel solar roto
  () => { slab('#cfd3cb', -4.5, -8, 9, 14, 2); slab('#8d959a', 1.4, -8, 3.1, 14, 1.5); slab(HOT, -4.5, -4, 9, 2); fill(DARK, 'M-3 6L3 6L4.6 9.5L1.5 8.2L-1 9.6L-4.4 8.6Z'); }, // etapa de un cohete
  () => { slab('#35648a', 4, -3.5, 6, 7); slab('#d8b25a', -4, -5, 8, 10, .8); slab('#a37f35', 1, -5, 3, 10, .8); c.strokeStyle = '#aeb5ba'; c.lineWidth = 1; c.stroke(path('M-4-1L-8-3M-4 2L-7 5M0-5L-2-9')); dot(INK, -1, 0, 1.7); }, // satélite al que le falta un panel
  () => { dot('#aeb5ba', 0, 0, 7.5); dot('#cfd3cb', -1, -1, 5.8); dot('#7d858d', 0, 0, 2); fill(BG, 'M3 2L9 1L8 8L2 8Z'); c.strokeStyle = '#7d858d'; c.lineWidth = 1; c.stroke(path('M0 0L-7 7')); } // antena rota
];

// Naves para elegir tocándolas en el inicio. Apuntan hacia arriba y miden unas 12 unidades para cada lado; el choque usa siempre el mismo tamaño.
const DARK = '#4a4650', SHADE = '#c9b896', GLASS = '#2f7f86', SHINE = '#a9dcd8', RED = '#c94f36', paths = {};
const path = s => paths[s] ||= new Path2D(s), fill = (col, s) => { c.fillStyle = col; c.fill(path(s)); }, dot = (col, x, y, r) => { c.fillStyle = col; circ(x, y, r); c.fill(); };
const slab = (col, x, y, w, h, r = 0) => { c.fillStyle = col; c.beginPath(); c.roundRect && r ? c.roundRect(x, y, w, h, r) : c.rect(x, y, w, h); c.fill(); };
const within = (s, f) => { c.save(); c.clip(path(s)); f(); c.restore(); };
const rocinante = poly => {
  poly('#4a5058', -3.4, 14, 3.4, 14, 4.6, 20, -4.6, 20); poly('#7d858d', -2.6, -24, 2.6, -24, 5.4, -12, 6.6, 4, 6.6, 15, -6.6, 15, -6.6, 4, -5.4, -12); poly('#aeb5ba', -2.6, -24, .6, -24, 1.4, 15, -6.6, 15, -6.6, 4, -5.4, -12);
  poly('#5c646c', 6.4, 0, 9.4, 3, 9.4, 12, 6.4, 14); poly('#5c646c', -6.4, 0, -9.4, 3, -9.4, 12, -6.4, 14); poly('#d8703a', -5.7, -8.5, 5.7, -8.5, 6, -4.8, -6, -4.8); poly('#d8703a', -6.6, 9.6, 6.6, 9.6, 6.6, 11, -6.6, 11);
  poly('#2b3540', -1.8, -20, 1.8, -20, 2.4, -16.6, -2.4, -16.6); for (const y of [-13, 0, 5]) poly('#5c646c', -2.4, y, 2.4, y, 2.4, y + 2, -2.4, y + 2); c.fillStyle = '#3c444c'; for (const x of [-4.4, 4.4]) { circ(x, -1.6, 1.3); c.fill(); }
};
const FALCON = 'M-8.4-1.2L-5.2-12.4Q-4.8-13.6-3.8-13.6L-2.2-13.6L-1.6-12.4L-1.6-6.8L1.6-6.8L1.6-12.4L2.2-13.6L3.8-13.6Q4.8-13.6 5.2-12.4L8.4-1.2A9 9 0 0 1 6.4 8.4Q0 12.2-6.4 8.4A9 9 0 0 1-8.4-1.2Z';
const TK = { L: '#dfe3e6', M: '#b3bbc2', N: '#7c868f', R: '#e8553d', B: '#7fd0ff' };
const oval = (f, x, y, a, b) => { c.fillStyle = f; c.beginPath(); c.ellipse(x, y, a, b, 0, 0, 7); c.fill(); };
const ring = (f, x, y, a, b, w = .45) => { c.strokeStyle = f; c.lineWidth = w; c.beginPath(); c.ellipse(x, y, a, b, 0, 0, 7); c.stroke(); };
const both = f => { for (const s of [1, -1]) { c.save(); c.scale(s, 1); f(); c.restore(); } }; // una mitad y su espejo
const XW = { L: '#e4e2da', M: '#b4b5b1', N: '#7d8286', D: '#474c52', R: '#c8463a' };

const SHIPS = {
  simple() {
    fill(HOT, 'M-3 1L-8 9L-3 7ZM3 1L8 9L3 7Z'); fill(INK, 'M0-12C6-6 5 3 3.5 8L-3.5 8C-5 3-6-6 0-12Z');
    fill(SHADE, 'M0-12C6-6 5 3 3.5 8L1 8C3 1 3-6 0-12Z');
    dot(GLASS, 0, -3, 2.3);
  },
  classic() {
    const b = 'M0-13C6.5-7.5 6.5 1 4 8L-4 8C-6.5 1-6.5-7.5 0-13Z'; fill(DARK, 'M-2.6 7.5L2.6 7.5L3.4 10.5L-3.4 10.5Z');
    fill(HOT, 'M-4.5 0C-8.5 2.5-9.5 6.5-8.8 11C-7.5 8.8-5.5 7.8-3.2 7.8Z'); fill(RED, 'M4.5 0C8.5 2.5 9.5 6.5 8.8 11C7.5 8.8 5.5 7.8 3.2 7.8Z'); fill(INK, b);
    within(b, () => { slab(HOT, -8, -14, 16, 5.6); slab(HOT, -8, 4, 16, 1.8); fill('rgba(70,35,30,.24)', 'M0-13C3.4-6 3.6 1 1.4 8L9 8L9-13Z'); });
    dot(SHADE, 0, -3, 3.3); dot(GLASS, 0, -3, 2.5); dot(SHINE, -.8, -3.8, .8);
  },
  checkered() {
    const b = 'M0-14C5.2-8 6 0 2.6 8L-2.6 8C-6 0-5.2-8 0-14Z'; fill(HOT, 'M-3.6 1C-8 3-9.5 7-9 12L-7.6 12C-7 9-5 7.6-2.4 7.4Z'); fill(RED, 'M3.6 1C8 3 9.5 7 9 12L7.6 12C7 9 5 7.6 2.4 7.4Z'); fill(HOT, b);
    within(b, () => { for (let i = 0; i < 3; i++) slab(INK, i % 2 ? 0 : -6, -7.5 + i * 4, 6, 4); fill('rgba(70,20,20,.22)', 'M0-14C3-7 3.4 0 1 8L9 8L9-14Z'); }); slab(RED, -.8, 3, 1.6, 9.4, .8);
  },
  capsule() {
    fill(DARK, 'M-2.4 8L2.4 8L4 12L-4 12Z'); slab('#aeb9bd', -5, 0, 10, 8.4, 1); slab('#7f8d94', 1.6, 0, 3.4, 8.4, 1); slab(HOT, -5, 3.4, 10, 1.5); slab(DARK, -6.6, 1.6, 1.8, 3.6, .6); slab(DARK, 4.8, 1.6, 1.8, 3.6, .6);
    fill(INK, 'M-1.8-10.5Q0-12 1.8-10.5L6.2-.6Q6.4 .8 5 .8L-5 .8Q-6.4 .8-6.2-.6Z'); fill(SHADE, 'M.6-11.2Q1.4-11 1.8-10.5L6.2-.6Q6.4 .8 5 .8L2.2 .8Z'); fill(GLASS, 'M-2.4-6.4L-.5-6.4L-.5-3L-3.6-3ZM2.4-6.4L.5-6.4L.5-3L3.6-3Z');
  },
  // tanks() {
  //   slab(DARK, -7, -1.5, 14, 2.4); slab(DARK, -7, 5, 14, 2); for (const s of [-1, 1]) { slab(GAS, s * 6.2 - 2.5, -4.5, 5, 13.5, 2.5); slab('#5fb39e', s * 6.2 + .5, -4.5, 2, 13.5, 1); slab(DARK, s * 6.2 - 1, 8.6, 2, 2.2); }
  //   const b = 'M0-13C4.6-9 4.8-5 4.4 7Q4.2 9 2.4 9L-2.4 9Q-4.2 9-4.4 7C-4.8-5-4.6-9 0-13Z'; fill(INK, b); within(b, () => { slab(SHADE, 1.6, -14, 5, 26); slab(HOT, -6, 4, 12, 2); });
  //   fill(GLASS, 'M0-10C2.6-8 3-5.5 2.6-3L-2.6-3C-3-5.5-2.6-8 0-10Z'); dot(SHINE, -.9, -6.6, .8);
  // },
  shuttle() {
    fill(DARK, 'M-3 8L3 8L2.6 11L-2.6 11Z'); fill(INK, 'M-2.5-5C-4 1-9 4-10 8.4L-9 9.6L-2 8.4Z'); fill(SHADE, 'M2.5-5C4 1 9 4 10 8.4L9 9.6L2 8.4Z'); fill(DARK, 'M-10 8.4L-9 9.6L-2 8.6L-2 7ZM10 8.4L9 9.6L2 8.6L2 7Z');
    const b = 'M0-13.5C3-12.4 3.6-8 3.6-4L3.6 9L-3.6 9L-3.6-4C-3.6-8-3-12.4 0-13.5Z'; fill('#fff8e6', b); within(b, () => { slab(SHADE, 1.6, -14, 4, 24); slab(DARK, -4, -14, 8, 2.2); });
    fill(GLASS, 'M-2.4-7.2Q0-9.6 2.4-7.2L2-5.6L-2-5.6Z'); fill(HOT, 'M-.9 1L.9 1L1.2 10.5L-1.2 10.5Z');
  },
  soyuz() { // módulo orbital redondo, cápsula en forma de campana, módulo de servicio y dos paneles largos
    const V = '#8f9a7c', W2 = '#6f7a60', P = '#28507f', E = '#7fa6cf';
    slab(DARK, -5, 6.2, 10, .9); for (const s of [-1, 1]) { const x = s < 0 ? -15.4 : 4.4; slab(P, x, 4.4, 11, 4.6, .4); for (const k of [2.75, 5.5, 8.25]) slab(E, x + k - .2, 4.4, .4, 4.6); slab(E, x, 6.5, 11, .4); }
    fill(DARK, 'M-1.7 12L-2.6 14.6L2.6 14.6L1.7 12Z'); fill(V, 'M-2.9 2.6L2.9 2.6L2.9 9.6L3.8 12.4L-3.8 12.4L-2.9 9.6Z'); fill(W2, 'M.9 2.6L2.9 2.6L2.9 9.6L3.8 12.4L1.2 12.4L.9 9.6Z'); slab('#e8e4d6', -2.9, 3.4, 5.8, .9); slab(HOT, -3, 9.2, 6, .7);
    fill('#7b8468', 'M-1.8-3.4L1.8-3.4Q3.4-1 3.3 2.4L-3.3 2.4Q-3.4-1-1.8-3.4Z'); fill('#5f6850', 'M.6-3.4L1.8-3.4Q3.4-1 3.3 2.4L1.1 2.4Q1.2-1 .6-3.4Z'); dot(GLASS, -.9, -.2, .85);
    slab(DARK, -.35, -14.4, .7, 4); slab('#cfd3cb', -1.3, -11.8, 2.6, 1.8, .4); dot(V, 0, -7, 3.7); within('M0-10.7A3.7 3.7 0 0 1 0-3.3Z', () => fill(W2, 'M.9-11L4-11L4-3L.9-3Z')); slab('#e8e4d6', -3.6, -7.4, 7.2, .8); dot(GLASS, -1.1, -8.8, .75);
  },
  roci() { c.scale(.68, .68); rocinante((f, ...p) => { c.fillStyle = f; c.beginPath(); for (let i = 0; i < p.length; i += 2) c.lineTo(p[i], p[i + 1]); c.fill(); }); },
  falcon() { // popa con los motores, cabina a un costado, mandíbulas, torreta y antena
    const L = '#d3d5d1', M = '#a0a5a6', N = '#5f666b', rust = '#a5594c';
    fill('#9fdcff', 'M-6.9 7.4Q0 11.4 6.9 7.4L6.1 9.4Q0 13-6.1 9.4Z'); fill(M, 'M6-3.5L9.6-6.6L12.6-6.6L12.6-3.6L8.6 .6Z'); fill(L, 'M9.4-9L10.2-10.8L12-10.8L12.8-9L12.8-4.6L9.4-4.6Z'); fill('#26343f', 'M9.9-9L10.5-10.3L11.7-10.3L12.3-9L12.3-7.8L9.9-7.8Z'); fill(L, FALCON);
    within(FALCON, () => {
      fill('rgba(40,45,55,.2)', 'M1.6-14L10-14L12 12L0 12C5 8 6 0 1.6-6.8Z'); slab(M, -10, .9, 20, 2.2); c.strokeStyle = M; c.lineWidth = .45; c.stroke(path('M-3.4 5L-6 9M3.4 5L6 9M-3.6-.6L-7-3M3.6-.6L7-3M0 5L0 10M-3.4-12.6L-3.4-5M3.4-12.6L3.4-5'));
      fill(rust, 'M-6.9-3.6L-5.4-3.2L-4.9-5.6L-6.2-6.1Z'); fill(rust, 'M4.4 4.2L7 5.2L6 7L3.6 5.8Z');
    });
    for (const x of [-3.6, 0, 3.6]) dot(N, x, 6.9 - Math.abs(x) * .12, .95);
    dot(N, 0, 2, 2.6); dot(L, 0, 2, 1.5); dot(M, -4.4, -2.6, 2.3); dot('#f4f5f2', -4.6, -2.8, 1.9); dot(M, -4.6, -2.8, .6);
  },
  stk() {
    fill(TK.M, 'M-1.2 3L-6.4 7.4L-6.4 10.6L-1.2 7.4ZM1.2 3L6.4 7.4L6.4 10.6L1.2 7.4Z');
    fill(TK.L, 'M-1.7-1Q-2.9 3-2.2 7Q-1.6 11.4 0 12.4Q1.6 11.4 2.2 7Q2.9 3 1.7-1Z'); fill(SHADE, 'M.4-1L1.7-1Q2.9 3 2.2 7Q1.6 11.4 .4 12.3Z');
    for (const s of [-1, 1]) { const x = s * 6.8; fill(TK.N, `M${x - 1.2} 3.4L${x - .7} 2L${x + .7} 2L${x + 1.2} 3.4L${x + 1.2} 14L${x + .6} 15.4L${x - .6} 15.4L${x - 1.2} 14Z`); fill(TK.B, `M${x - .45} 4.4L${x + .45} 4.4L${x + .45} 13.4L${x - .45} 13.4Z`); }
    dot(TK.L, 0, -6, 7.9); dot('#cfd6db', 0, -6, 6); ring(TK.N, 0, -6, 6, 6, .35); c.strokeStyle = TK.M; c.lineWidth = .35; for (let k = 0; k < 8; k++) { const a = k * Math.PI / 4 + .39; c.beginPath(); c.moveTo(Math.cos(a) * 3, -6 + Math.sin(a) * 3); c.lineTo(Math.cos(a) * 7.7, -6 + Math.sin(a) * 7.7); c.stroke(); }
    dot(TK.M, 0, -6, 2.9); dot('#fff', 0, -6, 1.4); dot(TK.B, 0, .3, .8); dot(TK.R, -7, -6, .5); dot(GAS, 7, -6, .5);
  },
  xwing() { // vista de arriba. Con las alas cerradas se ve un solo par; al acelerar se abren (wings) y asoman las cuatro, en abanico
    const k = wings * wings * (3 - 2 * wings), m = (a, b) => a + (b - a) * k; // m: de cerrada a abierta
    const wing = (col, shut, open) => { c.fillStyle = col; c.beginPath(); for (let i = 0; i < 8; i += 2) c.lineTo(m(shut[i], open[i]), m(shut[i + 1], open[i + 1])); c.fill(); };
    both(() => {
      if (k > 0) { // las de abajo: cerradas quedan tapadas por las de arriba
        wing(XW.N, [2, 3, 12.6, 5.2, 12.6, 8.2, 2, 9.2], [2, 5, 12.6, 9.6, 12, 12.4, 2, 9.8]); wing('#8f3a33', [8.6, 4.6, 10.3, 5, 10.3, 8.2, 8.6, 8.4], [8.2, 7.7, 9.9, 8.4, 9.5, 11.7, 7.8, 11.3]);
        slab(XW.D, m(12.5, 11.9), m(-2.4, 1.4), .8, 11.4);
      }
      wing(XW.L, [2, 1.6, 13, 4.6, 13, 8.6, 2, 9.6], [2, .6, 13.6, -.6, 13.6, 3, 2, 7]); wing('rgba(40,45,55,.16)', [2, 7.4, 13, 7, 13, 8.6, 2, 9.6], [2, 5, 13.6, 1.8, 13.6, 3, 2, 7]); wing(XW.R, [8.6, 3.4, 10.4, 3.9, 10.4, 8.8, 8.6, 9], [8.8, -.1, 10.6, -.3, 10.6, 4, 8.8, 4.6]);
      slab(XW.N, m(12.5, 13.2), m(-5.4, -9.6), .8, m(14.6, 13.6)); slab(XW.M, m(12.1, 12.8), m(3.4, -1.4), 1.6, m(5.8, 5), .4); slab(XW.D, m(12.6, 13.3), m(-7, -11), .6, 2);
      slab(XW.M, 2.5, m(1, .2), 3.4, m(8.6, 9.4), 1); slab(XW.N, 4.6, m(1, .2), 1.3, m(8.6, 9.4), .6); slab(XW.D, 3, m(.5, -.3), 2.4, 1.6, .7); slab(XW.D, 2.9, 9.4, 2.6, 2.5, .4); slab('#ff9d8a', 3.4, 11.35, 1.6, .8); });
    const b = 'M-.8-15.4Q0-16.2 .8-15.4L1.5-8L2.6 0L2.6 9.6L-2.6 9.6L-2.6 0L-1.5-8Z'; fill(XW.L, b);
    within(b, () => { fill('rgba(40,45,55,.2)', 'M.5-17L4-17L4 11L1.1 11Z'); slab(XW.N, -3, -13.6, 6, .7); slab(XW.R, -2, -9, .75, 6.4); slab(XW.R, 1.25, -9, .75, 6.4); });
    fill('#27333d', 'M-1.1-4.4L1.1-4.4L1.7 .8L-1.7 .8Z'); fill(SHINE, 'M-.8-3.8L-.1-3.8L-.1-2L-1-2Z'); slab(XW.L, -.15, -4.4, .3, 5.2); dot(XW.D, 0, 3, 1.35); dot('#f1f1ee', 0, 3, 1); dot('#4f8fd0', 0, 3, .5); slab(XW.N, -1.4, 5.6, 2.8, 2.6, .3);
  }
};
// Alas de la xwing: 0 cerradas, 1 abiertas. Se abren al acelerar, y se cierran WING_WAIT segundos después de soltar, para que no aleteen con toques cortos.
const WING_TIME = .2, WING_WAIT = .6; // segundos que tardan en abrirse o cerrarse, y que esperan abiertas
let wings = 0, wingT = 0;
function flap(dt) { wingT = g.jf > 0 ? WING_WAIT : Math.max(0, wingT - dt); wings = Math.max(0, Math.min(1, wings + (wingT > 0 ? dt : -dt) / WING_TIME)); }
let craft = load('periapsis.nave'), pop = 0; // pop: al cambiarla crece un momento, para verla bien
if (craft === 'xwing2') craft = 'xwing'; if (!SHIPS[craft]) craft = 'simple'; // el cartel de tocar la nave sale cada vez que se abre el juego, hasta tocarla
function swap() { audio(); const k = Object.keys(SHIPS); craft = k[(k.indexOf(craft) + 1) % k.length]; save('periapsis.nave', craft); pop = 1; tone(660, 0, .1, 'triangle', .07); $('hint').hidden = true; }
$('bship').onclick = swap;

// Naves que en vez de gas largan un haz de luz. Las que no están acá largan gas.
const BEAM_LONG = 1.5; // largo de los haces
// col: color. tail y side: distancia del centro de la nave a la cola y a los costados, desde donde salen los haces (si es de más, queda despegado).
// w: mitad del ancho del haz al salir, igual a la del motor dibujado. x: para las de dos motores, cuánto se separa cada uno del centro. tip: cuántas veces más ancha es la punta.
const BEAMS = {
  roci:   { col: '90,185,255',  tail: 13,  side: 5,    w: 3.1 },
  falcon: { col: '150,215,255', tail: 6,   side: 9,    w: 6.1, tip: 1.3 },
  stk:    { col: '143,224,200', tail: 14,  side: 7,    w: 1.2, x: 6.8 },
  xwing:  { col: '150,215,255', tail: 11.5, side: 13.4, w: 1.3, x: 4.2 }
};
const BEAM_BRAKE = '255,75,60', BRAKE_LONG = .85; // al frenar, en todas las naves: color, y largo comparado con el de acelerar

function beam(col, x, y, a, f, w, long = 1, tip = 1.95) { // a: hacia dónde sale; f: intensidad. Blanco al salir y abriéndose hacia la punta
  const L = (14 + 30 * f) * BEAM_LONG * long * (calm ? 1 : .95 + Math.random() * .1), s = c.createLinearGradient(0, 0, L, 0), al = .5 + .5 * f;
  s.addColorStop(0, `rgba(255,255,255,${al})`); s.addColorStop(.22, `rgba(${col},${.9 * al})`); s.addColorStop(1, `rgba(${col},0)`);
  c.save(); c.translate(x, y); c.rotate(a); c.fillStyle = s; c.beginPath(); c.moveTo(0, -w); c.lineTo(L, -w * tip); c.lineTo(L, w * tip); c.lineTo(0, w); c.fill(); c.restore();
}
function beams({ col, tail, side, w, x, tip }) {
  const f = g.jf || 0, l = g.jl || 0;
  if (f) for (const at of x ? [-x, x] : [0]) beam(f < 0 ? BEAM_BRAKE : col, at, tail, Math.PI / 2, Math.abs(f), w, f < 0 ? BRAKE_LONG : 1, tip); // siempre de atrás: al frenar, rojo
  if (l) beam(col, l > 0 ? side : -side, 0, l > 0 ? 0 : Math.PI, Math.abs(l), 1.9, .6);
}
function ship() {
  const q = z * 1.15 * (1 + 1.6 * Math.min(1, pop * 1.6));
  c.save(); c.translate(X(g.s.x), Y(g.s.y)); c.rotate(Math.atan2(g.hx, g.hy)); c.scale(q, q); if (BEAMS[craft]) beams(BEAMS[craft]); SHIPS[craft](); c.restore();
}

// Choques: cada tipo de astro tiene el suyo. A los agujeros negros la nave cae en espiral, en los gigantes gaseosos se hunde, en las estrellas se quema y contra lo sólido explota.
const WRECK = { hole: 'gulp', galaxy: 'gulp', gas: 'sink', star: 'burn', dwarf: 'burn' }, GULP = .95; // GULP: segundos que tarda en caer
function smash() {
  const b = g.crash, s = g.s, R = Math.random, some = f => f[Math.floor(R() * f.length)];
  if (!b) { // radiación, o la cápsula del rescate, que es la que choca
    const at = g.deadKind === 'late' ? g.systems[0].bodies[1] : s; sfx.dead(); if (g.deadKind === 'lost') return;
    for (let i = 0; i < 46; i++) { const a = R() * 6.28, v = 15 + R() * 95; bits.push({ x: at.x, y: at.y, vx: Math.cos(a) * v, vy: Math.sin(a) * v, l: 1.3, m: 1.3, r: 1 + R() * 3, c: i % 3 ? HOT : INK }); } return;
  }
  const how = WRECK[b.kind] || 'blast', out = Math.atan2(s.y - b.y, s.x - b.x), ux = Math.cos(out), uy = Math.sin(out), x = b.x + ux * b.R, y = b.y + uy * b.R; // out: hacia afuera del astro; x, y: dónde tocó
  wreck = { how, b, out, x, y, t: 0, side: s.vy * ux - s.vx * uy }; sfx[how](); // side: velocidad de costado, positiva en sentido antihorario
  const throwBit = (wide, v0, v1, l, r, col, w) => { const a = out + (R() - .5) * wide, v = v0 + R() * (v1 - v0); bits.push({ x, y, vx: Math.cos(a) * v, vy: Math.sin(a) * v, l, m: l, r, c: col, w }); };
  if (how === 'blast') {
    const wide = b.R < 16 ? 6.28 : 2.9, land = b.gm || b.kind === 'ast' || b.kind === 'comet' ? hues(b) : ['#9aa3ab', '#5b8fb0', INK]; // contra algo chico, para todos lados
    for (let i = 0; i < 24; i++) throwBit(wide, 15, 80, .8 + R() * .7, 1.5 + R() * 3, some(land)); // polvo del astro
    for (let i = 0; i < 16; i++) throwBit(wide, 45, 150, 1 + R() * .5, 1.2 + R() * 1.8, some([INK, INK, HOT, DARK]), (R() < .5 ? -1 : 1) * (4 + R() * 12)); // pedazos de la nave
    for (let i = 0; i < 16; i++) throwBit(wide, 60, 190, .3 + R() * .4, 1 + R() * 2, some(['#fff3c4', '#ffb454', HOT])); // chispas
  } else if (how === 'burn') {
    const col = b.kind === 'dwarf' ? ['#ffffff', '#cfeee6', '#8fb8ff'] : b.tint === 'blue' ? ['#ffffff', '#bcd6ff', '#8fb8ff'] : ['#fff3c4', '#ffb454', '#ff8f4a', HOT];
    for (let i = 0; i < 60; i++) throwBit(R() < .6 ? .7 : 2.6, 6, 75, .4 + R() * .95, 1.5 + R() * 3.6, some(col)); wreck.col = col[1];
  } else if (how === 'sink') for (let i = 0; i < 12; i++) throwBit(2.8, 5, 26, .9 + R() * .6, 2.5 + R() * 3, hues(b)[i % 3 ? 2 : 0]);
}
function hull(x, y, a, sx, sy = sx) { const q = z * 1.15; c.save(); c.translate(X(x), Y(y)); c.rotate(a); c.scale(q * sx, q * sy); SHIPS[craft](); c.restore(); }
function ruin() { // lo que queda de la nave, según el choque
  const { how, b, out, x, y, t, side } = wreck, head = Math.atan2(g.hx, g.hy), ux = Math.cos(out), uy = Math.sin(out);
  if (how === 'gulp') { // cae en espiral, de punta y estirada por la marea
    const k = Math.min(1, t / GULP), a = out + (calm ? 0 : Math.sign(side || 1) * 5 * k * k), r = (b.R + Core.SHIP) * (1 - k ** 1.5), to = -a - Math.PI / 2; let d = (to - head) % 6.2832; if (d > Math.PI) d -= 6.2832; if (d < -Math.PI) d += 6.2832;
    if (k < 1) { c.globalAlpha = 1 - k ** 3; hull(b.x + Math.cos(a) * r, b.y + Math.sin(a) * r, k < .3 ? head + d * k / .3 : to, (1 - k) ** 1.3, (1 - k) * (1 + 2.4 * k)); }
    const h = Math.max(b.R, 8), e = Math.max(0, 1 - Math.abs(t - GULP) / .3); if (e) { c.globalAlpha = e * .9; c.strokeStyle = '#ffe1aa'; c.lineWidth = (1 + 3 * e) * z; circ(X(b.x), Y(b.y), h * (1.35 + .5 * Math.max(0, t - GULP)) * z); c.stroke(); } // el borde brilla al tragarla
  } else if (how === 'sink') { // se hunde entre las nubes y deja ondas
    const k = Math.min(1, t / 1.1), go = 1 - Math.exp(-2.5 * t), tint = hues(b)[2];
    c.save(); circ(X(b.x), Y(b.y), b.R * z); c.clip(); c.strokeStyle = tint; for (let i = 0; i < 3; i++) { const w = t - i * .2; if (w > 0 && w < 1) { c.globalAlpha = .75 * (1 - w); c.lineWidth = (3.5 - 2.5 * w) * z; circ(X(x), Y(y), (5 + 34 * w) * z); c.stroke(); } } c.restore();
    if (k < 1) { const v = Math.max(-60, Math.min(60, side)) * .25; c.globalAlpha = (1 - k) ** 1.2; hull(g.s.x + (-ux * 20 - uy * v) * go, g.s.y + (-uy * 20 + ux * v) * go, head, 1 - .45 * k); }
  } else if (how === 'burn') { // se consume en una llamarada
    const k = Math.min(1, t / .45), e = Math.max(0, 1 - t / .9), r = (14 + 30 * Math.min(1, t * 4)) * z, f = c.createRadialGradient(X(x), Y(y), 0, X(x), Y(y), r); f.addColorStop(0, wreck.col); f.addColorStop(1, wreck.col + '00');
    c.globalAlpha = e * .85; c.fillStyle = f; circ(X(x), Y(y), r); c.fill(); if (k < 1) { c.globalAlpha = 1 - k; hull(g.s.x - ux * 5 * k, g.s.y - uy * 5 * k, head, 1 - .6 * k); }
  } else { // explosión: destello y onda
    if (t < .22 && !calm) { c.globalAlpha = 1 - t / .22; c.fillStyle = '#fff3c4'; circ(X(x), Y(y), (8 + 90 * t) * z); c.fill(); }
    if (t < .6) { c.globalAlpha = .8 * (1 - t / .6); c.strokeStyle = '#ffb454'; c.lineWidth = (4 - 5 * t) * z; circ(X(x), Y(y), (6 + 110 * t) * z); c.stroke(); }
  }
  c.globalAlpha = 1;
}

// Radiación: rayos sueltos con su estela, y las ráfagas, que no entran en la cola de los astros.
const BEAM = '#d3b4ff';
function muons(b) { // la lluvia de muones sigue para adelante, abriéndose; el mensaje, solo si pegó en el planeta que estás orbitando
  const a = Math.atan2(b.vy, b.vx); for (let i = 0; i < 14; i++) { const q = a + (Math.random() - .5) * 1.1, v = 90 + Math.random() * 90; bits.push({ x: b.x, y: b.y, vx: Math.cos(q) * v, vy: Math.sin(q) * v, l: .8, m: .8, r: .9 + Math.random() * .8, c: BEAM }); }
  if (b.home && !g.muons && !g.burst && !g.alert) { g.muons = true; g.alert = { t: txt.egg.muon, left: 4 }; }
}
const glow = w => Math.max(0, Math.min(1, (w.end - g.s.t) / .5, (g.s.t - w.at + Core.RAY.warn) / .5));
function shelter() { // zona protegida: la atmósfera de cada astro y un cono detrás, esfumado en la punta
  const w = g.burst, k = glow(w), a = Math.atan2(-w.y, w.x), { open, len } = Core.COVER, n = 1 + open * open, e = (Math.sqrt(open * open + n * (len * len - 1)) - open) / n, t = Math.atan2(1 + e * open, e); // e, t: dónde el costado se junta con el arco del final
  for (const q of g.systems) {
    const r = Core.tail(q) * z, x = X(q.x), y = Y(q.y), L = r * len; if (x < -L || x > W + L || y < -L || y > V + L) continue;
    c.save(); c.translate(x, y); c.rotate(a); const f = c.createRadialGradient(0, 0, 0, 0, 0, L); f.addColorStop(0, `rgba(143,224,200,${.34 * k})`); f.addColorStop(.6, `rgba(143,224,200,${.2 * k})`); f.addColorStop(1, 'rgba(143,224,200,.02)');
    c.fillStyle = f; c.beginPath(); c.moveTo(0, -r); c.arc(0, 0, L, -t, t); c.lineTo(0, r); c.arc(0, 0, r, Math.PI / 2, Math.PI * 1.5); c.closePath(); c.fill(); c.restore();
  }
}
function rays(now) {
  const w = g.burst; c.lineCap = 'round';
  if (w) {
    const on = g.s.t >= w.at, k = glow(w);
    const D = Math.hypot(W, H) / 2, px = W / 2 - w.x * D, py = H / 2 + w.y * D, f = c.createLinearGradient(px, py, px + w.x * D * .7, py - w.y * D * .7), v = k * (on ? .5 : .5 + (calm ? 0 : .14 * Math.sin(now * 9))); // brillo del lado por el que viene
    f.addColorStop(0, `rgba(190,140,255,${v})`); f.addColorStop(1, 'rgba(190,140,255,0)'); c.fillStyle = f; c.fillRect(0, 0, W, V);
    if (on) { // trazos que barren la pantalla, fijos al mundo
      const L = Math.hypot(W, 2 * V - H) / z + 80, t = g.s.t * 520; c.strokeStyle = BEAM; c.lineWidth = 1.3; c.globalAlpha = .75 * k; c.beginPath();
      const cu = cam.x * w.x + cam.y * w.y, cv = cam.x * -w.y + cam.y * w.x, m = v => ((v % L) + L) % L;
      for (let i = 0; i < 90; i++) {
        const p = m(((i * .7549) % 1) * L + t * (.85 + i % 5 * .08) - cu) - L / 2 + cu, q = m(((i * .5698) % 1) * L - cv) - L / 2 + cv, x = p * w.x - q * w.y, y = p * w.y + q * w.x;
        if (Core.shaded(g, x, y) || Core.shaded(g, x - w.x * 20, y - w.y * 20)) continue; c.moveTo(X(x), Y(y)); c.lineTo(X(x - w.x * 20), Y(y - w.y * 20));
      }
      c.stroke(); c.globalAlpha = 1;
    }
  }
  for (const b of g.rays) {
    const x = X(b.x), y = Y(b.y), q = 24 * z / Core.RAY.v, tx = x - b.vx * q, ty = y + b.vy * q, f = c.createLinearGradient(x, y, tx, ty); f.addColorStop(0, BEAM); f.addColorStop(1, 'rgba(211,180,255,0)');
    c.strokeStyle = f; c.lineWidth = 3.2 * z; c.beginPath(); c.moveTo(x, y); c.lineTo(tx, ty); c.stroke(); dot('#fff', x, y, 2.3 * z);
  }
  if (g.flash > 0) { c.globalAlpha = g.flash; c.strokeStyle = g.shield > 0 ? BEAM : HOT; c.lineWidth = 2.5; circ(X(g.s.x), Y(g.s.y), 20 * z); c.stroke(); c.globalAlpha = 1; }
  c.lineCap = 'butt';
}
function puff(ux, uy, f) { // el gas sale para el lado contrario al empuje; f = intensidad
  if (BEAMS[craft] || Math.random() > .25 + f) return;
  const a = (Math.random() - .5) * .5, cx = ux * Math.cos(a) - uy * Math.sin(a), cy = ux * Math.sin(a) + uy * Math.cos(a), v = (110 + Math.random() * 60) * (.45 + .55 * f);
  bits.push({ x: g.s.x + ux * 8, y: g.s.y + uy * 8, vx: g.s.vx + cx * v, vy: g.s.vy + cy * v, l: .4, m: .4, r: (1.5 + Math.random() * 2) * (.5 + .6 * f), c: '#e9f7ef' });
}

// Explorar: colores del fondo según la distancia a la Tierra en el juego.
const DEEP = [[0, 31, 36, 47], [25000, 25, 34, 47], [47000, 22, 27, 42], [54500, 20, 24, 44], [85000, 24, 34, 58], [118000, 25, 29, 52], [165000, 31, 27, 56], [215000, 38, 31, 50], [270000, 42, 31, 45], [Core.MAP.EDGE + 4000, 18, 19, 30], [Core.MAP.WEB - 2000, 16, 17, 28], [Core.MAP.WEB + 10000, 29, 16, 22], [Core.MAP.LAST - 10000, 38, 16, 20], [Core.MAP.LAST + 200, 96, 32, 22]];

// Regiones del modo infinito: cada 25 años luz el fondo termina de pasar, muy de a poco, al color siguiente.
const SKY = [[31, 36, 47], [15, 43, 48], [15, 35, 62], [36, 30, 66], [54, 26, 46]], REGION = 25;
function sky() {
  if (g.open) {
    const r = Math.hypot(g.s.x, g.s.y), i = Math.max(1, DEEP.findIndex(d => d[0] > r)), a = r >= DEEP[DEEP.length - 1][0] ? DEEP[DEEP.length - 1] : DEEP[i - 1], b = r >= a[0] && a === DEEP[DEEP.length - 1] ? a : DEEP[i], k = a === b ? 0 : (r - a[0]) / (b[0] - a[0]);
    return [1, 2, 3].map(n => Math.round((a[n] + (b[n] - a[n]) * k) * DIM));
  }
  const u = g.m ? 0 : Core.now(g) / REGION, i = Math.floor(u), q = u - i, k = q * q * (3 - 2 * q), a = SKY[i % SKY.length], b = SKY[(i + 1) % SKY.length];
  return a.map((v, n) => Math.round((v + (b[n] - v) * k) * DIM));
}
// Energía oscura: un hueco negro con un remolino azul alrededor y estrellas estiradas en arco, que se van alejando del centro. Al entrar, todo el fondo se pone más azul (gloom).
const GLOOM = [205, 44, 233]; //[10, 30, 104];
let gloom = 0;
function tint(dt) { let k = 0; if (mode !== 'menu' && !g.m) for (const q of g.dark) k = Math.max(k, 1 - (Math.hypot(q.x - g.s.x, q.y - g.s.y) / q.size) ** 2); gloom += (Math.min(1, k * 1.6) - gloom) * (1 - Math.exp(-dt * 5)); if (gloom < .004) gloom = 0; }
const CORE = .4, swirls = []; // CORE: tamaño del hueco negro, comparado con el de la zona
function swirl(n) { // el remolino, pintado una sola vez; hay tres distintos. Unidad: el radio de la zona
  const k = document.createElement('canvas'), q = k.getContext('2d'), rnd = i => { const v = Math.sin((n * 7.3 + i) * 9173.3) * 4375.5; return v - Math.floor(v); }; k.width = k.height = 560; q.translate(280, 280); q.scale(280, 280);
  const disc = stops => { const f = q.createRadialGradient(0, 0, 0, 0, 0, 1); for (const [p, col] of stops) f.addColorStop(p, col); q.fillStyle = f; q.beginPath(); q.arc(0, 0, 1, 0, 7); q.fill(); };
  disc([[0, 'rgba(24,52,150,.9)'], [.5, 'rgba(34,74,186,.85)'], [.68, 'rgba(26,56,150,.5)'], [1, 'rgba(16,34,100,0)']]);
  q.globalCompositeOperation = 'lighter'; q.lineCap = 'round';
  for (let i = 0; i < 420; i++) { // hebras en espiral, más claras de un lado
    const a = rnd(i) * 6.283, d = rnd(i + 500) ** 1.5, r = CORE + .03 + d * .42, len = .35 + rnd(i + 1000) * 1.1, lit = (.5 + .5 * Math.cos(a + len / 2)) ** 2, thin = rnd(i + 1500);
    q.strokeStyle = `rgba(${lit > .55 && d < .3 ? '225,228,200' : ['70,120,235', '110,165,255', '90,95,215', '150,200,255'][i % 4]},${(.035 + .13 * lit) * (1 - d * .75) * (1.3 - thin)})`; q.lineWidth = .006 + thin * .05;
    q.beginPath(); for (let s = 0; s <= 10; s++) { const t = s / 10, w = r * (1 + .2 * t * len); q.lineTo(Math.cos(a + t * len) * w, Math.sin(a + t * len) * w); } q.stroke();
  }
  q.globalCompositeOperation = 'source-over'; disc([[0, '#03050d'], [CORE - .05, '#03050d'], [CORE + .01, 'rgba(4,8,26,.85)'], [CORE + .09, 'rgba(6,14,50,0)'], [1, 'rgba(0,0,0,0)']]);
  return k;
}
function gloomy(q, now) {
  const x = X(q.x), y = Y(q.y), R = q.size * z, t = calm ? 0 : now, n = Math.floor(q.id * 997) % 3; if (x < -R || x > W + R || y < -R || y > V + R) return;
  c.save(); c.translate(x, y); c.rotate(q.id * 6 - t * .1); c.drawImage(swirls[n] ||= swirl(n), -R, -R, 2 * R, 2 * R); c.restore();
  c.lineCap = 'round';
  // for (let i = 0; i < 170; i++) { // estrellas: cerca del hueco son arcos, y se sueltan hacia afuera
  //   const rnd = j => { const v = Math.sin((i + j) * 9173.3) * 4375.5; return v - Math.floor(v); }, h = rnd(0) ** 1.6, k = (t * .05 * (.6 + h) + rnd(300)) % 1, r = R * (CORE + .02 + .62 * k), a = rnd(600) * 6.283 + q.id * 6 - t * .1, l = (.03 + .1 * (1 - k)) * (.4 + h);
  //   c.globalAlpha = Math.min(1, k * 8, (1 - k) * 3) * (.35 + .6 * h); c.strokeStyle = i % 9 ? i % 3 ? '#ffffff' : '#a8d4ff' : '#ffc9a0'; c.lineWidth = .7 + 1.1 * h; c.beginPath(); c.arc(x, y, r, a, a + l); c.stroke();
  // }
  c.lineCap = 'butt'; c.globalAlpha = 1;
}
let shown = '';
function paint() { // el fondo tiñe también la parte de abajo y los botones
  const s = sky(), rgb = k => s.map(v => Math.round(v * k)), css = `rgb(${s.map((v, n) => Math.round(v + (GLOOM[n] - v) * .5 * gloom))})`; if (css === shown) return css;
  const set = (n, v) => document.documentElement.style.setProperty(n, v);
  set('--bg', css); set('--dark', rgb(.9).join(' ')); set('--key', `rgb(${rgb(1.55 / DIM)})`); set('--edge', `rgb(${rgb(1.22 / DIM)})`);
  document.querySelector('meta[name=theme-color]').content = css;
  return shown = css;
}
function dust() { // Explorar: polvo de los cinturones, solo de fondo, y el borde donde termina el viento del Sol
  const q = 25, r0 = Math.hypot(cam.x, cam.y), v = Math.hypot(W, 2 * V - H) / 2 / z, hz = Core.MAP.HELIO;
  if (Math.abs(r0 - hz) < v + 80) for (const [d, col] of [[-26, '80,170,150'], [0, '70,120,200'], [26, '120,90,190']]) { c.strokeStyle = `rgba(${col},.16)`; c.lineWidth = 26 * z; circ(X(0), Y(0), (hz + d) * z); c.stroke(); }
  const m = Core.MAP.BELTS.find(m => r0 > m.r0 - v && r0 < m.r1 + v); if (!m) return; c.fillStyle = m.ice ? '#cfe3e6' : '#cdb7a0';
  const i0 = Math.floor((cam.x - W / 2 / z) / q), i1 = Math.ceil((cam.x + W / 2 / z) / q), j0 = Math.floor((cam.y - (V - H / 2) / z) / q), j1 = Math.ceil((cam.y + H / 2 / z) / q);
  for (let i = i0; i <= i1; i++) for (let j = j0; j <= j1; j++) {
    const h = Math.sin(i * 127.1 + j * 311.7) * 43758.5, a = h - Math.floor(h), k = a * 97 % 1, x = (i + a) * q, y = (j + k) * q, d = Math.hypot(x, y); if (d < m.r0 || d > m.r1) continue;
    c.globalAlpha = .16 + .34 * k * k; circ(X(x), Y(y), (.7 + 2 * (a * 31 % 1) ** 3) * z); c.fill();
  }
  c.globalAlpha = 1;
}
function names() { // Explorar: cada lugar con su nombre debajo
  c.textAlign = 'center'; c.fillStyle = INK;
  for (const b of g.bodies) { const t = b.is && txt.place[b.is]; if (!t || b.sys.pair && b.gm) continue; c.globalAlpha = b.o ? .6 : .85; c.font = `700 ${b.o ? 11 : 14}px Barlow, system-ui, sans-serif`; c.fillText(t, X(b.x), Y(b.y) + (b.size * .8 || !b.o && b.sys.cloud && b.R < 20 && b.sys.cloud.R * .72 || b.R) * z + (b.o ? 13 : 17 + 14 * z)); }
  c.globalAlpha = .85; c.font = '700 14px Barlow, system-ui, sans-serif'; for (const m of g.systems) if (m.pair) c.fillText(txt.place[m.pair], X(m.x), Y(m.y) + (m.R + 14) * z + 17); // estrella doble: un solo nombre
  for (const m of g.soft) c.fillText(txt.place[m.id], X(m.x), Y(m.y) + (m.soft === 'void' ? 0 : m.R * .95 + 12) * z);
  c.globalAlpha = 1;
}
function signs(home) { // Explorar: en el borde de la pantalla, hacia dónde quedan los lugares sin visitar más cercanos
  const E = 8, sx = Math.max(20, Math.min(W - 20, X(g.s.x))), sy = Math.max(20, Math.min(H - 20, Y(g.s.y))), used = [], near = [], tags = [];
  for (const q of g.spots.values()) if (!g.visited.has(q.id)) { const d = Math.hypot(q.x - g.s.x, q.y - g.s.y); if (d < 3600) near.push([d, q]); }
  for (const [d, q] of near.sort((a, b) => a[0] - b[0]).slice(0, 3)) {
    const x = X(q.x), y = Y(q.y), r = Math.max(10, q.R) * z; if (x > -r && x < W + r && y > -r && y < H + r) continue;
    const dx = x - sx, dy = y - sy, kx = ((dx > 0 ? W - E : E) - sx) / (dx || 1e-9), ky = ((dy > 0 ? H - E : E) - sy) / (dy || 1e-9), side = kx < ky, k = Math.min(kx, ky); // sobre la línea que va de la nave al lugar
    let px = sx + dx * k, py = sy + dy * k; const way = side ? py > H / 2 ? -4 : 4 : px > W / 2 ? -4 : 4;
    while (used.some(u => Math.hypot(u[0] - px, u[1] - py) < 16) || home && Math.hypot(home[0] - px, home[1] - py) < home[2]) if (side) py += way; else px += way;
    used.push([px, py]); c.globalAlpha = .9 - .45 * Math.min(1, d / 3600); c.fillStyle = '#f2c983'; c.save(); c.translate(px, py); c.rotate(Math.atan2(dy, dx)); c.beginPath(); c.moveTo(6, 0); c.lineTo(-4, -5); c.lineTo(-4, 5); c.fill(); c.restore();
    const name = !q.secret && txt.place[q.pair || q.id]; if (!name) continue; // las sorpresas no se anuncian
    c.font = '600 11px Barlow, system-ui, sans-serif'; const w = c.measureText(name).width, ty = Math.max(12, Math.min(H - 5, py + 4));
    for (const s of px > W / 2 ? [-1, 1] : [1, -1]) { // al costado de la flecha, hacia adentro; si no entra o pisa otra cosa, del otro lado
      const x0 = s > 0 ? px + 10 : px - 10 - w; if (x0 < 4 || x0 + w > W - 4) continue;
      if (tags.some(u => x0 < u[1] + 4 && x0 + w > u[0] - 4 && Math.abs(ty - u[2]) < 13) || used.some(u => u[0] > x0 - 7 && u[0] < x0 + w + 7 && Math.abs(u[1] - py) < 12) || home && home[0] > x0 - home[2] && home[0] < x0 + w + home[2] && Math.abs(home[1] - py) < home[2]) continue;
      tags.push([x0, x0 + w, ty]); c.globalAlpha = .55; c.fillStyle = INK; c.textAlign = 'left'; c.fillText(name, x0, ty); break;
    }
  }
  c.globalAlpha = 1;
}
function compass() { // hacia dónde queda la Tierra, cuando no se ve: al alejarse, la Tierra se achica hasta que queda solo una flecha azul contra el borde
  const b = g.home.bodies[0], x = X(b.x), y = Y(b.y), r = b.R * z; if (x > -r && x < W + r && y > -r && y < H + r) return;
  const far = Math.hypot(b.x - g.s.x, b.y - g.s.y), u = Math.max(0, Math.min(1, 1 - (far - 450) / 900)), edge = 13 + 23 * u; // u: 1 recién salida de la pantalla, 0 lejos
  const x0 = edge, y0 = roof() + 10, x1 = W - edge, y1 = H - edge, mx = W / 2, my = (y0 + y1) / 2, dx = x - mx, dy = y - my, k = Math.min((x1 - mx) / Math.abs(dx || 1e-9), (y1 - my) / Math.abs(dy || 1e-9)), a = Math.atan2(dy, dx), px = mx + dx * k, py = my + dy * k;
  c.save(); c.translate(px, py); c.globalAlpha = Math.max(.35, Math.min(1, Math.hypot(px - X(g.s.x), py - Y(g.s.y)) / 90)); // si la nave anda cerca, se aclara
  if (u > .05) {
    let s = cache.get(b); if (!s) cache.set(b, s = sprite(b)); const S = s.S * 7 / b.R * u;
    c.fillStyle = `rgba(${sky().map(v => Math.round(v * .6))},${.7 * u})`; circ(0, 0, 25 * u); c.fill(); c.drawImage(s.k, -S / 2, -S / 2, S, S);
  }
  c.fillStyle = '#62b4ee'; c.rotate(a); c.translate(13 * u, 0); c.beginPath(); c.moveTo(7, 0); c.lineTo(-4, -6); c.lineTo(-4, 6); c.fill(); c.restore(); return [px, py, 17 + 16 * u];
}
function draw(now) {
  c.setTransform(dpr, 0, 0, dpr, 0, 0); c.fillStyle = paint(); c.fillRect(0, 0, W, V);
  const lone = g.open ? 1 - .8 * Math.max(0, Math.min(1, (Math.hypot(g.s.x, g.s.y) - Core.MAP.EDGE) / 2000)) : 1; // entre las galaxias casi no hay estrellas
  for (const s of stars) { const m = (v, n) => (v % n + n) % n; c.globalAlpha = (.25 + s.d * 2.2) * lone; c.fillStyle = INK; c.fillRect(m(s.x * W - cam.x * z * s.d, W), m(s.y * V + cam.y * z * s.d, V), s.r, s.r); }
  c.globalAlpha = 1; if (g.open) { milky(); cosmos(); dust(); for (const n of g.clouds) if (n.art) cloud(n); for (const m of g.soft) if (m.soft === 'void') hollow(m); else if (m.soft !== 'cloud') cluster(m); } // las nebulosas famosas quedan de fondo
  for (const q of g.dark || []) gloomy(q, now);
  if (g.mark && mode !== 'menu') { // hasta dónde llegaste en tu mejor viaje
    const r = markR(), a = Math.atan2(cam.y, cam.x), x = X(Math.cos(a) * r), y = Y(Math.sin(a) * r); // un círculo alrededor de la Tierra
    if (Math.abs(Math.hypot(cam.x, cam.y) - r) * z < Math.hypot(W, 2 * V - H) / 2) {
      c.globalAlpha = g.beat ? .6 : 1; c.strokeStyle = c.fillStyle = '#f2c983'; c.lineWidth = 2; c.setLineDash([12, 8]); circ(X(0), Y(0), r * z); c.stroke(); c.setLineDash([]);
      c.font = '700 14px Barlow, system-ui, sans-serif'; c.textAlign = 'center'; const t = g.beat ? txt.hud.recordBeaten : txt.hud.record(num(g.mark, 1)), w = c.measureText(t).width / 2 + 12; c.fillText(t, Math.max(w, Math.min(W - w, x)), y - 9); c.globalAlpha = 1;
    }
  }

  for (const q of g.systems) if (q.gm && q.bodies[0] && !q.core) air(q);
  if (g.burst && !g.dead) shelter();
  if (g.m) for (const k of g.m.marks) { // objetivos de la misión
    const o = k.x != null ? k : k.body != null ? g.systems[k.sys].bodies[k.body] : g.systems[k.sys], x = X(o.x), y = Y(o.y), ok = g.seenMarks.has(g.m.marks.indexOf(k)); // ok: ya pasaste por ahí
    if (k.beam) { // antena del planeta que gira, con su haz
      const { a, w, half, r } = k.beam, t = -a - w * g.s.t, R0 = o.R * z; c.fillStyle = '#8fe0c826'; c.beginPath(); c.arc(x, y, r * z, t - half, t + half); c.arc(x, y, R0, t + half, t - half, true); c.fill();
      c.strokeStyle = GAS; c.lineWidth = 3; c.beginPath(); c.moveTo(x + Math.cos(t) * R0 * .9, y + Math.sin(t) * R0 * .9); c.lineTo(x + Math.cos(t) * (R0 + 12 * z), y + Math.sin(t) * (R0 + 12 * z)); c.stroke(); continue;
    }
    if (k.r2) { c.strokeStyle = '#f2c98326'; c.lineWidth = (k.r2 - k.r) * z; circ(x, y, (k.r + k.r2) / 2 * z); c.stroke(); }
    c.strokeStyle = ok ? GAS : '#f2c983'; c.lineWidth = 2; if (!ok) c.setLineDash([7, 7]); for (const q of [k.r, k.r2]) if (q) { circ(x, y, q * z); c.stroke(); } c.setLineDash([]);
    if (k.prog && g.frac > 0) { c.strokeStyle = GAS; c.lineWidth = 4; c.beginPath(); c.arc(x, y, k.r * z, -Math.PI / 2, -Math.PI / 2 + 2 * Math.PI * Math.min(1, g.frac)); c.stroke(); } // cuánto falta para cumplirlo

  }
  const d = g.dom; // vuelta en curso
  if (mode !== 'menu' && d.i && (!g.m || g.systems[g.m.lap - 1] === d && !(g.m.dir * d.turn < 0)) && (g.m ? Math.abs(d.turn) : d.near) > (g.m ? .5 : .15)) { // en los otros modos muestra lo que cuenta para el gas (counts, en physics.js)
    const dir = g.m ? Math.sign(d.turn) : Math.sign((g.s.x - d.x) * g.s.vy - (g.s.y - d.y) * g.s.vx) || 1, done = g.m ? Math.abs(d.turn) : d.near, out = !g.m && !Core.counts(g);
    const r = (d.bodies[0].rs ? 58 : d.R + 14) * z, end = -g.ang, st = end + dir * done; c.lineWidth = 4; c.lineCap = 'round'; c.strokeStyle = '#8fe0c833'; circ(X(d.x), Y(d.y), r); c.stroke();
    c.globalAlpha = out ? .35 : 1; c.strokeStyle = !g.m && d.laps ? INK : GAS; c.beginPath(); c.arc(X(d.x), Y(d.y), r, st, end, dir > 0); c.stroke(); c.lineCap = 'butt'; c.globalAlpha = 1; // apagada: vas de paso, afuera del círculo y su margen, y no suma; clara: ya le diste una vuelta, solo suma al completar otra
  }
  for (const w of waves) for (let i = 0; i < 4; i++) { const t = w.t - i * .28; if (t > 0) { c.globalAlpha = Math.max(0, .5 - t * .2); c.strokeStyle = '#cfeee6'; c.lineWidth = 2; circ(X(w.x), Y(w.y), (60 + t * 190) * z); c.stroke(); } } c.globalAlpha = 1;
  for (const e of eggs) egg(e);
  for (const b of g.bodies) body(b, now);
  if (!g.dead && !g.open) for (const b of g.rocks || []) { // aviso en el borde: por acá entra un asteroide
    const x = X(b.x), y = Y(b.y), r = b.R * z; if (x > -r && x < W + r && y > -r && y < H + r) continue;
    const q = b.o.w * 2, a = Math.atan2(b.y - b.sys.y, b.x - b.sys.x) + q, nx = X(b.sys.x + b.o.a * Math.cos(a)), ny = Y(b.sys.y + b.o.a * Math.sin(a)); // dónde va a estar en 2 segundos: si se aleja, no hace falta avisar
    if (Math.hypot(nx - W / 2, ny - H / 2) > Math.hypot(x - W / 2, y - H / 2)) continue;
    c.save(); c.translate(Math.max(9, Math.min(W - 9, x)), Math.max(9, Math.min(H - 9, y))); c.rotate(Math.atan2(ny - y, nx - x)); c.fillStyle = HOT; c.beginPath(); c.moveTo(10, 0); c.lineTo(-3, -8); c.lineTo(-3, 8); c.fill(); c.restore();
  }
  if (!g.dead) {
    const far = g.m && g.m.frame ? g.systems[0].bodies[g.m.frame] : null, by = far && Math.hypot(far.x - g.s.x, far.y - g.s.y) < g.m.marks[0].r ? far : null; // cerca de un objetivo que se mueve, los puntos se ven desde él
    const p = Core.predict(g, g.m ? 12 : 5.5, 1 / 90, by), n = p.pts.length / 2; c.fillStyle = p.hit ? HOT : INK;
    for (let i = 0; i < n; i++) { c.globalAlpha = .95 - .75 * i / (g.m ? 120 : 55); circ(X(p.pts[2 * i]), Y(p.pts[2 * i + 1]), 1.9); c.fill(); }
    c.globalAlpha = 1;
    if (p.hit) { const x = X(p.hit[0]), y = Y(p.hit[1]); c.strokeStyle = HOT; c.lineWidth = 3; c.beginPath(); c.moveTo(x - 6, y - 6); c.lineTo(x + 6, y + 6); c.moveTo(x + 6, y - 6); c.lineTo(x - 6, y + 6); c.stroke(); }
  }
  if (g.rays && !g.dead) rays(now);

  for (const b of bits) { c.globalAlpha = Math.max(0, b.l / b.m) * .8; c.fillStyle = b.c; if (b.w) { c.save(); c.translate(X(b.x), Y(b.y)); c.rotate(b.w * b.l); c.fillRect(-b.r * z, -b.r * z * .6, 2 * b.r * z, 1.2 * b.r * z); c.restore(); continue; } circ(X(b.x), Y(b.y), b.r * z * (1.6 - .6 * b.l / b.m)); c.fill(); } // con w son pedazos que giran
  c.globalAlpha = 1;
  if (!g.dead || g.deadKind === 'late') ship(); else if (wreck) ruin();
  for (const n of g.clouds || []) if (!n.art) cloud(n);
  if (g.open) names(); if (!g.m && mode !== 'menu' && !g.dead) { const home = compass(); if (g.open) signs(home); }
  if (!g.dead) {
    const x = X(g.s.x), y = Y(g.s.y); // flecha si la nave quedó fuera de la vista
    if (x < 0 || x > W || y < 0 || y > H) { const u = Math.max(18, Math.min(W - 18, x)), v = Math.max(18, Math.min(H - 18, y)); c.save(); c.translate(u, v); c.rotate(Math.atan2(y - v, x - u)); c.fillStyle = HOT; c.beginPath(); c.moveTo(12, 0); c.lineTo(-7, -9); c.lineTo(-7, 9); c.fill(); c.restore(); }
  }
}

// Cuánto se corre la cámara de más: nada en el centro, y todo lo que haga falta para que la nave no pase del 62 % de media pantalla.
const roof = () => Math.min(msgY + 54, H * .42); // alto de las barras y los mensajes: ahí arriba no debería meterse la nave
function tug(o, half) { const a = Math.abs(o), m = half * .3, L = half * .62; return a < m ? 0 : Math.sign(o) * (a - m - (L - m) * (1 - Math.exp(-(a - m) / (L - m)))); }
function frame(ms) {
  requestAnimationFrame(frame);
  const dt = Math.min(.05, last ? (ms - last) / 1000 : 0); last = ms;
  if (mode === 'play' || mode === 'menu') {
    flap(dt); acc += dt;
    while (acc >= Core.DT && !g.dead && !g.won) { Core.tick(g, inp); acc -= Core.DT; }
    if (mode === 'menu' && g.dead) fresh();
    for (const [key, k, data] of g.ev.splice(0)) if (mode === 'play') {
      if (k === 'lap' && isTwin(g.dom)) { waves.push({ x: g.dom.x, y: g.dom.y, t: 0 }); chirp(); say(txt.egg.binary, false, 3.5); }
      else if (k === 'lap' && g.dom.bodies[0].rs) { sfx.lap(); say(txt.egg.hole, false, 4.5); }
      else if (data === 'last') { sfx.lap(); for (let i = 0; i < 2; i++) waves.push({ x: g.s.x, y: g.s.y, t: -i * .8 }); say(txt.zone.last, false, 7); }
      else if (k === 'ray') { sfx.ray(); g.flash = 1; }
      else if (k === 'muon') muons(data);
      else if (key === 'burst' || key === 'bare') { sfx.warn(); g.alert = { t: txt.event[key], left: 2.8 }; }
      else { sfx[k]?.(); const e = txt.event[g.rays && key === 'lap' ? 'lapShield' : key], t = data ? e(data) : e; if (t && key === 'found' && data.id) tell(t); else if (t && !(fact && key === 'quarter')) say(t, false, k === 'found' ? 3 : 1.8); if (g.open && key === 'found' && k === 'found') keep(); }
    }
    if (mode === 'play' && g.mark && !g.beat && g.top >= markR()) {
      g.beat = true; sfx.lap(); say(txt.msg.newRecord, false, 2.5);
      for (let i = 0; i < 40; i++) { const a = Math.random() * 6.28, v = 40 + Math.random() * 110; bits.push({ x: g.s.x, y: g.s.y, vx: g.s.vx + Math.cos(a) * v, vy: g.s.vy + Math.sin(a) * v, l: 1.1, m: 1.1, r: 1.5 + Math.random() * 2, c: ['#f2c983', GAS, INK][i % 3] }); }
    }
    if (mode === 'play') {
      if (!g.m) hatch(dt);
      if (g.open && !g.dead && (g.wait = (g.wait || 0) + dt) > 5) { g.wait = 0; keep(); }
      const p = [g.hx, g.hy];
      if (g.jf) { const q = Math.sign(g.jf); puff(-p[0] * q, -p[1] * q, Math.abs(g.jf)); }
      if (g.jl) { const q = Math.sign(g.jl); puff(p[1] * q, -p[0] * q, Math.abs(g.jl)); }
      if (g.alert && (g.alert.left -= dt) <= 0) g.alert = null;
      const tip = Core.tip(g); if (fact && (fact.left -= dt) <= 0) fact = null;
      if (g.lost) say(txt.msg.tooFar(Math.ceil(Core.LOST - g.lost)), true, .2);
      else if (tip === 'l' || tip === 'r') say(txt.msg.steer, true, .3);
      else if (g.alert) say(g.alert.t, false, .2); // radiación: antes que los consejos de órbita
      else if (!g.m && g.rocks.some(b => b.is === 'b612' && Math.hypot(b.x - g.s.x, b.y - g.s.y) < 230)) say(txt.egg.b612, false, 2.5); // mientras está cerca; los avisos de choque van primero
      else if (tip === 'brake' && g.gas > 0 && hint('frenar')) say(txt.msg.brakeNow, false, .3);
      else if (tip === 'wait' && msgT < .3 && hint('orbita')) say(txt.msg.inOrbit, false, .3);
      else if (g.gas <= 0 && (inp.l || inp.r || inp.f || inp.b)) say(g.m ? txt.msg.gas.empty : g.open ? txt.msg.gas.emptyRoam : txt.msg.gas.emptyTrip, true, .6);
      else if (g.hold > .1) say(txt.msg.hold, false, .2);
      else if (fact && msgT <= 0) say(fact.t, false, fact.left);
      else if (!tip && msgT <= 0) teach();
      if (g.dead) die(); else if (g.won) win();
    }
  }
  pop = Math.max(0, pop - dt * .8); if (mode === 'menu') $('bship').style.width = $('bship').style.height = 230 * z + 'px'; // en el inicio se puede tocar toda la órbita: la nave es chica y se mueve
  if (hiss) hiss.gain.setTargetAtTime(mode === 'play' && !mute && (g.jf || g.jl) ? .02 + .08 * Math.max(Math.abs(g.jf), Math.abs(g.jl)) : 0, au.currentTime, .03);
  if (g.flash > 0) g.flash -= dt * 2.5;
  if (mode !== 'pause') { for (const b of bits) { b.x += b.vx * dt; b.y += b.vy * dt; b.l -= dt; } bits = bits.filter(b => b.l > 0); if (wreck) wreck.t += dt; }
  if (msgT > 0 && mode !== 'pause' && (msgT -= dt) <= 0) $('msg').textContent = '';
  // Cámara: mira hacia adelante; si estás en órbita cerrada, encuadra el astro.
  const el = Core.elements(g), bound = el.E < 0 && el.r < 260, d = g.dom;
  const tx = mode === 'menu' ? 0 : bound ? d.x * .65 + g.s.x * .35 : g.s.x + g.hx * (g.open ? 70 : 130); // en el modo infinito se adelanta más de costado, donde la pantalla muestra poco
  const ty = mode === 'menu' ? 0 : bound ? d.y * .65 + g.s.y * .35 : g.s.y + g.hy * 130;
  if (g.m) { const [vx, vy, vw, vh] = g.m.view; z = Math.min(W / vw, H / vh); cam.x = vx; cam.y = vy; } else z = Math.max(.55, Math.min(W / 430, H / 620));
  const k = g.m ? 0 : 1 - Math.exp(-dt * 2.6); eye.x += (tx - eye.x) * k; eye.y += (ty - eye.y) * k;
  // La cámara sigue a la nave con retraso (eye); cerca del borde ese retraso se va comprimiendo, para que la nave nunca llegue hasta ahí.
  // lift baja el centro de la imagen, para que quede en el medio de lo que está libre debajo de las barras y los mensajes.
  if (!g.m) { const on = mode === 'menu' ? 0 : 1; lift += (on * roof() / 2 / z - lift) * k; cam.x = eye.x + on * tug(g.s.x - eye.x, W / 2 / z); cam.y = eye.y + lift + on * tug(g.s.y - eye.y, H / 2 / z - lift); }
  $('score').style.display = g.m ? 'none' : ''; const vel = `${txt.hud.speed} ${speed()}`.replace(/ /g, '\u00a0');
  $('score').innerHTML = (g.open ? away(Math.hypot(g.s.x, g.s.y)).join(' <small>').replace('\n', '<br>') + '</small>' : ly(Math.floor(Core.now(g) * 10) / 10)).replace(/^[\d.]+/, n => `<i style="width:${(n.replace('.', '').length * .645 + (n.includes('.') ? .265 : 0)).toFixed(3)}em">${n}</i>`).replace('<small>', '<div><small>') + `<span>${vel}</span></div>`; // al lado del número: la unidad y, abajo, la velocidad. El ancho del número depende solo de cuántas cifras tiene (.645em es la más ancha de Righteous), para que no se mueva lo de al lado
  const gasLow = g.gas < .25, gasPulse = gasLow && Math.sin(ms / 350) > 0;
  $('read').innerHTML = (g.m ? `<b>${txt.mission[g.m.id].goal}</b>${vel}` : '')
    + `<div class="gas${g.rays ? ' two' : ''}${gasLow ? ' low' : ''}${gasPulse ? ' pulse' : ''}"><span>${txt.hud.gas}</span> <div><i style="width:${g.gas * 100}%"></i></div></div>`
    + (g.rays ? `<div class="gas two shield${g.shield < .25 ? ' low' : ''}"><span>${txt.hud.shield}</span> <div><i style="width:${g.shield * 100}%"></i></div></div>` : '');
  const ecc = !!g.m && g.m.id === 'circular' && mode !== 'over'; $('ecc').hidden = !ecc; $('stage').classList.toggle('ecc', ecc); // en esa misión, e va grande y al centro
  if (ecc) { $('ecc').textContent = `e = ${num(el.e, 2)}`; $('ecc').className = el.e < .1 ? 'ok' : ''; }
  tint(dt); draw(ms / 1000);
}
fresh(); show(); requestAnimationFrame(frame);
if (/github\.io$|^localhost$/.test(location.hostname)) navigator.serviceWorker?.register('sw.js').catch(() => {}); // para jugar sin internet
}

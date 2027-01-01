/* Física y reglas, sin nada de pantalla (se puede correr en Node).
   Unidades de juego: largo u, tiempo s. Masa: GM = K·densidad·R³, con densidades reales en g/cm³.
   La nave es una partícula de prueba atraída por todos los astros cercanos a la vez (ley 1/r²).
   Los astros principales están fijos: no caen hacia sus vecinos, así que el tirón lejano, que en la
   realidad arrastraría por igual al planeta y a la nave, deformaría toda órbita. Por eso cada astro
   tiene esfera de influencia: 1/r² exacto hasta NEAR, y de ahí se apaga suavemente hasta FAR.
   Lunas, asteroides y satélites siguen elipses de Kepler exactas alrededor de su astro. */
const Core = (() => {
  const MAP = typeof UNIVERSE !== 'undefined' ? UNIVERSE : require('./universe.js'); // el mapa del modo Explorar
  const K = 2.84, JET = 75, BURN = 1 / 5, DT = 1 / 240, SHIP = 5, NEAR = 240, FAR = 420, LOST = 8, LY = 138;
  // Avance en años luz: la separación media entre astros (unas 540 u) equivale a los 4,2 años luz del Sol a Próxima Centauri.
  // Se mide el punto más lejano de la Tierra que se alcanzó, desde el borde de la órbita inicial: dar vueltas o volver no suma ni resta.
  const dist = g => Math.max(0, g.top - 90) / LY; // lo más lejos que llegó: es lo que vale para el récord
  const now = g => Math.max(0, Math.hypot(g.s.x, g.s.y) - 90) / LY; // a cuánto está ahora: baja si vuelve
  // Velocidad en múltiplos de c, coherente con esa escala si un segundo de juego es un mes de viaje (c = 1 año luz por año).
  const inC = v => v * 12 / LY;
  // En las misiones la velocidad va en km/s, a escala real: un planeta de radio 32 es como la Tierra, donde una órbita al ras va a 7,9 km/s.
  const kms = v => v * 7.905 / Math.sqrt(K * 5.5 * 32 ** 2);
  // Explorar: la velocidad propia de la nave que acelera a 1 g (ver universe.js), ajustada según si vas más rápido o más lento que lo habitual, 120.
  const proper = g => MAP.rocket(Math.hypot(g.s.x, g.s.y)).u * Math.hypot(g.s.vx, g.s.vy) / 120;
  // Dificultad del modo infinito, según a cuántos astros de distancia de la Tierra se está: 1 al despegar, 0 desde el 9.
  const ease = n => Math.max(0, 1 - n / 9);
  // Después sube muy de a poco y sin llegar nunca a 1: 0 hasta el astro 6, 0,26 en el 12, 0,5 en el 20, 0,78 en el 36.
  const hard = n => 1 - Math.exp(-Math.max(0, n - 6) / 20);
  const mass = (rho, R) => K * rho * R ** 3;
  function rng(a) { return () => { a = a + 0x6D2B79F5 | 0; let t = Math.imul(a ^ a >>> 15, 1 | a); t = t + Math.imul(t ^ t >>> 7, 61 | t) ^ t; return ((t ^ t >>> 14) >>> 0) / 4294967296; }; }

  // Posición en una órbita kepleriana: ecuación de Kepler M = E − e·sen E, por Newton.
  function kepler(o, t) {
    const M = (o.m0 + o.w * t) % (2 * Math.PI);
    let E = M;
    if (o.e) { E = M + o.e * Math.sin(M); for (let i = 0; i < 4; i++) E -= (E - o.e * Math.sin(E) - M) / (1 - o.e * Math.cos(E)); }
    const x = o.a * (Math.cos(E) - o.e), y = o.a * Math.sqrt(1 - o.e * o.e) * Math.sin(E);
    return [x * o.c - y * o.s, x * o.s + y * o.c];
  }
  const orbit = (mu, a, e, arg, m0, dir) => ({ a, e, m0, w: dir * Math.sqrt(mu / a ** 3), c: Math.cos(arg), s: Math.sin(arg) });

  function place(bodies, t) {
    for (const b of bodies) {
      if (b.o) { const p = kepler(b.o, t); b.x = b.sys.x + p[0]; b.y = b.sys.y + p[1]; }
      else { b.x = b.sys.x; b.y = b.sys.y; }
    }
  }
  function gravity(bodies, x, y, out) {
    let ax = 0, ay = 0;
    for (const b of bodies) {
      if (!b.gm && !b.push) continue;
      const dx = b.x - x, dy = b.y - y, r = Math.hypot(dx, dy);
      if (b.push) { const u = r / b.size; if (u < 1) { const f = b.push * 2.6 * (1 - u * u) / b.size; ax -= dx * f; ay -= dy * f; } continue; } // energía oscura: empuja para afuera, más cuanto más lejos del centro, y se apaga en el borde. El máximo es push, a .58 del radio
      if (r > FAR) continue;
      // Agujero negro: potencial de Paczyński–Wiita, GM/(r−rs)², que imita la relatividad cerca del horizonte.
      const d = b.rs ? Math.max(r - b.rs, 1) : Math.max(r, 1), q = Math.max(0, (r - NEAR) / (FAR - NEAR));
      // Galaxia: su masa está repartida (esfera de Plummer), así que en el centro casi no tira y se la puede atravesar.
      const g = (b.core ? b.gm / (r * r + b.core * b.core) ** 1.5 : b.gm / (d * d * Math.max(r, 1))) * (1 - q * q * (3 - 2 * q));
      ax += dx * g; ay += dy * g;
    }
    out[0] = ax; out[1] = ay;
  }
  const A = [0, 0];
  // Verlet de velocidades: simpléctico, conserva la energía a largo plazo.
  function step(s, bodies, tx, ty, dt) {
    gravity(bodies, s.x, s.y, A);
    const ax = A[0] + tx, ay = A[1] + ty;
    s.x += s.vx * dt + ax * dt * dt / 2; s.y += s.vy * dt + ay * dt * dt / 2; s.t += dt;
    place(bodies, s.t);
    gravity(bodies, s.x, s.y, A);
    s.vx += (ax + A[0] + tx) * dt / 2; s.vy += (ay + A[1] + ty) * dt / 2;
  }
  // Roce con el gas de una nebulosa: frena en proporción a la velocidad, más cuanto más adentro.
  const DRAG = .06;
  function drag(s, clouds, dt) {
    for (const q of clouds || []) { const d = Math.hypot(q.x - s.x, q.y - s.y) / q.R; if (d < 1) { const k = 1 - (q.drag || DRAG) * (1 - d * d) * dt; s.vx *= k; s.vy *= k; } }
  }
  function hit(s, bodies) {
    for (const b of bodies) if (b.kind !== 'station' && Math.hypot(b.x - s.x, b.y - s.y) < b.R + SHIP) return b;
    return null;
  }


  function makeSystem(i, y, r, want) { // want: qué astro armar; si no, se sortea
    const sys = { i, x: 0, y, gm: 0, R: 0, bodies: [], turn: 0, laps: 0, quarters: 0, passed: false };
    const pick = want || (i === 0 ? 'home' : i < 3 ? 'rock' : i === 3 ? 'moon' : i === 4 ? 'gas'
      : ['rock', 'moon', 'gas', 'moon', 'star', 'gas', 'star', 'dwarf', 'binary', 'hole'][Math.floor(r() * Math.min(10, 2 + (i - 3) * .6))]);
    const u = (a, b) => a + (b - a) * r(), dir = () => r() < .5 ? -1 : 1;
    const add = (kind, R, gm, o, more) => { const b = { kind, R, gm, o, sys, x: 0, y: 0, hue: Math.floor(r() * 4), id: r(), ...more }; sys.bodies.push(b); return b; };
    const sat = (kind, R, gm, a, e) => add(kind, R, gm, orbit(sys.gm, a, e, u(0, 6.28), u(0, 6.28), dir()));
    if (pick === 'home' || pick === 'rock' || pick === 'moon') {
      const R = pick === 'home' ? 32 : u(27 + 7 * ease(i), 40); sys.R = R; sys.gm = mass(5.5, R); add('rock', R, sys.gm, null, pick === 'home' && { is: 'earth' });
      if (pick === 'home') sys.bodies.push({ kind: 'moon', is: 'luna', R: 5, gm: mass(3.3, 5), o: orbit(sys.gm, 136, 0, 0, 2.2, 1), sys, x: 0, y: 0, hue: 0, id: .37 }); // siempre igual, sin sorteo; a 136 y no a 122, donde la resonancia 2:1 deformaba la órbita de la nave
      if (pick === 'moon') { const m = u(8, 12); sat('moon', m, mass(3.3, m), u(3.3, 4) * R, u(0, .15)); }
      else if (i > 3) sat('sat', 7, 0, u(2.6, 3.4) * R, u(0, .2));
    } else if (pick === 'gas') {
      const R = u(52, 68); sys.R = R; sys.gm = mass(1.3, R); add('gas', R, sys.gm, null, { ring: r() < .6 });
      const m = u(8, 11); sat('moon', m, mass(3.3, m), u(2.3, 2.6) * R, u(0, .1));
      if (i > 6) sat('moon', 7, mass(3, 7), 3.2 * R, 0);
    } else if (pick === 'star') {
      const R = u(58, 72); sys.R = R; sys.gm = mass(1.4, R); add('star', R, sys.gm, null);
      if (r() < .5) { // cometa en vez de cinturón: elipse muy alargada, con la parte lejana hacia un costado
        const a = u(270, 310); add('comet', u(6, 8), 0, orbit(sys.gm, a, 1 - u(1.9, 2.3) * R / a, (r() < .5 ? 0 : Math.PI) + u(-.4, .4), u(0, 6.28), dir())); sys.comet = true;
      } else {
        const n = 3 + Math.min(4, Math.floor(i / 5)), a = u(2.4, 2.8) * R, d = dir(), m0 = u(0, 6.28);
        for (let k = 0; k < n; k++) add('ast', u(5, 9), 0, orbit(sys.gm, a, .06, 1, m0 + k * .42, d));
      }
    } else if (pick === 'dwarf') {
      sys.R = 10; sys.gm = 1.5e6; add('dwarf', 10, sys.gm, null); sat('ast', 8, 0, u(120, 150), u(.1, .3));
    } else if (pick === 'hole') {
      sys.R = 13; sys.gm = 3.6e6; add('hole', 13, sys.gm, null, { rs: 10 });
    } else {
      const R1 = u(30, 36), R2 = u(22, 27), g1 = mass(4, R1), g2 = mass(4, R2), a = 2.4 * (R1 + R2), m0 = u(0, 6.28);
      sys.gm = g1 + g2; sys.R = a * .7;
      const w = orbit(sys.gm, a, 0, 0, m0, 1);
      add('star', R1, g1, { ...w, a: a * g2 / sys.gm }); add('star', R2, g2, { ...w, a: a * g1 / sys.gm, m0: m0 + Math.PI });
    }
    sys.big = ['gas', 'star', 'hole', 'binary', 'dwarf'].includes(pick);
    return sys;
  }

  function newGame(seed) {
    const r = rng(seed), g = { seed, r, r2: rng(seed ^ 0x5bd1e995), r3: rng(seed ^ 0x2545f491), shield: 1, safe: 0, rays: [], burst: null, nextRay: 0, nextBurst: null, clouds: [], rocks: [], dark: [], seen: 0, junk: 0, systems: [], bodies: [], cells: new Map(), used: new Set(),
      s: { x: -78, y: 0, vx: 0, vy: 0, t: 0 }, hx: 0, hy: -1, gas: 1, laps: 0, passed: 0, top: 0, lost: 0, dead: null, ev: [], dom: null, ang: Math.PI, free: true };
    const h = g.home = makeSystem(0, 0, r); h.passed = true; g.s.vy = -Math.sqrt(h.gm / 78); /* sale de la izquierda y pasa por abajo: queda media vuelta para prepararse antes de ir hacia arriba */ g.dom = h; g.cells.set('0,0', h);
    around(g); return g;
  }
  /* Modo infinito: un mundo abierto hacia todos lados. Los astros van en una grilla triangular algo desordenada, a unas STEP
     de sus seis vecinos: así siempre hay uno cerca y no quedan pasillos derechos. Lejos de la Tierra no se separan más
     (quedarían huecos para pasar de largo); lo que cambia es que hay más asteroides y astros que atraen más. */
  const STEP = 540, VIEW = 1250, ROW = STEP * Math.sqrt(3) / 2, level = d => d / STEP;
  const spot = (i, j) => [(i + j / 2) * STEP, j * ROW];
  function cellAt(g, i, j) {
    const key = i + ',' + j; if (g.cells.has(key)) return g.cells.get(key);
    const r = rng(Math.imul(i, 73856093) ^ Math.imul(j, 19349663) ^ g.seed), u = (a, b) => a + (b - a) * r(), [x, y] = spot(i, j), n = Math.max(1, Math.round(level(Math.hypot(x, y)))), h = hard(n);
    const q = makeSystem(n, 0, r, r() < .45 * h ? ['gas', 'star', 'star', 'dwarf', 'binary', 'hole', 'hole'][Math.floor(r() * 7)] : null), k = n < 2 ? 25 : 55;
    q.x = x + u(-k, k); q.y = y + u(-k, k);
    for (const b of q.bodies) if (b.kind === 'comet') { const a = Math.PI / 6 + Math.floor(u(0, 6)) * Math.PI / 3 + u(-.15, .15); Object.assign(b, { o: orbit(q.gm, 215, 1 - 2 * q.R / 215, a, b.o.m0, Math.sign(b.o.w)) }); } // más corta que la de otros modos: la parte lejana pasa entre dos vecinos
    // Nebulosas: en el medio de tres astros. Tapan la vista y frenan un poco. No van donde pasa un cometa, porque no se lo vería venir.
    if (n > 2 && !q.comet && r() < .3) q.fog = { x: x + STEP / 2 + u(-40, 40), y: y + ROW / 3 + u(-40, 40), R: u(130, 175), hue: Math.floor(u(0, 3)), id: r() };
    q.odd = r(); g.cells.set(key, q); return q;
  }
  function around(g) { // deja activo lo que está cerca de la nave
    const s = g.s; if (g.at && Math.hypot(s.x - g.at[0], s.y - g.at[1]) < 60) return;
    g.at = [s.x, s.y]; const j0 = Math.round(s.y / ROW), i0 = Math.round(s.x / STEP - j0 / 2), all = []; g.dark = [];
    for (let a = -4; a <= 4; a++) for (let b = -3; b <= 3; b++) { const q = cellAt(g, i0 + a, j0 + b), p = pit(g, i0 + a, j0 + b); if (Math.hypot(q.x - s.x, q.y - s.y) < VIEW) all.push(q); if (p && Math.hypot(p.x - s.x, p.y - s.y) < VIEW) g.dark.push(p); }
    g.systems = all; g.clouds = all.map(q => q.fog).filter(Boolean); gather(g);
  }
  // Zonas de energía oscura: en vez de atraer, empujan hacia afuera. Son un cuerpo más de la lista, así la línea de puntos las tiene en cuenta, pero no se chocan.
  const PUSH = 55; // empuje máximo; un chorro da JET
  const darkZone = (x, y, size, id) => { const b = { kind: 'dark', R: -99, gm: 0, push: PUSH, size, x, y, id, hue: 0 }; b.sys = b; return b; };
  const FREQ_DARK = 1 / 10; // frecuencia de zonas de energía oscura, respecto a la de astros
  function pit(g, i, j) { // en el medio de tres astros, sin tocar la parte donde se cuentan sus vueltas; si no entra una de buen tamaño, no hay
    const q = cellAt(g, i, j); if (q.dark !== undefined) return q.dark; q.dark = null;
    if (q.odd < FREQ_DARK && q.i > 2) {
      const [x, y] = spot(i, j), X = x + STEP, Y = y + ROW * 2 / 3, size = Math.min(170, ...[[1, 0], [0, 1], [1, 1]].map(([a, b]) => { const k = cellAt(g, i + a, j + b); return Math.hypot(k.x - X, k.y - Y) - reach(k) * MARGIN; }));
      if (size > 100) q.dark = darkZone(X, Y, size, q.odd / FREQ_DARK);
    }
    return q.dark;
  }
  const gather = g => { g.bodies = [...g.systems.flatMap(q => q.bodies), ...g.rocks, ...g.dark]; place(g.bodies, g.s.t); };
  // Asteroides, y basura espacial, que es más lenta y aparece desde más cerca de la Tierra: cruzan casi derecho por delante de la nave, por donde queden más lejos de los astros. Son órbitas enormes, de radio WAY.
  const WAY = 6000;
  function cross(g) {
    const s = g.s, v = Math.hypot(s.vx, s.vy), n = level(Math.hypot(s.x, s.y)), d = g.dom, key = Math.round(s.x / 400) + ',' + Math.round(s.y / 400);
    if (n > 2 && v > 50 && g.rocks.length < 2 && !g.used.has(key) && v * v / 2 > d.gm / Math.hypot(d.x - s.x, d.y - s.y)) { // un sorteo por zona, y solo en viaje: no molestan al que está orbitando
      g.used.add(key); const u = (a, b) => a + (b - a) * g.r2(), h = hard(n);
      if (u(0, 1) < .2 + .5 * h) {
        let best = null, most = 95;
        for (const L of [420, 500, 580]) for (const t of [0, .3, -.3, .6, -.6]) {
          const x = s.x + s.vx / v * L, y = s.y + s.vy / v * L, c = Math.cos(t), q = Math.sin(t), ux = (-s.vy * c - s.vx * q) / v, uy = (s.vx * c - s.vy * q) / v;
          let free = 1e9; for (const p of g.systems) { const a = (p.x - x) * ux + (p.y - y) * uy; if (Math.abs(a) < 700) free = Math.min(free, Math.abs((p.x - x) * uy - (p.y - y) * ux) - p.R); }
          if (free > most) { most = free; best = [x, y, ux, uy, L]; }
        }
        if (best) {
          const [x, y, ux, uy, L] = best, junk = n <= 4 || g.r2() < .3, w = junk ? u(45, 65) : u(60, 80) + 25 * h, dir = g.r2() < .5 ? -1 : 1, x0 = Math.min(640, Math.max(440, w * L / v * u(.85, 1.15))), a = Math.atan2(-ux, uy); // el centro queda a un costado, perpendicular al cruce
          const o = orbit(w * w * WAY, WAY, 0, 0, 0, dir); o.m0 = a - dir * x0 / WAY - o.w * s.t;
          g.rocks.push({ kind: junk ? 'junk' : 'ast', R: junk ? u(7, 10) : u(8, 13), gm: 0, o, sys: { x: x - Math.cos(a) * WAY, y: y - Math.sin(a) * WAY }, x, y, hue: Math.floor(u(0, 4)), id: g.r2(), end: s.t + (x0 + 700) / w });
          const b = g.rocks[g.rocks.length - 1]; if (!junk && b.id < .05) b.is = 'b612';
          if (junk) { if (g.junk++ < 3) g.ev.push(['junk', 'warn']); } else if (g.seen++ < 3) g.ev.push(['asteroid', 'warn']);
          gather(g);
        }
      }
    }
    if (g.rocks.some(b => b.end < s.t)) { g.rocks = g.rocks.filter(b => b.end >= s.t); gather(g); }
  }

  /* Misiones: escenas fijas con un objetivo orbital. Cada una define sus astros, el estado inicial,
     los segundos de chorro del tanque y done(g), que decide si se cumplió. stars = gas que tiene que
     sobrar (0 a 1) para 2 y 3 estrellas; se fijaron a partir de soluciones buscadas por computadora. */
  const planet = (x, y, R, kind = 'rock', rho = 5.5, hue = 0) => ({ x, y, R, gm: mass(rho, R), list: [{ kind, R, gm: mass(rho, R), hue }] });
  const ring = (gm, r) => ({ x: r, y: 0, vx: 0, vy: Math.sqrt(gm / r) });
  // Órbita sin chorros, cerrada, con periapsis y apoapsis dentro de [lo, hi], sostenida 1,5 s.
  const band = (g, lo, hi) => { const q = elements(g), a = -g.dom.gm / (2 * q.E); return q.E < 0 && a * (1 - q.e) >= lo && a * (1 + q.e) <= hi; };
  const hold = (g, ok, dt) => { g.hold = ok && !g.jf && !g.jl ? g.hold + dt : 0; return g.hold > 1.5; };
  const from = (g, k) => Math.hypot(g.s.x - g.systems[k].x, g.s.y - g.systems[k].y);
  const E32 = mass(5.5, 32);
  // Radiación del modo infinito. Rayos cósmicos sueltos, que se esquivan, y más lejos ráfagas que barren todo menos la cola de los astros.
  // Cada impacto baja el escudo; sin escudo, el siguiente termina el viaje. Una vuelta completa lo recarga.
  const RAY = { v: 170, r: 10, hit: .12, from: 1.5, burst: 7, warn: 2.8, last: 3, tick: 1 / 3, drain: .045 };

  // Zona protegida de las ráfagas: toda la atmósfera y, detrás del astro, un cono que arranca de ese ancho y se va abriendo. open: cuánto se abre; len: largo, en radios de la atmósfera.
  const COVER = { open: .6, len: 3.5 };
  function shaded(g, x, y) {
    const u = g.burst; return g.systems.some(q => { const dx = x - q.x, dy = y - q.y, a = dx * u.x + dy * u.y, w = tail(q), r = Math.hypot(dx, dy); return r < w || a > 0 && Math.abs(dx * u.y - dy * u.x) < w + a * COVER.open && r < w * COVER.len; });
  }
  const tail = q => reach(q);
  function struck(g, loss) {
    if (g.s.t < g.safe) return;
    if (g.shield <= 0) { g.dead = g.deadKind = 'ray'; return; }
    g.shield = g.shield - loss < .01 ? 0 : g.shield - loss; g.ev.push(['', 'ray']);
    if (!g.shield) { g.safe = g.s.t + 2; g.ev.push(['bare', 'warn']); }
  }
  function radiation(g, dt) {
    const s = g.s, t = s.t, n = level(Math.hypot(s.x, s.y)), u = (a, b) => a + (b - a) * g.r3();
    if (n > RAY.from && t > g.nextRay) { // sale fuera de la vista y pasa cerca de donde va a estar la nave
      g.nextRay = t + u(.7, 1.3) * (1.1 + 2.2 * ease(n));
      for (let k = 0; k < 6; k++) {
        const a = u(0, 2 * Math.PI), T = u(2.4, 3), e = u(-65, 65), c = Math.cos(a), q = Math.sin(a), x = s.x + s.vx * T - q * e - c * RAY.v * T, y = s.y + s.vy * T + c * e - q * RAY.v * T;
        if (Math.hypot(x - s.x, y - s.y) < 380) continue;
        g.rays.push({ x, y, vx: c * RAY.v, vy: q * RAY.v, end: t + 6 }); break;
      }
    }
    for (const b of g.rays) {
      b.x += b.vx * dt; b.y += b.vy * dt;
      if (Math.hypot(b.x - s.x, b.y - s.y) < RAY.r) { b.end = 0; struck(g, RAY.hit); if (g.dead) return; continue; }
      const p = g.bodies.find(p => Math.hypot(b.x - p.x, b.y - p.y) < p.R); if (!p) continue;
      b.end = 0; if ((p.kind === 'rock' || p.kind === 'gas') && Math.hypot(p.x - s.x, p.y - s.y) < 260) { const e = elements(g); b.home = p.sys === g.dom && e.E < 0 && e.r < 260; g.ev.push(['', 'muon', b]); } // al pegar en una atmósfera nace una lluvia de muones
    }
    if (g.rays.some(b => b.end < t)) g.rays = g.rays.filter(b => b.end >= t);
    const w = g.burst;
    if (!w) {
      if (n < RAY.burst) g.nextBurst = null; else if (g.nextBurst == null) g.nextBurst = t + u(3, 7);
      else if (t > g.nextBurst) { const a = u(0, 2 * Math.PI); g.burst = { x: Math.cos(a), y: Math.sin(a), at: t + RAY.warn, end: t + RAY.warn + RAY.last, next: t + RAY.warn }; g.ev.push(['burst', 'warn']); }
    } else if (t > w.end) { g.burst = null; g.nextBurst = t + u(15, 21) - 7 * hard(n); }
    else sweep(g, w);
  }
  function sweep(g, w) { if (g.s.t > w.next) { w.next += RAY.tick; if (!shaded(g, g.s.x, g.s.y)) struck(g, RAY.drain); } } // la ráfaga golpea de a tandas al que está descubierto
  // Ráfagas de una misión: siempre iguales, una cada every segundos (de aviso a aviso) y desde los rumbos de from.
  function storm(g) {
    const m = g.m.storm, t = g.s.t, w = g.burst;
    if (w) { if (t > w.end) g.burst = null; else sweep(g, w); }
    else if (t >= m.first + g.bursts * m.every) { const a = m.from[g.bursts++ % m.from.length], at = t + RAY.warn; g.burst = { x: Math.cos(a), y: Math.sin(a), at, end: at + RAY.last, next: at }; g.ev.push(['burst', 'warn']); }
  }
  // Cola de un cometa: apunta en contra de la estrella y se achica lejos de ella. Devuelve su largo (0 si ya no tiene).
  const tailLen = b => 190 * Math.max(0, Math.min(1, (400 - Math.hypot(b.x - b.sys.x, b.y - b.sys.y)) / 250));
  const inTail = (s, b) => { const x = b.x - b.sys.x, y = b.y - b.sys.y, r = Math.hypot(x, y), dx = s.x - b.x, dy = s.y - b.y, along = (dx * x + dy * y) / r; return along > 0 && along < .8 * tailLen(b) && Math.abs(dx * y - dy * x) / r < 14; };
  const near = (g, b, r) => Math.hypot(b.x - g.s.x, b.y - g.s.y) < r;
  const POINT = { kind: 'point', R: -99, gm: 0 }; // lugar que se mueve pero no es un astro: no se dibuja ni se choca
  const SYNC = Math.sqrt(E32 / 150 ** 3); // giro del planeta que iguala a una órbita de radio 150
  const MISSIONS = [
    { id: 'escape',
      tank: 1.5, stars: [0.5, 0.75], view: [0, 20, 560, 640], lim: 420, start: ring(E32, 78), sys: () => [planet(0, 0, 32)], marks: [{ sys: 0, r: 260 }], done: g => from(g, 0) > 260 },
    { id: 'circular',
      tank: 1.5, stars: [0.5, 0.78], view: [30, 10, 440, 520], lim: 420, start: { x: 170, y: 0, vx: 0, vy: Math.sqrt(E32 / 170 * .45) }, sys: () => [planet(0, 0, 32, 'rock', 5.5, 1)], marks: [], hold: 1,
      done: (g, dt) => { const q = elements(g); return hold(g, q.E < 0 && q.e < .1, dt); } },
    { id: 'subir',
      tank: 1.6, stars: [0.4, 0.7], view: [0, 15, 420, 520], lim: 420, start: ring(E32, 70), sys: () => [planet(0, 0, 32, 'rock', 5.5, 2)], marks: [{ sys: 0, r: 130, r2: 170 }], hold: 1, done: (g, dt) => hold(g, band(g, 130, 170), dt) },
    { id: 'cita',
      tank: 2, stars: [0.6, 0.9], view: [0, 15, 400, 500], lim: 420, start: ring(E32, 105),
      sys: () => { const p = planet(0, 0, 32, 'rock', 5.5, 3); p.list.push({ kind: 'station', R: 11, gm: 0, o: orbit(E32, 105, 0, 0, 1.2, 1) }); return [p]; }, marks: [], done: g => g.got > 0 },
    { id: 'luna',
      tank: 1.5, stars: [0.5, 0.85], view: [0, 15, 480, 600], lim: 420, start: ring(E32, 72),
      sys: () => { const p = planet(0, 0, 32); p.list.push({ kind: 'moon', R: 14, gm: mass(3.3, 14), o: orbit(E32, 195, 0, 0, 2.4, 1) }); return [p]; }, marks: [{ sys: 0, body: 1, r: 42 }],
      done: g => { const m = g.systems[0].bodies[1]; return Math.hypot(m.x - g.s.x, m.y - g.s.y) < 42; } },
    { id: 'viaje',
      tank: 4, stars: [0.6, 0.85], view: [0, 20, 460, 760], lim: 560, start: { x: 12, y: -200, vx: 0, vy: Math.sqrt(E32 / 72) }, sys: () => [planet(-60, -200, 32), planet(60, 210, 34, 'rock', 5.5, 1)], marks: [], lap: 2, done: g => g.systems[1].laps > 0 },
    { id: 'cinturon',
      tank: 3, stars: [0.3, 0.55], view: [0, 15, 440, 540], lim: 420, start: ring(mass(1.4, 50), 190),
      sys: () => { const p = planet(0, 0, 50, 'star', 1.4); for (let k = 0; k < 8; k++) p.list.push({ kind: 'ast', R: 6 + k % 3, gm: 0, o: orbit(p.gm, 145, 0, 0, k * Math.PI / 4 + .3, 1) }); return [p]; },
      marks: [{ sys: 0, r: 62, r2: 118 }], hold: 1, done: (g, dt) => hold(g, band(g, 62, 118), dt) },
    { id: 'reversa',
      tank: 3.5, stars: [0.25, 0.5], view: [0, 15, 460, 580], lim: 420, start: ring(E32, 90), sys: () => [planet(0, 0, 32, 'rock', 5.5, 2)], marks: [], lap: 1, dir: -1, done: g => g.systems[0].laps > 0 && g.lapDir < 0 },
    { id: 'soles',
      tank: 3, stars: [0.4, 0.75], view: [0, 0, 500, 660], lim: 460, start: { x: -160, y: -230, vx: 15, vy: 65 },
      sys: () => { const g1 = mass(4, 26), g2 = mass(4, 21), a = 100, w = orbit(g1 + g2, a, 0, 0, 0, 1); return [{ x: 0, y: 0, R: 80, gm: g1 + g2, list: [{ kind: 'star', R: 26, gm: g1, o: { ...w, a: a * g2 / (g1 + g2) } }, { kind: 'star', R: 21, gm: g2, o: { ...w, a: a * g1 / (g1 + g2), m0: Math.PI } }] }]; },
      marks: [], lap: 1, done: g => g.systems[0].laps > 0 },
    { id: 'horizonte',
      tank: 2, stars: [0.6, 0.9], view: [0, 0, 580, 680], lim: 460, start: { x: -130, y: -190, vx: -34, vy: 60 },
      sys: () => [{ x: 0, y: 0, R: 13, gm: 2.4e6, list: [{ kind: 'hole', R: 13, gm: 2.4e6, rs: 10 }] }], marks: [{ sys: 0, r: 50 }, { sys: 0, r: 320 }],
      done: g => { const d = from(g, 0); if (d < 50) g.flag = true; return g.flag && d > 320; } },
    { id: 'aerofreno',
      tank: .8, stars: [0.3, 0.6], view: [0, 0, 520, 680], lim: 420, start: { x: 60, y: -320, vx: 20, vy: 128 }, sys: () => [planet(0, 0, 32, 'rock', 5.5, 0)], clouds: [{ x: 125, y: 25, R: 85, hue: 1, id: .37, drag: .65 }], marks: [{ sys: 0, r: 230 }], hold: 1,
      done: (g, dt) => hold(g, band(g, 40, 230), dt) },
    { id: 'regreso',
      tank: 2, stars: [0.4, 0.7], view: [0, 0, 540, 680], lim: 420, start: ring(E32, 72),
      sys: () => { const q = planet(0, 0, 32, 'rock', 5.5, 1); q.list.push({ kind: 'moon', R: 15, gm: mass(3.3, 15), o: orbit(E32, 195, 0, 0, 1.6, 1) }); return [q]; }, marks: [{ sys: 0, r: 105 }, { sys: 0, body: 1, r: 75 }],
      done: g => { const m = g.systems[0].bodies[1], d = from(g, 0); if (!g.flag && Math.hypot(m.x - g.s.x, m.y - g.s.y) < 75) { if (d > 195) { g.flag = true; g.ev.push(['flybyDone', 'pass']); } else if (!g.near) { g.near = true; g.ev.push(['flybyInside', 'pass']); } } return g.flag && d < 105; } },
    { id: 'cometa',
      tank: 1.6, stars: [0.5, 0.8], view: [0, 0, 600, 720], lim: 440, start: ring(mass(2.8, 40), 64),
      sys: () => { const q = planet(0, 0, 40, 'star', 2.8); q.list.push({ kind: 'comet', R: 8, gm: 0, o: orbit(q.gm, 180, .47, 0, 2.2, 1) }); return [q]; }, marks: [],
      done: g => inTail(g.s, g.systems[0].bodies[1]) },
    { id: 'honda',
      tank: .6, stars: [0.3, 0.6], view: [20, 0, 640, 760], lim: 560, start: { x: 0, y: -330, vx: 0, vy: 62 },
      sys: () => [{ x: 0, y: -1600, R: 40, gm: mass(5.5, 40), list: [{ kind: 'rock', R: 40, gm: mass(5.5, 40), hue: 2, o: orbit(45 * 45 * 1600, 1600, 0, 0, Math.PI / 2 + .1, -1) }] }], marks: [{ sys: 0, body: 0, r: 230 }],
      done: g => { const b = g.bodies[0], d = Math.hypot(b.x - g.s.x, b.y - g.s.y); if (d < 200) g.flag = true; return g.flag && d > 230 && kms(Math.hypot(g.s.vx, g.s.vy)) > 6.8; } },
    { id: 'sincronica',
      tank: 2.5, stars: [0.4, 0.75], view: [0, 0, 440, 540], lim: 420, start: ring(E32, 85), sys: () => [planet(0, 0, 32, 'rock', 5.5, 3)], marks: [{ sys: 0, r: 125, r2: 175 }, { sys: 0, beam: { a: 2.6, w: SYNC, half: .32, r: 190 } }], hold: 1,
      done: (g, dt) => { const b = g.m.marks[1].beam, d = Math.atan2(g.s.y, g.s.x) - b.a - b.w * g.s.t, r = from(g, 0); g.hold = !g.jf && !g.jl && r > 125 && r < 175 && Math.cos(d) > Math.cos(b.half) ? g.hold + dt : 0; return g.hold > 3; } },
    { id: 'ocho',
      tank: 4, stars: [0.4, 0.7], view: [0, 0, 440, 700], lim: 460, start: { x: 62, y: -110, vx: 0, vy: Math.sqrt(mass(5.5, 26) / 62) }, sys: () => [{ ...planet(0, -110, 26, 'star', 5.5) }, { ...planet(0, 110, 26, 'star', 5.5) }], marks: [],
      done: g => { // cada vez que pasa por afuera de una estrella se anota el sentido; en un ocho es el mismo arriba y abajo
        const s = g.s, x0 = g.px ?? s.x; g.px = s.x;
        if (g.eight && Math.abs(s.y) < 20 && Math.abs(s.x) < 90) return true;
        if (x0 * s.x > 0 || x0 === s.x || Math.abs(s.y) < 110) return false;
        const side = Math.sign(s.y), dir = Math.sign(s.x - x0); if (g.lobe && g.lobe.side === -side && g.lobe.dir === dir) { g.eight = true; g.ev.push(['eightCross', 'pass']); }
        else if (!g.lobe || g.lobe.side !== side) g.ev.push(['eightHalf', 'pass']);
        g.lobe = { side, dir }; return false; } },
    { id: 'rescate',
      tank: 2, stars: [0.5, 0.8], view: [0, 0, 560, 680], lim: 440, start: ring(E32, 85),
      sys: () => { const q = planet(0, 0, 32, 'rock', 5.5, 2); q.list.push({ kind: 'station', is: 'lifeboat', R: 9, gm: 0, o: orbit(E32, 165, .83, -1.1, 2.1, 1) }); return [q]; }, marks: [],
      done: g => { const b = g.systems[0].bodies[1]; if (b && Math.hypot(b.x, b.y) < 32 + 6) g.dead = g.deadKind = 'late'; return g.got > 0; } },
    { id: 'alunizar',
      tank: 3, stars: [0.45, 0.7], view: [0, 0, 600, 700], lim: 460, start: ring(E32, 78),
      sys: () => { const q = planet(0, 0, 32); q.list[0].is = 'earth'; q.list.push({ kind: 'moon', is: 'luna', R: 19, gm: mass(3.3, 19), o: orbit(E32, 225, 0, 0, 2.6, 1) }); return [q]; }, marks: [{ sys: 0, body: 1, r: 85, prog: true }], frame: 1,
      done: g => { // la vuelta se cuenta alrededor de la Luna, que se mueve
        const b = g.systems[0].bodies[1], a = Math.atan2(g.s.y - b.y, g.s.x - b.x); if (!near(g, b, 85)) { g.around = null; g.frac = 0; return false; }
        if (g.around) { let q = a - g.around.a; if (q > Math.PI) q -= 2 * Math.PI; if (q < -Math.PI) q += 2 * Math.PI; g.around.sum += q; g.around.a = a; } else g.around = { a, sum: 0 };
        g.frac = Math.abs(g.around.sum) / (2 * Math.PI); return g.frac >= 1; } },
    { id: 'parker',
      tank: .32, stars: [0.4, 0.7], view: [0, 0, 640, 700], lim: 460, start: ring(1.75e6, 270),
      sys: () => { const G = 1.9e6; return [{ x: 0, y: 0, R: 38, gm: G, list: [{ kind: 'star', R: 38, gm: G }, { kind: 'rock', R: 24, gm: mass(5.5, 24), hue: 2, o: orbit(G, 215, 0, 0, -1.7, 1) }] }]; }, marks: [{ sys: 0, r: 75 }],
      done: g => from(g, 0) < 75 },
    { id: 'tour',
      tank: 1, stars: [0.5, 0.85], view: [0, 0, 520, 760], lim: 540, start: { x: -125, y: -350, vx: -8, vy: 66 },
      sys: () => [planet(-72, -190, 25, 'rock', 5.5, 1), planet(72, 15, 27, 'rock', 5.5, 3), planet(-72, 225, 25, 'rock', 5.5, 2)], marks: [{ sys: 0, r: 65 }, { sys: 1, r: 65 }, { sys: 2, r: 65 }],
      done: g => { g.m.marks.forEach((k, i) => { if (!g.seenMarks.has(i) && from(g, i) < k.r) { g.seenMarks.add(i); g.ev.push(['', 'pass']); } }); return g.seenMarks.size === 3; } },
    { id: 'empujon',
      tank: 2, stars: [0.5, 0.75], view: [0, 0, 500, 740], lim: 520, once: true, start: { x: 40, y: -230, vx: 0, vy: Math.sqrt(E32 / 80) },
      sys: () => [planet(-40, -230, 32, 'rock', 5.5, 0), planet(70, 60, 30, 'rock', 5.5, 2)], marks: [{ x: -60, y: 270, r: 62 }], done: g => Math.hypot(g.s.x + 60, g.s.y - 270) < 62 },
    { id: 'cometas',
      tank: 1.6, stars: [0.4, 0.65], view: [0, 0, 600, 740], lim: 460, start: { x: -60, y: -320, vx: 20, vy: 45 },
      sys: () => { const q = planet(0, 0, 40, 'star', 2.8); for (let k = 0; k < 7; k++) q.list.push({ kind: 'comet', R: 9, gm: 0, o: orbit(q.gm, 175 + 9 * (k % 3), .5, k * 2 * Math.PI / 7, k * 1.7, k % 2 ? 1 : -1) }); return [q]; },
      marks: [{ x: 60, y: 290, r: 50 }], done: g => Math.hypot(g.s.x - 60, g.s.y - 290) < 50 },
    { id: 'tormenta',
      tank: 3, stars: [0.2, 0.4], view: [0, 45, 470, 850], lim: 560, start: { x: -70, y: -285, vx: 0, vy: Math.sqrt(mass(5.5, 30) / 65) },
      sys: () => [planet(-135, -285, 30, 'rock', 5.5, 1), planet(110, -10, 24, 'rock', 5.5, 3), planet(-60, 262, 30, 'rock', 5.5, 0)], marks: [{ sys: 2, r: 74 }], storm: { first: 1, every: 8, from: [0, Math.PI], shield: .3 },
      done: g => from(g, 2) < 74 },
    { id: 'lagrange',
      tank: 2.5, stars: [0.3, 0.55], view: [0, 0, 480, 600], lim: 420, start: ring(E32, 85),
      sys: () => { // planeta y luna giran alrededor de su centro de masa, como de verdad: solo así hay equilibrio a 60°. Es estable si la luna pesa menos de 1/26 del total
        const m = mass(3.3, 12), G = E32 + m, a = 160, w = orbit(G, a, 0, 0, 2.2, 1), u = m / G, x = .5 - u, y = Math.sqrt(3) / 2;
        return [{ x: 0, y: 0, R: 9, gm: G, list: [{ kind: 'rock', R: 32, gm: E32, hue: 3, o: { ...w, a: a * u, m0: w.m0 + Math.PI } }, { kind: 'moon', R: 12, gm: m, o: { ...w, a: a * (1 - u) } }, { ...POINT, o: { ...w, a: a * Math.hypot(x, y), m0: w.m0 + Math.atan2(y, x) } }] }]; },
      marks: [{ sys: 0, body: 2, r: 34, prog: true }], frame: 2,
      done: (g, dt) => { g.stay = near(g, g.systems[0].bodies[2], 34) ? (g.stay || 0) + dt : 0; g.frac = g.stay / 10; return g.stay > 10; } },
  ];
  function newMission(k) {
    const m = MISSIONS[k], g = newGame(1);
    g.systems = m.sys().map(q => { const sys = { i: 1, x: q.x, y: q.y, gm: q.gm, R: q.R, turn: 0, laps: 0, passed: true }; sys.bodies = q.list.map((b, j) => ({ x: 0, y: 0, hue: 0, id: (j * .37 + .2) % 1, ...b, sys })); return sys; });
    g.clouds = m.clouds || []; g.dark = []; g.bodies = g.systems.flatMap(q => q.bodies); g.s = { ...m.start, t: 0 }; place(g.bodies, 0);
    const v = Math.hypot(g.s.vx, g.s.vy);
    Object.assign(g, { m, k, rays: null, hx: g.s.vx / v, hy: g.s.vy / v, dom: g.systems[0], ang: Math.atan2(g.s.y - g.systems[0].y, g.s.x - g.systems[0].x), hold: 0, got: 0, flag: false, won: 0, lapDir: 0, sense: 0, bursts: 0, seenMarks: new Set() });
    if (m.storm) { g.rays = []; g.shield = m.storm.shield; }
    return g;
  }
  const starsFor = (m, gas) => gas >= m.stars[1] ? 3 : gas >= m.stars[0] ? 2 : 1;

  // Chorro gradual: arranca en SOFT y llega a 1 tras RAMP segundos apretado; al soltar o cambiar de lado vuelve a cero.
  const SOFT = .1, RAMP = 1;
  const throttle = (now, dir, dt) => !dir ? 0 : Math.sign(now) !== dir ? dir * SOFT : dir * Math.min(1, Math.abs(now) + (1 - SOFT) * dt / RAMP);

  /* Explorar: un viaje desde la Tierra con los lugares de universe.js. Alejarse para cualquier lado es avanzar.
     Cada lugar tiene fija su distancia; el rumbo se decide al acercarse a menos de AHEAD, cerca del camino de la nave pero
     alternando los costados, para que haya que elegir. Desde ahí queda quieto, y si se lo visita, para siempre.
     Entre los lugares hay astros comunes: estrellas y planetas en la Vía Láctea, galaxias más afuera.
     Todo se sortea con su propia semilla, así que al volver a un lugar, o al seguir un viaje guardado, está lo mismo. */
  const CELL = 760, WIDE = 860, REACH = 1400, ROCK = 200, AHEAD = 3000, DROP = 4500;
  const dice = (g, i, j, k) => rng(Math.imul(i, 73856093) ^ Math.imul(j, 19349663) ^ Math.imul(k, 83492791) ^ g.seed);
  const TOTAL = MAP.PLACES.filter(p => !p.secret).length, count = g => MAP.PLACES.filter(p => !p.secret && g.visited.has(p.id)).length;
  function newFree(seed, old) { // old: un viaje guardado con snap()
    if (old) seed = old.seed;
    const g = newGame(seed), home = g.home, same = old && old.v === MAP.V;
    Object.assign(g, { open: true, rays: null, seed, home, spots: new Map(), cells: new Map(), stones: new Map(), visited: new Set(), angles: {}, last: null, zone: 0, clouds: [], at: null });
    if (old) {
      const ok = id => MAP.PLACES.some(p => p.id === id);
      g.visited = new Set(old.visited.filter(ok)); g.last = ok(old.last) ? old.last : null; g.years = old.years; g.top = old.top; g.guide = old.guide; g.voyager = old.voyager; g.tries = old.tries || 0; g.clear = Array.isArray(old.clear) ? old.clear : null;
      for (const id in old.angles) if (ok(id)) g.angles[id] = old.angles[id];
      g.zone = same ? old.zone : g.last ? MAP.ZONES.filter(q => q.r < MAP.at(g.last)).length : 0;
      if (!same) g.top = g.last ? MAP.at(g.last) : 0;
      if (same && old.s) { g.s = { ...old.s }; g.hx = old.hx; g.hy = old.hy; g.gas = old.gas; g.ang = null; } else if (g.last) { park(g); return g; }
    }
    explore(g); return g;
  }
  // Lo que hace falta para seguir el viaje después. Si la nave chocó, se guarda sin posición: vuelve al último lugar visitado.
  const snap = g => ({ v: MAP.V, seed: g.seed, visited: [...g.visited], angles: g.angles, last: g.last, zone: g.zone, years: g.years, top: g.top, guide: !!g.guide, voyager: !!g.voyager, clear: g.clear, tries: (g.tries || 0) + (g.dead ? 1 : 0), ...(g.dead ? {} : { s: g.s, hx: g.hx, hy: g.hy, gas: g.gas }) });
  // Volver a la Tierra: se empieza de nuevo el viaje, pero lo visitado queda.
  const goHome = o => ({ v: MAP.V, seed: o.seed, visited: o.visited, angles: Object.fromEntries(Object.entries(o.angles).filter(([id]) => o.visited.includes(id))), last: null, zone: 0, top: 0 });
  function park(g) { // deja la nave en órbita del último lugar visitado, en una que no choque con nada
    const p = MAP.PLACES.find(p => p.id === g.last), a = g.angles[g.last] ??= Math.PI / 2, x = p.r * Math.cos(a), y = p.r * Math.sin(a), out = [Math.cos(a), Math.sin(a)];
    g.clear = [x, y]; // alrededor de donde se reaparece no hay rocas ni cosas sueltas
    const put = (dx, dy, vx, vy) => { Object.assign(g.s, { x: x + dx, y: y + dy, vx, vy, t: 0 }); const v = Math.hypot(vx, vy); g.hx = vx / v; g.hy = vy / v; g.at = null; g.ang = null; explore(g); };
    put(out[0] * (p.R > 0 ? p.R + 130 : 130), out[1] * (p.R > 0 ? p.R + 130 : 130), out[0] * 60, out[1] * 60);
    const q = g.spots.get(p.id), h = Math.sqrt(q.gm / JET), d0 = Math.max(0, p.R) + 130;
    if (!q.gm) { for (let k = 0; k < 16; k++) { const b = a + (g.tries || 0) * 2.4 + (k % 2 ? -1 : 1) * Math.ceil(k / 2) * Math.PI / 8; put(d0 * Math.cos(b), d0 * Math.sin(b), 45 * Math.cos(b), 45 * Math.sin(b)); if (!predict(g, 25).hit) return; } return; }
    for (const d of q.pair ? [150, 165, 180, 135] : [h * .8, h * .65, h, h * 1.2, q.R + 20, q.R + 35, h * 1.5]) for (let k = 0; k < 16; k++) {
      if (d < q.R + 14 && !q.core) continue;
      const j = k + 5 * (g.tries || 0), b = a + (j >> 1) * Math.PI / 4, s = j % 2 ? -1 : 1, w = q.core ? Math.sqrt(q.gm * d * d / (d * d + q.core ** 2) ** 1.5) : Math.sqrt(q.gm * d) / (d - (p.rs || 0));
      put(d * Math.cos(b), d * Math.sin(b), -s * w * Math.sin(b), s * w * Math.cos(b));
      const f = predict(g, 30), n = f.pts.length; let far = 0; for (let i = 0; i < n; i += 2) far = Math.max(far, Math.hypot(f.pts[i] - x, f.pts[i + 1] - y));
      if (!f.hit && far < d * 1.6 + 20) return;
    }
    put(out[0] * (q.R + 170), out[1] * (q.R + 170), out[0] * Math.sqrt(2.4 * q.gm / (q.R + 170)), out[1] * Math.sqrt(2.4 * q.gm / (q.R + 170)));
  }
  function aim(g, r) { // en qué ángulo, visto desde la Tierra, el rumbo actual cruza la distancia r; null si no la cruza o es demasiado cerca
    const s = g.s, b = s.x * g.hx + s.y * g.hy, q = b * b - s.x * s.x - s.y * s.y + r * r; if (q < 0) return null;
    const w = Math.sqrt(q), t = -b - w > 0 ? -b - w : -b + w; return t > 1100 && t < 4200 ? Math.atan2(s.y + g.hy * t, s.x + g.hx * t) : null;
  }
  function settle(g, p, n) { // elige hacia dónde queda un lugar: fuera de la vista y lejos de los otros
    const s = g.s, R0 = Math.hypot(s.x, s.y), u = dice(g, n, Math.round(s.t), 4), gm = p.gm || (p.kind ? mass(p.rho || 0, p.R) : 0), heavy = gm > 9e5 && p.R > 0;
    const base = R0 < 150 ? Math.PI / 2 : aim(g, p.r) ?? Math.atan2(s.y, s.x) + (u() < .5 ? -1 : 1) * Math.sqrt(Math.max(0, 1700 ** 2 - (p.r - R0) ** 2)) / p.r;
    const lat = [0, -1, 1][n % 3] * 400 + (u() - .5) * 160, side = heavy ? (lat || 1) * 300 / Math.abs(lat || 1) : lat; // los que más atraen quedan a un costado, no de frente
    let best = null, most = -1;
    for (const d of [0, 500, -500, 1000, -1000, 1600, -1600]) {
      const a = base + (side + d) / p.r, x = p.r * Math.cos(a), y = p.r * Math.sin(a); let free = Math.hypot(x - s.x, y - s.y);
      for (const id in g.angles) { const q = MAP.at(id); if (Math.abs(q - p.r) < 1300) free = Math.min(free, Math.hypot(q * Math.cos(g.angles[id]) - x, q * Math.sin(g.angles[id]) - y)); }
      if (free > most) { most = free; best = a; } if (free > 1000) break;
    }
    return best;
  }
  function build(g, p, n) { // arma un lugar del mapa donde le tocó
    const r = dice(g, n, 0, 5), u = (a, b) => a + (b - a) * r(), a = g.angles[p.id];
    const sys = { i: n + 1, id: p.id, secret: p.secret, x: p.r * Math.cos(a), y: p.r * Math.sin(a), R: p.R, gm: p.gm || (p.kind ? mass(p.rho || 0, p.R) : 0), bodies: [], turn: 0, laps: 0, quarters: 0 };
    if (p.cloud) sys.cloud = { x: sys.x, y: sys.y, R: p.kind ? 150 : p.R, id: .37, ...p.cloud };
    if (!p.kind) { sys.soft = p.void ? 'void' : p.cluster || 'cloud'; return sys; } // nebulosas y cúmulos: se atraviesan
    const add = (b, k) => sys.bodies.push({ sys, x: 0, y: 0, hue: 0, id: (n * .29 + k * .37 + .13) % 1, ...b });
    if (p.pair) { sys.pair = p.pair.name; // estrella doble: las dos giran alrededor del centro de masa
      const q = p.pair, g1 = sys.gm, g2 = mass(q.rho, q.R), a = q.sep || 1.4 * (p.R + q.R), m0 = u(0, 6.28); sys.gm = g1 + g2; const w = orbit(sys.gm, a, 0, 0, m0, 1);
      add({ kind: p.kind, is: p.body || p.id, tint: p.tint, pulsar: p.pulsar, R: p.R, gm: g1, o: { ...w, a: a * g2 / sys.gm } }, 0); add({ kind: p.kind, is: q.is, tint: q.tint, R: q.R, gm: g2, o: { ...w, a: a * g1 / sys.gm, m0: m0 + Math.PI } }, 7); sys.R = a * .8; // más juntas que las del modo infinito, para que la órbita alrededor de las dos sea estable
    } else add({ kind: p.kind, is: p.body || p.id, R: p.R, gm: sys.gm, ring: p.ring, tint: p.tint, rs: p.rs, pulsar: p.pulsar, jet: p.jet, core: p.core, size: p.size, look: p.look }, 0);
    if (p.core) { sys.core = p.core; sys.R = 56; }
    (p.moons || []).forEach((m, k) => add({ kind: m.kind || 'moon', is: m.is, R: m.R, gm: m.gm ?? mass(3.3, m.R), hue: m.hue || 0, tint: m.tint, size: m.size, look: m.look, o: orbit(sys.gm, m.a * Math.abs(p.R), m.e || 0, m.e ? 1 : 0, u(0, 6.28), m.dir || 1) }, k + 1));
    if (p.comet) add({ kind: 'comet', is: p.comet.is, R: p.comet.R, gm: 0, o: orbit(sys.gm, p.comet.a, 1 - p.comet.low * p.R / p.comet.a, u(0, 6.28), u(0, 6.28), -1) }, 5);
    place(sys.bodies, g.s.t); return sys;
  }
  // Peñasco amorfo: relleno para poder orbitar y cargar gas en los tramos vacíos. No es ningún astro real, así que no lleva nombre ni mensaje.
  function lump(r, x, y, R) {
    const q = { i: 1, x, y, R, gm: mass(5.5, R), bodies: [], turn: 0, laps: 0, quarters: 0 };
    q.bodies.push({ kind: 'ast', lump: true, R, gm: q.gm, sys: q, x, y, hue: Math.floor(r() * 4), id: r() }); return q;
  }
  function wild(r, x, y) { // un peñasco o, a veces, una nebulosa
    const u = (a, b) => a + (b - a) * r(); if (r() < .15) return { x, y, R: u(130, 175), hue: Math.floor(u(0, 3)), id: r() };
    return lump(r, x, y, u(25, 36));
  }
  function isle(r, x, y) { // una galaxia común
    const u = (a, b) => a + (b - a) * r(), gm = u(6e5, 9e5), core = 36, form = r() < .65 ? 'spiral' : 'round', size = u(55, 85), look = { form, seed: 40 + Math.floor(r() * 6), tilt: u(-1.5, 1.5), flat: u(.35, .95), blue: r() < .5 };
    const q = { i: 9, x, y, R: 56, core, gm, bodies: [], turn: 0, laps: 0, quarters: 0 }; q.bodies.push({ kind: 'galaxy', R: 5, size, core, look, gm, sys: q, x, y, hue: 0, id: r() }); return q;
  }
  function plain(g, i, j) { // casilla de astros comunes, desde que termina el sistema solar
    const key = 'w' + i + ',' + j; if (g.cells.has(key)) return g.cells.get(key);
    const r = dice(g, i, j, 2), x = (i + (r() - .5) * .3) * WIDE, y = (j + (r() - .5) * .3) * WIDE, d = Math.hypot(x, y), dark = d > MAP.EDGE - 600 && d < MAP.at('lmc') + 2000; // entre la Vía Láctea y las otras galaxias no hay casi nada
    const q = d < MAP.END + 700 || d > MAP.LAST || dark && r() > .3 || r() > .85 ? null : d > MAP.EDGE - 600 ? isle(r, x, y) : wild(r, x, y);
    g.cells.set(key, q); return q;
  }
  function cell(g, i, j) { // cometas dormidos de la nube de Oort
    const key = i + ',' + j; if (g.cells.has(key)) return g.cells.get(key);
    const r = dice(g, i, j, 0), u = (a, b) => a + (b - a) * r(), x = i * CELL + u(-60, 60), y = j * CELL + u(-60, 60), d = Math.hypot(x, y); let q = null;
    if (d > MAP.OORT[0] && d < MAP.OORT[1]) {
      const R = u(22, 27); q = { i: 1, id: 'ice', x, y, R, gm: mass(5.5, R), bodies: [], turn: 0, laps: 0, quarters: 0 };
      q.bodies.push({ kind: 'moon', is: 'ice', R, gm: q.gm, sys: q, x, y, hue: 0, id: r() });
    }
    g.cells.set(key, q); return q;
  }
  function stone(g, i, j) { // rocas sueltas de los cinturones: no tienen gravedad
    const key = i + ',' + j; if (g.stones.has(key)) return g.stones.get(key);
    const r = dice(g, i, j, 1), u = (a, b) => a + (b - a) * r(), x = (i + u(-.36, .36)) * ROCK, y = (j + u(-.36, .36)) * ROCK, d = Math.hypot(x, y), m = MAP.BELTS.find(m => d > m.r0 && d < m.r1) || (d > 500 && d < MAP.END ? { fill: .03, ice: d > MAP.at('saturn') } : null); // fuera de los cinturones también hay alguna que otra
    const b = m && r() < m.fill ? { kind: 'ast', R: u(5, 11), gm: 0, sys: { x, y }, x, y, hue: 0, id: r() } : null;
    if (b && m.ice) b.is = 'chip'; else if (b && m.r0 && b.id < .025) { b.is = 'b612'; b.R = 12; } // uno de cada cuatro cruces del cinturón, más o menos
    g.stones.set(key, b); return b;
  }
  // Cosas chicas y sueltas, para que no haya tramos largos sin nada a la vista: rocas y hielos en grupo, peñascos,
  // jirones de gas y, afuera de la Vía Láctea, galaxias enanas. En los grandes vacíos no hay.
  // En el sistema solar, cada tanto, un pedazo de basura espacial a la deriva; entre las galaxias, zonas de energía oscura.
  const LOOSE = 400, LITTER = .06, DEBRIS = .3; // LITTER: basura suelta por casilla vacía; DEBRIS: astros con basura en órbita
  function stray(g, i, j) {
    const key = 's' + i + ',' + j; if (g.cells.has(key)) return g.cells.get(key);
    const r = dice(g, i, j, 6), u = (a, b) => a + (b - a) * r(), x = (i + u(-.3, .3)) * LOOSE, y = (j + u(-.3, .3)) * LOOSE, d = Math.hypot(x, y), kind = r(); let q = null;
    if (d > 700 && d < MAP.LAST && r() < (d < MAP.END ? .36 : .62)) {
      const base = { x, y, R: 60, laps: 0, turn: 0, quarters: 0 };
      if (d > MAP.EDGE + 2500 && kind > .86) q = { ...base, dark: darkZone(x, y, u(120, 170), r()) };
      else if (d > MAP.EDGE) q = kind < .7 ? { ...base, bits: [{ kind: 'galaxy', R: -5, gm: 0, size: u(24, 44), look: { form: r() < .6 ? 'irregular' : 'round', seed: 40 + Math.floor(r() * 6), tilt: u(-1.5, 1.5), flat: u(.5, 1), blue: r() < .5 }, sys: { x, y }, x, y, hue: 0, id: r() }] } : { ...base, R: u(65, 95), hue: Math.floor(u(0, 3)), id: r(), drag: .02 };
      else if (d > MAP.END && kind < .35) q = lump(r, x, y, u(12, 17));
      else if (d > MAP.END && kind < .6) q = { ...base, R: u(65, 95), hue: Math.floor(u(0, 3)), id: r(), drag: .02 };
      else { const ice = d > MAP.at('saturn'), n = 2 + Math.floor(r() * 3); q = { ...base, bits: Array.from({ length: n }, (_, k) => { const a = k / n * 6.28 + u(0, 1), e = u(22, 58), bx = x + Math.cos(a) * e, by = y + Math.sin(a) * e; return { kind: 'ast', is: ice ? 'chip' : undefined, R: u(4, 9), gm: 0, sys: { x: bx, y: by }, x: bx, y: by, hue: 0, id: r() }; }) }; }
    }
    else if (d > 700 && d < MAP.END && r() < LITTER) q = { x, y, R: 60, bits: [scrap(r, { x, y }, { a: u(40, 80), e: 0, m0: u(0, 6.28), w: (r() < .5 ? -1 : 1) * u(.12, .2), c: 1, s: 0 })] };
    g.cells.set(key, q); return q;
  }
  const scrap = (r, sys, o) => ({ kind: 'junk', R: 6 + 3 * r(), gm: 0, sys, o, x: sys.x, y: sys.y, hue: 0, id: r() });
  function debris(g, q) { // la basura en órbita de un astro, si le tocó: afuera de donde se cuentan las vueltas y de sus lunas
    if (q.trash !== undefined) return q.trash;
    const r = dice(g, Math.round(q.x), Math.round(q.y), 8), far = Math.max(reach(q) * MARGIN, ...q.bodies.map(b => b.o ? b.o.a * (1 + b.o.e) + b.R : 0));
    return q.trash = r() < DEBRIS ? scrap(r, q, orbit(q.gm, far + 20 + 30 * r(), 0, 0, r() * 6.28, r() < .5 ? -1 : 1)) : null;
  }
  function explore(g) { // deja activo lo que está cerca de la nave
    const s = g.s; if (g.at && Math.hypot(s.x - g.at[0], s.y - g.at[1]) < 60) return;
    g.at = [s.x, s.y]; const R0 = Math.hypot(s.x, s.y), far = q => Math.hypot(q.x - s.x, q.y - s.y), near = [];
    MAP.PLACES.forEach((p, n) => {
      let q = g.spots.get(p.id);
      if (q && far(q) > DROP) { g.spots.delete(p.id); q = null; if (!g.visited.has(p.id)) delete g.angles[p.id]; }
      if (!q && Math.abs(p.r - R0) < AHEAD) {
        const a = g.angles[p.id] ??= settle(g, p, n); if (Math.hypot(p.r * Math.cos(a) - s.x, p.r * Math.sin(a) - s.y) < DROP) g.spots.set(p.id, q = build(g, p, n));
      }
      if (!q || far(q) >= REACH) return; near.push(q);
      if (!q.seen && far(q) < Math.max(q.soft === 'void' ? -q.R + 500 : q.gm ? Math.sqrt(q.gm / JET) + 110 : 0, q.R + 90)) { q.seen = true; const back = g.last === p.id; g.last = p.id; const fresh = !g.visited.has(p.id); g.visited.add(p.id); if (fresh) { g.tries = 0; g.ev.push(['found', 'found', q]); } else if (!back) g.ev.push(['found', '', q]); }
    });
    const i = Math.round(s.x / CELL), j = Math.round(s.y / CELL), all = [];
    if (R0 > MAP.OORT[0] - REACH && R0 < MAP.OORT[1] + REACH) for (let a = -2; a <= 2; a++) for (let b = -2; b <= 2; b++) { const q = cell(g, i + a, j + b); if (q && far(q) < REACH) all.push(q); }
    if (g.cells.size > 9000) g.cells.clear();
    if (R0 > MAP.END - REACH) { const m = Math.round(s.x / WIDE), n = Math.round(s.y / WIDE); for (let a = -2; a <= 2; a++) for (let b = -2; b <= 2; b++) { const q = plain(g, m + a, n + b); if (q && far(q) < REACH && ![...g.spots.values()].some(k => Math.hypot(k.x - q.x, k.y - q.y) < (k.soft === 'void' ? k.R : 700))) all.push(q); } }
    g.systems = [g.home, ...near.filter(q => !q.soft), ...all.filter(q => q.bodies)]; g.clouds = [...near.map(q => q.cloud).filter(Boolean), ...all.filter(q => !q.bodies)]; g.soft = near.filter(q => q.soft);
    const freed = (q, d) => g.clear && Math.hypot(q.x - g.clear[0], q.y - g.clear[1]) < d;
    g.rocks = []; g.dark = []; const c = Math.round(s.x / ROCK), d = Math.round(s.y / ROCK);
    if (R0 < MAP.END + 900) for (let a = -4; a <= 4; a++) for (let b = -4; b <= 4; b++) {
      const q = stone(g, c + a, d + b); if (q && !freed(q, 500) && !g.systems.some(k => Math.hypot(k.x - q.x, k.y - q.y) < 230)) g.rocks.push(q); // lejos de los astros, para poder orbitarlos tranquilo
    }
    { // lo suelto va lejos de los lugares y de los astros, para no molestar al orbitarlos
      const m = Math.round(s.x / LOOSE), n = Math.round(s.y / LOOSE), big = [...g.systems, ...g.clouds, ...g.soft];
      for (let a = -3; a <= 3; a++) for (let b = -3; b <= 3; b++) {
        const q = stray(g, m + a, n + b); if (!q || freed(q, 900) || big.some(k => Math.hypot(k.x - q.x, k.y - q.y) < (k.soft === 'void' ? k.R : k.gm ? q.bodies ? 460 : 310 : 250))) continue;
        if (q.dark) { if (big.every(k => Math.hypot(k.x - q.x, k.y - q.y) > q.dark.size + (k.gm ? reach(k) * MARGIN : k.R || 0))) g.dark.push(q.dark); continue; }
        if (q.bits) g.rocks.push(...q.bits); else if (q.bodies) g.systems.push(q); else g.clouds.push(q);
      }
    }
    for (const q of g.systems) if (q.gm && Math.hypot(q.x, q.y) < MAP.END && !freed(q, 900)) { const b = debris(g, q); if (b) g.rocks.push(b); }
    gather(g);
    while (g.zone < MAP.ZONES.length && R0 > MAP.ZONES[g.zone].r) g.ev.push(['zone', 'found', MAP.ZONES[g.zone++].id]);
  }

  // Un paso de juego. inp: {l, r, f, b}. Los chorros empujan según hacia dónde va la nave.
  function tick(g, inp, dt = DT) {
    const s = g.s, sp = Math.hypot(s.vx, s.vy);
    if (sp > 6) { g.hx = s.vx / sp; g.hy = s.vy / sp; }
    let f = (inp.f ? 1 : 0) - (inp.b && sp > 6 ? 1 : 0), l = (inp.l ? 1 : 0) - (inp.r ? 1 : 0);
    f = throttle(g.jf || 0, f, dt); l = throttle(g.jl || 0, l, dt);
    const use = Math.abs(f) + Math.abs(l);
    if (g.m && g.m.once) { if (use && g.gas > 0) g.pushed = true; else if (g.pushed && g.kept == null) { g.kept = g.gas; g.gas = 0; } } // un solo empujón: al soltar se acaba el gas, y lo que quedaba se guarda para las estrellas
    if (use) { if (g.gas <= 0) f = l = 0; else g.gas = Math.max(0, g.gas - use * (g.m ? 1 / g.m.tank : (g.open ? 1 / 6 / 1.6 : BURN / (1 + .6 * ease(level(g.top))))) * dt); }
    g.jf = f; g.jl = l;
    step(s, g.bodies, (g.hx * f - g.hy * l) * JET, (g.hy * f + g.hx * l) * JET, dt); drag(s, g.clouds, dt);
    const h = hit(s, g.bodies);
    if (h) { g.dead = h.is || h.kind; g.deadKind = h.kind; g.crash = h; return; }

    for (const b of g.bodies) if (b.kind === 'station' && Math.hypot(b.x - s.x, b.y - s.y) < b.R + 10) {
      b.sys.bodies = b.sys.bodies.filter(q => q !== b); g.bodies = g.bodies.filter(q => q !== b); g.got++; // solo hay en la misión del encuentro
    }

    // Astro dominante: el que más tira en este punto. Alrededor de él se cuentan las vueltas.
    let d = null, best = 0;
    for (const q of g.systems) { const a = q.gm / ((q.x - s.x) ** 2 + (q.y - s.y) ** 2); if (a > best) { best = a; d = q; } }
    const dx = s.x - d.x, dy = s.y - d.y, ang = Math.atan2(dy, dx);
    if (g.ang === null) g.ang = ang; // recién ubicada: un viaje guardado o la vuelta después de un choque
    if (d !== g.dom) { if (g.dom) g.dom.turn = 0; g.dom = d; d.turn = 0; }
    else { let q = ang - g.ang; if (q > Math.PI) q -= 2 * Math.PI; if (q < -Math.PI) q += 2 * Math.PI; d.turn += q; if (counts(g)) d.near = (d.near || 0) + Math.abs(q); }
    g.ang = ang;
    if (g.m) {
      const sense = Math.sign(dx * s.vy - dy * s.vx); if (sense !== g.sense) { d.turn = 0; g.sense = sense; }
      if (Math.abs(d.turn) >= 2 * Math.PI) { g.lapDir = Math.sign(d.turn); d.turn = 0; d.laps++; }
      if (g.m.storm) { storm(g); if (g.dead) return; }
      if (g.m.done(g, dt)) { g.gas = g.kept ?? g.gas; g.won = starsFor(g.m, g.gas); return; }
      g.lost = Math.hypot(s.x - g.m.view[0], s.y - g.m.view[1]) > g.m.lim ? g.lost + dt : 0;
      if (g.lost > LOST) { g.dead = 'lost'; g.deadKind = 'lost'; }
      return;
    }

    // Cada cuarto de vuelta a un astro nuevo ya devuelve algo de gas; la vuelta entera llena el tanque.
    // Pasar de largo también cuenta: es impulsarse con la gravedad del astro. Pero solo suma lo que se gira adentro del círculo, con un margen (near, ver counts), que es lo que muestra la barra; si te vas y volvés, sigue desde donde estaba.
    const quarter = Math.floor((d.near || 0) / (Math.PI / 2));
    if (d.i && !d.laps && quarter > d.quarters && quarter < 4) { d.quarters = quarter; if (g.gas < 1) { g.gas = Math.min(1, g.gas + (g.open ? .15 : .15)); g.ev.push(['quarter', 'pass']); } }
    if (d.near >= 2 * Math.PI) {
      d.near = 0; d.laps++;
      const low = [g.gas < .98, !!g.rays && g.shield < .98];
      if (g.rays) g.shield = d.laps === 1 || d.i === 0 ? 1 : Math.min(1, g.shield + .3);
      if (d.i === 0) g.gas = 1;
      else if (d.laps === 1) { g.gas = 1; g.laps++; g.ev.push(['lap', 'lap']); }
      else { g.gas = Math.min(1, g.gas + .3); if (low[0] || low[1]) g.ev.push([low[0] ? low[1] ? 'againBoth' : 'lapAgain' : 'againShield', 'tank']); } // con todo lleno no hay nada que avisar
    }
    if (g.open) { // sin bordes ni metas
      // Relojes: suman lo que tarda cada tramo, de ida o de vuelta.
      const c = MAP.rocket(Math.hypot(s.x, s.y)); g.years ??= { earth: c.earth, ship: c.ship }; if (g.clock) for (const k in g.years) g.years[k] += Math.abs(c[k] - g.clock[k]); g.clock = c;
      g.top = Math.max(g.top, Math.hypot(s.x, s.y)); explore(g); fog(g); return;
    }
    if (!d.passed && Math.hypot(dx, dy) < Math.sqrt(d.gm / JET) + 60) { d.passed = true; g.passed++; g.ev.push(['', 'pass']); }
    g.top = Math.max(g.top, Math.hypot(s.x, s.y));
    around(g); cross(g); radiation(g, dt);
    fog(g);
  }

  // Radio del círculo que se dibuja: ahí la gravedad iguala a un chorro. Los astros muy livianos no lo tienen: vale pasar rozándolos.
  // En las estrellas dobles hay que orbitar por afuera de los dos círculos.
  const MARGIN = 1.25; // las vueltas que dan gas cuentan en la atmósfera y un 25 % más afuera, para que una órbita que apenas se asoma no pierda parte del giro
  const counts = g => Math.hypot(g.s.x - g.dom.x, g.s.y - g.dom.y) < reach(g.dom) * MARGIN;
  const reach = d => Math.max(Math.sqrt(d.gm / JET), d.R + (d.bodies[0]?.o ? 75 : 25));
  function fog(g) {
    if (!g.inky && g.dark.some(q => Math.hypot(q.x - g.s.x, q.y - g.s.y) < q.size)) { g.inky = true; g.ev.push(['dark', 'pass']); }
    if (!g.fog && g.clouds.some(q => Math.hypot(q.x - g.s.x, q.y - g.s.y) < q.R)) { g.fog = true; g.ev.push(['nebula', 'pass']); } }

  // Futuro sin tocar nada: la misma física, con paso más grueso.
  function predict(g, secs, dt = 1 / 90, b = null) { // b: si se da un cuerpo, los puntos salen vistos desde él, que se mueve
    const s = { ...g.s }, pts = [], x0 = b && b.x, y0 = b && b.y; let h = null;
    for (let i = 1; i <= secs / dt; i++) { step(s, g.bodies, 0, 0, dt); drag(s, g.clouds, dt); if (i % 9 === 0) b ? pts.push(s.x - b.x + x0, s.y - b.y + y0) : pts.push(s.x, s.y); if ((h = hit(s, g.bodies))) { h = b ? [s.x - b.x + x0, s.y - b.y + y0] : [s.x, s.y]; break; } }
    place(g.bodies, g.s.t);
    return { pts, hit: h };
  }

  // Elementos orbitales respecto del astro dominante (problema de dos cuerpos).
  function elements(g) {
    const s = g.s, d = g.dom, x = s.x - d.x, y = s.y - d.y, r = Math.hypot(x, y);
    const E = (s.vx ** 2 + s.vy ** 2) / 2 - d.gm / (d.core ? Math.hypot(r, d.core) : r), h = x * s.vy - y * s.vx;
    const e = Math.sqrt(Math.max(0, 1 + 2 * E * h * h / d.gm ** 2));
    // vesc: velocidad de escape acá. low: distancia mínima al centro. out: ya pasó por ahí y se está yendo.
    return { E, h, e, r, vesc: Math.sqrt(2 * d.gm / r), low: h * h / d.gm / (1 + e), out: E >= 0 && x * s.vx + y * s.vy > 0 };
  }

  // Ayuda para aprender a orbitar: 'l' o 'r' para desviarse si vas derecho al astro, 'brake' cerca del punto más bajo si todavía vas de paso, 'wait' si ya quedaste.
  const LEAD = .4;
  function tip(g) {
    const d = g.dom, s = g.s; if (g.m || g.laps >= 3 || d.core || !d.i || d.laps || g.dead) return null;
    const q = elements(g), far = q.E < 0 ? -d.gm / (2 * q.E) * (1 + q.e) : Infinity, low = q.h * q.h / d.gm / (1 + q.e);
    const lim = reach(d) * MARGIN; // hasta dónde suma la vuelta (counts): recién avisa que quedaste cuando toda la órbita entra ahí
    if (far < lim) return low > d.R + 8 ? 'wait' : null;
    // El aviso de frenar se corta LEAD segundos antes, porque el dedo tarda en soltar.
    const v = Math.hypot(s.vx, s.vy), E2 = (v - JET * LEAD * Math.max(0, -g.jf || 0)) ** 2 / 2 - d.gm / q.r;
    if (g.jf < 0 && E2 < -d.gm / (q.r + lim)) return null;
    const v2 = v * v, tp = -((s.x - d.x) * s.vx + (s.y - d.y) * s.vy) / v2; // segundos hasta el punto más bajo
    if (low < d.R + 18 && tp > .5 && q.r < 330) return (d.x - s.x) * s.vy - (d.y - s.y) * s.vx > 0 ? 'l' : 'r'; // astro a la derecha: empujar a la izquierda
    return low > d.R + 12 && low < Math.min(150, lim * .9) && q.r < 200 && tp < .5 && tp > -1.2 ? 'brake' : null;
  }
  return { tailLen, inTail, hard, dist, now, real: MAP.real, MAP, shaded, tail, reach, counts, RAY, COVER, inC, kms, proper, tip, throttle, newGame, newFree, snap, goHome, count, TOTAL, newMission, MISSIONS, starsFor, tick, predict, elements, place, step, kepler, orbit, mass, gravity, DT, JET, LOST, SHIP, LY };
})();
if (typeof module !== 'undefined') module.exports = Core;

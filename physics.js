/* Física y reglas, sin nada de pantalla (se puede correr en Node).
   Unidades de juego: largo u, tiempo s. Masa: GM = K·densidad·R³, con densidades reales en g/cm³.
   La nave es una partícula de prueba atraída por todos los astros cercanos a la vez (ley 1/r²).
   Los astros principales están fijos: no caen hacia sus vecinos, así que el tirón lejano, que en la
   realidad arrastraría por igual al planeta y a la nave, deformaría toda órbita. Por eso cada astro
   tiene esfera de influencia: 1/r² exacto hasta NEAR, y de ahí se apaga suavemente hasta FAR.
   Lunas, asteroides y satélites siguen elipses de Kepler exactas alrededor de su astro. */
const Core = (() => {
  const MAP = typeof UNIVERSE !== 'undefined' ? UNIVERSE : require('./universe.js'); // el mapa del modo Explorar
  const K = 2.84, JET = 75, BURN = 1 / 6, DT = 1 / 240, SHIP = 5, NEAR = 240, FAR = 420, LANE = 540, BACK = 1000, LOST = 8, LY = 138;
  // Avance en años luz: la separación media entre astros (unas 585 u) equivale a los 4,2 años luz del Sol a Próxima Centauri.
  // Se mide el punto más lejano alcanzado, desde el borde de la órbita inicial: dar vueltas o retroceder no suma ni resta.
  const dist = g => Math.max(0, g.top - 90) / LY;
  // Velocidad en múltiplos de c, coherente con esa escala si un segundo de juego es un mes de viaje (c = 1 año luz por año).
  const inC = v => v * 12 / LY;
  // En las misiones la velocidad va en km/s, a escala real: un planeta de radio 32 es como la Tierra, donde una órbita al ras va a 7,9 km/s.
  const kms = v => v * 7.905 / Math.sqrt(K * 5.5 * 32 ** 2);
  // Explorar: la velocidad propia de la nave que acelera a 1 g (ver universe.js), ajustada según si vas más rápido o más lento que lo habitual, 120.
  const proper = g => MAP.rocket(Math.hypot(g.s.x, g.s.y)).u * Math.hypot(g.s.vx, g.s.vy) / 120;
  // Dificultad del modo infinito: 1 al despegar, 0 desde el astro 9.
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
      if (!b.gm) continue;
      const dx = b.x - x, dy = b.y - y, r = Math.hypot(dx, dy);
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


  function makeSystem(i, y, r) {
    const sys = { i, x: 0, y, gm: 0, R: 0, bodies: [], turn: 0, laps: 0, quarters: 0, passed: false };
    const pick = i === 0 ? 'home' : i < 3 ? 'rock' : i === 3 ? 'moon' : i === 4 ? 'gas'
      : ['rock', 'moon', 'gas', 'moon', 'star', 'gas', 'star', 'dwarf', 'binary', 'hole'][Math.floor(r() * Math.min(10, 2 + (i - 3) * .6))];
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
    const r = rng(seed), g = { r, r2: rng(seed ^ 0x5bd1e995), r3: rng(seed ^ 0x2f6e2b1), clouds: [], rocks: [], gaps: [], seen: 0, systems: [], bodies: [], n: 0, nextY: 0, side: r() < .5 ? -1 : 1,
      s: { x: 78, y: 0, vx: 0, vy: 0, t: 0 }, hx: 0, hy: 1, gas: 1, laps: 0, passed: 0, top: 0, lost: 0, dead: null, ev: [], dom: null, ang: 0, free: true };
    fill(g);
    const h = g.systems[0]; h.passed = true; g.s.vy = Math.sqrt(h.gm / 78); g.dom = h;
    return g;
  }
  function fill(g) {
    let ch = false;
    while (g.nextY < g.s.y + 1500) {
      const sys = makeSystem(g.n, 0, g.r);
      if (g.n) { sys.y = g.nextY + (sys.big ? 90 : 0); sys.x = g.side * (50 + g.r() * 100 * (1 - .5 * ease(g.n))); g.side *= -1;
        const prev = g.systems[g.systems.length - 1]; // desde el astro 6, por algunos huecos cruza un asteroide
        const mid = (prev.y + prev.R + sys.y - sys.R) / 2, u = (a, b) => a + (b - a) * g.r3();
        if (g.r2() < (g.n < 6 ? 0 : .2 + .6 * hard(g.n))) g.gaps.push({ y: mid, h: hard(g.n) });
        // Nebulosas: tapan la vista y frenan un poco. Nunca donde cruza un asteroide o pasa un cometa, porque no se los vería venir.
        else if (g.n > 3 && !prev.comet && !sys.comet && g.r3() < .5) g.clouds.push({ x: u(-90, 90), y: mid, R: u(130, 175), hue: Math.floor(u(0, 3)), id: g.r3() }); }
      g.nextY = sys.y + (sys.big ? 560 : 470) + 110 * ease(g.n) - 100 * hard(g.n); g.n++; g.systems.push(sys); ch = true;
    }
    while (g.systems[0].y < g.s.y - 1300) { g.systems.shift(); ch = true; }
    if (g.clouds.length && g.clouds[0].y < g.s.y - 1300) g.clouds.shift();
    if (ch) gather(g);
  }
  const gather = g => { g.bodies = [...g.systems.flatMap(q => q.bodies), ...g.rocks]; place(g.bodies, g.s.t); };
  // Asteroides de órbita enorme (radio 1600, alrededor de algo que no se ve): en pantalla cruzan de lado a lado casi derecho.
  function cross(g) {
    const s = g.s;
    while (g.gaps.length && s.y > g.gaps[0].y - 430) {
      const { y, h } = g.gaps.shift(), u = (a, b) => a + (b - a) * g.r2(), a = 1600, from = g.r2() < .5 ? -1 : 1, up = g.r2() < .5 ? 1 : -1;
      const v = u(55, 75) + 25 * h, cx = u(-160, 160), x0 = from * u(400, 560), phi = up * Math.acos((x0 - cx) / a);
      const o = orbit(v * v * a, a, 0, 0, 0, from * up); o.m0 = phi - o.w * s.t;
      g.rocks.push({ kind: 'ast', R: u(8, 13), gm: 0, o, sys: { x: cx, y: y - up * a }, x: x0, y, hue: Math.floor(u(0, 4)), id: g.r2(), from });
      const b = g.rocks[g.rocks.length - 1]; if (b.id < .05) b.is = 'b612';
      if (g.seen++ < 3) g.ev.push(['asteroid', 'warn']);
      gather(g);
    }
    if (g.rocks.some(b => -b.from * b.x > LANE + 60 || b.y < s.y - 900)) { g.rocks = g.rocks.filter(b => !(-b.from * b.x > LANE + 60 || b.y < s.y - 900)); gather(g); }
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
  // Cola de un cometa: apunta en contra de la estrella y se achica lejos de ella. Devuelve su largo (0 si ya no tiene).
  const tailLen = b => 190 * Math.max(0, Math.min(1, (400 - Math.hypot(b.x - b.sys.x, b.y - b.sys.y)) / 250));
  const inTail = (s, b) => { const x = b.x - b.sys.x, y = b.y - b.sys.y, r = Math.hypot(x, y), dx = s.x - b.x, dy = s.y - b.y, along = (dx * x + dy * y) / r; return along > 0 && along < .8 * tailLen(b) && Math.abs(dx * y - dy * x) / r < 14; };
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
  ];
  function newMission(k) {
    const m = MISSIONS[k], g = newGame(1);
    g.systems = m.sys().map(q => { const sys = { i: 1, x: q.x, y: q.y, gm: q.gm, R: q.R, turn: 0, laps: 0, passed: true }; sys.bodies = q.list.map((b, j) => ({ x: 0, y: 0, hue: 0, id: (j * .37 + .2) % 1, ...b, sys })); return sys; });
    g.clouds = m.clouds || []; g.bodies = g.systems.flatMap(q => q.bodies); g.s = { ...m.start, t: 0 }; place(g.bodies, 0);
    const v = Math.hypot(g.s.vx, g.s.vy);
    Object.assign(g, { m, k, hx: g.s.vx / v, hy: g.s.vy / v, dom: g.systems[0], ang: Math.atan2(g.s.y - g.systems[0].y, g.s.x - g.systems[0].x), hold: 0, got: 0, flag: false, won: 0, lapDir: 0, sense: 0 });
    return g;
  }
  const starsFor = (m, gas) => gas >= m.stars[1] ? 3 : gas >= m.stars[0] ? 2 : 1;

  // Chorro gradual: arranca en SOFT y llega a 1 tras RAMP segundos apretado; al soltar o cambiar de lado vuelve a cero.
  const SOFT = .1, RAMP = 1;
  const throttle = (now, dir, dt) => !dir ? 0 : Math.sign(now) !== dir ? dir * SOFT : dir * Math.min(1, Math.abs(now) + (1 - SOFT) * dt / RAMP);

  /* Explorar: un viaje desde la Tierra con los lugares de universe.js. Alejarse para cualquier lado es avanzar.
     Cada lugar tiene fija su distancia; el rumbo se decide al acercarse, para que quede cerca del camino de la nave.
     Mientras no se lo haya visto puede cambiar de rumbo; después se queda siempre en el mismo sitio.
     Entre los lugares hay anillos de astros comunes: estrellas y planetas en la Vía Láctea, galaxias más afuera.
     Rocas y casillas se sortean con su propia semilla, así que al volver a un lugar está lo mismo. */
  const CELL = 760, REACH = 1400, ROCK = 200;
  const dice = (g, i, j, k) => rng(Math.imul(i, 73856093) ^ Math.imul(j, 19349663) ^ Math.imul(k, 83492791) ^ g.seed);
  function newFree(seed) {
    const g = newGame(seed), home = g.systems[0];
    Object.assign(g, { open: true, seed, home, spots: new Map(), cells: new Map(), stones: new Map(), found: 0, zone: 0, clouds: [], gaps: [] });
    explore(g); return g;
  }
  function aim(g, r) { // en qué ángulo, visto desde la Tierra, el rumbo actual cruza la distancia r; null si no la cruza, o si es muy cerca y se vería aparecer
    const s = g.s, b = s.x * g.hx + s.y * g.hy, q = b * b - s.x * s.x - s.y * s.y + r * r; if (q < 0) return null;
    const w = Math.sqrt(q), t = -b - w > 0 ? -b - w : -b + w; return t > 800 && t < 2600 ? Math.atan2(s.y + g.hy * t, s.x + g.hx * t) : null;
  }
  function settle(g, p, n) { // arma un lugar del mapa a su distancia, sobre el rumbo de la nave pero fuera de la vista
    const s = g.s, R0 = Math.hypot(s.x, s.y), u = (a, b) => a + (b - a) * g.r3(), side = Math.sign(s.x * s.vy - s.y * s.vx) || 1, gm = p.gm || (p.kind ? mass(p.rho, p.R) : 0), heavy = gm > 9e5 && p.R > 0; // los que más atraen quedan a un costado, no de frente
    const a = (R0 < 150 ? Math.PI / 2 : aim(g, p.r) ?? Math.atan2(s.y, s.x) + side * Math.sqrt(Math.max(0, 860 ** 2 - (p.r - R0) ** 2)) / p.r) + (heavy ? (g.r3() < .5 ? -1 : 1) * (gm > 2.5e6 ? u(250, 330) : u(170, 260)) : u(-150, 150)) / p.r;
    const sys = { i: n + 1, id: p.id, secret: p.secret, x: p.r * Math.cos(a), y: p.r * Math.sin(a), R: p.R, gm: p.gm || (p.kind ? mass(p.rho, p.R) : 0), bodies: [], turn: 0, laps: 0, quarters: 0 };
    if (p.cloud) sys.cloud = { x: sys.x, y: sys.y, R: p.kind ? 150 : p.R, id: .37, ...p.cloud };
    if (!p.kind) { sys.soft = p.cluster || 'cloud'; return sys; } // nebulosas y cúmulos: se atraviesan
    const add = (b, k) => sys.bodies.push({ sys, x: 0, y: 0, hue: 0, id: (n * .29 + k * .37 + .13) % 1, ...b });
    if (p.pair) { sys.pair = p.pair.name; // estrella doble: las dos giran alrededor del centro de masa
      const q = p.pair, g1 = sys.gm, g2 = mass(q.rho, q.R), a = 1.4 * (p.R + q.R), m0 = u(0, 6.28); sys.gm = g1 + g2; const w = orbit(sys.gm, a, 0, 0, m0, 1);
      add({ kind: p.kind, is: p.body || p.id, R: p.R, gm: g1, o: { ...w, a: a * g2 / sys.gm } }, 0); add({ kind: p.kind, is: q.is, tint: q.tint, R: q.R, gm: g2, o: { ...w, a: a * g1 / sys.gm, m0: m0 + Math.PI } }, 7); sys.R = a * .8; // más juntas que las del modo infinito, para que la órbita alrededor de las dos sea estable
    } else add({ kind: p.kind, is: p.id, R: p.R, gm: sys.gm, ring: p.ring, tint: p.tint, rs: p.rs, pulsar: p.pulsar, jet: p.jet, core: p.core, size: p.size, look: p.look }, 0);
    if (p.core) { sys.core = p.core; sys.R = 56; }
    (p.moons || []).forEach((m, k) => add({ kind: m.kind || 'moon', is: m.is, R: m.R, gm: m.gm ?? mass(3.3, m.R), hue: m.hue || 0, tint: m.tint, size: m.size, look: m.look, o: orbit(sys.gm, m.a * Math.abs(p.R), m.e || 0, m.e ? 1 : 0, u(0, 6.28), m.dir || 1) }, k + 1));
    if (p.comet) add({ kind: 'comet', is: p.comet.is, R: p.comet.R, gm: 0, o: orbit(sys.gm, p.comet.a, 1 - p.comet.low * p.R / p.comet.a, u(0, 6.28), u(0, 6.28), -1) }, 5);
    place(sys.bodies, s.t); return sys;
  }
  function wild(g, r, i, x, y) { // un astro común o, a veces, una nebulosa
    const u = (a, b) => a + (b - a) * r(); if (r() < .15) return { x, y, R: u(130, 175), hue: Math.floor(u(0, 3)), id: r() };
    const q = makeSystem(i, y, r); q.x = x; q.type = q.bodies[0].o ? 'binary' : q.bodies[0].kind; return q;
  }
  function isle(r, x, y) { // una galaxia común
    const u = (a, b) => a + (b - a) * r(), gm = u(6e5, 9e5), core = 36, form = r() < .65 ? 'spiral' : 'round', size = u(55, 85), look = { form, seed: 40 + Math.floor(r() * 6), tilt: u(-1.5, 1.5), flat: u(.35, .95), blue: r() < .5 };
    const q = { i: 9, type: 'galaxy', x, y, R: 56, core, gm, bodies: [], turn: 0, laps: 0, quarters: 0 }; q.bodies.push({ kind: 'galaxy', R: 5, size, core, look, gm, sys: q, x, y, hue: 0, id: r() }); return q;
  }
  function lane(g, k, n) { // casilla n del anillo k de astros comunes
    const m = MAP.LANES[k], N = Math.floor(2 * Math.PI * m / 640), i = (n % N + N) % N, key = `${k}:${i}`; if (g.cells.has(key)) return g.cells.get(key);
    const r = dice(g, k, i, 2), a = (i + (r() - .5) * .3) / N * 2 * Math.PI, d = m + (r() - .5) * 90, x = d * Math.cos(a), y = d * Math.sin(a), q = r() >= .8 ? null : m > MAP.EDGE ? (m > MAP.PLACES.find(p => p.id === 'lmc').r ? isle(r, x, y) : null) : wild(g, r, 6 + Math.round(k * 1.3), x, y);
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
    const r = dice(g, i, j, 1), u = (a, b) => a + (b - a) * r(), x = (i + u(-.36, .36)) * ROCK, y = (j + u(-.36, .36)) * ROCK, d = Math.hypot(x, y), m = MAP.BELTS.find(m => d > m.r0 && d < m.r1);
    const b = m && r() < m.fill ? { kind: 'ast', R: u(5, 11), gm: 0, sys: { x, y }, x, y, hue: 0, id: r() } : null;
    if (b && m.ice) b.is = 'chip'; else if (b && b.id < .11) { b.is = 'b612'; b.R = 12; } // uno de cada cuatro cruces del cinturón, más o menos
    g.stones.set(key, b); return b;
  }
  function explore(g) { // deja activo lo que está cerca de la nave
    const s = g.s; if (g.at && Math.hypot(s.x - g.at[0], s.y - g.at[1]) < 60) return;
    g.at = [s.x, s.y]; const R0 = Math.hypot(s.x, s.y), far = q => Math.hypot(q.x - s.x, q.y - s.y), near = [], e = elements(g), tied = e.E < 0 && e.r < 260; // en órbita el rumbo gira todo el tiempo: no cuenta
    MAP.PLACES.forEach((p, n) => {
      let q = g.spots.get(p.id);
      if (q && !q.shown) {
        const d = far(q), on = (q.x - s.x) * g.hx + (q.y - s.y) * g.hy, miss = Math.sqrt(Math.max(0, d * d - on * on)); // a qué distancia va a pasar la nave
        if (d < 620) q.shown = true; else if (d > 1500 || d > 700 && !tied && (on < 0 || miss > 400) && aim(g, p.r) !== null) { g.spots.delete(p.id); q = null; }
      }
      if (!q && Math.abs(p.r - R0) < 1100) g.spots.set(p.id, q = settle(g, p, n));
      if (q && far(q) < REACH) near.push(q);
      if (q && q.soft && !q.seen && far(q) < q.R + 90) { q.seen = true; g.found++; g.ev.push(['', 'found']); }
    });
    const i = Math.round(s.x / CELL), j = Math.round(s.y / CELL), all = [];
    if (R0 > MAP.OORT[0] - REACH && R0 < MAP.OORT[1] + REACH) for (let a = -2; a <= 2; a++) for (let b = -2; b <= 2; b++) { const q = cell(g, i + a, j + b); if (q && far(q) < REACH) all.push(q); }
    MAP.LANES.forEach((m, k) => { if (Math.abs(m - R0) > REACH) return; const n = Math.round(Math.atan2(s.y, s.x) / (2 * Math.PI) * Math.floor(2 * Math.PI * m / 640)); for (let a = -3; a <= 3; a++) { const q = lane(g, k, n + a); if (q && far(q) < REACH) all.push(q); } });
    g.systems = [g.home, ...near.filter(q => !q.soft), ...all.filter(q => q.bodies)]; g.clouds = [...near.map(q => q.cloud).filter(Boolean), ...all.filter(q => !q.bodies)]; g.soft = near.filter(q => q.soft);
    g.rocks = []; const c = Math.round(s.x / ROCK), d = Math.round(s.y / ROCK);
    if (MAP.BELTS.some(m => R0 > m.r0 - 900 && R0 < m.r1 + 900)) for (let a = -4; a <= 4; a++) for (let b = -4; b <= 4; b++) {
      const q = stone(g, c + a, d + b); if (q && !g.systems.some(k => Math.hypot(k.x - q.x, k.y - q.y) < 230)) g.rocks.push(q); // lejos de los astros, para poder orbitarlos tranquilo
    }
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
    if (use) { if (g.gas <= 0) f = l = 0; else g.gas = Math.max(0, g.gas - use * (g.m ? 1 / g.m.tank : BURN / (1 + .6 * ease(g.passed))) * dt); }
    g.jf = f; g.jl = l;
    step(s, g.bodies, (g.hx * f - g.hy * l) * JET, (g.hy * f + g.hx * l) * JET, dt); drag(s, g.clouds, dt);
    const h = hit(s, g.bodies);
    if (h) { g.dead = h.is || h.kind; g.deadKind = h.kind; return; }

    for (const b of g.bodies) if (b.kind === 'station' && Math.hypot(b.x - s.x, b.y - s.y) < b.R + 10) {
      b.sys.bodies = b.sys.bodies.filter(q => q !== b); g.bodies = g.bodies.filter(q => q !== b); g.got++; // solo hay en la misión del encuentro
    }
    // Astro dominante: el que más tira en este punto. Alrededor de él se cuentan las vueltas.
    let d = null, best = 0;
    for (const q of g.systems) { const a = q.gm / ((q.x - s.x) ** 2 + (q.y - s.y) ** 2); if (a > best) { best = a; d = q; } }
    const dx = s.x - d.x, dy = s.y - d.y, ang = Math.atan2(dy, dx);
    if (d !== g.dom) { if (g.dom) g.dom.turn = 0; g.dom = d; d.turn = 0; }
    else { let q = ang - g.ang; if (q > Math.PI) q -= 2 * Math.PI; if (q < -Math.PI) q += 2 * Math.PI; d.turn += q; }
    g.ang = ang;
    if (g.m) {
      const sense = Math.sign(dx * s.vy - dy * s.vx); if (sense !== g.sense) { d.turn = 0; g.sense = sense; }
      if (Math.abs(d.turn) >= 2 * Math.PI) { g.lapDir = Math.sign(d.turn); d.turn = 0; d.laps++; }
      if (g.m.done(g, dt)) { g.won = starsFor(g.m, g.gas); return; }
      g.lost = Math.hypot(s.x - g.m.view[0], s.y - g.m.view[1]) > g.m.lim ? g.lost + dt : 0;
      if (g.lost > LOST) { g.dead = 'lost'; g.deadKind = 'lost'; }
      return;
    }
    // Cada cuarto de vuelta a un astro nuevo ya devuelve algo de gas; la vuelta entera llena el tanque.
    const quarter = Math.floor(Math.abs(d.turn) / (Math.PI / 2));
    if (d.i && !d.laps && quarter > d.quarters && quarter < 4) { d.quarters = quarter; if (g.gas < 1) { g.gas = Math.min(1, g.gas + .05 + .05 * ease(g.passed)); g.ev.push(['quarter', 'pass']); } }
    if (Math.abs(d.turn) >= 2 * Math.PI) {
      d.turn = 0; d.laps++;
      if (d.i === 0) g.gas = 1;
      else if (d.laps === 1) { g.gas = 1; g.laps++; g.ev.push(['lap', 'lap']); }
      else { g.gas = Math.min(1, g.gas + .3); g.ev.push(['lapAgain', 'tank']); }
    }
    if (g.open) { // sin bordes ni metas: solo se anotan los astros por los que pasás cerca
      if (d.i && !d.seen && d.id !== 'ice' && Math.hypot(dx, dy) < Math.sqrt(d.gm / JET) + 110) { d.seen = true; g.found++; g.ev.push(['found', 'found', d]); }
      // Relojes: suman lo que tarda cada tramo, de ida o de vuelta.
      const c = MAP.rocket(Math.hypot(s.x, s.y)); g.years ??= { earth: c.earth, ship: c.ship }; if (g.clock) for (const k in g.years) g.years[k] += Math.abs(c[k] - g.clock[k]); g.clock = c;
      g.top = Math.max(g.top, Math.hypot(s.x, s.y)); explore(g); fog(g); return;
    }
    for (const q of g.systems) if (!q.passed && s.y > q.y + q.R + 60) { q.passed = true; g.passed++; g.ev.push(['', 'pass']); }
    g.top = Math.max(g.top, s.y);
    g.lost = Math.abs(s.x) > LANE || s.y < g.top - BACK ? g.lost + dt : 0;
    if (g.lost > LOST) { g.dead = 'lost'; g.deadKind = 'lost'; }
    fill(g); cross(g);
    fog(g);
  }
  function fog(g) { if (!g.fog && g.clouds.some(q => Math.hypot(q.x - g.s.x, q.y - g.s.y) < q.R)) { g.fog = true; g.ev.push(['nebula', 'pass']); } }
  // Futuro sin tocar nada: la misma física, con paso más grueso.
  function predict(g, secs, dt = 1 / 90) {
    const s = { ...g.s }, pts = []; let h = null;
    for (let i = 1; i <= secs / dt; i++) { step(s, g.bodies, 0, 0, dt); drag(s, g.clouds, dt); if (i % 9 === 0) pts.push(s.x, s.y); if ((h = hit(s, g.bodies))) { h = [s.x, s.y]; break; } }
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
    if (far < 215) return low > d.R + 8 ? 'wait' : null;
    // El aviso de frenar se corta LEAD segundos antes, porque el dedo tarda en soltar.
    const v = Math.hypot(s.vx, s.vy), E2 = (v - JET * LEAD * Math.max(0, -g.jf || 0)) ** 2 / 2 - d.gm / q.r;
    if (g.jf < 0 && E2 < -d.gm / (q.r + 215)) return null;
    const v2 = v * v, tp = -((s.x - d.x) * s.vx + (s.y - d.y) * s.vy) / v2; // segundos hasta el punto más bajo
    if (low < d.R + 18 && tp > .5 && q.r < 330) return (d.x - s.x) * s.vy - (d.y - s.y) * s.vx > 0 ? 'l' : 'r'; // astro a la derecha: empujar a la izquierda
    return low > d.R + 12 && low < 150 && q.r < 200 && tp < .5 && tp > -1.2 ? 'brake' : null;
  }
  return { tailLen, inTail, hard, dist, real: MAP.real, MAP, inC, kms, proper, tip, throttle, newGame, newFree, newMission, MISSIONS, starsFor, tick, predict, elements, place, step, kepler, orbit, mass, gravity, DT, JET, LANE, BACK, LOST, SHIP, LY };
})();
if (typeof module !== 'undefined') module.exports = Core;

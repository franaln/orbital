/* Física y reglas, sin nada de pantalla (se puede correr en Node).
   Unidades de juego: largo u, tiempo s. Masa: GM = K·densidad·R³, con densidades reales en g/cm³.
   La nave es una partícula de prueba atraída por todos los astros cercanos a la vez (ley 1/r²).
   Los astros principales están fijos: no caen hacia sus vecinos, así que el tirón lejano, que en la
   realidad arrastraría por igual al planeta y a la nave, deformaría toda órbita. Por eso cada astro
   tiene esfera de influencia: 1/r² exacto hasta NEAR, y de ahí se apaga suavemente hasta FAR.
   Lunas, asteroides y satélites siguen elipses de Kepler exactas alrededor de su astro. */
const Core = (() => {
  const K = 2.84, JET = 75, BURN = 1 / 6, DT = 1 / 240, SHIP = 5, NEAR = 240, FAR = 420, LANE = 540, BACK = 1000, LOST = 8, LY = 138;
  // Avance en años luz: la separación media entre astros (unas 585 u) equivale a los 4,2 años luz del Sol a Próxima Centauri.
  // Se mide el punto más lejano alcanzado, desde el borde de la órbita inicial: dar vueltas o retroceder no suma ni resta.
  const dist = g => Math.max(0, g.top - 90) / LY;
  // Velocidad en múltiplos de c, coherente con esa escala si un segundo de juego es un mes de viaje (c = 1 año luz por año).
  const inC = v => v * 12 / LY;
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
      const g = b.gm / (d * d * Math.max(r, 1)) * (1 - q * q * (3 - 2 * q));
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
  function hit(s, bodies) {
    for (const b of bodies) if (b.kind !== 'tank' && Math.hypot(b.x - s.x, b.y - s.y) < b.R + SHIP) return b;
    return null;
  }

  const NAME = { rock: 'un planeta rocoso', gas: 'un gigante gaseoso', star: 'una estrella', dwarf: 'una enana blanca', hole: 'un agujero negro', moon: 'una luna', ast: 'un asteroide', sat: 'un satélite' };

  function makeSystem(i, y, r) {
    const sys = { i, x: 0, y, gm: 0, R: 0, bodies: [], turn: 0, laps: 0, quarters: 0, passed: false };
    const pick = i === 0 ? 'home' : i < 3 ? 'rock' : i === 3 ? 'moon' : i === 4 ? 'gas'
      : ['rock', 'moon', 'gas', 'moon', 'star', 'gas', 'star', 'dwarf', 'binary', 'hole'][Math.floor(r() * Math.min(10, 2 + (i - 3) * .6))];
    const u = (a, b) => a + (b - a) * r(), dir = () => r() < .5 ? -1 : 1;
    const add = (kind, R, gm, o, more) => { const b = { kind, R, gm, o, sys, x: 0, y: 0, hue: Math.floor(r() * 4), id: r(), ...more }; sys.bodies.push(b); return b; };
    const sat = (kind, R, gm, a, e) => add(kind, R, gm, orbit(sys.gm, a, e, u(0, 6.28), u(0, 6.28), dir()));
    if (pick === 'home' || pick === 'rock' || pick === 'moon') {
      const R = pick === 'home' ? 32 : u(27 + 7 * ease(i), 40); sys.R = R; sys.gm = mass(5.5, R); add('rock', R, sys.gm, null);
      if (pick === 'moon') { const m = u(8, 12); sat('moon', m, mass(3.3, m), u(3.3, 4) * R, u(0, .15)); }
      else if (i > 3) sat('sat', 7, 0, u(2.6, 3.4) * R, u(0, .2));
    } else if (pick === 'gas') {
      const R = u(52, 68); sys.R = R; sys.gm = mass(1.3, R); add('gas', R, sys.gm, null, { ring: r() < .6 });
      const m = u(8, 11); sat('moon', m, mass(3.3, m), u(2.3, 2.6) * R, u(0, .1));
      if (i > 6) sat('moon', 7, mass(3, 7), 3.2 * R, 0);
    } else if (pick === 'star') {
      const R = u(58, 72); sys.R = R; sys.gm = mass(1.4, R); add('star', R, sys.gm, null);
      const n = 3 + Math.min(4, Math.floor(i / 5)), a = u(2.4, 2.8) * R, d = dir(), m0 = u(0, 6.28);
      for (let k = 0; k < n; k++) add('ast', u(5, 9), 0, orbit(sys.gm, a, .06, 1, m0 + k * .42, d));
    } else if (pick === 'dwarf') {
      sys.R = 10; sys.gm = 1.5e6; add('dwarf', 10, sys.gm, null); sat('ast', 8, 0, u(120, 150), u(.1, .3));
    } else if (pick === 'hole') {
      sys.R = 13; sys.gm = 2.4e6; add('hole', 13, sys.gm, null, { rs: 10 });
    } else {
      const R1 = u(30, 36), R2 = u(22, 27), g1 = mass(4, R1), g2 = mass(4, R2), a = 2.4 * (R1 + R2), m0 = u(0, 6.28);
      sys.gm = g1 + g2; sys.R = a * .7;
      const w = orbit(sys.gm, a, 0, 0, m0, 1);
      add('star', R1, g1, { ...w, a: a * g2 / sys.gm }); add('star', R2, g2, { ...w, a: a * g1 / sys.gm, m0: m0 + Math.PI });
    }
    sys.big = ['gas', 'star', 'hole', 'binary', 'dwarf'].includes(pick);
    if (i > 0 && r() < .5) add('tank', 11, 0, orbit(sys.gm, Math.max(sys.R * 1.75, 75), 0, 0, u(0, 6.28), dir()));
    return sys;
  }

  function newGame(seed) {
    const r = rng(seed), g = { r, r2: rng(seed ^ 0x5bd1e995), rocks: [], gaps: [], seen: 0, systems: [], bodies: [], n: 0, nextY: 0, side: r() < .5 ? -1 : 1,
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
        if (g.r2() < (g.n < 6 ? 0 : .2 + .6 * hard(g.n))) g.gaps.push({ y: (prev.y + prev.R + sys.y - sys.R) / 2, h: hard(g.n) }); }
      g.nextY = sys.y + (sys.big ? 560 : 470) + 110 * ease(g.n) - 100 * hard(g.n); g.n++; g.systems.push(sys); ch = true;
    }
    while (g.systems[0].y < g.s.y - 1300) { g.systems.shift(); ch = true; }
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
      if (g.seen++ < 3) g.ev.push(['Asteroide: esquivalo', 'warn']);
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
  const MISSIONS = [
    { id: 'escape', name: 'Escapar', goal: 'Salí del círculo punteado', hint: 'Acelerar en el sentido en que ya vas es lo que más energía suma.',
      tank: 1.5, stars: [0.5, 0.75], view: [0, 20, 560, 640], lim: 420, start: ring(E32, 78), sys: () => [planet(0, 0, 32)], marks: [{ sys: 0, r: 260 }], done: g => from(g, 0) > 260 },
    { id: 'circular', name: 'Circularizar', goal: 'Dejá la órbita casi redonda: e menor que 0.1', hint: 'Estás en el punto más lejano, donde vas más lento. Un empujón ahí sube el punto opuesto.',
      tank: 1.5, stars: [0.5, 0.78], view: [30, 10, 440, 520], lim: 420, start: { x: 170, y: 0, vx: 0, vy: Math.sqrt(E32 / 170 * .45) }, sys: () => [planet(0, 0, 32, 'rock', 5.5, 1)], marks: [], hold: 1,
      done: (g, dt) => { const q = elements(g); return hold(g, q.E < 0 && q.e < .1, dt); } },
    { id: 'subir', name: 'Subir de órbita', goal: 'Quedá orbitando dentro de la franja', hint: 'Son dos empujones: uno abajo para llegar a la franja y otro arriba para quedarte.',
      tank: 1.6, stars: [0.4, 0.7], view: [0, 15, 420, 520], lim: 420, start: ring(E32, 70), sys: () => [planet(0, 0, 32, 'rock', 5.5, 2)], marks: [{ sys: 0, r: 130, r2: 170 }], hold: 1, done: (g, dt) => hold(g, band(g, 130, 170), dt) },
    { id: 'cita', name: 'Encuentro', goal: 'Alcanzá el tanque que va adelante', hint: 'Si acelerás, subís y das vueltas más lentas. Para alcanzarlo, frená un poco.',
      tank: 2, stars: [0.6, 0.9], view: [0, 15, 400, 500], lim: 420, start: ring(E32, 105),
      sys: () => { const p = planet(0, 0, 32, 'rock', 5.5, 3); p.list.push({ kind: 'tank', R: 11, gm: 0, o: orbit(E32, 105, 0, 0, 1.2, 1) }); return [p]; }, marks: [], done: g => g.got > 0 },
    { id: 'luna', name: 'Sobrevolar la luna', goal: 'Pasá por el círculo de la luna sin chocarla', hint: 'Apuntá adonde la luna va a estar, no adonde está. Los puntos ya lo tienen en cuenta.',
      tank: 1.5, stars: [0.5, 0.85], view: [0, 15, 480, 600], lim: 420, start: ring(E32, 72),
      sys: () => { const p = planet(0, 0, 32); p.list.push({ kind: 'moon', R: 14, gm: mass(3.3, 14), o: orbit(E32, 195, 0, 0, 2.4, 1) }); return [p]; }, marks: [{ sys: 0, body: 1, r: 42 }],
      done: g => { const m = g.systems[0].bodies[1]; return Math.hypot(m.x - g.s.x, m.y - g.s.y) < 42; } },
    { id: 'viaje', name: 'Cambiar de planeta', goal: 'Dale una vuelta al planeta de arriba', hint: 'Escapá hacia arriba y frená cerca del otro planeta para que te capture.',
      tank: 4, stars: [0.6, 0.85], view: [0, 20, 460, 760], lim: 560, start: { x: 12, y: -200, vx: 0, vy: Math.sqrt(E32 / 72) }, sys: () => [planet(-60, -200, 32), planet(60, 210, 34, 'rock', 5.5, 1)], marks: [], lap: 2, done: g => g.systems[1].laps > 0 },
    { id: 'cinturon', name: 'Cruzar el cinturón', goal: 'Quedá en órbita del lado de adentro', hint: 'Los asteroides giran como vos. Frená para caer hacia adentro y frená de nuevo para quedarte.',
      tank: 3, stars: [0.3, 0.55], view: [0, 15, 440, 540], lim: 420, start: ring(mass(1.4, 50), 190),
      sys: () => { const p = planet(0, 0, 50, 'star', 1.4); for (let k = 0; k < 8; k++) p.list.push({ kind: 'ast', R: 6 + k % 3, gm: 0, o: orbit(p.gm, 145, 0, 0, k * Math.PI / 4 + .3, 1) }); return [p]; },
      marks: [{ sys: 0, r: 62, r2: 118 }], hold: 1, done: (g, dt) => hold(g, band(g, 62, 118), dt) },
    { id: 'reversa', name: 'Marcha atrás', goal: 'Dale una vuelta en sentido horario', hint: 'Dar la vuelta cuesta menos lejos del planeta, donde vas más despacio.',
      tank: 3.5, stars: [0.25, 0.5], view: [0, 15, 460, 580], lim: 420, start: ring(E32, 90), sys: () => [planet(0, 0, 32, 'rock', 5.5, 2)], marks: [], lap: 1, dir: -1, done: g => g.systems[0].laps > 0 && g.lapDir < 0 },
    { id: 'soles', name: 'Dos soles', goal: 'Dale una vuelta a la estrella doble', hint: 'De lejos, las dos estrellas tiran como si fueran una sola. De cerca, no.',
      tank: 3, stars: [0.4, 0.75], view: [0, 0, 500, 660], lim: 460, start: { x: -160, y: -230, vx: 15, vy: 65 },
      sys: () => { const g1 = mass(4, 26), g2 = mass(4, 21), a = 100, w = orbit(g1 + g2, a, 0, 0, 0, 1); return [{ x: 0, y: 0, R: 80, gm: g1 + g2, list: [{ kind: 'star', R: 26, gm: g1, o: { ...w, a: a * g2 / (g1 + g2) } }, { kind: 'star', R: 21, gm: g2, o: { ...w, a: a * g1 / (g1 + g2), m0: Math.PI } }] }]; },
      marks: [], lap: 1, done: g => g.systems[0].laps > 0 },
    { id: 'horizonte', name: 'Rozar el horizonte', goal: 'Entrá al círculo chico y salí del grande', hint: 'Acelerar en el punto más bajo, donde vas más rápido, es lo que más energía da (efecto Oberth).',
      tank: 2, stars: [0.6, 0.9], view: [0, 0, 580, 680], lim: 460, start: { x: -130, y: -190, vx: -34, vy: 60 },
      sys: () => [{ x: 0, y: 0, R: 13, gm: 2.4e6, list: [{ kind: 'hole', R: 13, gm: 2.4e6, rs: 10 }] }], marks: [{ sys: 0, r: 50 }, { sys: 0, r: 320 }],
      done: g => { const d = from(g, 0); if (d < 50) g.flag = true; return g.flag && d > 320; } },
  ];
  function newMission(k) {
    const m = MISSIONS[k], g = newGame(1);
    g.systems = m.sys().map(q => { const sys = { i: 1, x: q.x, y: q.y, gm: q.gm, R: q.R, turn: 0, laps: 0, passed: true }; sys.bodies = q.list.map((b, j) => ({ x: 0, y: 0, hue: 0, id: (j * .37 + .2) % 1, ...b, sys })); return sys; });
    g.bodies = g.systems.flatMap(q => q.bodies); g.s = { ...m.start, t: 0 }; place(g.bodies, 0);
    const v = Math.hypot(g.s.vx, g.s.vy);
    Object.assign(g, { m, k, hx: g.s.vx / v, hy: g.s.vy / v, dom: g.systems[0], ang: Math.atan2(g.s.y - g.systems[0].y, g.s.x - g.systems[0].x), hold: 0, got: 0, flag: false, won: 0, lapDir: 0, sense: 0 });
    return g;
  }
  const starsFor = (m, gas) => gas >= m.stars[1] ? 3 : gas >= m.stars[0] ? 2 : 1;

  // Chorro gradual: arranca en SOFT y llega a 1 tras RAMP segundos apretado; al soltar o cambiar de lado vuelve a cero.
  const SOFT = .1, RAMP = 1;
  const throttle = (now, dir, dt) => !dir ? 0 : Math.sign(now) !== dir ? dir * SOFT : dir * Math.min(1, Math.abs(now) + (1 - SOFT) * dt / RAMP);

  // Un paso de juego. inp: {l, r, f, b}. Los chorros empujan según hacia dónde va la nave.
  function tick(g, inp, dt = DT) {
    const s = g.s, sp = Math.hypot(s.vx, s.vy);
    if (sp > 6) { g.hx = s.vx / sp; g.hy = s.vy / sp; }
    let f = (inp.f ? 1 : 0) - (inp.b && sp > 6 ? 1 : 0), l = (inp.l ? 1 : 0) - (inp.r ? 1 : 0);
    f = throttle(g.jf || 0, f, dt); l = throttle(g.jl || 0, l, dt);
    const use = Math.abs(f) + Math.abs(l);
    if (use) { if (g.gas <= 0) f = l = 0; else g.gas = Math.max(0, g.gas - use * (g.m ? 1 / g.m.tank : BURN / (1 + .6 * ease(g.passed))) * dt); }
    g.jf = f; g.jl = l;
    step(s, g.bodies, (g.hx * f - g.hy * l) * JET, (g.hy * f + g.hx * l) * JET, dt);
    const h = hit(s, g.bodies);
    if (h) { g.dead = NAME[h.kind]; g.deadKind = h.kind; return; }

    for (const b of g.bodies) if (b.kind === 'tank' && Math.hypot(b.x - s.x, b.y - s.y) < b.R + 10) {
      b.sys.bodies = b.sys.bodies.filter(q => q !== b); g.bodies = g.bodies.filter(q => q !== b);
      if (g.m) { g.got++; continue; }
      g.gas = Math.min(1, g.gas + .5); g.ev.push(['Tanque extra: medio tanque más', 'tank']);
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
    if (d.i && !d.laps && quarter > d.quarters && quarter < 4) { d.quarters = quarter; if (g.gas < 1) { g.gas = Math.min(1, g.gas + .05 + .05 * ease(g.passed)); g.ev.push(['+ gas', 'pass']); } }
    if (Math.abs(d.turn) >= 2 * Math.PI) {
      d.turn = 0; d.laps++;
      if (d.i === 0) g.gas = 1;
      else if (d.laps === 1) { g.gas = 1; g.laps++; g.ev.push(['¡Órbita completa! Tanque lleno', 'lap']); }
      else { g.gas = Math.min(1, g.gas + .3); g.ev.push(['Otra vuelta: un poco de gas', 'tank']); }
    }
    for (const q of g.systems) if (!q.passed && s.y > q.y + q.R + 60) { q.passed = true; g.passed++; g.ev.push(['', 'pass']); }
    g.top = Math.max(g.top, s.y);
    g.lost = Math.abs(s.x) > LANE || s.y < g.top - BACK ? g.lost + dt : 0;
    if (g.lost > LOST) { g.dead = 'lost'; g.deadKind = 'lost'; }
    fill(g); cross(g);
  }
  // Futuro sin tocar nada: la misma física, con paso más grueso.
  function predict(g, secs, dt = 1 / 90) {
    const s = { ...g.s }, pts = []; let h = null;
    for (let i = 1; i <= secs / dt; i++) { step(s, g.bodies, 0, 0, dt); if (i % 9 === 0) pts.push(s.x, s.y); if ((h = hit(s, g.bodies))) { h = [s.x, s.y]; break; } }
    place(g.bodies, g.s.t);
    return { pts, hit: h };
  }
  // Elementos orbitales respecto del astro dominante (problema de dos cuerpos).
  function elements(g) {
    const s = g.s, d = g.dom, x = s.x - d.x, y = s.y - d.y, r = Math.hypot(x, y);
    const E = (s.vx ** 2 + s.vy ** 2) / 2 - d.gm / r, h = x * s.vy - y * s.vx;
    const e = Math.sqrt(Math.max(0, 1 + 2 * E * h * h / d.gm ** 2));
    // vesc: velocidad de escape acá. low: distancia mínima al centro. out: ya pasó por ahí y se está yendo.
    return { E, h, e, r, vesc: Math.sqrt(2 * d.gm / r), low: h * h / d.gm / (1 + e), out: E >= 0 && x * s.vx + y * s.vy > 0 };
  }
  // Ayuda para aprender a orbitar: 'l' o 'r' para desviarse si vas derecho al astro, 'brake' cerca del punto más bajo si todavía vas de paso, 'wait' si ya quedaste.
  const LEAD = .4;
  function tip(g) {
    const d = g.dom, s = g.s; if (g.m || g.laps >= 3 || !d.i || d.laps || g.dead) return null;
    const q = elements(g), far = q.E < 0 ? -d.gm / (2 * q.E) * (1 + q.e) : Infinity, low = q.h * q.h / d.gm / (1 + q.e);
    if (far < 215) return low > d.R + 8 ? 'wait' : null;
    // El aviso de frenar se corta LEAD segundos antes, porque el dedo tarda en soltar.
    const v = Math.hypot(s.vx, s.vy), E2 = (v - JET * LEAD * Math.max(0, -g.jf || 0)) ** 2 / 2 - d.gm / q.r;
    if (g.jf < 0 && E2 < -d.gm / (q.r + 215)) return null;
    const v2 = v * v, tp = -((s.x - d.x) * s.vx + (s.y - d.y) * s.vy) / v2; // segundos hasta el punto más bajo
    if (low < d.R + 18 && tp > .5 && q.r < 330) return (d.x - s.x) * s.vy - (d.y - s.y) * s.vx > 0 ? 'l' : 'r'; // astro a la derecha: empujar a la izquierda
    return low > d.R + 12 && low < 150 && q.r < 200 && tp < .5 && tp > -1.2 ? 'brake' : null;
  }
  return { hard, dist, inC, tip, throttle, newGame, newMission, MISSIONS, starsFor, tick, predict, elements, place, step, kepler, orbit, mass, gravity, DT, JET, LANE, BACK, LOST, SHIP, LY };
})();
if (typeof module !== 'undefined') module.exports = Core;

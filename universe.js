/* El mapa del modo Explorar: lugares reales, a su distancia real de la Tierra pero en escala comprimida.
   r = distancia en el juego (u), au = distancia real en unidades astronómicas (la del Sol a la Tierra es 1).
   Entre dos lugares la distancia crece en proporción: cada tramo la multiplica, en vez de sumarle siempre lo mismo.
   Los tamaños y las masas son los del juego, para que se pueda orbitar. Los nombres están en lang.js, en "place" y "zone".
   Lunas: a = distancia al planeta, en radios del planeta; dir = -1 si gira al revés (Tritón gira así de verdad); e = excentricidad.
   Más allá del sistema solar la distancia va en años luz (ly). pair = estrella doble. cloud = nebulosa. cluster = cúmulo, solo dibujo.
   Galaxias: size = tamaño dibujado, core = radio donde está repartida su masa, look = aspecto; se atraviesan, y solo se choca con el
   agujero negro del centro, de radio R. R = -5 quiere decir que no tiene (la del Triángulo no lo tiene de verdad). */
const UNIVERSE = (() => {
  const LYR = 63241; // un año luz, en unidades astronómicas
  const PLACES = [
    { id: 'venus', r: 760, au: .28, kind: 'rock', R: 31, rho: 5.5 },
    { id: 'mars', r: 1450, au: .52, kind: 'rock', R: 27, rho: 5.5, moons: [{ is: 'phobos', R: 4, a: 2.7 }] },
    { id: 'mercury', r: 2080, au: .61, kind: 'moon', R: 25, rho: 5.5 },
    { id: 'sun', r: 2850, au: 1, kind: 'star', R: 74, rho: 1.4, comet: { is: 'halley', R: 7, a: 295, low: 2.1 } },
    { id: 'ceres', r: 3700, au: 2.8, kind: 'moon', R: 22, rho: 6 },
    { id: 'jupiter', r: 4600, au: 5.2, kind: 'gas', R: 68, rho: 1.3, moons: [{ is: 'io', R: 7, a: 2.1 }, { is: 'ganymede', R: 10, a: 3 }] },
    { id: 'saturn', r: 5500, au: 9.5, kind: 'gas', R: 57, rho: 1.3, ring: true, moons: [{ is: 'titan', R: 10, a: 2.7 }] },
    { id: 'uranus', r: 6350, au: 19, kind: 'gas', R: 44, rho: 1.8, moons: [{ is: 'titania', R: 7, a: 2.8 }] },
    { id: 'neptune', r: 7150, au: 30, kind: 'gas', R: 43, rho: 2, moons: [{ is: 'triton', R: 8, a: 2.9, dir: -1 }] },
    { id: 'pluto', r: 7950, au: 39.5, kind: 'moon', R: 24, rho: 5.5, moons: [{ is: 'charon', R: 9, a: 3.4 }] },
    { id: 'sedna', r: 8700, au: 84, kind: 'moon', R: 23, rho: 5.5 },
    { id: 'eris', r: 9350, au: 96, kind: 'moon', R: 24, rho: 5.5 },
    { id: 'alphaA', r: 14000, ly: 4.37, kind: 'star', R: 28, rho: 7, pair: { name: 'alpha', is: 'alphaB', R: 23, rho: 7 }, moons: [{ is: 'proxima', kind: 'star', tint: 'red', R: 9, gm: 0, a: 11 }] },
    { id: 'sirius', r: 15150, ly: 8.6, kind: 'star', tint: 'blue', R: 60, rho: 1.6, moons: [{ is: 'siriusB', kind: 'dwarf', R: 6, gm: 2e4, a: 3.5 }] },
    { id: 'vega', r: 16300, ly: 25, kind: 'star', tint: 'blue', R: 64, rho: 1.4 },
    { id: 'trappist', r: 17450, ly: 40.7, kind: 'star', tint: 'red', R: 36, rho: 3.4, moons: [{ kind: 'rock', R: 6, gm: 0, a: 3.3, hue: 3 }, { kind: 'rock', R: 7, gm: 0, a: 4.3, hue: 1 }, { kind: 'rock', R: 6, gm: 0, a: 5.4, hue: 2 }] },
    { id: 'pleiades', r: 18600, ly: 444, cluster: 'open', R: 120 },
    { id: 'betelgeuse', r: 19750, ly: 640, kind: 'star', tint: 'red', R: 104, rho: .5 },
    { id: 'horsehead', r: 20900, ly: 1375, cloud: { art: 'horse', hue: 3 }, R: 170 },
    { id: 'eagle', r: 22050, ly: 5700, cloud: { art: 'pillars', hue: 1 }, R: 175 },
    { id: 'crab', r: 23200, ly: 6500, kind: 'dwarf', R: 9, gm: 1.1e6, pulsar: true, cloud: { art: 'crab', hue: 4, drag: .004 } },
    { id: 'carina', r: 24350, ly: 8500, cloud: { art: 'none', hue: 5 }, R: 185 },
    { id: 'omega', r: 25500, ly: 17000, cluster: 'globular', R: 120 },
    { id: 'sgr', r: 26700, ly: 26700, kind: 'hole', R: 19, gm: 4.2e6, rs: 14, moons: [{ is: 's2', kind: 'star', tint: 'blue', R: 7, gm: 0, a: 13, e: .6 }] },
    // Sorpresas: sin nombre dibujado (secret). Muy, muy lejos, apenas afuera de la Vía Láctea.
    { id: 'tatooine', r: 29450, ly: 1.2e5, secret: true, kind: 'star', body: 'tatoo', R: 28, rho: 7, pair: { is: 'tatoo', tint: 'red', R: 22, rho: 7 }, moons: [{ is: 'tatooine', kind: 'rock', R: 17, gm: 2.5e4, a: 11.6 }] },
    { id: 'deathstar', r: 30600, ly: 1.4e5, secret: true, kind: 'moon', R: 48, gm: 8e5 },
    { id: 'lmc', r: 31750, ly: 1.6e5, kind: 'galaxy', R: -5, size: 72, core: 38, gm: 6e5, look: { form: 'irregular', seed: 3 } },
    { id: 'smc', r: 32900, ly: 2e5, kind: 'galaxy', R: -5, size: 54, core: 32, gm: 4.5e5, look: { form: 'irregular', seed: 8 } },
    { id: 'andromeda', r: 34050, ly: 2.5e6, kind: 'galaxy', R: 5, size: 135, core: 50, gm: 1.5e6, look: { form: 'spiral', seed: 11, tilt: -.62, flat: .42 }, moons: [{ is: 'm32', kind: 'galaxy', R: -5, size: 14, gm: 0, a: 34, look: { form: 'round', seed: 5 } }] },
    { id: 'triangulum', r: 35200, ly: 2.73e6, kind: 'galaxy', R: -5, size: 75, core: 40, gm: 7e5, look: { form: 'spiral', seed: 8, tilt: .5, flat: .72, blue: true } },
    { id: 'bode', r: 36350, ly: 1.2e7, kind: 'galaxy', R: 5, size: 95, core: 42, gm: 1e6, look: { form: 'spiral', seed: 21, tilt: .9, flat: .55 } },
    { id: 'whirlpool', r: 37500, ly: 2.8e7, kind: 'galaxy', R: 5, size: 100, core: 42, gm: 1e6, look: { form: 'spiral', seed: 31, tilt: .2, flat: .92, blue: true }, moons: [{ is: 'ngc5195', kind: 'galaxy', R: -5, size: 24, gm: 0, a: 27, look: { form: 'round', seed: 9 } }] },
    { id: 'sombrero', r: 38650, ly: 3.1e7, kind: 'galaxy', R: 6, size: 105, core: 40, gm: 1.2e6, look: { form: 'hat', seed: 4, tilt: -.12 } },
    { id: 'm87', r: 39800, ly: 5.3e7, kind: 'hole', R: 17, gm: 2.8e6, rs: 11, jet: 1 },
    { id: 'coma', r: 40950, ly: 3.2e8, cluster: 'galaxies', R: 130 },
    { id: 'q3c273', r: 42100, ly: 2.4e9, kind: 'hole', R: 14, gm: 2.4e6, rs: 9, jet: 2 },
    { id: 'ton618', r: 43250, ly: 1.82e10, kind: 'hole', R: 23, gm: 3.4e6, rs: 14, jet: 2 },
    { id: 'jades', r: 44400, ly: 3.38e10, kind: 'galaxy', R: -5, size: 46, core: 32, gm: 5e5, look: { form: 'irregular', seed: 14, red: true } },
  ];
  for (const p of PLACES) if (p.ly) p.au = p.ly * LYR;
  // Cinturones de rocas: entre qué distancias están y qué parte de los lugares posibles ocupan.
  const BELTS = [{ r0: 3450, r1: 3950, fill: .5 }, { r0: 7700, r1: 8450, fill: .38, ice: true }, { r0: 10700, r1: 12900, fill: .3, ice: true }];
  const OORT = [10800, 12700], END = 13200, EDGE = 28300, LAST = 45700; // END: ahí termina el sistema solar; EDGE: la Vía Láctea; LAST: el universo que se puede ver
  // Al pasar por primera vez cada distancia se avisa dónde estás.
  const ZONES = [{ id: 'belt', r: 3380 }, { id: 'kuiper', r: 7640 }, { id: 'helio', r: 9760 }, { id: 'oort', r: 10640 }, { id: 'out', r: END }, { id: 'center', r: 26150 }, { id: 'edge', r: EDGE }, { id: 'web', r: 40400 }, { id: 'last', r: LAST }];
  // Anillos de astros comunes, a mitad de camino entre los lugares: estrellas y planetas en la Vía Láctea, galaxias más afuera.
  const far = PLACES.filter(p => p.ly), LANES = far.slice(1).map((p, k) => (p.r + far[k].r) / 2);
  // Escala: puntos conocidos y, en el medio, interpolación logarítmica.
  const SCALE = [[32, 4.26e-5], [136, .00257], ...PLACES.filter(p => !p.ly).map(p => [p.r, p.au]), [9760, 120], [10100, 170], [10400, 260], [10640, 2000], [END, LYR], ...far.map(p => [p.r, p.au]), [EDGE, 1e5 * LYR], [LAST, 4.65e10 * LYR]].sort((a, b) => a[0] - b[0]);
  function real(r) { // de distancia en el juego a unidades astronómicas
    r = Math.min(r, LAST); let i = 1; while (i < SCALE.length - 1 && r > SCALE[i][0]) i++;
    const [r0, a0] = SCALE[i - 1], [r1, a1] = SCALE[i];
    return a0 * (a1 / a0) ** (Math.max(-.2, r - r0) / (r1 - r0));
  }
  // Relatividad: una nave que acelera siempre a 1 g, como la gravedad de la Tierra, y sale desde el reposo. Devuelve, a esa distancia,
  // u = velocidad propia en c (la velocidad es u / √(1 + u²), siempre menor que c) y los años que pasaron en la Tierra y a bordo.
  // Para esa nave la distancia crece casi exponencialmente con el tiempo a bordo: por eso le va bien un mapa logarítmico.
  // No tiene en cuenta la expansión del universo.
  const G1 = 1.0323; // 1 g, en años luz por año al cuadrado
  function rocket(r) { const x = G1 * real(r) / LYR, u = Math.sqrt(x * (x + 2)); return { u, earth: u / G1, ship: Math.log1p(x + u) / G1 }; }
  return { rocket, LYR, PLACES, BELTS, OORT, END, EDGE, LAST, LANES, ZONES, real };
})();
if (typeof module !== 'undefined') module.exports = UNIVERSE;

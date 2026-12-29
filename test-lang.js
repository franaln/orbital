// Revisa los textos de lang.js: que los dos idiomas tengan las mismas claves y que existan todas las que usa el juego.
// Uso: node test-lang.js
const fs = require('fs'), path = require('path'), read = f => fs.readFileSync(path.join(__dirname, f), 'utf8');
const TEXT = require('./lang.js'), Core = require('./physics.js'), bad = [];
const flat = (o, p = '') => Object.entries(o).flatMap(([k, v]) => v && typeof v === 'object' ? flat(v, p + k + '.') : [[p + k, v]]);
const all = Object.fromEntries(Object.keys(TEXT).map(l => [l, new Map(flat(TEXT[l]))]));

for (const a in all) for (const b in all) for (const [k, v] of all[a]) {
  if (!all[b].has(k)) bad.push(`falta "${k}" en ${b}`);
  else if (typeof v !== typeof all[b].get(k)) bad.push(`"${k}" es texto en un idioma y función en el otro`);
}
// Un texto vacío vale solo si está vacío en todos los idiomas: es un mensaje apagado a propósito.
for (const l in all) for (const [k, v] of all[l]) if (v === '' && Object.values(all).some(o => o.get(k))) bad.push(`"${k}" está vacío en ${l} pero no en el otro idioma`);

const has = (k, where) => { for (const l in all) if (!all[l].has(k)) bad.push(`${where} usa "${k}", que no está en ${l}`); };
for (const [, k] of read('index.html').matchAll(/data-(?:t|aria)="([^"]+)"/g)) has(k, 'index.html');
for (const [, k] of read('game.js').matchAll(/\btxt\.([a-zA-Z]\w*(?:\.[a-zA-Z]\w*)*)(?![\w.]*\[)/g)) has(k, 'game.js');
for (const [, k] of read('physics.js').matchAll(/ev\.push\(\['(\w+)'/g)) has('event.' + k, 'physics.js');
for (const m of Core.MISSIONS) for (const k of ['name', 'goal', 'hint']) has(`mission.${m.id}.${k}`, 'physics.js');
for (const [, list] of read('game.js').matchAll(/const VISITS = (.*);/g)) for (const [, k] of list.matchAll(/'(\w+)'/g)) has('egg.' + k, 'game.js');
for (const z of Core.MAP.ZONES) has('zone.' + z.id, 'universe.js');
for (const p of Core.MAP.PLACES) if (p.secret) { has('egg.' + p.id, 'universe.js'); for (const id of [p.body || p.id, ...(p.moons || []).map(m => m.is)]) has('crash.' + id, 'universe.js'); } else for (const id of [p.id, p.body || p.id, ...(p.moons || []).map(m => m.is).filter(Boolean), ...(p.pair ? [p.pair.is, p.pair.name] : []), ...(p.comet ? [p.comet.is] : [])]) has('place.' + id, 'universe.js');

console.log(bad.length ? [...new Set(bad)].join('\n') : `Todo bien: ${all.es.size} textos en ${Object.keys(all).join(' y ')}.`);
process.exit(bad.length ? 1 : 0);

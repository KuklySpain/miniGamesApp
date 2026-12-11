// Convierte scripts/cartas-palabra.txt en src/data/palabra-cartas.json y comprueba que todo cuadra.
import { readFileSync, writeFileSync } from 'node:fs';

const PROHIBIDAS = { facil: 4, media: 5, dificil: 6, sonidos: 0 };
const texto = readFileSync(new URL('./cartas-palabra.txt', import.meta.url), 'utf8');
const cartas = { facil: [], media: [], dificil: [], sonidos: [] };
const errores = [];
const vistas = new Set();
const norm = (s) => s.toLowerCase().normalize('NFD').replace(/[\u0300-\u036f]/g, '');
let nivel = null;

for (const [i, bruta] of texto.split(/\r?\n/).entries()) {
  const linea = bruta.trim();
  if (!linea || linea.startsWith('#')) continue;
  const m = linea.match(/^\[(\w+)\]$/);
  if (m) {
    nivel = m[1];
    if (!(nivel in cartas)) errores.push(`línea ${i + 1}: nivel desconocido ${nivel}`);
    continue;
  }
  const [palabra, resto] = linea.split(/:(.*)/s).map((x) => x?.trim());
  const prohibidas = (resto ?? '').split(',').map((x) => x.trim()).filter(Boolean);
  if (!palabra || prohibidas.length !== PROHIBIDAS[nivel]) {
    errores.push(`línea ${i + 1}: ${palabra} tiene ${prohibidas.length} prohibidas (deben ser ${PROHIBIDAS[nivel]})`);
  }
  const clave = `${nivel}:${norm(palabra)}`; // los sonidos pueden repetir palabras de otros niveles
  if (vistas.has(clave)) errores.push(`línea ${i + 1}: ${palabra} repetida`);
  vistas.add(clave);
  if (new Set(prohibidas.map(norm)).size !== prohibidas.length) errores.push(`línea ${i + 1}: ${palabra} repite prohibidas`);
  for (const x of prohibidas) {
    if (norm(x) === norm(palabra) || norm(palabra).split(' ').includes(norm(x))) {
      errores.push(`línea ${i + 1}: ${palabra} prohíbe su propia palabra (${x})`);
    }
  }
  cartas[nivel].push(nivel === 'sonidos' ? { palabra } : { palabra, prohibidas });
}
for (const [n, lista] of Object.entries(cartas)) if (lista.length !== 100) errores.push(`${n}: ${lista.length} cartas (deben ser 100)`);
if (errores.length) {
  console.error(errores.join('\n'));
  process.exit(1);
}
writeFileSync(new URL('../src/data/palabra-cartas.json', import.meta.url), JSON.stringify({ version: 1, ...cartas }) + '\n');
console.log('Cartas:', Object.entries(cartas).map(([n, l]) => `${n} ${l.length}`).join(', '));

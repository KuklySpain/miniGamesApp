import { test } from 'node:test';
import assert from 'node:assert/strict';
import {
  PROB_INICIAL, PROB_RESORTEO, SEGURAS, TIPOS, CONFIG_POR_DEFECTO, NORMAS_POR_DEFECTO, INICIO,
  normalizarConfig, equipoParaNuevo, motivoNoEmpezar, ancho, numFilas, numPasos, numCasillas, salidas, destino,
  casillasConTipo, generarMapa, sortear, elegirLado, aplicarCasilla, elegirNorma, tragosDe, esFin, clave,
} from '../src/games/camino/logica.ts';

const semilla = (s: number) => () => ((s = (s * 1664525 + 1013904223) % 2 ** 32) / 2 ** 32);
const suma = (p: Record<string, number>, tipos: readonly string[]) => tipos.reduce((s, t) => s + p[t], 0);

test('probabilidades: suman 100 y respetan el reparto seguras/malas', () => {
  assert.equal(suma(PROB_INICIAL, TIPOS), 100);
  assert.equal(suma(PROB_RESORTEO, TIPOS), 100);
  assert.equal(suma(PROB_INICIAL, SEGURAS), 50);
  assert.equal(suma(PROB_RESORTEO, SEGURAS), 30);
});

test('sortear: la frecuencia se acerca a la probabilidad', () => {
  const rng = semilla(7);
  const cuenta: Record<string, number> = {};
  const N = 40000;
  for (let i = 0; i < N; i++) {
    const t = sortear(PROB_INICIAL, rng);
    cuenta[t] = (cuenta[t] ?? 0) + 1;
  }
  for (const t of TIPOS) assert.ok(Math.abs((cuenta[t] ?? 0) / N - PROB_INICIAL[t] / 100) < 0.01, t);
});

test('config: valores por defecto, límites y normas limpias', () => {
  assert.deepEqual(normalizarConfig(null), CONFIG_POR_DEFECTO);
  const c = normalizarConfig({ niveles: 99, tragos: { caida: 50, segura: -2, fuerte: 'x' }, normas: ['  Hola   mundo ', '', 'Hola mundo', 7, 'x'.repeat(200)] });
  assert.equal(c.niveles, 6);
  assert.equal(c.tragos.caida, 10);
  assert.equal(c.tragos.segura, 0);
  assert.equal(c.tragos.fuerte, 2);
  assert.deepEqual(c.normas, ['Hola mundo', 'x'.repeat(80)]);
  assert.equal(normalizarConfig({ niveles: 0 }).niveles, 1);
  assert.deepEqual(normalizarConfig({ normas: [] }).normas, []);
});

test('equipos: reparto equilibrado y mínimo 1 contra 1', () => {
  const eq = { a: 'naranja', b: 'naranja' } as const;
  assert.equal(equipoParaNuevo({ ...eq }, ['a', 'b', 'c'], () => 0.9), 'verde');
  assert.equal(motivoNoEmpezar({ a: 'naranja' }, ['a']), 'pocos-jugadores');
  assert.equal(motivoNoEmpezar({ a: 'naranja', b: 'naranja' }, ['a', 'b']), 'equipos-incompletos');
  assert.equal(motivoNoEmpezar({ a: 'naranja', b: 'verde' }, ['a', 'b']), null);
});

test('mapa: filas, pasos y casillas de la tabla del documento', () => {
  assert.deepEqual([1, 2, 3].map(numFilas), [3, 5, 7]);
  assert.deepEqual([1, 2, 3].map(numPasos), [2, 4, 6]);
  assert.deepEqual([1, 2, 3].map(numCasillas), [4, 9, 16]);
  assert.deepEqual(Array.from({ length: 7 }, (_, f) => ancho(3, f)), [1, 2, 3, 4, 3, 2, 1]);
  for (const n of [1, 2, 3, 6]) {
    let total = 0;
    for (let f = 0; f < numFilas(n); f++) total += ancho(n, f);
    assert.equal(total, numCasillas(n));
    assert.equal(casillasConTipo(n).length, numCasillas(n) - 2); // sin Inicio ni FIN
  }
});

test('mapa: conexiones al ensanchar y al estrechar', () => {
  assert.deepEqual(salidas(3, INICIO), [{ f: 1, c: 0 }, { f: 1, c: 1 }]);
  assert.deepEqual(salidas(3, { f: 2, c: 1 }), [{ f: 3, c: 1 }, { f: 3, c: 2 }]);
  // Fila más ancha (4 casillas) → 3 casillas: los bordes solo tienen una salida
  assert.deepEqual(salidas(3, { f: 3, c: 0 }), [{ f: 4, c: 0 }]);
  assert.deepEqual(salidas(3, { f: 3, c: 1 }), [{ f: 4, c: 0 }, { f: 4, c: 1 }]);
  assert.deepEqual(salidas(3, { f: 3, c: 3 }), [{ f: 4, c: 2 }]);
  assert.deepEqual(salidas(3, { f: 5, c: 1 }), [{ f: 6, c: 0 }]);
  assert.deepEqual(salidas(3, { f: 6, c: 0 }), []);
  assert.ok(esFin(3, { f: 6, c: 0 }));
  // Con 1 nivel: Inicio → 2 casillas → FIN
  assert.deepEqual(salidas(1, INICIO).length, 2);
  assert.deepEqual(salidas(1, { f: 1, c: 1 }), [{ f: 2, c: 0 }]);
  assert.deepEqual(destino(3, { f: 3, c: 0 }, 'der'), { f: 4, c: 0 });
  assert.deepEqual(destino(3, { f: 3, c: 1 }, 'der'), { f: 4, c: 1 });
  // Desde cualquier casilla se puede llegar a FIN
  for (const p of casillasConTipo(4)) {
    let q = p;
    while (!esFin(4, q)) q = salidas(4, q)[0];
    assert.ok(esFin(4, q), clave(p));
  }
});

test('mapa: generar da un tipo a cada casilla menos Inicio y FIN', () => {
  const m = generarMapa(3, semilla(1));
  assert.equal(Object.keys(m).length, 14);
  assert.ok(!('0-0' in m) && !('6-0' in m));
  assert.ok(Object.values(m).every((t) => TIPOS.includes(t)));
});

test('votación: mayoría, empate y sin votos', () => {
  assert.deepEqual(elegirLado({ a: 'izq', b: 'izq', c: 'der' }, () => 0.9), { lado: 'izq', azar: false });
  assert.deepEqual(elegirLado({ a: 'der' }, () => 0.1), { lado: 'der', azar: false });
  assert.deepEqual(elegirLado({ a: 'izq', b: 'der' }, () => 0.9), { lado: 'der', azar: true });
  assert.deepEqual(elegirLado({}, () => 0.1), { lado: 'izq', azar: true });
});

test('casillas: movimiento de cada tipo', () => {
  const camino = [INICIO, { f: 1, c: 0 }, { f: 2, c: 1 }];
  const pisada = { f: 3, c: 1 };
  for (const t of SEGURAS) assert.deepEqual(aplicarCasilla(camino, pisada, t), [...camino, pisada], t);
  for (const t of ['tropiezo', 'siesta', 'ronda', 'jefe'] as const) assert.deepEqual(aplicarCasilla(camino, pisada, t), camino, t);
  assert.deepEqual(aplicarCasilla(camino, pisada, 'resbalon'), camino.slice(0, 2));
  assert.deepEqual(aplicarCasilla([INICIO], { f: 1, c: 0 }, 'resbalon'), [INICIO]);
  assert.deepEqual(aplicarCasilla(camino, pisada, 'caida'), [INICIO]);
  assert.deepEqual(aplicarCasilla([], pisada, 'tropiezo'), [INICIO]);
});

test('normas: evita repetir mientras queden nuevas', () => {
  const lista = ['a', 'b', 'c'];
  assert.equal(elegirNorma(lista, ['a', 'b'], () => 0.99), 'c');
  assert.ok(lista.includes(elegirNorma(lista, lista, () => 0.5)));
  assert.ok(NORMAS_POR_DEFECTO.includes(elegirNorma([], [], () => 0.3)));
});

test('tragos: quién bebe en cada casilla', () => {
  const c = normalizarConfig({ tragos: { fuerte: 3, caida: 4, brindis: 2, jefe: 2 } });
  assert.deepEqual(tragosDe('segura', c), { propio: 0, rival: 1, elegido: 0 });
  assert.deepEqual(tragosDe('fuerte', c), { propio: 0, rival: 3, elegido: 0 });
  assert.deepEqual(tragosDe('brindis', c), { propio: 2, rival: 2, elegido: 0 });
  assert.deepEqual(tragosDe('norma', c), { propio: 0, rival: 0, elegido: 0 });
  assert.deepEqual(tragosDe('caida', c), { propio: 4, rival: 0, elegido: 0 });
  assert.deepEqual(tragosDe('ronda', c), { propio: 1, rival: 1, elegido: 0 });
  assert.deepEqual(tragosDe('jefe', c), { propio: 0, rival: 0, elegido: 2 });
});

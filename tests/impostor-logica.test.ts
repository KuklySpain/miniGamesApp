import { test } from 'node:test';
import assert from 'node:assert/strict';
import {
  maxImpostores, normalizarConfig, repartir, recontar, comprobarVictoria, elegirPalabra, CONFIG_POR_DEFECTO,
} from '../src/games/impostor/logica.ts';

// Generador pseudoaleatorio determinista para pruebas repetibles
const semilla = (s: number) => () => ((s = (s * 1664525 + 1013904223) % 2 ** 32) / 2 ** 32);
const jugadores = (n: number) => Array.from({ length: n }, (_, i) => `j${i}`);

test('máximo de impostores: nunca más de 2/3 (tabla del documento)', () => {
  const tabla: Record<number, number> = { 3: 2, 4: 2, 5: 3, 6: 4, 7: 4, 8: 5, 9: 6, 10: 6, 15: 10, 20: 13 };
  for (const [n, max] of Object.entries(tabla)) assert.equal(maxImpostores(Number(n)), max, `${n} jugadores`);
});

test('reparto fijo respeta el número y el límite', () => {
  const rng = semilla(1);
  const roles = repartir(jugadores(5), { ...CONFIG_POR_DEFECTO, numImpostores: 2 }, rng);
  assert.equal(Object.values(roles).filter((r) => r === 'impostor').length, 2);
  const excedido = repartir(jugadores(4), { ...CONFIG_POR_DEFECTO, numImpostores: 9 }, rng);
  assert.equal(Object.values(excedido).filter((r) => r === 'impostor').length, 2);
});

test('reparto aleatorio siempre entre 1 y 2/3 del grupo', () => {
  const rng = semilla(7);
  for (let n = 3; n <= 20; n++) {
    for (let k = 0; k < 50; k++) {
      const roles = repartir(jugadores(n), { ...CONFIG_POR_DEFECTO, modoImpostores: 'aleatorio' }, rng);
      const imp = Object.values(roles).filter((r) => r === 'impostor').length;
      assert.ok(imp >= 1 && imp <= maxImpostores(n), `n=${n} imp=${imp}`);
      assert.equal(Object.keys(roles).length, n);
    }
  }
});

test('no se puede empezar con menos de 3', () => {
  assert.throws(() => repartir(jugadores(2), CONFIG_POR_DEFECTO, semilla(1)), /pocos-jugadores/);
});

test('normalizarConfig descarta valores raros', () => {
  const c = normalizarConfig({ pista: 'sí', modoImpostores: 'x', numImpostores: 50, hack: true }, 6);
  assert.deepEqual(c, { ...CONFIG_POR_DEFECTO, numImpostores: 4 });
});

test('recuento: gana el más votado y no cuentan votos a sí mismo ni de eliminados', () => {
  const vivos = ['a', 'b', 'c', 'd'];
  const r = recontar({ a: 'b', b: 'c', c: 'b', d: 'b', x: 'a', e: 'e' }, vivos, semilla(1));
  assert.equal(r.eliminado, 'b');
  assert.equal(r.empate, false);
  assert.equal(r.votos.b, 3);
});

test('recuento: en empate elimina a uno de los empatados al azar', () => {
  const vivos = ['a', 'b', 'c', 'd'];
  const vistos = new Set<string>();
  const rng = semilla(3);
  for (let i = 0; i < 100; i++) {
    const r = recontar({ a: 'b', b: 'a', c: 'b', d: 'a' }, vivos, rng);
    assert.equal(r.empate, true);
    assert.ok(['a', 'b'].includes(r.eliminado));
    vistos.add(r.eliminado);
  }
  assert.equal(vistos.size, 2, 'con el azar salen los dos empatados');
});

test('victoria: impostores con mayoría o empate; jugadores sin impostores', () => {
  const roles = { a: 'impostor', b: 'jugador', c: 'jugador', d: 'impostor', e: 'jugador' } as const;
  assert.equal(comprobarVictoria(roles, ['a', 'b', 'c', 'd', 'e']), null); // 2 contra 3
  assert.equal(comprobarVictoria(roles, ['a', 'b', 'd', 'e']), 'impostores'); // 2 contra 2: empate
  assert.equal(comprobarVictoria(roles, ['a', 'd', 'b']), 'impostores'); // mayoría
  assert.equal(comprobarVictoria(roles, ['b', 'c', 'e']), 'jugadores');
  assert.equal(comprobarVictoria(roles, ['a', 'b', 'c']), null); // 1 contra 2
});

test('palabras: no se repiten hasta agotar el paquete', () => {
  const rng = semilla(5);
  let usadas: number[] = [];
  const salidas = new Set<number>();
  for (let i = 0; i < 10; i++) {
    const r = elegirPalabra(10, usadas, rng);
    assert.ok(!salidas.has(r.indice));
    salidas.add(r.indice);
    usadas = r.usadas;
  }
  const otra = elegirPalabra(10, usadas, rng); // agotado: vuelve a empezar
  assert.deepEqual(otra.usadas, [otra.indice]);
});

import { test } from 'node:test';
import assert from 'node:assert/strict';
import {
  normalizarConfig, equipoParaNuevo, motivoNoEmpezar, turnoInfo, disponibles, elegirDescriptor,
  aplicarCarta, ganador, siguienteCarta, tiposEnJuego, puntosCarta, usaDificultad, alternarMezcla, CONFIG_POR_DEFECTO, type Equipo,
} from '../src/games/palabra/logica.ts';

const semilla = (s: number) => () => ((s = (s * 1664525 + 1013904223) % 2 ** 32) / 2 ** 32);

test('config: valores por defecto y límites', () => {
  assert.deepEqual(normalizarConfig(null), CONFIG_POR_DEFECTO);
  assert.deepEqual(normalizarConfig({ rondas: 99, tiempo: 45, dificultad: 'x', pasos: -3, otro: 1 }), {
    rondas: 10, tiempo: 60, dificultad: 'media', pasos: 0, combinado: false, mezcla: ['facil', 'media', 'dificil', 'mimica'], azar: true, mimica: false,
  });
  assert.deepEqual(normalizarConfig({ rondas: 1, tiempo: 90, dificultad: 'dificil', pasos: 5, combinado: true, mezcla: ['mimica', 'x', 'facil', 'mimica'], azar: false, mimica: 'sí' }), {
    rondas: 1, tiempo: 90, dificultad: 'dificil', pasos: 5, combinado: true, mezcla: ['facil', 'mimica'], azar: false, mimica: false,
  });
});

test('equipos: la asignación automática nunca deja más de 1 de diferencia', () => {
  const rng = semilla(7);
  const equipos: Record<string, Equipo> = {};
  const presentes: string[] = [];
  for (let i = 0; i < 20; i++) {
    const uid = `j${i}`;
    presentes.push(uid);
    equipos[uid] = equipoParaNuevo(equipos, presentes, rng);
    const r = presentes.filter((u) => equipos[u] === 'rojo').length;
    assert.ok(Math.abs(r - (presentes.length - r)) <= 1);
  }
});

test('empezar: mínimo 4 y 2 por equipo', () => {
  const eq = { a: 'rojo', b: 'rojo', c: 'rojo', d: 'azul' } as Record<string, Equipo>;
  assert.equal(motivoNoEmpezar(eq, ['a', 'b', 'c']), 'pocos-jugadores');
  assert.equal(motivoNoEmpezar(eq, ['a', 'b', 'c', 'd']), 'equipos-incompletos');
  assert.equal(motivoNoEmpezar({ ...eq, c: 'azul' }, ['a', 'b', 'c', 'd']), null);
});

test('turnos: rojo y luego azul en cada ronda', () => {
  assert.deepEqual([0, 1, 2, 3].map(turnoInfo), [
    { ronda: 1, equipo: 'rojo' }, { ronda: 1, equipo: 'azul' }, { ronda: 2, equipo: 'rojo' }, { ronda: 2, equipo: 'azul' },
  ]);
});

test('descriptor: quien ya jugó no repite hasta que juegan todos', () => {
  assert.deepEqual(disponibles(['a', 'b', 'c'], { a: true }, undefined), { lista: ['b', 'c'], nuevoCiclo: false });
  assert.deepEqual(disponibles(['a', 'b'], { a: true, b: true }, undefined), { lista: ['a', 'b'], nuevoCiclo: true });
  assert.deepEqual(disponibles(['a', 'b', 'c'], undefined, { b: true }), { lista: ['a', 'c'], nuevoCiclo: false });
  assert.deepEqual(disponibles(['a'], undefined, { a: true }), { lista: ['a'], nuevoCiclo: false });
});

test('elección: gana el más votado; empate o sin votos, al azar entre ellos', () => {
  const rng = semilla(3);
  assert.equal(elegirDescriptor({ x: 'b', y: 'b', z: 'c' }, ['a', 'b', 'c'], rng), 'b');
  for (let i = 0; i < 30; i++) {
    assert.ok(['b', 'c'].includes(elegirDescriptor({ x: 'b', y: 'c' }, ['a', 'b', 'c'], rng)));
    assert.ok(['a', 'c'].includes(elegirDescriptor({ x: 'zz' }, ['a', 'c'], rng)));
  }
});

test('puntuación: pasos gratis y luego −1, puede ser negativa', () => {
  let e = { puntos: 0, pasos: 1 };
  const r1 = aplicarCarta(e, 'pasar');
  assert.deepEqual(r1, { puntos: 0, pasos: 0, jugada: 'pase', valor: 0 });
  const r2 = aplicarCarta(r1, 'pasar');
  assert.deepEqual(r2, { puntos: -1, pasos: 0, jugada: 'penal', valor: -1 });
  assert.equal(aplicarCarta(r2, 'acierto', 3).puntos, 2);
  e = aplicarCarta(r2, 'acierto');
  assert.equal(e.puntos, 0);
});

test('ganador y empate', () => {
  assert.equal(ganador({ rojo: { r1: 4, r2: 3 }, azul: { r1: 2, r2: -1 } }), 'rojo');
  assert.equal(ganador({ rojo: { r1: 1 }, azul: { r1: 1 } }), 'empate');
  assert.equal(ganador({ azul: { r1: -1 } }), 'rojo');
});

test('mazo: no repite y al agotarse vuelve a barajar', () => {
  const rng = semilla(5);
  let mazo: number[] = [0, 1, 2];
  const vistas: number[] = [];
  for (let i = 0; i < 3; i++) {
    const s = siguienteCarta(mazo, [0, 1, 2], null, rng);
    vistas.push(s.carta);
    mazo = s.mazo;
  }
  assert.deepEqual([...vistas].sort(), [0, 1, 2]);
  const s = siguienteCarta<number>([], [0, 1, 2], 2, rng);
  assert.notEqual(s.carta, 2);
  assert.equal(s.mazo.length, 1);
});

test('modos: combinado, mímica y dificultad', () => {
  const base = { ...CONFIG_POR_DEFECTO, dificultad: 'dificil' as const };
  assert.deepEqual(tiposEnJuego(base), ['dificil']);
  assert.ok(usaDificultad(base));
  const comb = { ...base, combinado: true };
  assert.deepEqual(tiposEnJuego(comb), ['facil', 'media', 'dificil', 'mimica']);
  assert.equal(puntosCarta(comb, 'mimica'), 1);
  assert.ok(!usaDificultad(comb));
  assert.deepEqual(['facil', 'media', 'dificil'].map((t) => puntosCarta(comb, t as never)), [1, 2, 3]);
  const mim = { ...base, mimica: true };
  assert.deepEqual(tiposEnJuego(mim), ['mimica']);
  assert.equal(puntosCarta(mim, 'mimica'), 1);
  // El selector manda sobre «Solo mímica»
  assert.deepEqual(tiposEnJuego({ ...mim, combinado: true, mezcla: ['facil', 'dificil'] }), ['facil', 'dificil']);
  assert.equal(puntosCarta(base, 'dificil'), 1);
});

test('mezcla de combinado: quitar, añadir y mínimo de dos tipos', () => {
  assert.deepEqual(alternarMezcla(['facil', 'media', 'dificil', 'mimica'], 'mimica'), ['facil', 'media', 'dificil']);
  assert.deepEqual(alternarMezcla(['media', 'mimica'], 'facil'), ['facil', 'media', 'mimica']);
  assert.deepEqual(alternarMezcla(['media', 'mimica'], 'media'), ['media', 'mimica']);
  assert.deepEqual(normalizarConfig({ combinado: true, mezcla: ['media'] }).mezcla, CONFIG_POR_DEFECTO.mezcla);
});

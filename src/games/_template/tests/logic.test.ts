// Pruebas de las reglas de «Toca el objetivo» contra los criterios de SPEC.md (§5).
import { test } from 'node:test';
import assert from 'node:assert/strict';
import { REGLAS } from '../config.ts';
import { avanzar, crearEstado, pausar, reanudar, reiniciar, tocar, type Estado } from '../logic.ts';

/** Azar con semilla: misma semilla, misma partida. */
const semilla = (s: number) => () => ((s = (s * 1664525 + 1013904223) % 2 ** 32) / 2 ** 32);
/** Avanza en pasos como lo haría la vista (≈ 60 fps). */
const correr = (e: Estado, ms: number, azar: () => number, paso = 16) => {
  for (let t = 0; t < ms; t += paso) e = avanzar(e, Math.min(paso, ms - t), azar);
  return e;
};

test('1. partida nueva: jugando, 0 puntos y 30 000 ms', () => {
  const e = crearEstado(semilla(1));
  assert.equal(e.fase, 'jugando');
  assert.equal(e.puntos, 0);
  assert.equal(e.restanteMs, REGLAS.duracionMs);
});

test('2. a los 30 000 ms pasa a fin con el tiempo en 0', () => {
  const azar = semilla(2);
  let e = correr(crearEstado(azar), REGLAS.duracionMs - 1, azar);
  assert.equal(e.fase, 'jugando');
  e = avanzar(e, 5_000, azar);
  assert.equal(e.fase, 'fin');
  assert.equal(e.restanteMs, 0);
});

test('3. tocar el centro suma 1 y cambia el objetivo de sitio', () => {
  const azar = semilla(3);
  const e = crearEstado(azar);
  const r = tocar(e, e.objetivo.x, e.objetivo.y, azar);
  assert.ok(r.acierto);
  assert.equal(r.estado.puntos, 1);
  assert.equal(r.estado.objetivo.n, e.objetivo.n + 1);
  assert.notDeepEqual([r.estado.objetivo.x, r.estado.objetivo.y], [e.objetivo.x, e.objetivo.y]);
});

test('4. el borde del círculo cuenta; un poco más allá no', () => {
  const azar = semilla(4);
  const e = crearEstado(azar);
  assert.ok(tocar(e, e.objetivo.x + REGLAS.radio, e.objetivo.y, azar).acierto);
  assert.ok(!tocar(e, e.objetivo.x + REGLAS.radio + 0.01, e.objetivo.y, azar).acierto);
});

test('5. tocar fuera no cambia nada', () => {
  const azar = semilla(5);
  const e = crearEstado(azar);
  const lejos = e.objetivo.x > 50 ? 0 : 100;
  const r = tocar(e, lejos, lejos, azar);
  assert.ok(!r.acierto);
  assert.equal(r.estado, e);
});

test('6. sin acertar, el objetivo cambia de sitio a los 1 500 ms y no resta', () => {
  const azar = semilla(6);
  const e = crearEstado(azar);
  const antes = correr(e, REGLAS.vidaObjetivoMs - 16, azar);
  assert.equal(antes.objetivo.n, 1);
  const despues = avanzar(antes, 32, azar);
  assert.equal(despues.objetivo.n, 2);
  assert.equal(despues.puntos, 0);
});

test('7. en pausa el tiempo y los toques no cuentan; al reanudar sigue igual', () => {
  const azar = semilla(7);
  const e = correr(crearEstado(azar), 5_000, azar);
  const p = pausar(e);
  assert.equal(p.fase, 'pausa');
  const p2 = avanzar(p, 60_000, azar);
  assert.equal(p2, p);
  assert.ok(!tocar(p2, p.objetivo.x, p.objetivo.y, azar).acierto);
  const r = reanudar(p2);
  assert.deepEqual({ ...r, fase: 'pausa' }, p);
  assert.equal(r.fase, 'jugando');
  assert.equal(pausar(p), p, 'pausar dos veces no cambia nada');
});

test('8. en fin, tocar no suma', () => {
  const azar = semilla(8);
  const e = avanzar(crearEstado(azar), REGLAS.duracionMs, azar);
  assert.equal(e.fase, 'fin');
  const r = tocar(e, e.objetivo.x, e.objetivo.y, azar);
  assert.ok(!r.acierto);
  assert.equal(r.estado.puntos, 0);
  assert.equal(reanudar(e), e, 'no se reanuda un fin');
});

test('9. reiniciar desde cualquier estado deja una partida nueva', () => {
  const azar = semilla(9);
  const jugando = crearEstado(azar);
  for (const e of [jugando, pausar(jugando), avanzar(jugando, REGLAS.duracionMs, azar)]) {
    const n = reiniciar(azar);
    assert.equal(n.fase, 'jugando');
    assert.equal(n.puntos, 0);
    assert.equal(n.restanteMs, REGLAS.duracionMs);
    assert.notEqual(n, e);
  }
});

test('10. misma semilla, misma partida', () => {
  const jugar = () => {
    const azar = semilla(42);
    let e = crearEstado(azar);
    for (let i = 0; i < 50; i++) {
      e = tocar(e, e.objetivo.x, e.objetivo.y, azar).estado;
      e = avanzar(e, 400, azar);
    }
    return e;
  };
  assert.deepEqual(jugar(), jugar());
});

test('11. muchos toques a la vez: como mucho 1 punto por objetivo', () => {
  // Azar que manda el siguiente objetivo a la otra punta del tablero
  let i = 0;
  const azar = () => [0.1, 0.1, 0.9, 0.9][i++ % 4];
  let e = crearEstado(azar);
  const { x, y } = e.objetivo;
  for (let k = 0; k < 10; k++) e = tocar(e, x, y, azar).estado;
  assert.equal(e.puntos, 1);
});

test('posiciones: el círculo siempre queda dentro del tablero', () => {
  for (const v of [0, 0.999999]) {
    const e = crearEstado(() => v);
    assert.ok(e.objetivo.x >= REGLAS.radio && e.objetivo.x <= REGLAS.tablero - REGLAS.radio);
    assert.ok(e.objetivo.y >= REGLAS.radio && e.objetivo.y <= REGLAS.tablero - REGLAS.radio);
  }
});

test('tiempo raro: negativo o no finito no cambia nada', () => {
  const azar = semilla(10);
  const e = crearEstado(azar);
  for (const dt of [-5, 0, Number.NaN, Number.POSITIVE_INFINITY]) assert.equal(avanzar(e, dt, azar), e);
});

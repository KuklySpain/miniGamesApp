// Botón «Animaciones»: cambiarReducir (SPEC §4.1, ajuste del juego que manda sobre el sistema).
import { test } from 'node:test';
import assert from 'node:assert/strict';
import { TIRADA } from '../config.ts';
import {
  anadirJugador,
  avanzar,
  cambiarReducir,
  crearPartida,
  empezar,
  preguntaRealizada,
  reiniciar,
  tirar,
  type Partida,
} from '../logic.ts';

const azar = () => 0.3;

function conCuatro(reducirMovimiento = false): Partida {
  let e = crearPartida({ totalPreguntas: 10, reducirMovimiento });
  for (const n of ['Ana', 'Luis', 'Marta', 'Pablo']) e = anadirJugador(e, n).estado;
  return e;
}

test('animaciones: se puede activar y desactivar en configuración, pregunta, moneda y resultado', () => {
  let e = conCuatro(true);
  e = cambiarReducir(e, false);
  assert.equal(e.reducirMovimiento, false);
  e = empezar(e, azar);
  e = avanzar(e, 10_000);
  assert.equal(e.fase, 'preguntar');
  assert.equal(cambiarReducir(e, true).reducirMovimiento, true);
  e = preguntaRealizada(e);
  assert.equal(e.fase, 'moneda');
  e = cambiarReducir(e, true);
  assert.equal(e.reducirMovimiento, true);
  e = tirar(e, azar);
  assert.equal(e.fase, 'tirando');
  e = avanzar(e, TIRADA.duracionReducidaMs);
  assert.equal(e.fase, 'resultado');
  assert.equal(cambiarReducir(e, false).reducirMovimiento, false);
});

test('animaciones: con «reducir» desactivado la tirada vuelve a durar lo de siempre', () => {
  let e = cambiarReducir(conCuatro(true), false);
  e = avanzar(empezar(e, azar), 10_000);
  e = tirar(preguntaRealizada(e), azar);
  assert.equal(e.fase, 'tirando');
  assert.equal(avanzar(e, TIRADA.duracionReducidaMs).fase, 'tirando');
  assert.equal(avanzar(e, TIRADA.duracionMs).fase, 'resultado');
});

test('animaciones: no cambia durante el sorteo ni la tirada, ni si ya tiene ese valor', () => {
  const sorteo = empezar(conCuatro(), azar);
  assert.equal(sorteo.fase, 'sorteo');
  assert.equal(cambiarReducir(sorteo, true), sorteo);
  const tirando = tirar(preguntaRealizada(avanzar(sorteo, 10_000)), azar);
  assert.equal(tirando.fase, 'tirando');
  assert.equal(cambiarReducir(tirando, true), tirando);
  const config = conCuatro(false);
  assert.equal(cambiarReducir(config, false), config);
});

test('animaciones: reiniciar conserva la elección y no se modifica el estado recibido', () => {
  const e = Object.freeze(cambiarReducir(conCuatro(true), false));
  assert.equal(reiniciar(e).reducirMovimiento, false);
  const congelado = Object.freeze(conCuatro(false));
  assert.doesNotThrow(() => cambiarReducir(congelado, true));
  assert.equal(congelado.reducirMovimiento, false);
});

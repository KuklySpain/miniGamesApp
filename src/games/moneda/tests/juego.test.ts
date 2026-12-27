// Recorrido rápido del juego completo de «La Moneda» (SPEC §10, etapa 2). Los criterios uno a uno están
// en etapa2.test.ts y los casos límite en limites2.test.ts.
import { test } from 'node:test';
import assert from 'node:assert/strict';
import { SORTEO, TIRADA } from '../config.ts';
import * as L from '../logic.ts';
import { conNombres, fijo, semilla } from './ayudas.ts';

test('recorrido: configuración, sorteo, dos turnos, terminar y jugar otra vez', () => {
  let e = conNombres(['Ana', 'Luis', 'Marta', 'Pablo']);
  e = L.empezar(e, fijo(0.5));
  assert.equal(e.fase, 'sorteo');
  e = L.avanzar(e, SORTEO.duracionMs);
  assert.deepEqual(L.pantallaPregunta(e), { nombre: 'Marta', aviso: false });
  e = L.pedirIdea(e, semilla(1));
  assert.notEqual(e.idea, null);
  e = L.preguntaRealizada(e);
  assert.equal(e.fase, 'moneda');
  e = L.avanzar(L.tirar(e, fijo(0.2)), TIRADA.duracionMs);
  assert.equal(e.fase, 'resultado');
  e = L.siguienteTurno(e);
  assert.deepEqual(L.pantallaPregunta(e), { nombre: null, aviso: true });
  e = L.avanzar(L.tirar(L.preguntaRealizada(e), fijo(0.9)), TIRADA.duracionMs);
  e = L.confirmarTerminar(L.pedirTerminar(e));
  assert.equal(e.fase, 'fin');
  assert.equal(L.resumen(e).texto, '2 turnos · 1 cara · 1 cruz');
  const r = L.reiniciar(e);
  assert.equal(r.fase, 'configuracion');
  assert.deepEqual(r.jugadores, e.jugadores);
});

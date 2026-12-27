// Pruebas mínimas de la tirada de «La Moneda» (SPEC §10, etapa 1). Las completas las escribe game-tester.
import { test } from 'node:test';
import assert from 'node:assert/strict';
import { TIRADA } from '../config.ts';
import {
  avanzarBanco,
  crearBanco,
  otraVezBanco,
  ladoVisible,
  pausarBanco,
  planearTirada,
  reanudarBanco,
  tirarBanco,
  trayectoria,
  type Banco,
} from '../logic.ts';

/** Azar con semilla: misma semilla, mismas tiradas. */
const semilla = (s: number) => () => ((s = (s * 1664525 + 1013904223) % 2 ** 32) / 2 ** 32);
/** Azar que devuelve los valores dados en orden (y luego repite el último). */
const secuencia = (...v: number[]) => {
  let i = 0;
  return () => v[Math.min(i++, v.length - 1)];
};
const fijo = (x: number) => () => x;

test('1. azar fijo 0: cara, 5 vueltas, altura 90, giro 1 800', () => {
  assert.deepEqual(planearTirada(fijo(0)), { resultado: 'cara', vueltas: 5, altura: 90, giroFinal: 1800 });
});

test('2. 0,7 · 0,5 · 0,5: cruz, 6 vueltas, altura 110, giro 2 340', () => {
  assert.deepEqual(planearTirada(secuencia(0.7, 0.5, 0.5)), { resultado: 'cruz', vueltas: 6, altura: 110, giroFinal: 2340 });
});

test('3. 0,49 · 0,99 · 0,99: cara, 7 vueltas, altura en [129, 130), giro 2 520', () => {
  const p = planearTirada(secuencia(0.49, 0.99, 0.99));
  assert.equal(p.resultado, 'cara');
  assert.equal(p.vueltas, 7);
  assert.ok(p.altura >= 129 && p.altura < 130);
  assert.equal(p.giroFinal, 2520);
});

test('4. 0,5 exacto en el primer valor: cruz', () => {
  assert.equal(planearTirada(fijo(0.5)).resultado, 'cruz');
});

test('5. 10 000 tiradas: giro coherente con la cara, vueltas y altura en rango', () => {
  const azar = semilla(1);
  for (let i = 0; i < 10_000; i++) {
    const p = planearTirada(azar);
    assert.equal(p.giroFinal % 360, p.resultado === 'cara' ? 0 : 180);
    assert.equal(ladoVisible(p.giroFinal), p.resultado);
    assert.ok([5, 6, 7].includes(p.vueltas));
    assert.ok(p.altura >= 90 && p.altura < 130);
  }
});

test('6. 10 000 tiradas: caras entre 48 % y 52 %, misma distribución para las dos caras', () => {
  const azar = semilla(2);
  const s = { cara: { n: 0, v: 0, h: 0 }, cruz: { n: 0, v: 0, h: 0 } };
  for (let i = 0; i < 10_000; i++) {
    const p = planearTirada(azar);
    s[p.resultado].n++;
    s[p.resultado].v += p.vueltas;
    s[p.resultado].h += p.altura;
  }
  assert.ok(s.cara.n >= 4_800 && s.cara.n <= 5_200, `caras: ${s.cara.n}`);
  assert.ok(Math.abs(s.cara.v / s.cara.n - s.cruz.v / s.cruz.n) < 0.1);
  assert.ok(Math.abs(s.cara.h / s.cara.n - s.cruz.h / s.cruz.n) < 1);
});

test('7. forzado: no consume el primer valor del azar', () => {
  const cara = planearTirada(fijo(0.9), 'cara');
  assert.equal(cara.resultado, 'cara');
  assert.equal(cara.giroFinal, cara.vueltas * 360);
  const cruz = planearTirada(fijo(0), 'cruz');
  assert.equal(cruz.resultado, 'cruz');
  assert.equal(cruz.giroFinal, cruz.vueltas * 360 + 180);
  const p = planearTirada(secuencia(0, 0.99), 'cruz');
  assert.equal(p.vueltas, 5);
  assert.ok(Math.abs(p.altura - 129.6) <= 0.01);
});

test('8. azar raro (NaN, Infinity, −1, 1): sin errores y valores en rango', () => {
  for (const x of [Number.NaN, Number.POSITIVE_INFINITY, -1, 1]) {
    const p = planearTirada(fijo(x));
    assert.ok([5, 6, 7].includes(p.vueltas));
    assert.ok(p.altura >= 90 && p.altura < 130);
    assert.equal(p.giroFinal, p.vueltas * 360 + (p.resultado === 'cruz' ? 180 : 0));
  }
});

test('9. el vuelo dura 2 200 ms (300 con reducir movimiento)', () => {
  const b = tirarBanco(crearBanco(), fijo(0));
  const casi = avanzarBanco(b, 2_199);
  assert.equal(casi.fase, 'vuelo');
  const fin = avanzarBanco(casi, 1);
  assert.equal(fin.fase, 'resultado');
  assert.equal(fin.restanteMs, 0);
  assert.equal(avanzarBanco(b, 10_000).restanteMs, 0);
  const r = tirarBanco(crearBanco({ reducirMovimiento: true }), fijo(0));
  assert.equal(avanzarBanco(r, 299).fase, 'vuelo');
  assert.equal(avanzarBanco(r, 300).fase, 'resultado');
});

test('10. tirar otra vez en vuelo o en resultado no cambia la tirada', () => {
  const b = tirarBanco(crearBanco(), fijo(0));
  assert.equal(tirarBanco(b, fijo(0.9)), b);
  const r = avanzarBanco(b, 2_200);
  assert.equal(tirarBanco(r, fijo(0.9)), r);
});

test('11. pausa en vuelo: el tiempo no corre; al reanudar, resultado decidido sin consumir azar', () => {
  const b = avanzarBanco(tirarBanco(crearBanco(), secuencia(0.7, 0.5, 0.5)), 500);
  const p = pausarBanco(b);
  assert.equal(avanzarBanco(p, 5_000), p);
  const r = reanudarBanco(p); // reanudarBanco no recibe azar: no puede consumirlo
  assert.equal(r.fase, 'resultado');
  assert.deepEqual(r.tirada, b.tirada);
  assert.equal(r.cruces, 1);
  assert.equal(pausarBanco(p), p);
});

test('12. avanzar con 0, −100, NaN o Infinity no cambia nada', () => {
  const b = tirarBanco(crearBanco(), fijo(0));
  for (const ms of [0, -100, Number.NaN, Number.POSITIVE_INFINITY]) assert.equal(avanzarBanco(b, ms), b);
});

test('13. misma semilla y mismas acciones: mismas tiradas', () => {
  const jugar = () => {
    const azar = semilla(42);
    let b: Banco = crearBanco();
    const tiradas: unknown[] = [];
    for (let i = 0; i < 20; i++) {
      b = avanzarBanco(tirarBanco(b, azar), 2_200);
      tiradas.push(b.tirada);
      b = otraVezBanco(b);
    }
    return tiradas;
  };
  assert.deepEqual(jugar(), jugar());
});

test('trayectoria: termina en el giro final y la cara no cambia en el balanceo', () => {
  const p = planearTirada(secuencia(0.7, 0.5, 0.5));
  const t = trayectoria(p);
  assert.equal(t.duracionMs, TIRADA.duracionMs);
  assert.equal(t.giro.at(-1)?.giro, p.giroFinal);
  assert.equal(t.alto.at(-1)?.altura, 0);
  for (const f of t.giro.filter((g) => g.ms >= TIRADA.vueloMs)) assert.equal(ladoVisible(f.giro), p.resultado);
  assert.equal(Math.max(...t.alto.map((f) => f.altura)), p.altura);
});

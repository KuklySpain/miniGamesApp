// Casos límite de la etapa 1 de «La Moneda» (SPEC §2.3, §2.6, §3 y §10 criterios 1–13).
import { test } from 'node:test';
import assert from 'node:assert/strict';
import { TIRADA } from '../config.ts';
import {
  avanzarBanco,
  cambiarReducirBanco,
  crearBanco,
  duracionTirada,
  ladoVisible,
  momentoCaida,
  momentosRebote,
  otraVezBanco,
  pausarBanco,
  planearTirada,
  reanudarBanco,
  reiniciarBanco,
  tirarBanco,
  trayectoria,
  transcurridoMs,
  valorAzar,
  type Banco,
  type Lado,
} from '../logic.ts';

const semilla = (s: number) => () => ((s = (s * 1664525 + 1013904223) % 2 ** 32) / 2 ** 32);
const fijo = (x: number) => () => x;
/** Azar con semilla que cuenta cuántos valores se han pedido. */
const contado = (s: number) => {
  const a = semilla(s);
  const c = { n: 0, azar: () => (c.n++, a()) };
  return c;
};
const congelar = <T>(x: T): T => {
  if (x && typeof x === 'object') {
    for (const v of Object.values(x)) congelar(v);
    Object.freeze(x);
  }
  return x;
};
const copia = (b: Banco): Banco => structuredClone(b);
/** Avanza en pasos de vista (≈ 60 fps, limitado a 100 ms). */
const correr = (b: Banco, ms: number, paso = 16) => {
  for (let t = 0; t < ms; t += paso) b = avanzarBanco(b, Math.min(paso, ms - t));
  return b;
};

const enVuelo = (opciones: { reducirMovimiento?: boolean } = {}, azar = semilla(7)) =>
  avanzarBanco(tirarBanco(crearBanco(opciones), azar), 500);
const enResultado = () => avanzarBanco(tirarBanco(crearBanco(), semilla(7)), TIRADA.duracionMs);

// --- Azar defensivo (§5) -----------------------------------------------------------------------

test('valorAzar: no finito → 0 y limitado a [0, azarMax]', () => {
  assert.equal(valorAzar(fijo(Number.NaN)), 0);
  assert.equal(valorAzar(fijo(Number.POSITIVE_INFINITY)), 0);
  assert.equal(valorAzar(fijo(Number.NEGATIVE_INFINITY)), 0);
  assert.equal(valorAzar(fijo(-1)), 0);
  assert.equal(valorAzar(fijo(1)), TIRADA.azarMax);
  assert.equal(valorAzar(fijo(5)), TIRADA.azarMax);
  assert.equal(valorAzar(fijo(0.3)), 0.3);
});

test('8. azar −Infinity y 1: vueltas y altura en el borde alto/bajo sin salirse', () => {
  const alto = planearTirada(fijo(1));
  assert.equal(alto.resultado, 'cruz');
  assert.equal(alto.vueltas, TIRADA.vueltasMin + TIRADA.vueltasOpciones - 1);
  assert.ok(alto.altura < TIRADA.alturaMin + TIRADA.alturaRango);
  const bajo = planearTirada(fijo(Number.NEGATIVE_INFINITY));
  assert.deepEqual(bajo, planearTirada(fijo(0)));
});

test('planearTirada consume exactamente 3 valores del azar (2 si es forzado)', () => {
  const a = contado(3);
  planearTirada(a.azar);
  assert.equal(a.n, 3);
  const b = contado(3);
  planearTirada(b.azar, 'cara');
  assert.equal(b.n, 2);
});

test('forzado con un valor que no es un lado usa el azar como «Al azar»', () => {
  assert.deepEqual(planearTirada(fijo(0.7), 'otro' as unknown as Lado), planearTirada(fijo(0.7)));
});

// --- Distribución independiente del resultado (§2.6) -----------------------------------------

test('vueltas y altura no dependen del resultado: forzar cara o cruz con la misma semilla da lo mismo', () => {
  const a = semilla(11);
  const b = semilla(11);
  for (let i = 0; i < 1_000; i++) {
    const c = planearTirada(a, 'cara');
    const x = planearTirada(b, 'cruz');
    assert.equal(c.vueltas, x.vueltas);
    assert.equal(c.altura, x.altura);
    assert.equal(x.giroFinal - c.giroFinal, TIRADA.giroCruz);
  }
});

test('las tres opciones de vueltas salen con frecuencia parecida (≈ 1/3 cada una)', () => {
  const azar = semilla(5);
  const n: Record<number, number> = {};
  for (let i = 0; i < 9_000; i++) {
    const v = planearTirada(azar).vueltas;
    n[v] = (n[v] ?? 0) + 1;
  }
  for (const v of [5, 6, 7]) assert.ok(n[v] > 2_700 && n[v] < 3_300, `vueltas ${v}: ${n[v]}`);
});

// --- Giro final y lado visible (§2.6) --------------------------------------------------------

test('giro final siempre vueltas × 360 (+180 si cruz), positivo, y ladoVisible coincide', () => {
  const azar = semilla(9);
  for (let i = 0; i < 2_000; i++) {
    const p = planearTirada(azar);
    assert.equal(p.giroFinal, p.vueltas * 360 + (p.resultado === 'cruz' ? TIRADA.giroCruz : 0));
    assert.ok(p.giroFinal > 0);
    assert.equal(ladoVisible(p.giroFinal), p.resultado);
  }
});

test('ladoVisible: 0 y múltiplos de 360 cara; 180 cruz; negativos también', () => {
  assert.equal(ladoVisible(0), 'cara');
  assert.equal(ladoVisible(720), 'cara');
  assert.equal(ladoVisible(180), 'cruz');
  assert.equal(ladoVisible(540), 'cruz');
  assert.equal(ladoVisible(-180), 'cruz');
  assert.equal(ladoVisible(-360), 'cara');
  assert.equal(ladoVisible(8), 'cara');
  assert.equal(ladoVisible(180 - 8), 'cruz');
});

test('trayectoria: tiempos y valores de §2.6', () => {
  const p = planearTirada(semilla(13));
  const t = trayectoria(p);
  const H = p.altura;
  const alto = (ms: number) => t.alto.find((f) => f.ms === ms);
  assert.equal(alto(0)?.altura, 0);
  assert.equal(alto(TIRADA.picoMs)?.altura, H);
  assert.equal(alto(TIRADA.picoMs)?.escala, TIRADA.escalaPico);
  assert.equal(alto(TIRADA.picoMs)?.curva, 'frenando');
  assert.equal(alto(TIRADA.vueloMs)?.altura, 0);
  assert.equal(alto(TIRADA.vueloMs)?.curva, 'acelerando');
  assert.equal(alto(1_480)?.altura, 0);
  assert.equal(alto(1_620)?.altura, 0);
  assert.ok(Math.abs(Math.max(...t.alto.filter((f) => f.ms > 1_300 && f.ms < 1_480).map((f) => f.altura)) - 0.12 * H) < 1e-9);
  assert.ok(Math.abs(Math.max(...t.alto.filter((f) => f.ms > 1_480 && f.ms < 1_620).map((f) => f.altura)) - 0.04 * H) < 1e-9);
  assert.deepEqual(momentosRebote(), [1_480, 1_620]);
  // Giro lineal de 0 al final en 1 300 ms, balanceo hasta 1 800 y quieta hasta 2 200.
  assert.deepEqual(t.giro[0], { ms: 0, giro: 0, curva: 'lineal' });
  assert.deepEqual(t.giro.find((f) => f.ms === TIRADA.vueloMs), { ms: 1_300, giro: p.giroFinal, curva: 'lineal' });
  const balanceo = t.giro.filter((f) => f.ms > 1_620 && f.ms <= 1_800).map((f) => f.giro - p.giroFinal);
  assert.deepEqual(balanceo, [8, -5, 2, 0]);
  assert.equal(t.giro.find((f) => f.ms === 1_800)?.giro, p.giroFinal);
  assert.deepEqual(t.giro.at(-1), { ms: 2_200, giro: p.giroFinal, curva: 'lineal' });
  assert.equal(t.duracionMs, 2_200);
  assert.equal(TIRADA.vueloMs + TIRADA.rebote1.ms + TIRADA.rebote2.ms + TIRADA.balanceoMs + TIRADA.suspenseMs, 2_200);
});

test('trayectoria: tiempos crecientes, alturas ≥ 0, desvíos ≤ 8° y la cara final fija desde la caída', () => {
  const azar = semilla(17);
  for (let i = 0; i < 300; i++) {
    const p = planearTirada(azar);
    const t = trayectoria(p);
    for (const lista of [t.alto, t.giro]) {
      for (let k = 1; k < lista.length; k++) assert.ok(lista[k].ms > lista[k - 1].ms);
      assert.equal(lista[0].ms, 0);
      assert.equal(lista.at(-1)?.ms, t.duracionMs);
    }
    for (const f of t.alto) assert.ok(f.altura >= 0 && f.altura <= p.altura);
    for (const f of t.giro.filter((g) => g.ms >= TIRADA.vueloMs)) {
      assert.ok(Math.abs(f.giro - p.giroFinal) <= 8);
      assert.equal(ladoVisible(f.giro), p.resultado);
    }
    assert.equal(ladoVisible(t.giro[0].giro), 'cara');
  }
});

test('trayectoria no modifica el plan', () => {
  const p = congelar(planearTirada(semilla(1)));
  const antes = { ...p };
  trayectoria(p);
  assert.deepEqual(p, antes);
});

test('duración y caída: 2 200 / 1 300 ms normal; 300 / 300 ms con reducir movimiento', () => {
  assert.equal(duracionTirada(false), 2_200);
  assert.equal(duracionTirada(true), 300);
  assert.equal(momentoCaida(false), 1_300);
  assert.equal(momentoCaida(true), 300);
});

// --- Banco: estado inicial y toques rápidos (§2.3) -------------------------------------------

test('banco nuevo: espera, sin tirada, contadores a 0', () => {
  const b = crearBanco();
  assert.equal(b.fase, 'espera');
  assert.equal(b.pausado, false);
  assert.equal(b.tirada, null);
  assert.equal(b.restanteMs, 0);
  assert.equal(b.caras + b.cruces + b.tiradas, 0);
  assert.equal(b.reducirMovimiento, false);
  assert.equal(crearBanco({ reducirMovimiento: true }).reducirMovimiento, true);
});

test('10. toques muy rápidos: 50 tirar seguidos = una tirada, 3 valores de azar', () => {
  const a = contado(21);
  let b = tirarBanco(crearBanco(), a.azar);
  const primera = b.tirada;
  for (let i = 0; i < 50; i++) b = tirarBanco(b, a.azar, i % 2 ? 'cara' : 'cruz');
  assert.equal(a.n, 3);
  assert.equal(b.tiradas, 1);
  assert.equal(b.tirada, primera);
  assert.equal(b.restanteMs, TIRADA.duracionMs);
});

test('10. tirar en el mismo instante en que aterriza no cuenta otra tirada', () => {
  let b = tirarBanco(crearBanco(), semilla(3));
  b = avanzarBanco(b, TIRADA.duracionMs);
  const r = tirarBanco(b, semilla(4));
  assert.equal(r, b);
  assert.equal(r.caras + r.cruces, 1);
});

test('9. vuelo en pasos de 16 ms: aterriza a los 2 200 ms y cuenta una sola cara o cruz', () => {
  let b = tirarBanco(crearBanco(), fijo(0));
  b = correr(b, TIRADA.duracionMs - 16);
  assert.equal(b.fase, 'vuelo');
  b = correr(b, 16);
  assert.equal(b.fase, 'resultado');
  assert.equal(b.caras, 1);
  assert.equal(b.cruces, 0);
  b = correr(b, 5_000);
  assert.equal(b.caras, 1);
  assert.equal(b.restanteMs, 0);
});

test('9. un paso mayor que lo que queda completa la fase sin tiempo negativo', () => {
  const b = avanzarBanco(tirarBanco(crearBanco({ reducirMovimiento: true }), fijo(0.9)), Number.MAX_VALUE);
  assert.equal(b.fase, 'resultado');
  assert.equal(b.restanteMs, 0);
  assert.equal(b.cruces, 1);
});

test('transcurridoMs: lo que lleva de vuelo, y la duración completa al terminar', () => {
  const b = tirarBanco(crearBanco(), fijo(0));
  assert.equal(transcurridoMs(b), 0);
  assert.equal(transcurridoMs(avanzarBanco(b, 700)), 700);
  assert.equal(transcurridoMs(avanzarBanco(b, 9_000)), TIRADA.duracionMs);
  assert.equal(transcurridoMs(crearBanco()), 0);
});

test('12. avanzar con −Infinity tampoco cambia nada; en espera y resultado avanzar no hace nada', () => {
  const b = tirarBanco(crearBanco(), fijo(0));
  assert.equal(avanzarBanco(b, Number.NEGATIVE_INFINITY), b);
  const e = crearBanco();
  assert.equal(avanzarBanco(e, 1_000), e);
  const r = enResultado();
  assert.equal(avanzarBanco(r, 1_000), r);
});

// --- Pausa (§3) ------------------------------------------------------------------------------

test('pausa en espera: no se puede tirar ni avanzar; reanudar deja todo igual', () => {
  const e = crearBanco();
  const p = pausarBanco(e);
  assert.equal(p.pausado, true);
  assert.equal(tirarBanco(p, fijo(0)), p);
  assert.equal(avanzarBanco(p, 1_000), p);
  assert.equal(otraVezBanco(p), p);
  assert.deepEqual(reanudarBanco(p), e);
});

test('11. pausa en vuelo: tirar, otra vez y avanzar no hacen nada; reanudar cuenta una sola vez', () => {
  const v = enVuelo();
  const p = pausarBanco(v);
  assert.equal(tirarBanco(p, fijo(0)), p);
  assert.equal(otraVezBanco(p), p);
  assert.equal(avanzarBanco(p, Number.MAX_VALUE), p);
  assert.equal(p.restanteMs, v.restanteMs);
  const r = reanudarBanco(p);
  assert.equal(r.fase, 'resultado');
  assert.equal(r.pausado, false);
  assert.equal(r.restanteMs, 0);
  assert.equal(r.caras + r.cruces, 1);
  assert.equal(r.tirada, v.tirada);
  assert.equal(reanudarBanco(r), r);
  assert.equal(avanzarBanco(r, 5_000), r);
});

test('11. pausa justo al tirar (0 ms de vuelo) también pasa al resultado decidido', () => {
  const v = tirarBanco(crearBanco(), fijo(0.9), 'cara');
  const r = reanudarBanco(pausarBanco(v));
  assert.equal(r.fase, 'resultado');
  assert.equal(r.tirada?.resultado, 'cara');
  assert.equal(r.caras, 1);
});

test('pausa en resultado: nada cambia y reanudar deja todo igual (sin contar dos veces)', () => {
  const r = enResultado();
  const p = pausarBanco(r);
  assert.equal(tirarBanco(p, fijo(0)), p);
  assert.equal(otraVezBanco(p), p);
  assert.equal(avanzarBanco(p, 1_000), p);
  assert.deepEqual(reanudarBanco(p), r);
});

test('pausar dos veces no hace nada; reanudar sin pausa no hace nada', () => {
  for (const b of [crearBanco(), enVuelo(), enResultado()]) {
    const p = pausarBanco(b);
    assert.equal(pausarBanco(p), p);
    assert.equal(reanudarBanco(b), b);
  }
});

test('11. reanudar sin consumir azar: la siguiente tirada sale igual que sin pausa', () => {
  const conPausa = () => {
    const azar = semilla(31);
    let b = avanzarBanco(tirarBanco(crearBanco(), azar), 400);
    b = reanudarBanco(pausarBanco(b));
    return tirarBanco(otraVezBanco(b), azar).tirada;
  };
  const sinPausa = () => {
    const azar = semilla(31);
    const b = avanzarBanco(tirarBanco(crearBanco(), azar), TIRADA.duracionMs);
    return tirarBanco(otraVezBanco(b), azar).tirada;
  };
  assert.deepEqual(conPausa(), sinPausa());
});

// --- Otra vez, reducir movimiento y reiniciar --------------------------------------------------

test('otra vez: solo desde el resultado; conserva contadores; no en espera ni en vuelo', () => {
  const e = crearBanco();
  assert.equal(otraVezBanco(e), e);
  const v = enVuelo();
  assert.equal(otraVezBanco(v), v);
  const r = enResultado();
  const o = otraVezBanco(r);
  assert.equal(o.fase, 'espera');
  assert.equal(o.tirada, null);
  assert.equal(o.restanteMs, 0);
  assert.equal(o.caras + o.cruces, 1);
  assert.equal(otraVezBanco(o), o);
});

test('cambiar reducir movimiento en vuelo no hace nada; en espera fija la duración de la próxima tirada', () => {
  const v = enVuelo();
  assert.equal(cambiarReducirBanco(v, true), v);
  assert.equal(avanzarBanco(v, TIRADA.duracionMs - 500 - 1).fase, 'vuelo');
  const e = cambiarReducirBanco(crearBanco(), true);
  assert.equal(e.reducirMovimiento, true);
  assert.equal(cambiarReducirBanco(e, true), e);
  const t = tirarBanco(e, fijo(0));
  assert.equal(t.restanteMs, TIRADA.duracionReducidaMs);
  assert.equal(avanzarBanco(t, TIRADA.duracionReducidaMs).fase, 'resultado');
  const r = cambiarReducirBanco(enResultado(), true);
  assert.equal(r.reducirMovimiento, true);
  assert.equal(r.fase, 'resultado');
});

test('reiniciar desde espera, vuelo, resultado y pausa: espera, sin pausa, contadores a 0', () => {
  const casos = [crearBanco(), enVuelo(), enResultado(), pausarBanco(enVuelo()), pausarBanco(enResultado())];
  for (const b of casos) {
    const r = reiniciarBanco(b);
    assert.deepEqual(r, crearBanco());
  }
  const conReducir = reiniciarBanco(enVuelo({ reducirMovimiento: true }));
  assert.deepEqual(conReducir, crearBanco({ reducirMovimiento: true }));
});

test('tras reiniciar en vuelo, avanzar no aterriza la tirada vieja ni cuenta nada', () => {
  const r = reiniciarBanco(enVuelo());
  assert.equal(avanzarBanco(r, 5_000), r);
  assert.equal(r.caras + r.cruces, 0);
});

// --- Determinismo y no mutación ---------------------------------------------------------------

test('13. misma semilla con modos mezclados (forzado y al azar), pausas y reinicios: misma secuencia', () => {
  const jugar = () => {
    const azar = semilla(77);
    let b: Banco = crearBanco();
    const log: unknown[] = [];
    const modos: (Lado | undefined)[] = [undefined, 'cara', 'cruz', undefined];
    for (let i = 0; i < 40; i++) {
      b = tirarBanco(b, azar, modos[i % modos.length]);
      b = avanzarBanco(b, 300 + (i % 5) * 100);
      if (i % 3 === 0) b = reanudarBanco(pausarBanco(b));
      else b = correr(b, TIRADA.duracionMs);
      log.push(structuredClone(b));
      b = i === 20 ? reiniciarBanco(b) : otraVezBanco(b);
    }
    return log;
  };
  assert.deepEqual(jugar(), jugar());
});

test('ninguna función del banco modifica el estado recibido', () => {
  const estados = [crearBanco(), enVuelo(), enResultado(), pausarBanco(enVuelo()), pausarBanco(enResultado())];
  for (const original of estados) {
    const b = congelar(copia(original));
    const antes = copia(b);
    // Con el estado congelado, cualquier escritura lanzaría TypeError (módulos en modo estricto).
    tirarBanco(b, semilla(1));
    tirarBanco(b, semilla(1), 'cruz');
    avanzarBanco(b, 100);
    avanzarBanco(b, 1e9);
    pausarBanco(b);
    reanudarBanco(b);
    otraVezBanco(b);
    cambiarReducirBanco(b, !b.reducirMovimiento);
    reiniciarBanco(b);
    transcurridoMs(b);
    assert.deepEqual(b, antes);
  }
});

test('una tirada nueva no comparte el plan con la anterior', () => {
  const azar = semilla(8);
  const r1 = avanzarBanco(tirarBanco(crearBanco(), azar), TIRADA.duracionMs);
  const r2 = avanzarBanco(tirarBanco(otraVezBanco(r1), azar), TIRADA.duracionMs);
  assert.notEqual(r1.tirada, r2.tirada);
  assert.equal(r2.tiradas, 2);
  assert.equal(r2.caras + r2.cruces, 2);
});

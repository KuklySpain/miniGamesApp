// Criterios de aceptación 14–46 de «La Moneda» (SPEC §10, etapa 2), uno por prueba.
import { test } from 'node:test';
import assert from 'node:assert/strict';
import { readFileSync } from 'node:fs';
import { JUGADORES, SORTEO, TIRADA } from '../config.ts';
import * as L from '../logic.ts';
import type { Partida } from '../logic.ts';
import {
  acciones,
  con,
  congelar,
  contado,
  copia,
  correr,
  enFase,
  enFaseTurno2,
  FASES,
  fijo,
  NOMBRES,
  prohibido,
  semilla,
  TOTAL,
  turno,
  turno1,
} from './ayudas.ts';

const ids = (e: Partida) => e.jugadores.map((j) => j.id);
const nombres = (e: Partida) => e.jugadores.map((j) => j.nombre);
const SIN_NADA = { nombre: null, aviso: false };
const CON_AVISO = { nombre: null, aviso: true };

// --- Jugadores ----------------------------------------------------------------------------------

test('14. partida nueva: configuracion, 0 jugadores, turno 0, sin empieza, tirada ni idea, sin pausa ni confirmación, contadores a 0', () => {
  const e = L.crearPartida({ totalPreguntas: TOTAL });
  assert.equal(e.fase, 'configuracion');
  assert.equal(e.jugadores.length, 0);
  assert.equal(e.turno, 0);
  assert.equal(e.empieza, null);
  assert.equal(e.tirada, null);
  assert.equal(e.idea, null);
  assert.equal(e.pausado, false);
  assert.equal(e.confirmandoFin, false);
  assert.equal(e.turnosTerminados, 0);
  assert.equal(e.caras, 0);
  assert.equal(e.cruces, 0);
  assert.equal(e.restanteMs, 0);
  for (const campo of ['preguntador', 'preguntado', 'senalado', 'bloqueado']) assert.ok(!(campo in e), campo);
  assert.deepEqual(L.resumen(e), { turnos: 0, caras: 0, cruces: 0, texto: '0 turnos · 0 caras · 0 cruces' });
});

test('15. «  Ana   María  » se guarda «Ana María»; sus variantes devuelven repetido y la lista sigue con 1', () => {
  const e = L.anadirJugador(L.crearPartida(), '  Ana   María  ').estado;
  assert.deepEqual(nombres(e), ['Ana María']);
  for (const n of ['ana maría', 'ANA MARÍA', 'Ána Maria']) {
    const r = L.anadirJugador(e, n);
    assert.equal(r.error, 'repetido', n);
    assert.equal(r.estado.jugadores.length, 1);
    assert.deepEqual(r.estado, e);
  }
});

test('16. «» y «    » devuelven vacio; 16 caracteres entra; 17 devuelve largo', () => {
  const e = L.crearPartida();
  assert.equal(L.anadirJugador(e, '').error, 'vacio');
  assert.equal(L.anadirJugador(e, '    ').error, 'vacio');
  assert.deepEqual(L.anadirJugador(e, '    ').estado, e);
  const r16 = L.anadirJugador(e, 'a'.repeat(JUGADORES.nombreMax));
  assert.equal(r16.error, undefined);
  assert.equal(r16.estado.jugadores.length, 1);
  const r17 = L.anadirJugador(e, 'a'.repeat(JUGADORES.nombreMax + 1));
  assert.equal(r17.error, 'largo');
  assert.equal(r17.estado.jugadores.length, 0);
});

test('17. con 12 jugadores, añadir devuelve lleno y la lista no cambia', () => {
  const e = con(JUGADORES.max);
  assert.equal(e.jugadores.length, 12);
  const r = L.anadirJugador(e, NOMBRES[12]);
  assert.equal(r.error, 'lleno');
  assert.deepEqual(r.estado, e);
});

test('18. empezar con 3 no hace nada; con 4 pasa a sorteo; con 12, también', () => {
  const tres = con(JUGADORES.min - 1);
  assert.deepEqual(L.empezar(tres, fijo(0)), tres);
  assert.equal(L.empezar(con(JUGADORES.min), fijo(0)).fase, 'sorteo');
  assert.equal(L.empezar(con(JUGADORES.max), fijo(0)).fase, 'sorteo');
});

test('19. en configuracion se quita hasta 0; en sorteo, preguntar, moneda, tirando, resultado y fin añadir y quitar dan fase', () => {
  let e = con(5);
  for (const id of ids(e)) {
    const r = L.quitarJugador(e, id);
    assert.equal(r.error, undefined);
    e = r.estado;
  }
  assert.equal(e.jugadores.length, 0);
  assert.equal(e.fase, 'configuracion');
  for (const f of ['sorteo', 'preguntar', 'moneda', 'tirando', 'resultado', 'fin'] as const) {
    for (const p of [enFase(f, 5), ...(f === 'preguntar' || f === 'resultado' ? [enFaseTurno2(f)] : [])]) {
      const a = L.anadirJugador(p, 'Nuevo');
      assert.equal(a.error, 'fase', f);
      assert.deepEqual(a.estado, p, f);
      for (const id of ids(p)) {
        const q = L.quitarJugador(p, id);
        assert.equal(q.error, 'fase', `${f} quitar ${id}`);
        assert.deepEqual(q.estado, p, f);
      }
    }
  }
});

test('20. quitar un id inexistente no cambia nada; los ids no se reutilizan (quitar 2 y añadir da 5)', () => {
  const e = con(4);
  assert.deepEqual(ids(e), [1, 2, 3, 4]);
  assert.deepEqual(L.quitarJugador(e, 99).estado, e);
  const sin2 = L.quitarJugador(e, 2).estado;
  const r = L.anadirJugador(sin2, 'Nuevo').estado;
  assert.deepEqual(ids(r), [1, 3, 4, 5]);
  const sin5 = L.quitarJugador(r, 5).estado;
  assert.deepEqual(ids(L.anadirJugador(sin5, 'Otro').estado), [1, 3, 4, 6]);
});

// --- Sorteo -------------------------------------------------------------------------------------

test('21. con 5 y azar fijo 0,5 empieza el índice 2; con 0,999999 el 4; con 1 el 4 y con NaN el 0', () => {
  const e = con(5);
  assert.equal(L.empezar(e, fijo(0.5)).empieza, e.jugadores[Math.floor(0.5 * 5)].id);
  assert.equal(L.empezar(e, fijo(TIRADA.azarMax)).empieza, e.jugadores[4].id);
  assert.equal(L.empezar(e, fijo(1)).empieza, e.jugadores[4].id);
  assert.equal(L.empezar(e, fijo(Number.NaN)).empieza, e.jugadores[0].id);
});

test('22. sorteo: 0, −5 o NaN no cambian nada; 2 399 ms sigue; 1 ms más pasa a preguntar turno 1 con el sorteado (300 ms reducido)', () => {
  const s = L.empezar(con(5), fijo(0.5));
  for (const ms of [0, -5, Number.NaN]) assert.deepEqual(L.avanzar(s, ms), s, String(ms));
  const casi = L.avanzar(s, SORTEO.duracionMs - 1);
  assert.equal(casi.fase, 'sorteo');
  const t = L.avanzar(casi, 1);
  assert.equal(t.fase, 'preguntar');
  assert.equal(t.turno, 1);
  assert.equal(t.empieza, s.empieza);
  assert.equal(t.empieza, 3);
  assert.equal(t.idea, null);
  assert.equal(t.tirada, null);
  assert.equal(t.restanteMs, 0);
  const r = L.empezar(con(5, { reducirMovimiento: true }), fijo(0.5));
  assert.equal(L.avanzar(r, SORTEO.duracionReducidaMs - 1).fase, 'sorteo');
  assert.equal(L.avanzar(L.avanzar(r, SORTEO.duracionReducidaMs - 1), 1).fase, 'preguntar');
});

test('23. durante el sorteo, preguntaRealizada, pedirIdea, tirar y siguienteTurno no hacen nada', () => {
  const s = enFase('sorteo');
  assert.deepEqual(L.preguntaRealizada(s), s);
  assert.deepEqual(L.pedirIdea(s, semilla(1)), s);
  assert.deepEqual(L.tirar(s, fijo(0.2)), s);
  assert.deepEqual(L.tirar(s, fijo(0.2), 'cruz'), s);
  assert.deepEqual(L.siguienteTurno(s), s);
});

// --- Turno --------------------------------------------------------------------------------------

test('24. pantallaPregunta: turno 1 nombre «A» sin aviso (también con idea); turno 2 y 3 aviso sin nombre (con idea o sin ella); otras fases nada', () => {
  const t1 = turno1();
  assert.equal(t1.fase, 'preguntar');
  assert.equal(t1.turno, 1);
  assert.deepEqual(L.pantallaPregunta(t1), { nombre: 'A', aviso: false });
  const t1idea = L.pedirIdea(t1, semilla(1));
  assert.notEqual(t1idea.idea, null);
  assert.deepEqual(L.pantallaPregunta(t1idea), { nombre: 'A', aviso: false });

  const m1 = L.preguntaRealizada(t1idea);
  assert.deepEqual(L.pantallaPregunta(m1), SIN_NADA);
  const ti1 = L.tirar(m1, fijo(0.2));
  assert.deepEqual(L.pantallaPregunta(ti1), SIN_NADA);
  const r1 = L.avanzar(ti1, TIRADA.duracionMs);
  assert.equal(r1.fase, 'resultado');
  assert.deepEqual(L.pantallaPregunta(r1), SIN_NADA);

  const t2 = L.siguienteTurno(r1);
  assert.equal(t2.turno, 2);
  assert.equal(t2.fase, 'preguntar');
  assert.deepEqual(L.pantallaPregunta(t2), CON_AVISO);
  const t2idea = L.pedirIdea(t2, semilla(1));
  assert.equal(t2idea.fase, 'preguntar');
  assert.notEqual(t2idea.idea, null);
  assert.deepEqual(L.pantallaPregunta(t2idea), CON_AVISO);
  assert.deepEqual(L.pantallaPregunta(L.pedirIdea(t2idea, semilla(1))), CON_AVISO);

  const m2 = L.preguntaRealizada(t2idea);
  assert.deepEqual(L.pantallaPregunta(m2), SIN_NADA);
  const ti2 = L.tirar(m2, fijo(0.9));
  assert.deepEqual(L.pantallaPregunta(ti2), SIN_NADA);
  const r2 = L.avanzar(ti2, TIRADA.duracionMs);
  assert.deepEqual(L.pantallaPregunta(r2), SIN_NADA);

  const t3 = L.siguienteTurno(r2);
  assert.equal(t3.turno, 3);
  assert.deepEqual(L.pantallaPregunta(t3), CON_AVISO);
  assert.deepEqual(L.pantallaPregunta(L.pedirIdea(t3, semilla(2))), CON_AVISO);

  for (const f of ['configuracion', 'sorteo', 'fin'] as const) assert.deepEqual(L.pantallaPregunta(enFase(f)), SIN_NADA, f);
});

test('25. en preguntar, preguntaRealizada pasa a moneda y deja la idea vacía', () => {
  for (const p of [enFase('preguntar'), L.pedirIdea(enFase('preguntar'), semilla(3)), L.pedirIdea(enFaseTurno2('preguntar'), semilla(3))]) {
    const m = L.preguntaRealizada(p);
    assert.equal(m.fase, 'moneda');
    assert.equal(m.idea, null);
    assert.equal(m.turno, p.turno);
  }
});

test('26. en moneda, tirar con azar 0,2 da cara y tirando; a los 2 200 ms resultado, 1 turno y 1 cara; con 0,7, 1 cruz', () => {
  const t = L.tirar(enFase('moneda'), fijo(0.2));
  assert.equal(t.fase, 'tirando');
  assert.equal(t.tirada?.resultado, 'cara');
  assert.equal(L.avanzar(t, TIRADA.duracionMs - 1).fase, 'tirando');
  const r = L.avanzar(t, TIRADA.duracionMs);
  assert.equal(r.fase, 'resultado');
  assert.equal(r.turnosTerminados, 1);
  assert.equal(r.caras, 1);
  assert.equal(r.cruces, 0);
  const x = L.avanzar(L.tirar(enFase('moneda'), fijo(0.7)), TIRADA.duracionMs);
  assert.equal(x.tirada?.resultado, 'cruz');
  assert.equal(x.cruces, 1);
  assert.equal(x.caras, 0);
  assert.equal(x.turnosTerminados, 1);
  const rm = L.tirar(enFase('moneda', 5, { reducirMovimiento: true }), fijo(0.2));
  assert.equal(L.avanzar(rm, TIRADA.duracionReducidaMs - 1).fase, 'tirando');
  assert.equal(L.avanzar(rm, TIRADA.duracionReducidaMs).fase, 'resultado');
});

test('27. una segunda tirada en tirando o en resultado no cambia el resultado ni los contadores', () => {
  const t = enFase('tirando');
  assert.deepEqual(L.tirar(t, fijo(0.9)), t);
  assert.deepEqual(L.tirar(t, fijo(0.9), 'cruz'), t);
  const r = enFase('resultado');
  const r2 = L.tirar(r, fijo(0.9));
  assert.deepEqual(r2, r);
  assert.equal(r2.tirada?.resultado, 'cara');
  assert.equal(r2.caras, 1);
  assert.equal(r2.cruces, 0);
  assert.equal(r2.turnosTerminados, 1);
});

test('28. en tirando se ignoran preguntaRealizada, pedirIdea, siguienteTurno, pedirTerminar, añadir y quitar', () => {
  for (const e of [enFase('tirando'), enFaseTurno2('tirando')]) {
    assert.deepEqual(L.preguntaRealizada(e), e);
    assert.deepEqual(L.pedirIdea(e, semilla(1)), e);
    assert.deepEqual(L.siguienteTurno(e), e);
    assert.deepEqual(L.pedirTerminar(e), e);
    const a = L.anadirJugador(e, 'Nuevo');
    assert.equal(a.error, 'fase');
    assert.deepEqual(a.estado, e);
    for (const id of [...ids(e), 999]) {
      const q = L.quitarJugador(e, id);
      assert.equal(q.error, 'fase');
      assert.deepEqual(q.estado, e);
    }
  }
});

test('29. acciones fuera de su paso no cambian nada (tirar en preguntar, preguntaRealizada en moneda/resultado, siguienteTurno en preguntar/moneda…)', () => {
  assert.deepEqual(L.tirar(enFase('preguntar'), fijo(0.2)), enFase('preguntar'));
  for (const f of ['moneda', 'resultado'] as const) assert.deepEqual(L.preguntaRealizada(enFase(f)), enFase(f), f);
  for (const f of ['preguntar', 'moneda'] as const) assert.deepEqual(L.siguienteTurno(enFase(f)), enFase(f), f);
  const permitidas: Record<string, string[]> = {
    preguntar: ['pedirIdea', 'preguntaRealizada', 'pedirTerminar'],
    moneda: ['tirar', 'pedirTerminar'],
    resultado: ['siguienteTurno', 'pedirTerminar'],
  };
  for (const [fase, ok] of Object.entries(permitidas)) {
    for (const e of [enFase(fase as Partida['fase']), enFaseTurno2(fase as 'preguntar')]) {
      for (const [nombre, r] of acciones(e)) {
        if (ok.includes(nombre.replace(/\(.*\)/, ''))) {
          assert.notDeepEqual(r, e, `${nombre} en ${fase} sí debía cambiar algo`);
          continue;
        }
        assert.deepEqual(r, e, `${nombre} en ${fase}`);
      }
    }
  }
});

test('30. siguienteTurno en resultado del turno 1: preguntar, turno 2, sin tirada ni idea, contadores iguales y sin consumir azar; en moneda del turno 2 se vuelve a tirar', () => {
  const r = enFase('resultado');
  assert.equal(r.turno, 1);
  assert.equal(L.siguienteTurno.length, 1);
  let s: Partida | undefined;
  assert.doesNotThrow(() => {
    s = (L.siguienteTurno as (e: Partida, azar: () => number) => Partida)(r, prohibido);
  });
  const t = s as Partida;
  assert.equal(t.fase, 'preguntar');
  assert.equal(t.turno, 2);
  assert.equal(t.tirada, null);
  assert.equal(t.idea, null);
  assert.equal(t.restanteMs, 0);
  assert.equal(t.turnosTerminados, r.turnosTerminados);
  assert.equal(t.caras, r.caras);
  assert.equal(t.cruces, r.cruces);
  assert.equal(t.empieza, r.empieza);
  assert.deepEqual(t.jugadores, r.jugadores);
  assert.deepEqual([t.mazo, t.posMazo, t.ultimaIdea], [r.mazo, r.posMazo, r.ultimaIdea]);
  const m = L.preguntaRealizada(t);
  assert.equal(m.fase, 'moneda');
  assert.equal(m.turno, 2);
  const ti = L.tirar(m, fijo(0.9));
  assert.equal(ti.fase, 'tirando');
  assert.equal(ti.tirada?.resultado, 'cruz');
  const fin2 = L.avanzar(ti, TIRADA.duracionMs);
  assert.equal(fin2.turnosTerminados, 2);
  assert.equal(fin2.cruces, 1);
  assert.equal(fin2.caras, 1);
});

// --- Ideas --------------------------------------------------------------------------------------

/** Fisher–Yates de referencia (SPEC §2.5) con el azar defensivo de config. */
function fisherYates(n: number, azar: () => number): number[] {
  const m = Array.from({ length: n }, (_, i) => i);
  for (let i = n - 1; i >= 1; i--) {
    const v = Math.min(TIRADA.azarMax, Math.max(0, azar()));
    const j = Math.floor(v * (i + 1));
    [m[i], m[j]] = [m[j], m[i]];
  }
  return m;
}
const pedirN = (e: Partida, n: number, azar: () => number) => {
  const vistas: number[] = [];
  for (let i = 0; i < n; i++) {
    e = L.pedirIdea(e, azar);
    vistas.push(e.idea as number);
  }
  return { e, vistas };
};
const preguntarCon = (totalPreguntas: number) =>
  L.avanzar(L.empezar(con(4, { totalPreguntas }), fijo(0)), SORTEO.duracionMs);

test('31. con 200 preguntas, 200 llamadas dan los 200 índices sin repetir (Fisher–Yates de §2.5)', () => {
  const { vistas } = pedirN(enFase('preguntar'), TOTAL, semilla(21));
  assert.equal(new Set(vistas).size, TOTAL);
  assert.ok(vistas.every((i) => Number.isInteger(i) && i >= 0 && i < TOTAL));
  assert.deepEqual(vistas, fisherYates(TOTAL, semilla(21)));
});

test('32. la llamada 201 es distinta de la 200 y 201–400 vuelven a dar los 200 sin repetir', () => {
  for (const s of [1, 2, 3, 4, 5]) {
    const { vistas } = pedirN(enFase('preguntar'), 2 * TOTAL, semilla(s));
    assert.notEqual(vistas[TOTAL], vistas[TOTAL - 1]);
    assert.equal(new Set(vistas.slice(TOTAL)).size, TOTAL);
  }
  // Caso forzado: con N = 3, el mazo nuevo empezaría por la última mostrada y se intercambian 0 y 1.
  const primero = pedirN(preguntarCon(3), 3, fijo(0));
  assert.deepEqual(primero.vistas, fisherYates(3, fijo(0)));
  const ultima = primero.vistas[2];
  assert.equal(fisherYates(3, fijo(TIRADA.azarMax))[0], ultima);
  const segundo = pedirN(primero.e, 3, fijo(TIRADA.azarMax));
  assert.notEqual(segundo.vistas[0], ultima);
  assert.deepEqual(new Set(segundo.vistas), new Set([0, 1, 2]));
});

test('33. con 1 pregunta todas las llamadas dan 0; con 0 preguntas pedirIdea no hace nada', () => {
  assert.ok(pedirN(preguntarCon(1), 10, semilla(3)).vistas.every((i) => i === 0));
  const cero = preguntarCon(0);
  assert.equal(cero.fase, 'preguntar');
  assert.deepEqual(L.pedirIdea(cero, semilla(3)), cero);
});

test('34. pedirIdea en moneda, tirando, resultado, configuracion o fin no cambia nada; al pasar a moneda la idea se vacía y el mazo sigue en el turno siguiente', () => {
  for (const f of FASES.filter((x) => x !== 'preguntar')) {
    const e = enFase(f);
    assert.deepEqual(L.pedirIdea(e, semilla(1)), e, f);
  }
  const seguidas = pedirN(enFase('preguntar'), 5, semilla(8)).vistas;
  const ideas = semilla(8);
  const t1 = pedirN(enFase('preguntar'), 2, ideas);
  const m = L.preguntaRealizada(t1.e);
  assert.equal(m.fase, 'moneda');
  assert.equal(m.idea, null);
  assert.equal(m.posMazo, t1.e.posMazo);
  assert.deepEqual(L.pedirIdea(m, ideas), m);
  const e = L.siguienteTurno(L.avanzar(L.tirar(m, fijo(0.2)), TIRADA.duracionMs));
  assert.equal(e.fase, 'preguntar');
  assert.equal(e.idea, null);
  const t2 = pedirN(e, 3, ideas);
  assert.deepEqual([...t1.vistas, ...t2.vistas], seguidas);
});

test('35. preguntas.json cumple la sección 7', () => {
  const datos = JSON.parse(readFileSync(new URL('../preguntas.json', import.meta.url), 'utf8')) as {
    version: unknown;
    preguntas: unknown;
  };
  assert.equal(datos.version, 1);
  assert.ok(Array.isArray(datos.preguntas));
  const p = datos.preguntas as Array<Record<string, unknown>>;
  assert.equal(p.length, 200);
  const tonos = ['picante', 'atrevido', 'amoroso', 'chistoso'];
  p.forEach((x, i) => {
    assert.deepEqual(Object.keys(x).sort(), ['id', 'texto', 'tono']);
    assert.equal(x.id, `p${String(i + 1).padStart(3, '0')}`);
    assert.ok(typeof x.tono === 'string' && tonos.includes(x.tono), `${x.id}: tono ${String(x.tono)}`);
    assert.equal(typeof x.texto, 'string');
    const t = x.texto as string;
    assert.ok(t.startsWith('¿Quién es más probable que '), `${x.id}: ${t}`);
    assert.ok(t.endsWith('?'), `${x.id}: ${t}`);
    const largo = Array.from(t).length;
    assert.ok(largo >= 30 && largo <= 110, `${x.id}: ${largo} caracteres`);
  });
  assert.equal(new Set(p.map((x) => x.id)).size, 200);
  for (const tono of tonos) assert.ok(p.filter((x) => x.tono === tono).length >= 40, tono);
  assert.equal(new Set(p.map((x) => L.claveNombre(x.texto as string))).size, 200);
});

// --- Pausa, fin y reinicio ------------------------------------------------------------------------

test('36. en pausa (cualquier fase) ninguna acción ni avanzar 10 000 ms cambian nada; pausar dos veces = una', () => {
  const casos = [...FASES.map((f) => enFase(f)), enFaseTurno2('preguntar'), L.pedirIdea(enFase('preguntar'), semilla(1))];
  for (const e of casos) {
    const p = L.pausar(e);
    assert.equal(p.pausado, true);
    assert.deepEqual(L.pausar(p), p, e.fase);
    assert.deepEqual(L.avanzar(p, 10_000), p, e.fase);
    for (const [nombre, r] of acciones(p)) assert.deepEqual(r, p, `${nombre} en ${e.fase} en pausa`);
    assert.deepEqual(L.tirar(p, fijo(0.2), 'cara'), p);
  }
});

test('37. reanudar desde preguntar (con idea), moneda o resultado deja todo igual', () => {
  for (const e of [
    enFase('preguntar'),
    L.pedirIdea(enFase('preguntar'), semilla(2)),
    L.pedirIdea(enFaseTurno2('preguntar'), semilla(2)),
    enFase('moneda'),
    enFaseTurno2('moneda'),
    enFase('resultado'),
    enFaseTurno2('resultado'),
  ]) {
    assert.deepEqual(L.reanudar(L.pausar(e)), e, `${e.fase} turno ${e.turno}`);
    assert.deepEqual(L.reanudar(L.pausar(L.pausar(e))), e);
  }
});

test('38. pausar en tirando a los 500 ms y reanudar: resultado decidido al tirar, contado una vez; en sorteo: preguntar turno 1 con el sorteado', () => {
  const t = L.avanzar(L.tirar(enFase('moneda'), fijo(0.9)), 500);
  const r = L.reanudar(L.pausar(t));
  assert.equal(r.fase, 'resultado');
  assert.equal(r.pausado, false);
  assert.deepEqual(r.tirada, t.tirada);
  assert.equal(r.tirada?.resultado, 'cruz');
  assert.equal(r.cruces, 1);
  assert.equal(r.caras, 0);
  assert.equal(r.turnosTerminados, 1);
  assert.equal(r.restanteMs, 0);
  assert.deepEqual(L.avanzar(r, TIRADA.duracionMs), r);
  const s = L.avanzar(L.empezar(con(5), fijo(0.5)), 1_000);
  const e = L.reanudar(L.pausar(s));
  assert.equal(e.fase, 'preguntar');
  assert.equal(e.empieza, s.empieza);
  assert.equal(e.turno, 1);
  assert.equal(e.restanteMs, 0);
  assert.deepEqual(L.pantallaPregunta(e), { nombre: 'Marta', aviso: false });
});

test('39. pedirTerminar en resultado abre la confirmación; mientras, nada del juego cuenta; cancelar deja todo igual; también en sorteo, preguntar y moneda', () => {
  const r = enFase('resultado');
  const c = L.pedirTerminar(r);
  assert.equal(c.confirmandoFin, true);
  assert.deepEqual(L.tirar(c, fijo(0.2)), c);
  assert.deepEqual(L.preguntaRealizada(c), c);
  assert.deepEqual(L.pedirIdea(c, semilla(1)), c);
  assert.deepEqual(L.siguienteTurno(c), c);
  assert.deepEqual(L.avanzar(c, 10_000), c);
  for (const [nombre, x] of acciones(c)) {
    if (nombre === 'cancelarTerminar' || nombre === 'confirmarTerminar') continue;
    assert.deepEqual(x, c, nombre);
  }
  assert.deepEqual(L.cancelarTerminar(c), r);
  for (const f of ['sorteo', 'preguntar', 'moneda'] as const) {
    const e = enFase(f);
    const ce = L.pedirTerminar(e);
    assert.equal(ce.confirmandoFin, true, f);
    assert.deepEqual(L.avanzar(ce, 10_000), ce, f);
    assert.deepEqual(L.cancelarTerminar(ce), e, f);
  }
  const p2 = L.pedirIdea(enFaseTurno2('preguntar'), semilla(1));
  assert.deepEqual(L.cancelarTerminar(L.pedirTerminar(p2)), p2);
});

test('40. confirmarTerminar pasa a fin; en fin nada salvo reiniciar cambia el estado', () => {
  const f = L.confirmarTerminar(L.pedirTerminar(enFase('resultado')));
  assert.equal(f.fase, 'fin');
  assert.equal(f.confirmandoFin, false);
  for (const [nombre, x] of acciones(f)) assert.deepEqual(x, f, nombre);
  assert.deepEqual(L.reanudar(f), f);
  assert.deepEqual(L.tirar(f, fijo(0.2), 'cara'), f);
  assert.equal(L.reiniciar(f).fase, 'configuracion');
});

test('41. pedirTerminar en configuracion y en tirando no hace nada', () => {
  for (const e of [enFase('configuracion'), enFase('tirando'), enFaseTurno2('tirando')]) {
    assert.deepEqual(L.pedirTerminar(e), e, e.fase);
  }
});

test('42. 3 turnos cara, cruz, cara y terminar en preguntar del cuarto: «3 turnos · 2 caras · 1 cruz»; 1 cara: «1 turno · 1 cara · 0 cruces»; 0', () => {
  let e = enFase('preguntar', 5);
  e = L.siguienteTurno(turno(e, fijo(0.2)));
  e = L.siguienteTurno(turno(e, fijo(0.9)));
  e = L.siguienteTurno(turno(e, fijo(0.2)));
  assert.equal(e.fase, 'preguntar');
  assert.equal(e.turno, 4);
  e = L.confirmarTerminar(L.pedirTerminar(e));
  assert.equal(e.fase, 'fin');
  assert.deepEqual(L.resumen(e), { turnos: 3, caras: 2, cruces: 1, texto: '3 turnos · 2 caras · 1 cruz' });
  const uno = L.confirmarTerminar(L.pedirTerminar(turno(enFase('preguntar'), fijo(0.2))));
  assert.deepEqual(L.resumen(uno), { turnos: 1, caras: 1, cruces: 0, texto: '1 turno · 1 cara · 0 cruces' });
  const cero = L.confirmarTerminar(L.pedirTerminar(enFase('preguntar')));
  assert.deepEqual(L.resumen(cero), { turnos: 0, caras: 0, cruces: 0, texto: '0 turnos · 0 caras · 0 cruces' });
  const sorteo = L.confirmarTerminar(L.pedirTerminar(enFase('sorteo')));
  assert.equal(L.resumen(sorteo).texto, '0 turnos · 0 caras · 0 cruces');
});

test('43. reiniciar desde cualquier fase, pausa, confirmación y fin: configuracion con los mismos jugadores y todo a 0', () => {
  const casos: Array<[string, Partida]> = [];
  const base = [...FASES.map((f) => enFase(f)), enFaseTurno2('preguntar'), enFaseTurno2('tirando'), L.pedirIdea(enFase('preguntar'), semilla(1))];
  for (const e of base) {
    const n = `${e.fase} turno ${e.turno}`;
    casos.push([n, e], [`${n} en pausa`, L.pausar(e)]);
    const c = L.pedirTerminar(e);
    if (c.confirmandoFin) casos.push([`${n} confirmando`, c], [`${n} confirmando en pausa`, L.pausar(c)]);
  }
  for (const [nombre, e] of casos) {
    const r = L.reiniciar(e);
    assert.equal(r.fase, 'configuracion', nombre);
    assert.deepEqual(r.jugadores, e.jugadores, nombre);
    assert.deepEqual(ids(r), [1, 2, 3, 4, 5], nombre);
    assert.equal(r.turno, 0, nombre);
    assert.equal(r.empieza, null, nombre);
    assert.equal(r.tirada, null, nombre);
    assert.equal(r.idea, null, nombre);
    assert.equal(r.restanteMs, 0, nombre);
    assert.equal(r.turnosTerminados, 0, nombre);
    assert.equal(r.caras, 0, nombre);
    assert.equal(r.cruces, 0, nombre);
    assert.equal(r.pausado, false, nombre);
    assert.equal(r.confirmandoFin, false, nombre);
    assert.deepEqual([r.mazo, r.posMazo, r.ultimaIdea], [e.mazo, e.posMazo, e.ultimaIdea], nombre);
    assert.deepEqual(L.pantallaPregunta(r), SIN_NADA, nombre);
    assert.equal(L.empezar(r, fijo(0)).fase, 'sorteo', nombre);
  }
});

/** Partida guionizada en la que todas las decisiones salen del azar. */
function partidaGuion(s: number) {
  const azar = semilla(s);
  const registro: unknown[] = [];
  let e = con(7);
  e = L.empezar(e, azar);
  registro.push(['sorteado', e.empieza]);
  e = correr(e, SORTEO.duracionMs);
  for (let t = 0; t < 12; t++) {
    const k = Math.floor(azar() * 4);
    for (let i = 0; i < k; i++) {
      e = L.pedirIdea(e, azar);
      registro.push(['idea', e.idea]);
    }
    registro.push(['pantalla', L.pantallaPregunta(e)]);
    e = L.preguntaRealizada(e);
    e = L.tirar(e, azar);
    registro.push(['tirada', e.tirada]);
    e = correr(e, TIRADA.duracionMs);
    e = L.siguienteTurno(e);
    registro.push(['turno', e.turno]);
  }
  return { e, registro };
}

test('44. misma semilla y mismas acciones: partida idéntica (sorteado, ideas, resultados y giros)', () => {
  const a = partidaGuion(42);
  const b = partidaGuion(42);
  assert.deepEqual(a.registro, b.registro);
  assert.deepEqual(a.e, b.e);
  assert.notDeepEqual(partidaGuion(43).registro, a.registro);
  assert.equal(a.e.turnosTerminados, 12);
  assert.equal(a.e.turno, 13);
});

test('45. toques rápidos: diez preguntaRealizada solo aplican la primera; diez tirar, una tirada; diez siguienteTurno, un turno', () => {
  let e = enFase('preguntar', 12);
  const primera = L.preguntaRealizada(e);
  for (let i = 0; i < 10; i++) e = L.preguntaRealizada(e);
  assert.deepEqual(e, primera);
  assert.equal(e.fase, 'moneda');
  const c = contado(5);
  const tirada = L.tirar(e, c.azar);
  let t = tirada;
  for (let i = 0; i < 9; i++) t = L.tirar(t, c.azar);
  assert.deepEqual(t, tirada);
  assert.equal(c.n, 3);
  t = L.avanzar(t, TIRADA.duracionMs);
  for (let i = 0; i < 10; i++) t = L.tirar(t, c.azar);
  assert.equal(t.turnosTerminados, 1);
  assert.equal(t.caras + t.cruces, 1);
  const una = L.siguienteTurno(t);
  let s = t;
  for (let i = 0; i < 10; i++) s = L.siguienteTurno(s);
  assert.deepEqual(s, una);
  assert.equal(s.turno, 2);
  assert.equal(s.fase, 'preguntar');
});

test('46. ninguna función modifica el estado recibido (Object.freeze profundo)', () => {
  const estados: Partida[] = [];
  const base = [...FASES.map((f) => enFase(f)), enFaseTurno2('preguntar'), enFaseTurno2('resultado')];
  for (const e of base) estados.push(e, L.pausar(e), L.pedirTerminar(e));
  const p = enFase('preguntar');
  estados.push(pedirN(p, 3, semilla(1)).e, pedirN(p, TOTAL, semilla(1)).e, L.crearPartida());
  for (const e of estados) {
    const antes = copia(e);
    congelar(e);
    assert.doesNotThrow(() => {
      acciones(e);
      L.pausar(e);
      L.reanudar(e);
      L.reiniciar(e);
      L.resumen(e);
      L.pantallaPregunta(e);
      L.puedeEditarJugadores(e);
      L.jugador(e, 1);
      L.avanzar(e, 1e9);
      L.avanzar(e, 1);
      L.tirar(e, fijo(0.2), 'cruz');
      L.pedirIdea(e, fijo(0));
      L.pedirIdea(e, fijo(TIRADA.azarMax));
      for (const j of e.jugadores) L.quitarJugador(e, j.id);
    }, `${e.fase}${e.pausado ? ' en pausa' : ''}${e.confirmandoFin ? ' confirmando' : ''}`);
    assert.deepEqual(e, antes);
  }
});

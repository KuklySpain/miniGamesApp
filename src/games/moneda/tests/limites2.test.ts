// Casos límite del juego completo de «La Moneda» (SPEC §2, §3 y §5; etapa 2).
import { test } from 'node:test';
import assert from 'node:assert/strict';
import { JUGADORES, SORTEO, TIRADA } from '../config.ts';
import * as L from '../logic.ts';
import type { Partida } from '../logic.ts';
import { acciones, con, contado, correr, enFase, enFaseTurno2, FASES, fijo, NOMBRES, semilla, TOTAL, turno } from './ayudas.ts';

const ids = (e: Partida) => e.jugadores.map((j) => j.id);
const IDS_RAROS = [Number.NaN, -1, 0, 1.5, Number.POSITIVE_INFINITY, 999];

// --- Nombres -------------------------------------------------------------------------------------

test('nombres: normalizarNombre recorta, junta espacios, tabuladores y saltos de línea', () => {
  assert.equal(L.normalizarNombre('  Ana \t\n  Pérez '), 'Ana Pérez');
  assert.equal(L.normalizarNombre('\t\n '), '');
  assert.equal(L.claveNombre('  ÁNA   PÉREZ '), 'ana perez');
});

test('nombres: «ñ» se trata como «n» y se quitan tildes y diéresis al comparar', () => {
  for (const [a, b] of [
    ['Peña', 'pena'],
    ['Íñigo', 'inigo'],
    ['Güelo', 'GUELO'],
    ['Aná', 'ana'],
    ['Ñandú', 'nandu'],
  ]) {
    const e = L.anadirJugador(L.crearPartida(), a).estado;
    assert.equal(L.anadirJugador(e, b).error, 'repetido', `${a} / ${b}`);
    assert.equal(L.claveNombre(a), L.claveNombre(b));
  }
});

test('nombres: se guarda tal como lo escribieron (mayúsculas y tildes), sin espacios sobrantes', () => {
  const e = L.anadirJugador(L.crearPartida(), '   Álvaro   DE  PEÑA ').estado;
  assert.equal(e.jugadores[0].nombre, 'Álvaro DE PEÑA');
  assert.equal(e.jugadores[0].id, 1);
});

test('nombres: el largo se mide tras limpiar; 16 con tildes entra y 17 con tildes no', () => {
  const e = L.crearPartida();
  const dieciseis = 'Áéíóúñüàèìòùâêîô';
  assert.equal(Array.from(dieciseis).length, JUGADORES.nombreMax);
  assert.equal(L.anadirJugador(e, dieciseis).error, undefined);
  assert.equal(L.anadirJugador(e, dieciseis + 'ç').error, 'largo');
  assert.equal(L.anadirJugador(e, '  ' + 'b'.repeat(16) + '  ').error, undefined);
  const r = L.anadirJugador(e, 'a'.repeat(8) + '     ' + 'c'.repeat(7));
  assert.equal(r.error, undefined);
  assert.equal(Array.from(r.estado.jugadores[0].nombre).length, 16);
  assert.equal(L.anadirJugador(e, 'a'.repeat(8) + '     ' + 'c'.repeat(8)).error, 'largo');
});

test('nombres: solo tabuladores o saltos de línea es vacio; con error la lista no cambia', () => {
  const e = con(3);
  for (const [texto, error] of [
    ['\t\n', 'vacio'],
    ['x'.repeat(40), 'largo'],
    ['ANA', 'repetido'],
  ] as const) {
    const r = L.anadirJugador(e, texto);
    assert.equal(r.error, error);
    assert.deepEqual(r.estado, e);
  }
});

// --- Mínimo, máximo y altas/bajas solo en configuración ----------------------------------------

test('jugadores: empezar con 0, 1 o 3 no hace nada; con 12 sí y azar 0,999999 sortea al último', () => {
  for (const n of [0, 1, 3]) assert.deepEqual(L.empezar(con(n), fijo(0)), con(n));
  const doce = L.empezar(con(JUGADORES.max), fijo(TIRADA.azarMax));
  assert.equal(doce.fase, 'sorteo');
  assert.equal(doce.empieza, 12);
});

test('jugadores: en configuracion se quita hasta 0 y se vuelve a añadir; con menos de 4 no se puede empezar', () => {
  let e = con(4);
  e = L.quitarJugador(e, 1).estado;
  assert.deepEqual(L.empezar(e, fijo(0)), e);
  e = L.anadirJugador(e, 'Zoe').estado;
  assert.equal(L.empezar(e, fijo(0)).fase, 'sorteo');
  for (const id of ids(e)) e = L.quitarJugador(e, id).estado;
  assert.equal(e.jugadores.length, 0);
  assert.equal(L.quitarJugador(e, 1).error, undefined);
  assert.deepEqual(L.quitarJugador(e, 1).estado, e);
});

test('altas y bajas solo en configuracion; nunca en otra fase, en pausa ni confirmando', () => {
  for (const f of FASES) {
    const e = enFase(f, 6);
    const ok = f === 'configuracion';
    assert.equal(L.puedeEditarJugadores(e), ok, f);
    assert.equal(L.anadirJugador(e, 'Nuevo').error, ok ? undefined : 'fase', f);
    assert.equal(L.quitarJugador(e, 6).error, ok ? undefined : 'fase', f);
    const p = L.pausar(e);
    assert.equal(L.puedeEditarJugadores(p), false, `${f} en pausa`);
    assert.equal(L.anadirJugador(p, 'Nuevo').error, 'fase', `${f} en pausa`);
    assert.deepEqual(L.anadirJugador(p, 'Nuevo').estado, p);
    assert.equal(L.quitarJugador(p, 6).error, 'fase', `${f} en pausa`);
    assert.deepEqual(L.quitarJugador(p, 6).estado, p);
    const c = L.pedirTerminar(e);
    if (c.confirmandoFin) {
      assert.equal(L.puedeEditarJugadores(c), false, `${f} confirmando`);
      assert.equal(L.anadirJugador(c, 'Nuevo').error, 'fase', `${f} confirmando`);
      assert.equal(L.quitarJugador(c, 6).error, 'fase', `${f} confirmando`);
    }
  }
  for (const f of ['preguntar', 'moneda', 'tirando', 'resultado'] as const) {
    const e = enFaseTurno2(f, 6);
    assert.equal(L.puedeEditarJugadores(e), false, `${f} turno 2`);
    assert.equal(L.anadirJugador(e, 'Nuevo').error, 'fase');
    assert.equal(L.quitarJugador(e, 1).error, 'fase');
  }
});

test('error fase va antes que los demás: en preguntar un nombre vacío o repetido también da fase', () => {
  assert.equal(L.anadirJugador(enFase('preguntar'), '').error, 'fase');
  assert.equal(L.anadirJugador(enFase('preguntar'), 'Ana').error, 'fase');
  assert.equal(L.anadirJugador(enFase('sorteo'), 'x'.repeat(30)).error, 'fase');
  assert.equal(L.quitarJugador(enFase('resultado'), 999).error, 'fase');
});

test('ids raros (NaN, −1, 0, 1,5, Infinity, 999) en quitar no cambian nada; jugador() con id raro da undefined', () => {
  const conf = con(5);
  const p = enFase('preguntar');
  for (const id of IDS_RAROS) {
    assert.deepEqual(L.quitarJugador(conf, id).estado, conf, String(id));
    assert.deepEqual(L.quitarJugador(p, id).estado, p, String(id));
    assert.equal(L.jugador(p, id), undefined, String(id));
  }
  assert.equal(L.jugador(p, null), undefined);
  assert.equal(L.jugador(p, 2)?.nombre, 'Luis');
});

// --- pantallaPregunta ------------------------------------------------------------------------------

test('pantallaPregunta: el nombre del turno 1 es el del sorteado (no siempre el primero)', () => {
  for (const [x, i] of [
    [0, 0],
    [0.5, 2],
    [TIRADA.azarMax, 4],
  ] as const) {
    const e = L.avanzar(L.empezar(con(5), fijo(x)), SORTEO.duracionMs);
    assert.deepEqual(L.pantallaPregunta(e), { nombre: NOMBRES[i], aviso: false }, String(x));
  }
});

test('pantallaPregunta: el aviso sigue en todos los turnos ≥ 2 (hasta el 20) y nunca vuelve el nombre', () => {
  let e = enFase('preguntar');
  for (let t = 1; t <= 20; t++) {
    assert.equal(e.turno, t);
    assert.deepEqual(L.pantallaPregunta(e), t === 1 ? { nombre: 'Ana', aviso: false } : { nombre: null, aviso: true });
    e = L.siguienteTurno(turno(e, semilla(t)));
  }
});

test('pantallaPregunta: en pausa o confirmando dentro de preguntar no se pierde el aviso; tras reiniciar y volver a empezar, turno 1 sin aviso', () => {
  const t2 = enFaseTurno2('preguntar');
  assert.deepEqual(L.pantallaPregunta(L.reanudar(L.pausar(t2))), { nombre: null, aviso: true });
  assert.deepEqual(L.pantallaPregunta(L.cancelarTerminar(L.pedirTerminar(t2))), { nombre: null, aviso: true });
  const r = L.reiniciar(t2);
  assert.deepEqual(L.pantallaPregunta(r), { nombre: null, aviso: false });
  const n = L.avanzar(L.empezar(r, fijo(0.5)), SORTEO.duracionMs);
  assert.equal(n.turno, 1);
  assert.deepEqual(L.pantallaPregunta(n), { nombre: 'Marta', aviso: false });
});

// --- Toques rápidos -------------------------------------------------------------------------------

test('toques rápidos: doble empezar no repite el sorteo', () => {
  const s = L.empezar(con(5), fijo(0.5));
  assert.deepEqual(L.empezar(s, fijo(0)), s);
});

test('toques rápidos: «Pregunta realizada» y tirar en el mismo instante solo aplican una cada una', () => {
  const m = L.preguntaRealizada(enFase('preguntar'));
  assert.deepEqual(L.preguntaRealizada(m), m);
  const t = L.tirar(m, semilla(9));
  assert.deepEqual(L.preguntaRealizada(t), t);
  assert.deepEqual(L.tirar(t, semilla(10)), t);
  const golpe = L.avanzar(t, TIRADA.duracionMs);
  const trozos = correr(t, TIRADA.duracionMs, 7);
  assert.deepEqual(trozos, golpe);
});

test('toques rápidos: «Siguiente turno» y «Pregunta realizada» seguidos no se saltan la moneda', () => {
  const r = enFase('resultado');
  const e = L.preguntaRealizada(L.siguienteTurno(L.siguienteTurno(r)));
  assert.equal(e.fase, 'moneda');
  assert.equal(e.turno, 2);
  assert.deepEqual(L.siguienteTurno(e), e);
  assert.deepEqual(L.preguntaRealizada(e), e);
});

test('toques rápidos: doble pedir/confirmar terminar no hace más que una vez', () => {
  const c = L.pedirTerminar(enFase('preguntar'));
  assert.deepEqual(L.pedirTerminar(c), c);
  const f = L.confirmarTerminar(c);
  assert.deepEqual(L.confirmarTerminar(f), f);
  assert.deepEqual(L.cancelarTerminar(f), f);
  assert.deepEqual(L.cancelarTerminar(enFase('preguntar')), enFase('preguntar'));
  assert.deepEqual(L.confirmarTerminar(enFase('preguntar')), enFase('preguntar'));
});

test('toques rápidos: cada «Dame una idea» da otra distinta', () => {
  let e = enFase('preguntar');
  const azar = semilla(4);
  let anterior = -1;
  for (let i = 0; i < 50; i++) {
    e = L.pedirIdea(e, azar);
    assert.notEqual(e.idea, anterior);
    anterior = e.idea as number;
  }
});

// --- Pausa ----------------------------------------------------------------------------------------

test('pausa: reanudar sin pausa no cambia nada en ninguna fase', () => {
  for (const f of FASES) {
    const e = enFase(f);
    assert.deepEqual(L.reanudar(e), e, f);
    const c = L.pedirTerminar(e);
    assert.deepEqual(L.reanudar(c), c, `${f} confirmando`);
  }
});

test('pausa: reanudar en configuracion y fin deja todo igual', () => {
  for (const f of ['configuracion', 'fin'] as const) {
    const e = enFase(f);
    assert.deepEqual(L.reanudar(L.pausar(e)), e, f);
  }
});

test('pausa: pausar dos veces y reanudar en tirando cuenta una sola cara; reanudar dos veces no suma más', () => {
  const t = enFase('tirando');
  const r = L.reanudar(L.pausar(L.pausar(t)));
  assert.equal(r.fase, 'resultado');
  assert.equal(r.caras, 1);
  assert.equal(r.turnosTerminados, 1);
  assert.deepEqual(L.reanudar(r), r);
  assert.deepEqual(L.avanzar(r, TIRADA.duracionMs), r);
});

test('pausa: en tirando, avanzar 10 000 ms en pausa no acaba la tirada; reanudar no repite el plan', () => {
  const t = enFase('tirando');
  const p = L.avanzar(L.pausar(t), 10_000);
  assert.equal(p.fase, 'tirando');
  assert.equal(p.restanteMs, t.restanteMs);
  assert.deepEqual(L.reanudar(p).tirada, t.tirada);
});

test('pausa: justo al tirar (0 ms de vuelo) reanudar pasa al resultado decidido', () => {
  const t = L.tirar(enFase('moneda'), fijo(0.9));
  const r = L.reanudar(L.pausar(t));
  assert.equal(r.fase, 'resultado');
  assert.equal(r.cruces, 1);
  assert.deepEqual(r.tirada, t.tirada);
});

test('pausa: en sorteo con reducir movimiento, reanudar pasa a preguntar turno 1 con el sorteado', () => {
  const s = L.empezar(con(6, { reducirMovimiento: true }), fijo(0.5));
  const r = L.reanudar(L.pausar(L.avanzar(s, 100)));
  assert.equal(r.fase, 'preguntar');
  assert.equal(r.turno, 1);
  assert.equal(r.empieza, 4);
  assert.equal(r.restanteMs, 0);
  assert.equal(r.idea, null);
});

test('pausa durante la confirmación: nada cuenta (ni confirmar ni cancelar); al reanudar sigue abierta', () => {
  for (const e of [...(['sorteo', 'preguntar', 'moneda', 'resultado'] as const).map((f) => enFase(f)), enFaseTurno2('preguntar')]) {
    const c = L.pedirTerminar(e);
    assert.equal(c.confirmandoFin, true, e.fase);
    const p = L.pausar(c);
    assert.deepEqual(L.confirmarTerminar(p), p, e.fase);
    assert.deepEqual(L.cancelarTerminar(p), p, e.fase);
    assert.deepEqual(L.avanzar(p, 10_000), p, e.fase);
    const r = L.reanudar(p);
    assert.equal(r.pausado, false, e.fase);
    assert.equal(r.confirmandoFin, true, e.fase);
    assert.equal(r.fase, e.fase, 'reanudar confirmando no avanza la fase');
    assert.equal(L.confirmarTerminar(r).fase, 'fin', e.fase);
  }
});

test('confirmación en sorteo: el tiempo no corre; al cancelar, sigue el sorteo donde estaba', () => {
  const s = L.avanzar(enFase('sorteo'), 1_000);
  const c = L.pedirTerminar(s);
  assert.deepEqual(L.avanzar(c, 10_000), c);
  const v = L.cancelarTerminar(c);
  assert.deepEqual(v, s);
  assert.equal(L.avanzar(v, SORTEO.duracionMs - 1_001).fase, 'sorteo');
  assert.equal(L.avanzar(v, SORTEO.duracionMs - 1_000).fase, 'preguntar');
});

// --- Terminar desde cada fase -----------------------------------------------------------------------

test('terminar desde cada fase permitida llega a fin; no desde configuracion, tirando ni fin', () => {
  const permitidas = ['sorteo', 'preguntar', 'moneda', 'resultado'];
  for (const f of FASES) {
    const e = enFase(f);
    const c = L.pedirTerminar(e);
    const ok = permitidas.includes(f);
    assert.equal(c.confirmandoFin, ok, f);
    if (!ok) {
      assert.deepEqual(c, e, f);
      continue;
    }
    const fin = L.confirmarTerminar(c);
    assert.equal(fin.fase, 'fin', f);
    assert.equal(fin.restanteMs, 0, f);
    assert.equal(fin.idea, null, f);
    assert.equal(L.resumen(fin).turnos, f === 'resultado' ? 1 : 0, f);
    assert.deepEqual(L.pantallaPregunta(fin), { nombre: null, aviso: false });
  }
});

test('terminar en sorteo a mitad: fin con el tiempo a 0 y avanzar ya no lo lleva a preguntar', () => {
  const fin = L.confirmarTerminar(L.pedirTerminar(L.avanzar(enFase('sorteo'), 500)));
  assert.equal(fin.fase, 'fin');
  assert.equal(fin.restanteMs, 0);
  assert.deepEqual(L.avanzar(fin, SORTEO.duracionMs), fin);
  assert.deepEqual(L.reanudar(L.pausar(fin)), fin);
});

test('fin: tras confirmar en resultado no se puntúa más, ni avanzar, ni reanudar, ni siguiente turno', () => {
  const fin = L.confirmarTerminar(L.pedirTerminar(enFase('resultado')));
  const antes = L.resumen(fin);
  let e = fin;
  e = L.avanzar(e, 1e9);
  e = L.siguienteTurno(e);
  e = L.preguntaRealizada(e);
  e = L.tirar(e, fijo(0.2));
  e = L.reanudar(L.pausar(e));
  assert.equal(e.fase, 'fin');
  assert.deepEqual(L.resumen(e), antes);
});

// --- Reiniciar --------------------------------------------------------------------------------------

test('reiniciar conserva siguienteId: el siguiente añadido no reutiliza ids', () => {
  const e = L.avanzar(L.empezar(L.quitarJugador(con(6), 6).estado, fijo(0)), SORTEO.duracionMs);
  const r = L.reiniciar(e);
  assert.equal(L.anadirJugador(r, 'Nuevo').estado.jugadores.at(-1)?.id, 7);
});

test('reiniciar permite volver a editar jugadores y un sorteo nuevo', () => {
  const r = L.reiniciar(enFaseTurno2('resultado'));
  assert.equal(L.puedeEditarJugadores(r), true);
  const q = L.quitarJugador(r, 1);
  assert.equal(q.error, undefined);
  const s = L.empezar(q.estado, fijo(0));
  assert.equal(s.empieza, 2);
  assert.equal(L.avanzar(s, SORTEO.duracionMs).turno, 1);
});

test('reiniciar conserva reducir movimiento, el total de preguntas y la posición del mazo', () => {
  let e = L.avanzar(L.empezar(con(4, { reducirMovimiento: true }), fijo(0)), SORTEO.duracionReducidaMs);
  assert.equal(e.fase, 'preguntar');
  const azar = semilla(30);
  const vistas: number[] = [];
  for (let i = 0; i < 150; i++) {
    e = L.pedirIdea(e, azar);
    vistas.push(e.idea as number);
  }
  let r = L.reiniciar(e);
  assert.equal(r.reducirMovimiento, true);
  assert.equal(r.totalPreguntas, TOTAL);
  r = L.avanzar(L.empezar(r, fijo(0)), SORTEO.duracionReducidaMs);
  assert.equal(r.fase, 'preguntar');
  for (let i = 0; i < 50; i++) {
    r = L.pedirIdea(r, azar);
    vistas.push(r.idea as number);
  }
  assert.equal(new Set(vistas).size, TOTAL);
});

test('reiniciar dos veces da lo mismo que una', () => {
  for (const f of FASES) {
    const r = L.reiniciar(enFase(f));
    assert.deepEqual(L.reiniciar(r), r, f);
  }
});

// --- Mazo de 200 a lo largo de varios turnos --------------------------------------------------------

test('mazo de 200: 5 ideas por turno durante 41 turnos no repiten ninguna; la 201 sigue sin repetir la última', () => {
  let e = enFase('preguntar', 6);
  const azar = semilla(77);
  const vistas: number[] = [];
  for (let t = 0; t < 41; t++) {
    for (let k = 0; k < 5 && vistas.length < TOTAL + 1; k++) {
      e = L.pedirIdea(e, azar);
      vistas.push(e.idea as number);
    }
    e = L.preguntaRealizada(e);
    assert.equal(e.idea, null);
    e = L.avanzar(L.tirar(e, azar), TIRADA.duracionMs);
    e = L.siguienteTurno(e);
    assert.equal(e.idea, null);
  }
  assert.equal(new Set(vistas.slice(0, TOTAL)).size, TOTAL);
  assert.notEqual(vistas[TOTAL], vistas[TOTAL - 1]);
});

test('ideas: con azar NaN, 1, −1 o Infinity el mazo sigue siendo una permutación válida', () => {
  for (const x of [Number.NaN, 1, -1, Number.POSITIVE_INFINITY]) {
    let e = enFase('preguntar');
    const vistas: number[] = [];
    for (let i = 0; i < TOTAL; i++) {
      e = L.pedirIdea(e, fijo(x));
      vistas.push(e.idea as number);
    }
    assert.equal(new Set(vistas).size, TOTAL, String(x));
    assert.ok(vistas.every((i) => i >= 0 && i < TOTAL));
  }
});

test('ideas: siguienteTurno y preguntaRealizada no tocan el mazo', () => {
  const p = L.pedirIdea(L.pedirIdea(enFase('preguntar'), semilla(2)), semilla(2));
  const m = L.preguntaRealizada(p);
  assert.deepEqual([m.mazo, m.posMazo, m.ultimaIdea], [p.mazo, p.posMazo, p.ultimaIdea]);
  const s = L.siguienteTurno(L.avanzar(L.tirar(m, fijo(0.2)), TIRADA.duracionMs));
  assert.deepEqual([s.mazo, s.posMazo, s.ultimaIdea], [p.mazo, p.posMazo, p.ultimaIdea]);
  assert.equal(L.pedirIdea(s, semilla(2)).idea, p.mazo[p.posMazo]);
});

// --- Tiempo ---------------------------------------------------------------------------------------

test('tiempo: avanzar 0, −100, NaN, ±Infinity no cambia nada en sorteo ni en tirando', () => {
  for (const e of [enFase('sorteo'), enFase('tirando'), enFaseTurno2('tirando')]) {
    for (const ms of [0, -100, Number.NaN, Number.POSITIVE_INFINITY, Number.NEGATIVE_INFINITY]) {
      assert.deepEqual(L.avanzar(e, ms), e, `${e.fase} ${ms}`);
    }
  }
});

test('tiempo: un ms finito enorme completa la fase sin negativos y sin pasar a la siguiente', () => {
  const s = L.avanzar(enFase('sorteo'), 1e12);
  assert.equal(s.fase, 'preguntar');
  assert.equal(s.turno, 1);
  assert.equal(s.restanteMs, 0);
  assert.deepEqual(L.avanzar(s, 1e12), s);
  const r = L.avanzar(enFase('tirando'), Number.MAX_VALUE);
  assert.equal(r.fase, 'resultado');
  assert.equal(r.restanteMs, 0);
  assert.equal(r.turnosTerminados, 1);
  assert.deepEqual(L.avanzar(r, Number.MAX_VALUE), r);
});

test('tiempo: en las fases sin reloj avanzar no cambia nada', () => {
  for (const e of [
    ...(['configuracion', 'preguntar', 'moneda', 'resultado', 'fin'] as const).map((f) => enFase(f)),
    enFaseTurno2('preguntar'),
    enFaseTurno2('moneda'),
    enFaseTurno2('resultado'),
  ]) {
    assert.deepEqual(L.avanzar(e, 5_000), e, e.fase);
  }
});

test('tiempo: con pasos irregulares el reloj nunca queda negativo y cada tirada se cuenta una vez', () => {
  const azar = semilla(12);
  let e = L.empezar(con(5), azar);
  while (e.fase === 'sorteo') {
    e = L.avanzar(e, 1 + Math.floor(azar() * 100));
    assert.ok(e.restanteMs >= 0);
  }
  for (let t = 0; t < 3; t++) {
    e = L.tirar(L.preguntaRealizada(e), azar);
    assert.equal(e.fase, 'tirando');
    while (e.fase === 'tirando') {
      e = L.avanzar(e, 1 + Math.floor(azar() * 100));
      assert.ok(e.restanteMs >= 0);
    }
    e = L.siguienteTurno(e);
  }
  assert.equal(e.turnosTerminados, 3);
  assert.equal(e.caras + e.cruces, 3);
});

// --- Azar ---------------------------------------------------------------------------------------

test('azar defensivo: empezar con NaN, ±Infinity, −1 y 1 elige siempre a alguien de la lista', () => {
  const e = con(5);
  assert.equal(L.empezar(e, fijo(Number.NaN)).empieza, 1);
  assert.equal(L.empezar(e, fijo(Number.POSITIVE_INFINITY)).empieza, 1);
  assert.equal(L.empezar(e, fijo(Number.NEGATIVE_INFINITY)).empieza, 1);
  assert.equal(L.empezar(e, fijo(-1)).empieza, 1);
  assert.equal(L.empezar(e, fijo(1)).empieza, 5);
  for (let s = 0; s < 50; s++) assert.ok(ids(e).includes(L.empezar(e, semilla(s)).empieza as number));
});

test('azar: empezar consume un valor; tirar tres y solo una vez por turno; el resultado no cambia al avanzar', () => {
  const a = contado(1);
  L.empezar(con(5), a.azar);
  assert.equal(a.n, 1);
  const c = contado(3);
  const t = L.tirar(enFase('moneda'), c.azar);
  assert.equal(c.n, 3);
  L.tirar(t, c.azar);
  assert.equal(c.n, 3);
  const r = L.reanudar(L.pausar(t));
  assert.equal(c.n, 3);
  assert.deepEqual(r.tirada, t.tirada);
  assert.deepEqual(L.avanzar(t, TIRADA.duracionMs).tirada, t.tirada);
});

test('tirar con resultado forzado en el juego respeta el lado y no consume el primer valor', () => {
  const c = contado(3);
  const t = L.tirar(enFase('moneda'), c.azar, 'cruz');
  assert.equal(c.n, 2);
  assert.equal(t.tirada?.resultado, 'cruz');
  assert.equal(L.avanzar(t, TIRADA.duracionMs).cruces, 1);
});

// --- crearPartida y resumen -----------------------------------------------------------------------

test('crearPartida: totalPreguntas raro queda en 0 (o entero); reducir movimiento solo con true', () => {
  for (const n of [-5, 0, Number.NaN, Number.POSITIVE_INFINITY, undefined]) {
    assert.equal(L.crearPartida({ totalPreguntas: n }).totalPreguntas, 0, String(n));
  }
  assert.equal(L.crearPartida({ totalPreguntas: 3.7 }).totalPreguntas, 3);
  assert.equal(L.crearPartida().reducirMovimiento, false);
  assert.equal(L.crearPartida({ reducirMovimiento: true }).reducirMovimiento, true);
});

test('resumen: singular y plural', () => {
  let e = enFase('preguntar', 5);
  e = L.siguienteTurno(turno(e, fijo(0.9)));
  e = turno(e, fijo(0.9));
  assert.equal(L.resumen(e).texto, '2 turnos · 0 caras · 2 cruces');
  const uno = turno(enFase('preguntar'), fijo(0.9));
  assert.equal(L.resumen(uno).texto, '1 turno · 0 caras · 1 cruz');
});

// --- La misma semilla --------------------------------------------------------------------------------

test('misma semilla: dos recorridos con todas las acciones dan estados idénticos paso a paso', () => {
  const recorrido = (s: number) => {
    const azar = semilla(s);
    const pasos: Partida[] = [];
    let e = con(6);
    for (let i = 0; i < 400; i++) {
      const opciones = acciones(e);
      const extra: Array<() => Partida> = [
        () => L.empezar(e, azar),
        () => L.avanzar(e, Math.floor(azar() * 400)),
        () => L.pedirIdea(e, azar),
        () => L.preguntaRealizada(e),
        () => L.tirar(e, azar),
        () => L.siguienteTurno(e),
        () => L.pausar(e),
        () => L.reanudar(e),
        () => (azar() < 0.02 ? L.reiniciar(e) : e),
      ];
      const k = Math.floor(azar() * (opciones.length + extra.length));
      e = k < opciones.length ? opciones[k][1] : extra[k - opciones.length]();
      assert.ok(e.restanteMs >= 0);
      assert.ok(e.turno >= 0);
      pasos.push(e);
    }
    return pasos;
  };
  assert.deepEqual(recorrido(5), recorrido(5));
});

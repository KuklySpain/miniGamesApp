// Ayudas compartidas por las pruebas del juego completo de «La Moneda» (etapa 2). No es un archivo de pruebas.
import type { Azar } from '../../contrato.ts';
import { SORTEO, TIRADA } from '../config.ts';
import * as L from '../logic.ts';
import type { Fase, Partida } from '../logic.ts';

/** Azar con semilla (LCG): misma semilla, misma secuencia. */
export const semilla = (s: number): Azar => () => ((s = (s * 1664525 + 1013904223) % 2 ** 32) / 2 ** 32);
/** Azar que siempre devuelve x. */
export const fijo = (x: number): Azar => () => x;
/** Azar que lanza error si se llama. */
export const prohibido: Azar = () => {
  throw new Error('no se debía consumir azar');
};
/** Azar con semilla que cuenta cuántos valores se han pedido. */
export const contado = (s: number) => {
  const a = semilla(s);
  const c = { n: 0, azar: (): number => (c.n++, a()) };
  return c;
};
/** Object.freeze profundo. */
export const congelar = <T>(x: T): T => {
  if (x && typeof x === 'object' && !Object.isFrozen(x)) {
    for (const v of Object.values(x)) congelar(v);
    Object.freeze(x);
  }
  return x;
};
export const copia = (e: Partida): Partida => structuredClone(e);

export const TOTAL = 200;
export const NOMBRES = ['Ana', 'Luis', 'Marta', 'Pablo', 'Sara', 'Iker', 'Lucía', 'Hugo', 'Nerea', 'Óscar', 'Julia', 'Bruno', 'Extra'];

/** Configuración con los n primeros nombres (ids 1…n). */
export function con(n: number, opciones: { reducirMovimiento?: boolean; totalPreguntas?: number } = {}): Partida {
  let e = L.crearPartida({ totalPreguntas: TOTAL, ...opciones });
  for (const nombre of NOMBRES.slice(0, n)) e = L.anadirJugador(e, nombre).estado;
  return e;
}

/** Configuración con los nombres dados. */
export function conNombres(nombres: string[], opciones: { reducirMovimiento?: boolean; totalPreguntas?: number } = {}): Partida {
  let e = L.crearPartida({ totalPreguntas: TOTAL, ...opciones });
  for (const nombre of nombres) e = L.anadirJugador(e, nombre).estado;
  return e;
}

/** «Partida en turno 1» del SPEC §10: A–E, empezar con azar fijo 0 y avanzar la duración del sorteo. */
export const turno1 = (): Partida => L.avanzar(L.empezar(conNombres(['A', 'B', 'C', 'D', 'E']), fijo(0)), SORTEO.duracionMs);

/** Avanza en pasos de vista (≈ 60 fps). */
export const correr = (e: Partida, ms: number, paso = 16): Partida => {
  for (let t = 0; t < ms; t += paso) e = L.avanzar(e, Math.min(paso, ms - t));
  return e;
};

/** Desde `preguntar`: pregunta realizada, tirar con el azar dado y esperar la tirada; acaba en `resultado`. */
export function turno(e: Partida, azarTirada: Azar): Partida {
  e = L.preguntaRealizada(e);
  e = L.tirar(e, azarTirada);
  return L.avanzar(e, TIRADA.duracionMs);
}

/**
 * Estado en la fase pedida por el camino estándar: sorteo con azar fijo 0 (empieza id 1), turno 1, cara
 * (azar 0,2). `tirando` queda a 500 ms de haber tirado.
 */
export function enFase(fase: Fase, n = 5, opciones: { reducirMovimiento?: boolean } = {}): Partida {
  let e = con(n, opciones);
  if (fase === 'configuracion') return e;
  e = L.empezar(e, fijo(0));
  if (fase === 'sorteo') return e;
  e = L.avanzar(e, SORTEO.duracionMs);
  if (fase === 'preguntar') return e;
  e = L.preguntaRealizada(e);
  if (fase === 'moneda') return e;
  e = L.tirar(e, fijo(0.2));
  e = L.avanzar(e, 500);
  if (fase === 'tirando') return e;
  e = L.avanzar(e, TIRADA.duracionMs);
  if (fase === 'resultado') return e;
  return L.confirmarTerminar(L.pedirTerminar(e));
}

/** Como enFase pero en el turno 2 (para fases del turno: preguntar, moneda, tirando, resultado). */
export function enFaseTurno2(fase: 'preguntar' | 'moneda' | 'tirando' | 'resultado', n = 5): Partida {
  let e = L.siguienteTurno(enFase('resultado', n));
  if (fase === 'preguntar') return e;
  e = L.preguntaRealizada(e);
  if (fase === 'moneda') return e;
  e = L.avanzar(L.tirar(e, fijo(0.9)), 500);
  if (fase === 'tirando') return e;
  return L.avanzar(e, TIRADA.duracionMs);
}

export const FASES: readonly Fase[] = ['configuracion', 'sorteo', 'preguntar', 'moneda', 'tirando', 'resultado', 'fin'];

/** Todas las acciones del juego (salvo pausar, reanudar y reiniciar) sobre e, con su estado resultante. */
export function acciones(e: Partida): Array<[string, Partida]> {
  const ids = [...e.jugadores.map((j) => j.id), 999];
  const r: Array<[string, Partida]> = [
    ['empezar', L.empezar(e, fijo(0.5))],
    ['avanzar', L.avanzar(e, 10_000)],
    ['pedirIdea', L.pedirIdea(e, semilla(1))],
    ['preguntaRealizada', L.preguntaRealizada(e)],
    ['tirar', L.tirar(e, fijo(0.2))],
    ['siguienteTurno', L.siguienteTurno(e)],
    ['pedirTerminar', L.pedirTerminar(e)],
    ['cancelarTerminar', L.cancelarTerminar(e)],
    ['confirmarTerminar', L.confirmarTerminar(e)],
    ['anadirJugador', L.anadirJugador(e, 'Nuevo').estado],
  ];
  for (const id of ids) r.push([`quitarJugador(${id})`, L.quitarJugador(e, id).estado]);
  return r;
}

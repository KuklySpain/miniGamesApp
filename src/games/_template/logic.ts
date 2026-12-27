// Reglas puras de «Toca el objetivo» (ver SPEC.md). Sin DOM, Motion, Date.now, Math.random
// ni temporizadores: el tiempo transcurrido y el azar llegan como parámetros.
// Cada función devuelve un estado nuevo y no modifica el que recibe.
import type { Azar } from '../contrato.ts';
import { REGLAS } from './config.ts';

export type Fase = 'jugando' | 'pausa' | 'fin';

export interface Objetivo {
  x: number;
  y: number;
  /** Milisegundos que le quedan antes de cambiar de sitio. */
  vida: number;
  /** Cuenta los objetivos aparecidos: la vista lo usa para saber cuándo animar uno nuevo. */
  n: number;
}

export interface Estado {
  fase: Fase;
  puntos: number;
  restanteMs: number;
  objetivo: Objetivo;
}

/** Centro al azar, siempre con el círculo entero dentro del tablero. */
function nuevoObjetivo(azar: Azar, n: number): Objetivo {
  const margen = REGLAS.radio;
  const hueco = REGLAS.tablero - 2 * margen;
  return { x: margen + azar() * hueco, y: margen + azar() * hueco, vida: REGLAS.vidaObjetivoMs, n };
}

export function crearEstado(azar: Azar): Estado {
  return { fase: 'jugando', puntos: 0, restanteMs: REGLAS.duracionMs, objetivo: nuevoObjetivo(azar, 1) };
}

/** Pasa el tiempo. Solo cuenta en «jugando». dtMs negativo o no finito se ignora. */
export function avanzar(estado: Estado, dtMs: number, azar: Azar): Estado {
  if (estado.fase !== 'jugando' || !Number.isFinite(dtMs) || dtMs <= 0) return estado;
  const restanteMs = Math.max(0, estado.restanteMs - dtMs);
  if (restanteMs === 0) return { ...estado, restanteMs, fase: 'fin' };
  const vida = estado.objetivo.vida - dtMs;
  const objetivo = vida > 0 ? { ...estado.objetivo, vida } : nuevoObjetivo(azar, estado.objetivo.n + 1);
  return { ...estado, restanteMs, objetivo };
}

/** Toque en coordenadas del tablero (0–100). Acierta si cae dentro del círculo. */
export function tocar(estado: Estado, x: number, y: number, azar: Azar): { estado: Estado; acierto: boolean } {
  if (estado.fase !== 'jugando') return { estado, acierto: false };
  const { objetivo } = estado;
  const acierto = Math.hypot(x - objetivo.x, y - objetivo.y) <= REGLAS.radio;
  if (!acierto) return { estado, acierto };
  return {
    estado: { ...estado, puntos: estado.puntos + REGLAS.puntosAcierto, objetivo: nuevoObjetivo(azar, objetivo.n + 1) },
    acierto,
  };
}

export const pausar = (estado: Estado): Estado => (estado.fase === 'jugando' ? { ...estado, fase: 'pausa' } : estado);
export const reanudar = (estado: Estado): Estado => (estado.fase === 'pausa' ? { ...estado, fase: 'jugando' } : estado);
export const reiniciar = (azar: Azar): Estado => crearEstado(azar);

// Datos fijos y números de las reglas de «Toca el objetivo» (ver SPEC.md).
import type { ConfigJuegoLocal } from '../contrato.ts';

export const config: ConfigJuegoLocal = {
  id: '_template',
  nombre: 'Toca el objetivo',
  icono: 'check',
  controles: 'Toca el círculo antes de que desaparezca.',
  orientacion: 'vertical',
};

export const REGLAS = {
  duracionMs: 30_000,
  tablero: 100,
  radio: 10,
  vidaObjetivoMs: 1_500,
  puntosAcierto: 1,
} as const;

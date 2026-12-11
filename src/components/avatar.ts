import { esc } from './escape';

/** Colores de avatar con texto blanco legible. Cada jugador tiene siempre el mismo. */
const PALETA = ['#D93A3A', '#6B4BC8', '#137A70', '#2F6FCF', '#C42B6B', '#B5600A', '#4D7A12', '#8A3FA0'];

export function colorDe(uid: string): string {
  let h = 0;
  for (const ch of uid) h = (h * 31 + ch.charCodeAt(0)) >>> 0;
  return PALETA[h % PALETA.length];
}

export function avatar(uid: string, nombre: string, extraClass = ''): string {
  return `<span class="avatar ${extraClass}" style="--avatar:${colorDe(uid)}" aria-hidden="true">${esc(
    nombre.charAt(0).toUpperCase() || '?',
  )}</span>`;
}

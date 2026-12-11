import { t } from '../i18n';
import type { GameMeta } from '../games/types';

const NAME_KEY = 'brindis:nombre';

/** El nombre se recuerda solo en este dispositivo para no tener que escribirlo cada vez. */
export function savedName(): string {
  try {
    return localStorage.getItem(NAME_KEY) ?? '';
  } catch {
    return '';
  }
}

export function saveName(name: string): void {
  try {
    localStorage.setItem(NAME_KEY, name.trim());
  } catch {
    /* sin almacenamiento */
  }
}

export function gameChip(meta: GameMeta, top = false): string {
  return `<span class="chip chip--game${top ? ' chip--top' : ''}" style="--game:${meta.color}"><span class="chip__dot" aria-hidden="true"></span>${t(`games.${meta.id}.name`)}</span>`;
}

/** Traduce los códigos de error del módulo de salas (SalaFallo.message). */
export function salaErrorMessage(err: unknown): string {
  const code = err instanceof Error ? err.message : '';
  if (code === 'sin-conexion' || !navigator.onLine) return t('sala.sinConexionTexto');
  if (code === 'no-existe') return t('sala.noExisteTexto');
  return t('sala.errorTexto');
}

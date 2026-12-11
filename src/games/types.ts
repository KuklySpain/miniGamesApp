import type { Cleanup } from '../router';
import type { Sala } from '../realtime/salas';

export type GameId = 'impostor';

export interface GameMeta {
  id: GameId;
  /** multijugador: varios móviles en una sala (QR). local: un solo móvil (aún no hay ninguno). */
  modo: 'multijugador' | 'local';
  color: string;
  minPlayers: number;
  maxPlayers: number;
  /** El anfitrión puede configurar la partida en el lobby. */
  tieneAjustes: boolean;
  /** SVG en línea (390×480) para que herede las fuentes de la página. */
  illustration: string;
  /** Carga perezosa de la interfaz del juego. */
  load: () => Promise<GameModule>;
}

/** Lo que la pantalla de sala le pasa al juego. */
export interface PartidaCtx {
  meta: GameMeta;
  codigo: string;
  yo: string;
  /** Sala actual (se actualiza en tiempo real). */
  sala: () => Sala;
  /** Se llama en cada cambio de la sala (jugadores, anfitrión…). */
  onSala: (fn: (sala: Sala) => void) => () => void;
  /** Muestra u oculta el botón de corona (controles del anfitrión) en la barra superior. */
  setHostButton: (onClick: (() => void) | null) => void;
}

export interface GameModule {
  /** Pantalla de ajustes del lobby (solo anfitrión). Devuelve la limpieza; onDone vuelve al lobby. */
  mountAjustes?: (root: HTMLElement, ctx: PartidaCtx, onDone: () => void) => Cleanup;
  /** Resumen corto de los ajustes guardados, para el lobby. */
  resumenAjustes?: (codigo: string) => Promise<string>;
  /** Partida en curso dentro de la sala. */
  mountPartida: (root: HTMLElement, ctx: PartidaCtx) => Cleanup;
}

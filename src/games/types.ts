import type { Cleanup } from '../router';
import type { Sala } from '../realtime/salas';

export type GameId = 'impostor' | 'palabra' | 'camino';

export interface GameMeta {
  id: GameId;
  /** multijugador: varios móviles en una sala (QR). local: un solo móvil (aún no hay ninguno). */
  modo: 'multijugador' | 'local';
  color: string;
  minPlayers: number;
  maxPlayers: number;
  /** El anfitrión puede configurar la partida en el lobby. */
  tieneAjustes: boolean;
  /** El juego pinta su propio lobby (p. ej. con equipos) en lugar del genérico. */
  lobbyPropio?: boolean;
  /** SVG en línea (390×480) para que herede las fuentes de la página. */
  illustration?: string;
  /** Imagen de portada para el carrusel (en lugar de la ilustración SVG). */
  portada?: string;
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
  /** Salir de la sala (invitados) y volver al menú. */
  salir: () => Promise<void>;
}

export interface GameModule {
  /** Pantalla de ajustes del lobby (solo anfitrión). Devuelve la limpieza; onDone vuelve al lobby. */
  mountAjustes?: (root: HTMLElement, ctx: PartidaCtx, onDone: () => void) => Cleanup;
  /** Resumen corto de los ajustes guardados, para el lobby. */
  resumenAjustes?: (codigo: string) => Promise<string>;
  /** Lobby propio (si meta.lobbyPropio): sala en espera, equipos y ajustes. */
  mountLobby?: (root: HTMLElement, ctx: PartidaCtx) => Cleanup;
  /** Partida en curso dentro de la sala. */
  mountPartida: (root: HTMLElement, ctx: PartidaCtx) => Cleanup;
}

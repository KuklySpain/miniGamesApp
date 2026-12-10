import type { Cleanup } from '../router';

export type GameId =
  | 'yo-nunca'
  | 'verdad-o-reto'
  | 'cultura-chupistica'
  | 'quien-es-mas-probable'
  | 'rey-de-copas'
  | 'ruleta-del-brindis';

export interface GameMeta {
  id: GameId;
  /** multijugador: se juega con varios móviles en una sala (QR). local: un solo móvil. */
  modo: 'multijugador' | 'local';
  color: string;
  minPlayers: number;
  maxPlayers: number;
  /** SVG en línea (390×480) para que herede las fuentes de la página. */
  illustration: string;
  /** Carga perezosa del módulo del juego. */
  load: () => Promise<GameModule>;
}

export interface GameModule {
  /** true si el juego ya se puede jugar. */
  ready: boolean;
  mount: (root: HTMLElement, meta: GameMeta) => Cleanup;
}

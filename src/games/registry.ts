import type { GameId, GameMeta } from './types';
import impostor from '../assets/illustrations/impostor.svg?raw';
import palabra from '../assets/illustrations/palabra.svg?raw';

export const games: GameMeta[] = [
  {
    id: 'impostor',
    modo: 'multijugador',
    color: '#3B2D5E',
    minPlayers: 3,
    maxPlayers: 20,
    tieneAjustes: true,
    illustration: impostor,
    load: () => import('./impostor/ui').then((m) => m.default),
  },
  {
    id: 'palabra',
    modo: 'multijugador',
    color: '#1E6B52',
    minPlayers: 4,
    maxPlayers: 20,
    tieneAjustes: true,
    lobbyPropio: true,
    illustration: palabra,
    load: () => import('./palabra/ui').then((m) => m.default),
  },
];

export function findGame(id: string): GameMeta | undefined {
  return games.find((g) => g.id === (id as GameId));
}

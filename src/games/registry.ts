import type { GameId, GameMeta } from './types';
import impostor from '../assets/illustrations/impostor.svg?raw';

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
];

export function findGame(id: string): GameMeta | undefined {
  return games.find((g) => g.id === (id as GameId));
}

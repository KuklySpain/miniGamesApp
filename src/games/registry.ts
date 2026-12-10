import type { GameId, GameMeta } from './types';
import yoNunca from '../assets/illustrations/yo-nunca.svg?raw';
import verdadOReto from '../assets/illustrations/verdad-o-reto.svg?raw';
import cultura from '../assets/illustrations/cultura-chupistica.svg?raw';
import quien from '../assets/illustrations/quien-es-mas-probable.svg?raw';
import rey from '../assets/illustrations/rey-de-copas.svg?raw';
import ruleta from '../assets/illustrations/ruleta-del-brindis.svg?raw';

export const games: GameMeta[] = [
  { id: 'yo-nunca', modo: 'multijugador', color: '#D93A3A', minPlayers: 3, maxPlayers: 15, illustration: yoNunca, load: () => import('./yo-nunca').then((m) => m.default) },
  { id: 'verdad-o-reto', modo: 'multijugador', color: '#6B4BC8', minPlayers: 3, maxPlayers: 12, illustration: verdadOReto, load: () => import('./verdad-o-reto').then((m) => m.default) },
  { id: 'cultura-chupistica', modo: 'multijugador', color: '#137A70', minPlayers: 2, maxPlayers: 10, illustration: cultura, load: () => import('./cultura-chupistica').then((m) => m.default) },
  { id: 'quien-es-mas-probable', modo: 'multijugador', color: '#2F6FCF', minPlayers: 3, maxPlayers: 12, illustration: quien, load: () => import('./quien-es-mas-probable').then((m) => m.default) },
  { id: 'rey-de-copas', modo: 'multijugador', color: '#B76A00', minPlayers: 3, maxPlayers: 10, illustration: rey, load: () => import('./rey-de-copas').then((m) => m.default) },
  { id: 'ruleta-del-brindis', modo: 'multijugador', color: '#C42B6B', minPlayers: 2, maxPlayers: 12, illustration: ruleta, load: () => import('./ruleta-del-brindis').then((m) => m.default) },
];

export function findGame(id: string): GameMeta | undefined {
  return games.find((g) => g.id === (id as GameId));
}

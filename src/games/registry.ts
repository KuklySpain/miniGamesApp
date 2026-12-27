import type { GameId, GameMeta, JuegoMenu, MetaJuegoLocal } from './types';
import impostor from '../assets/illustrations/impostor.svg?raw';
import palabra from '../assets/illustrations/palabra.svg?raw';
import caminoPortada from '../assets/camino/portada-camino.webp';
import monedaPortada from '../assets/moneda/portada-moneda.webp';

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
  {
    id: 'camino',
    modo: 'multijugador',
    color: '#B4541A',
    minPlayers: 2,
    maxPlayers: 20,
    tieneAjustes: true,
    lobbyPropio: true,
    portada: caminoPortada,
    load: () => import('./camino/ui').then((m) => m.default),
  },
];

/**
 * Juegos de un solo móvil. Para añadir uno: carpeta src/games/<id>/ copiada de _template,
 * entrada aquí y textos games.<id>.* en es.json. La plantilla _template no se registra.
 */
export const juegosLocales: MetaJuegoLocal[] = [
  {
    id: 'moneda',
    modo: 'local',
    color: '#9A6B12',
    portada: monedaPortada,
    load: () =>
      Promise.all([import('./moneda/view.ts'), import('./moneda/config.ts')]).then(([v, c]) => ({
        crear: v.default,
        config: c.config,
      })),
  },
  // {
  //   id: 'mi-juego',
  //   modo: 'local',
  //   color: '#2F6FB5',
  //   load: () =>
  //     Promise.all([import('./mi-juego/view.ts'), import('./mi-juego/config.ts')]).then(([v, c]) => ({
  //       crear: v.default,
  //       config: c.config,
  //     })),
  // },
];

/** Orden del carrusel: primero los de sala, luego los de un móvil. */
export const juegosMenu: JuegoMenu[] = [...games, ...juegosLocales];

export function findJuegoLocal(id: string): MetaJuegoLocal | undefined {
  return juegosLocales.find((g) => g.id === id);
}

export function findGame(id: string): GameMeta | undefined {
  return games.find((g) => g.id === (id as GameId));
}

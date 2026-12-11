// Reglas de El Impostor (docs/juego-impostor.md). Funciones puras, sin red ni DOM:
// las usa el servidor y se prueban en tests/impostor-logica.test.ts.

export type Rol = 'impostor' | 'jugador';
export type Ganador = 'impostores' | 'jugadores';
export type Rng = () => number; // [0, 1)

export interface ConfigImpostor {
  pista: boolean;
  modoImpostores: 'fijo' | 'aleatorio';
  numImpostores: number;
  seConocen: boolean;
  ultimoIntento: boolean;
}

export const CONFIG_POR_DEFECTO: ConfigImpostor = {
  pista: true,
  modoImpostores: 'fijo',
  numImpostores: 1,
  seConocen: true,
  ultimoIntento: true,
};

export const MIN_JUGADORES = 3;
export const MAX_JUGADORES = 20;

/** Nunca más de 2/3 del grupo, y al menos 1. */
export function maxImpostores(jugadores: number): number {
  return Math.max(1, Math.floor((jugadores * 2) / 3));
}

const entero = (rng: Rng, min: number, max: number) => min + Math.floor(rng() * (max - min + 1));

/** Acepta solo campos conocidos y valores válidos; el resto vuelve al valor por defecto. */
export function normalizarConfig(raw: unknown, jugadores = MAX_JUGADORES): ConfigImpostor {
  const c = (raw && typeof raw === 'object' ? raw : {}) as Partial<Record<keyof ConfigImpostor, unknown>>;
  const d = CONFIG_POR_DEFECTO;
  const num = Number.isInteger(c.numImpostores) ? (c.numImpostores as number) : d.numImpostores;
  return {
    pista: typeof c.pista === 'boolean' ? c.pista : d.pista,
    modoImpostores: c.modoImpostores === 'aleatorio' ? 'aleatorio' : 'fijo',
    numImpostores: Math.min(Math.max(1, num), maxImpostores(jugadores)),
    seConocen: typeof c.seConocen === 'boolean' ? c.seConocen : d.seConocen,
    ultimoIntento: typeof c.ultimoIntento === 'boolean' ? c.ultimoIntento : d.ultimoIntento,
  };
}

export function barajar<T>(items: readonly T[], rng: Rng): T[] {
  const a = [...items];
  for (let i = a.length - 1; i > 0; i--) {
    const j = Math.floor(rng() * (i + 1));
    [a[i], a[j]] = [a[j], a[i]];
  }
  return a;
}

/** Reparte roles. El número de impostores respeta el límite de 2/3 en ambos modos. */
export function repartir(jugadores: readonly string[], config: ConfigImpostor, rng: Rng): Record<string, Rol> {
  if (jugadores.length < MIN_JUGADORES) throw new Error('pocos-jugadores');
  const max = maxImpostores(jugadores.length);
  const n = config.modoImpostores === 'aleatorio' ? entero(rng, 1, max) : Math.min(Math.max(1, config.numImpostores), max);
  const orden = barajar(jugadores, rng);
  return Object.fromEntries(orden.map((uid, i) => [uid, i < n ? 'impostor' : 'jugador'])) as Record<string, Rol>;
}

/** Elige una palabra no usada en esta sala; al agotarse el paquete, vuelve a empezar. */
export function elegirPalabra(total: number, usadas: readonly number[], rng: Rng): { indice: number; usadas: number[] } {
  let libres = Array.from({ length: total }, (_, i) => i).filter((i) => !usadas.includes(i));
  let historial = [...usadas];
  if (!libres.length) {
    libres = Array.from({ length: total }, (_, i) => i);
    historial = [];
  }
  const indice = libres[Math.floor(rng() * libres.length)];
  return { indice, usadas: [...historial, indice] };
}

export interface Recuento {
  eliminado: string;
  empate: boolean;
  votos: Record<string, number>;
}

/**
 * Cuenta los votos de los vivos. Solo valen votos a otros jugadores vivos.
 * Empate: se elimina a uno de los más votados al azar.
 */
export function recontar(votos: Record<string, string>, vivos: readonly string[], rng: Rng): Recuento {
  const cuenta: Record<string, number> = {};
  for (const [votante, objetivo] of Object.entries(votos)) {
    if (vivos.includes(votante) && vivos.includes(objetivo) && votante !== objetivo) {
      cuenta[objetivo] = (cuenta[objetivo] ?? 0) + 1;
    }
  }
  const max = Math.max(0, ...Object.values(cuenta));
  const empatados = max > 0 ? Object.keys(cuenta).filter((uid) => cuenta[uid] === max) : [...vivos];
  const eliminado = empatados[Math.floor(rng() * empatados.length)];
  return { eliminado, empate: empatados.length > 1, votos: cuenta };
}

/** Impostores ganan si igualan o superan a los demás; jugadores, si no queda ningún impostor. */
export function comprobarVictoria(roles: Record<string, Rol>, vivos: readonly string[]): Ganador | null {
  const imp = vivos.filter((uid) => roles[uid] === 'impostor').length;
  const resto = vivos.length - imp;
  if (imp === 0) return 'jugadores';
  if (imp >= resto) return 'impostores';
  return null;
}

/** Quién empieza a dar pistas en la ronda. */
export function quienEmpieza(vivos: readonly string[], rng: Rng): string {
  return vivos[Math.floor(rng() * vivos.length)];
}

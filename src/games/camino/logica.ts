// Reglas de El Camino del Borracho (docs/Camino-del-Borracho.md). Funciones puras, sin red ni DOM:
// las usa el servidor y se prueban en tests/camino-logica.test.ts.

export type Equipo = 'naranja' | 'verde';
export type Rng = () => number; // [0, 1)
export type Lado = 'izq' | 'der';

export const EQUIPOS: readonly Equipo[] = ['naranja', 'verde'];
export const rival = (e: Equipo): Equipo => (e === 'naranja' ? 'verde' : 'naranja');

// ---------- Casillas ----------

export type Tipo =
  | 'segura'
  | 'fuerte'
  | 'brindis'
  | 'norma'
  | 'tropiezo'
  | 'resbalon'
  | 'caida'
  | 'siesta'
  | 'ronda'
  | 'jefe';

export const SEGURAS: readonly Tipo[] = ['segura', 'fuerte', 'brindis', 'norma'];
export const MALAS: readonly Tipo[] = ['tropiezo', 'resbalon', 'caida', 'siesta', 'ronda', 'jefe'];
export const TIPOS: readonly Tipo[] = [...SEGURAS, ...MALAS];
export const esSegura = (t: Tipo) => SEGURAS.includes(t);

/** Mapa inicial: 50 % seguras y 50 % malas (sección 4). */
export const PROB_INICIAL: Record<Tipo, number> = {
  segura: 35,
  norma: 3,
  fuerte: 8,
  brindis: 4,
  tropiezo: 15,
  resbalon: 12,
  siesta: 8,
  caida: 6,
  ronda: 5,
  jefe: 4,
};

/** Nuevo sorteo de una casilla mala ya pisada: 30 % seguras y 70 % malas. */
export const PROB_RESORTEO: Record<Tipo, number> = {
  segura: 21,
  norma: 2,
  fuerte: 5,
  brindis: 2,
  tropiezo: 22,
  resbalon: 18,
  siesta: 12,
  caida: 9,
  ronda: 5,
  jefe: 4,
};

/** Tragos por defecto (sección 3). En Norma, por cada incumplimiento; en Trago del jefe, los del elegido. */
export const TRAGOS_POR_DEFECTO: Record<Tipo, number> = {
  segura: 1,
  fuerte: 2,
  brindis: 1,
  norma: 1,
  tropiezo: 1,
  resbalon: 1,
  caida: 3,
  siesta: 1,
  ronda: 1,
  jefe: 1,
};

/** Quién bebe al pisar cada casilla: el rival, el propio equipo, los dos o el jugador elegido. */
export const QUIEN_BEBE: Record<Tipo, 'rival' | 'propio' | 'ambos' | 'elegido' | 'nadie'> = {
  segura: 'rival',
  fuerte: 'rival',
  brindis: 'ambos',
  norma: 'nadie', // el rival recibe una norma: bebe solo si la incumple
  tropiezo: 'propio',
  resbalon: 'propio',
  caida: 'propio',
  siesta: 'propio',
  ronda: 'ambos',
  jefe: 'elegido',
};

export function sortear(prob: Record<Tipo, number>, rng: Rng): Tipo {
  const total = TIPOS.reduce((s, t) => s + prob[t], 0);
  let x = rng() * total;
  for (const t of TIPOS) {
    x -= prob[t];
    if (x < 0) return t;
  }
  return TIPOS[TIPOS.length - 1];
}

// ---------- Configuración ----------

export const MIN_NIVELES = 1;
export const MAX_NIVELES = 6;
export const MAX_TRAGOS = 10;
export const MAX_NORMAS = 40;
export const MAX_LARGO_NORMA = 80;
export const MIN_JUGADORES = 2;
export const MIN_POR_EQUIPO = 1;
export const MAX_JUGADORES = 20;

/** Segundos de votación (fija), de avance automático y para que el rival elija en el Trago del jefe. */
export const T_VOTACION = 15;
export const T_AUTOMATICO = 3;
export const T_JEFE = 30;

export const NORMAS_POR_DEFECTO: readonly string[] = [
  'Brindar antes de cada trago',
  'Prohibido decir «no»',
  'Beber con la mano izquierda',
  'Hablar sin enseñar los dientes',
  'Prohibido señalar con el dedo',
  'Prohibido decir nombres propios',
  'Decir «salud» antes de hablar',
  'Prohibido decir la palabra «beber»',
];

export interface ConfigCamino {
  niveles: number;
  tragos: Record<Tipo, number>;
  normas: string[];
}

export const CONFIG_POR_DEFECTO: ConfigCamino = {
  niveles: 3,
  tragos: { ...TRAGOS_POR_DEFECTO },
  normas: [...NORMAS_POR_DEFECTO],
};

const entre = (n: unknown, min: number, max: number, def: number) =>
  Number.isInteger(n) ? Math.min(max, Math.max(min, n as number)) : def;

/** Limpia una norma escrita a mano: espacios de sobra y largo máximo. */
export const limpiarNorma = (s: unknown) =>
  typeof s === 'string' ? s.replace(/\s+/g, ' ').trim().slice(0, MAX_LARGO_NORMA) : '';

/** Acepta solo campos conocidos y valores válidos; el resto vuelve al valor por defecto. */
export function normalizarConfig(raw: unknown): ConfigCamino {
  const c = (raw && typeof raw === 'object' ? raw : {}) as Partial<Record<keyof ConfigCamino, unknown>>;
  const t = (c.tragos && typeof c.tragos === 'object' ? c.tragos : {}) as Record<string, unknown>;
  const normas = Array.isArray(c.normas)
    ? [...new Set(c.normas.map(limpiarNorma).filter(Boolean))].slice(0, MAX_NORMAS)
    : [...NORMAS_POR_DEFECTO];
  return {
    niveles: entre(c.niveles, MIN_NIVELES, MAX_NIVELES, CONFIG_POR_DEFECTO.niveles),
    tragos: Object.fromEntries(TIPOS.map((k) => [k, entre(t[k], 0, MAX_TRAGOS, TRAGOS_POR_DEFECTO[k])])) as Record<Tipo, number>,
    normas,
  };
}

// ---------- Equipos ----------

export const miembros = (equipos: Record<string, Equipo>, equipo: Equipo, presentes: readonly string[]) =>
  presentes.filter((uid) => equipos[uid] === equipo);

/** Equipo para quien entra: el que tiene menos jugadores presentes; si empatan, al azar. */
export function equipoParaNuevo(equipos: Record<string, Equipo>, presentes: readonly string[], rng: Rng): Equipo {
  const n = miembros(equipos, 'naranja', presentes).length;
  const v = miembros(equipos, 'verde', presentes).length;
  if (n !== v) return n < v ? 'naranja' : 'verde';
  return rng() < 0.5 ? 'naranja' : 'verde';
}

/** null si se puede empezar; si no, el motivo. */
export function motivoNoEmpezar(equipos: Record<string, Equipo>, presentes: readonly string[]): string | null {
  if (presentes.length < MIN_JUGADORES) return 'pocos-jugadores';
  if (presentes.length > MAX_JUGADORES) return 'demasiados-jugadores';
  if (EQUIPOS.some((e) => miembros(equipos, e, presentes).length < MIN_POR_EQUIPO)) return 'equipos-incompletos';
  return null;
}

// ---------- Mapa en rombo ----------

/** Casilla del mapa: fila (0 = Inicio, 2N = FIN) y posición dentro de la fila. */
export interface Pos {
  f: number;
  c: number;
}

export const INICIO: Pos = { f: 0, c: 0 };
export const numFilas = (n: number) => 2 * n + 1;
export const numPasos = (n: number) => 2 * n;
export const numCasillas = (n: number) => (n + 1) ** 2;
/** Casillas de la fila f: 1, 2, …, N+1, …, 2, 1. */
export const ancho = (n: number, f: number) => (f <= n ? f + 1 : 2 * n - f + 1);
export const esFin = (n: number, p: Pos) => p.f === 2 * n;
export const clave = (p: Pos) => `${p.f}-${p.c}`;
export const iguales = (a: Pos, b: Pos) => a.f === b.f && a.c === b.c;

/**
 * Casillas a las que se puede ir desde p, de izquierda a derecha.
 * Al ensanchar, i conecta con i e i+1; al estrechar, con i−1 e i (los bordes solo tienen una salida).
 */
export function salidas(n: number, p: Pos): Pos[] {
  if (p.f >= 2 * n) return [];
  const f = p.f + 1;
  const cols = p.f < n ? [p.c, p.c + 1] : [p.c - 1, p.c];
  return cols.filter((c) => c >= 0 && c < ancho(n, f)).map((c) => ({ f, c }));
}

/** Destino al elegir un lado. Con una sola salida, cualquier lado lleva a ella. */
export function destino(n: number, p: Pos, lado: Lado): Pos | null {
  const s = salidas(n, p);
  if (!s.length) return null;
  return s.length === 1 ? s[0] : s[lado === 'izq' ? 0 : 1];
}

/** Todas las casillas con tipo (todas menos Inicio y FIN). */
export function casillasConTipo(n: number): Pos[] {
  const out: Pos[] = [];
  for (let f = 1; f < 2 * n; f++) for (let c = 0; c < ancho(n, f); c++) out.push({ f, c });
  return out;
}

/** Mapa nuevo de un equipo: cada casilla con un tipo oculto según las probabilidades iniciales. */
export function generarMapa(n: number, rng: Rng): Record<string, Tipo> {
  return Object.fromEntries(casillasConTipo(n).map((p) => [clave(p), sortear(PROB_INICIAL, rng)]));
}

// ---------- Votación ----------

/** Gana el lado con más votos; si empatan o nadie vota, al azar. */
export function elegirLado(votos: Record<string, Lado>, rng: Rng): { lado: Lado; azar: boolean } {
  let izq = 0;
  let der = 0;
  for (const v of Object.values(votos)) {
    if (v === 'izq') izq++;
    else if (v === 'der') der++;
  }
  if (izq !== der) return { lado: izq > der ? 'izq' : 'der', azar: false };
  return { lado: rng() < 0.5 ? 'izq' : 'der', azar: true };
}

// ---------- Efecto de pisar una casilla ----------

/**
 * Aplica la casilla pisada al camino del equipo (lista de casillas desde Inicio; la última es donde está).
 * Seguras: avanza. Tropiezo, Siesta, Ronda general y Trago del jefe: se queda.
 * Resbalón: vuelve a la casilla de la que venía. Caída: vuelve a Inicio.
 */
export function aplicarCasilla(camino: readonly Pos[], pisada: Pos, tipo: Tipo): Pos[] {
  const c = camino.length ? [...camino] : [INICIO];
  if (esSegura(tipo)) return [...c, pisada];
  if (tipo === 'resbalon') return c.length > 1 ? c.slice(0, -1) : c;
  if (tipo === 'caida') return [INICIO];
  return c;
}

/** Saca una norma al azar, mejor una que el equipo aún no tenga. */
export function elegirNorma(lista: readonly string[], activas: readonly string[], rng: Rng): string {
  const base = lista.length ? lista : NORMAS_POR_DEFECTO;
  const nuevas = base.filter((x) => !activas.includes(x));
  const de = nuevas.length ? nuevas : base;
  return de[Math.floor(rng() * de.length)];
}

/** Tragos que bebe cada parte al pisar una casilla (el «elegido» del Trago del jefe va aparte). */
export function tragosDe(tipo: Tipo, config: ConfigCamino): { propio: number; rival: number; elegido: number } {
  const n = config.tragos[tipo] ?? TRAGOS_POR_DEFECTO[tipo];
  const q = QUIEN_BEBE[tipo];
  return {
    propio: q === 'propio' || q === 'ambos' ? n : 0,
    rival: q === 'rival' || q === 'ambos' ? n : 0,
    elegido: q === 'elegido' ? n : 0,
  };
}

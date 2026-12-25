// Reglas de Palabra Prohibida (docs/juego-PalabraProhibida.md). Funciones puras, sin red ni DOM:
// las usa el servidor y se prueban en tests/palabra-logica.test.ts.

export type Equipo = 'rojo' | 'azul';
export type Dificultad = 'facil' | 'media' | 'dificil';
/** Tipo de tarjeta: una dificultad o «mímica» (se representa solo con gestos, marco dorado). */
export type TipoCarta = Dificultad | 'mimica';
export const TIPOS: readonly TipoCarta[] = ['facil', 'media', 'dificil', 'mimica'];
/** Combinado mezcla al menos dos tipos: con uno solo no habría nada que combinar. */
export const MIN_MEZCLA = 2;
export type Rng = () => number; // [0, 1)

export const EQUIPOS: readonly Equipo[] = ['rojo', 'azul'];
export const rival = (e: Equipo): Equipo => (e === 'rojo' ? 'azul' : 'rojo');

export interface ConfigPalabra {
  rondas: number;
  tiempo: 30 | 60 | 90;
  dificultad: Dificultad;
  pasos: number;
  /** Mezcla los tipos elegidos en «mezcla» (fácil 1 punto, media 2, difícil 3, mímica 1). Desactiva dificultad y mímica. */
  combinado: boolean;
  /** Tipos que entran en Combinado (mínimo MIN_MEZCLA). */
  mezcla: TipoCarta[];
  /** El descriptor se elige al azar entre quienes aún no han jugado, en lugar de votarlo. */
  azar: boolean;
  /** Solo tarjetas de mímica (1 punto). Desactiva la dificultad. Con combinado no se usa. */
  mimica: boolean;
}

export const CONFIG_POR_DEFECTO: ConfigPalabra = {
  rondas: 3,
  tiempo: 60,
  dificultad: 'media',
  pasos: 1,
  combinado: false,
  mezcla: [...TIPOS],
  azar: true,
  mimica: false,
};

export const MIN_JUGADORES = 4;
export const MIN_POR_EQUIPO = 2;
export const MAX_JUGADORES = 20;
export const MAX_RONDAS = 10;
export const MAX_PASOS = 5;
export const TIEMPOS = [30, 60, 90] as const;
export const PROHIBIDAS: Record<Dificultad, number> = { facil: 4, media: 5, dificil: 6 };

/** Segundos para votar al descriptor, para pulsar «Listo» y de cuenta atrás. */
export const T_ELECCION = 20;
export const T_LISTO = 15;
export const T_CUENTA = 3;

const entre = (n: unknown, min: number, max: number, def: number) =>
  Number.isInteger(n) ? Math.min(max, Math.max(min, n as number)) : def;

/** Tipos válidos, sin repetir y en orden; si no llegan al mínimo, entran todos. */
function normalizarMezcla(raw: unknown): TipoCarta[] {
  const lista = Array.isArray(raw) ? TIPOS.filter((x) => raw.includes(x)) : [];
  return lista.length >= MIN_MEZCLA ? lista : [...TIPOS];
}

/** Quita o añade un tipo a la mezcla. No deja bajar del mínimo. */
export function alternarMezcla(mezcla: readonly TipoCarta[], tipo: TipoCarta): TipoCarta[] {
  const nueva = TIPOS.filter((x) => (x === tipo ? !mezcla.includes(x) : mezcla.includes(x)));
  return nueva.length >= MIN_MEZCLA ? nueva : [...mezcla];
}

/** Acepta solo campos conocidos y valores válidos; el resto vuelve al valor por defecto. */
export function normalizarConfig(raw: unknown): ConfigPalabra {
  const c = (raw && typeof raw === 'object' ? raw : {}) as Partial<Record<keyof ConfigPalabra, unknown>>;
  const d = CONFIG_POR_DEFECTO;
  return {
    rondas: entre(c.rondas, 1, MAX_RONDAS, d.rondas),
    tiempo: (TIEMPOS as readonly unknown[]).includes(c.tiempo) ? (c.tiempo as ConfigPalabra['tiempo']) : d.tiempo,
    dificultad: c.dificultad === 'facil' || c.dificultad === 'dificil' || c.dificultad === 'media' ? c.dificultad : d.dificultad,
    pasos: entre(c.pasos, 0, MAX_PASOS, d.pasos),
    combinado: c.combinado === true,
    mezcla: normalizarMezcla(c.mezcla),
    azar: typeof c.azar === 'boolean' ? c.azar : d.azar,
    mimica: c.mimica === true,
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

export const miembros = (equipos: Record<string, Equipo>, equipo: Equipo, presentes: readonly string[]) =>
  presentes.filter((uid) => equipos[uid] === equipo);

/** Equipo para quien entra: el que tiene menos jugadores presentes; si empatan, al azar. */
export function equipoParaNuevo(equipos: Record<string, Equipo>, presentes: readonly string[], rng: Rng): Equipo {
  const rojo = miembros(equipos, 'rojo', presentes).length;
  const azul = miembros(equipos, 'azul', presentes).length;
  if (rojo !== azul) return rojo < azul ? 'rojo' : 'azul';
  return rng() < 0.5 ? 'rojo' : 'azul';
}

/** null si se puede empezar; si no, el motivo. */
export function motivoNoEmpezar(equipos: Record<string, Equipo>, presentes: readonly string[]): string | null {
  if (presentes.length < MIN_JUGADORES) return 'pocos-jugadores';
  if (presentes.length > MAX_JUGADORES) return 'demasiados-jugadores';
  if (EQUIPOS.some((e) => miembros(equipos, e, presentes).length < MIN_POR_EQUIPO)) return 'equipos-incompletos';
  return null;
}

/** Turno t (desde 0): cada ronda juega primero el Equipo Rojo y después el Azul. */
export const turnoInfo = (t: number) => ({ ronda: Math.floor(t / 2) + 1, equipo: (t % 2 === 0 ? 'rojo' : 'azul') as Equipo });
export const totalTurnos = (rondas: number) => rondas * 2;

/**
 * Candidatos a describir: los miembros presentes que no han jugado todavía en este ciclo.
 * Si ya han jugado todos, vuelven a estar todos disponibles. Los «saltados» (no pulsaron Listo)
 * quedan fuera mientras haya alguien más.
 */
export function disponibles(
  miembrosPresentes: readonly string[],
  jugaron: Record<string, true> | undefined,
  saltados: Record<string, true> | undefined,
): { lista: string[]; nuevoCiclo: boolean } {
  const sinSaltar = miembrosPresentes.filter((u) => !saltados?.[u]);
  const base = sinSaltar.length ? sinSaltar : [...miembrosPresentes];
  const libres = base.filter((u) => !jugaron?.[u]);
  return libres.length ? { lista: libres, nuevoCiclo: false } : { lista: base, nuevoCiclo: true };
}

/** El más votado entre los candidatos; empate o sin votos: al azar entre los empatados o todos. */
export function elegirDescriptor(votos: Record<string, string>, candidatos: readonly string[], rng: Rng): string {
  const cuenta: Record<string, number> = {};
  for (const objetivo of Object.values(votos)) {
    if (candidatos.includes(objetivo)) cuenta[objetivo] = (cuenta[objetivo] ?? 0) + 1;
  }
  const max = Math.max(0, ...Object.values(cuenta));
  const empatados = max > 0 ? candidatos.filter((u) => cuenta[u] === max) : [...candidatos];
  return empatados[Math.floor(rng() * empatados.length)];
}

/** ¿Se usa el ajuste de dificultad? Combinado y mímica lo desactivan. */
export const usaDificultad = (c: ConfigPalabra) => !c.combinado && !c.mimica;

/** Tipos de tarjeta que entran en el mazo según los ajustes. */
export function tiposEnJuego(c: ConfigPalabra): TipoCarta[] {
  if (c.combinado) return normalizarMezcla(c.mezcla);
  return c.mimica ? ['mimica'] : [c.dificultad];
}

export const PUNTOS_COMBINADO: Record<TipoCarta, number> = { facil: 1, media: 2, dificil: 3, mimica: 1 };

/** Puntos de un acierto: en combinado dependen del tipo; si no, siempre 1. */
export const puntosCarta = (c: ConfigPalabra, tipo: TipoCarta) => (c.combinado ? PUNTOS_COMBINADO[tipo] : 1);

export type Jugada = 'acierto' | 'pase' | 'penal' | 'tiempo';

/**
 * Acierto: suma lo que vale la tarjeta. Pasar con pasos: gasta un paso.
 * Pasar sin pasos: −1 (se puede quedar en negativo).
 */
export function aplicarCarta(
  estado: { puntos: number; pasos: number },
  accion: 'acierto' | 'pasar',
  valor = 1,
): { puntos: number; pasos: number; jugada: Jugada; valor: number } {
  if (accion === 'acierto') return { puntos: estado.puntos + valor, pasos: estado.pasos, jugada: 'acierto', valor };
  if (estado.pasos > 0) return { puntos: estado.puntos, pasos: estado.pasos - 1, jugada: 'pase', valor: 0 };
  return { puntos: estado.puntos - 1, pasos: 0, jugada: 'penal', valor: -1 };
}

export const totalEquipo = (porRonda: Record<string, number> | undefined) =>
  Object.values(porRonda ?? {}).reduce((a, b) => a + b, 0);

export function ganador(puntos: Partial<Record<Equipo, Record<string, number>>>): Equipo | 'empate' {
  const r = totalEquipo(puntos.rojo);
  const a = totalEquipo(puntos.azul);
  return r === a ? 'empate' : r > a ? 'rojo' : 'azul';
}

/** Saca la siguiente carta del mazo; si se agota, se baraja de nuevo sin repetir la última. */
export function siguienteCarta<T>(mazo: readonly T[], todas: readonly T[], ultima: T | null, rng: Rng) {
  let resto = [...mazo];
  if (!resto.length) {
    resto = barajar(todas.filter((c) => c !== ultima), rng);
    if (!resto.length) resto = [...todas];
  }
  const carta = resto.pop()!;
  return { carta, mazo: resto };
}

// Reglas puras de «La Moneda» (ver SPEC.md). Etapa 1: la tirada y una mini máquina de tirada
// para el banco de pruebas. Sin DOM, Motion, Date.now, Math.random ni temporizadores: el tiempo
// transcurrido y el azar llegan como parámetros. Cada función devuelve un estado nuevo y no
// modifica el que recibe; una acción no permitida devuelve el mismo estado.
//
// planearTirada, duracionTirada, momentoCaida y trayectoria son las piezas que reutilizará el
// juego completo (etapa 2) en su `tirar`.
import type { Azar } from '../contrato.ts';
import { JUGADORES, SORTEO, TIRADA } from './config.ts';

export type Lado = 'cara' | 'cruz';

/** Lo que decide la lógica al tirar, antes de cualquier animación. */
export interface PlanTirada {
  resultado: Lado;
  /** Vueltas completas: 5, 6 o 7. */
  vueltas: number;
  /** Altura máxima del vuelo en unidades de la escena: [90, 130). */
  altura: number;
  /** rotateX final en grados: vueltas × 360 (cara) o vueltas × 360 + 180 (cruz). */
  giroFinal: number;
}

/** Valor de azar defensivo: no finito → 0; limitado a [0, 0,999999]. */
export function valorAzar(azar: Azar): number {
  const v = azar();
  if (!Number.isFinite(v)) return 0;
  return Math.min(TIRADA.azarMax, Math.max(0, v));
}

const esLado = (x: unknown): x is Lado => x === 'cara' || x === 'cruz';

/**
 * Decide la tirada. Orden del azar: 1.º resultado, 2.º vueltas, 3.º altura.
 * Con resultado forzado (banco de pruebas) no se consume el 1.º.
 */
export function planearTirada(azar: Azar, forzado?: Lado): PlanTirada {
  const resultado: Lado = esLado(forzado) ? forzado : valorAzar(azar) < TIRADA.probCara ? 'cara' : 'cruz';
  const vueltas = TIRADA.vueltasMin + Math.floor(valorAzar(azar) * TIRADA.vueltasOpciones);
  const altura = TIRADA.alturaMin + valorAzar(azar) * TIRADA.alturaRango;
  const giroFinal = vueltas * 360 + (resultado === 'cruz' ? TIRADA.giroCruz : 0);
  return { resultado, vueltas, altura, giroFinal };
}

/** Lado que se ve con un giro rotateX dado (en grados). */
export function ladoVisible(giro: number): Lado {
  const m = ((giro % 360) + 360) % 360;
  return m > 90 && m < 270 ? 'cruz' : 'cara';
}

/** Duración de la tirada: 2 200 ms, o 300 ms con «reducir movimiento». */
export const duracionTirada = (reducirMovimiento: boolean): number =>
  reducirMovimiento ? TIRADA.duracionReducidaMs : TIRADA.duracionMs;

/** Cuándo toca el suelo la moneda (sonido y vibración de caída): 1 300 ms, o 300 ms reducido. */
export const momentoCaida = (reducirMovimiento: boolean): number =>
  reducirMovimiento ? TIRADA.duracionReducidaMs : TIRADA.vueloMs;

/** Instantes de los dos rebotes contra el suelo (tras la caída), para sonidos más suaves. */
export const momentosRebote = (): number[] => [
  TIRADA.vueloMs + TIRADA.rebote1.ms,
  TIRADA.vueloMs + TIRADA.rebote1.ms + TIRADA.rebote2.ms,
];

// ---------------------------------------------------------------------------------------------
// Trayectoria: los fotogramas clave que anima la vista. Pura y comprobable.

/** Cómo se llega a un fotograma desde el anterior. */
export type Curva = 'lineal' | 'frenando' | 'acelerando' | 'suave';

export interface FotogramaAlto {
  ms: number;
  /** Altura sobre el suelo en unidades (positiva hacia arriba). */
  altura: number;
  escala: number;
  /** Curva del tramo que termina en este fotograma (en el primero no se usa). */
  curva: Curva;
}

export interface FotogramaGiro {
  ms: number;
  /** rotateX en grados. */
  giro: number;
  curva: Curva;
}

export interface Trayectoria {
  duracionMs: number;
  alto: FotogramaAlto[];
  giro: FotogramaGiro[];
}

/**
 * Vuelo (sube frenando, baja acelerando, giro lineal), dos rebotes, balanceo y suspense, con los
 * tiempos de SPEC §2.6. El último fotograma de giro es siempre el giro final: nunca hay salto.
 */
export function trayectoria(plan: PlanTirada): Trayectoria {
  const H = plan.altura;
  const G = plan.giroFinal;
  const { picoMs, vueloMs, escalaPico, rebote1, rebote2, balanceoMs, balanceoDesvios, duracionMs } = TIRADA;
  const r1 = vueloMs + rebote1.ms;
  const r2 = r1 + rebote2.ms;
  const alto: FotogramaAlto[] = [
    { ms: 0, altura: 0, escala: 1, curva: 'lineal' },
    { ms: picoMs, altura: H, escala: escalaPico, curva: 'frenando' },
    { ms: vueloMs, altura: 0, escala: 1, curva: 'acelerando' },
    { ms: vueloMs + rebote1.ms / 2, altura: rebote1.factor * H, escala: 1, curva: 'frenando' },
    { ms: r1, altura: 0, escala: 1, curva: 'acelerando' },
    { ms: r1 + rebote2.ms / 2, altura: rebote2.factor * H, escala: 1, curva: 'frenando' },
    { ms: r2, altura: 0, escala: 1, curva: 'acelerando' },
    { ms: duracionMs, altura: 0, escala: 1, curva: 'lineal' },
  ];
  const paso = balanceoMs / balanceoDesvios.length;
  const giro: FotogramaGiro[] = [
    { ms: 0, giro: 0, curva: 'lineal' },
    { ms: vueloMs, giro: G, curva: 'lineal' },
    { ms: r2, giro: G, curva: 'lineal' },
    ...balanceoDesvios.map((d, i): FotogramaGiro => ({ ms: r2 + paso * (i + 1), giro: G + d, curva: 'suave' })),
    { ms: duracionMs, giro: G, curva: 'lineal' },
  ];
  return { duracionMs, alto, giro };
}

// ---------------------------------------------------------------------------------------------
// Mini máquina de tirada del banco de pruebas (etapa 1).

export type FaseBanco = 'espera' | 'vuelo' | 'resultado';

export interface Banco {
  fase: FaseBanco;
  pausado: boolean;
  reducirMovimiento: boolean;
  /** La tirada en curso o la última (null en la espera). */
  tirada: PlanTirada | null;
  /** Duración de la tirada en curso (fijada al tirar). */
  duracionMs: number;
  /** Lo que le queda al vuelo; 0 fuera del vuelo. */
  restanteMs: number;
  /** Tiradas empezadas: la vista lo usa para saber cuándo animar una nueva. */
  tiradas: number;
  caras: number;
  cruces: number;
}

export function crearBanco(opciones: { reducirMovimiento?: boolean } = {}): Banco {
  return {
    fase: 'espera',
    pausado: false,
    reducirMovimiento: opciones.reducirMovimiento === true,
    tirada: null,
    duracionMs: 0,
    restanteMs: 0,
    tiradas: 0,
    caras: 0,
    cruces: 0,
  };
}

/** Lo que lleva de vuelo la tirada en curso. */
export const transcurridoMs = (b: Banco): number => (b.fase === 'vuelo' ? b.duracionMs - b.restanteMs : b.duracionMs);

/** Tira solo en la espera y sin pausa. Una segunda llamada (en vuelo o en el resultado) no hace nada. */
export function tirarBanco(b: Banco, azar: Azar, forzado?: Lado): Banco {
  if (b.fase !== 'espera' || b.pausado) return b;
  const duracionMs = duracionTirada(b.reducirMovimiento);
  return {
    ...b,
    fase: 'vuelo',
    tirada: planearTirada(azar, forzado),
    duracionMs,
    restanteMs: duracionMs,
    tiradas: b.tiradas + 1,
  };
}

/** El vuelo termina: resultado, tiempo a 0 y se cuenta la cara o la cruz. */
function aterrizar(b: Banco): Banco {
  if (!b.tirada) return b;
  const cara = b.tirada.resultado === 'cara';
  return {
    ...b,
    fase: 'resultado',
    restanteMs: 0,
    caras: b.caras + (cara ? 1 : 0),
    cruces: b.cruces + (cara ? 0 : 1),
  };
}

/** Pasa el tiempo del vuelo. ms ≤ 0 o no finito, en pausa o fuera del vuelo: no cambia nada. */
export function avanzarBanco(b: Banco, ms: number): Banco {
  if (b.fase !== 'vuelo' || b.pausado || !Number.isFinite(ms) || ms <= 0) return b;
  const restanteMs = Math.max(0, b.restanteMs - ms);
  return restanteMs === 0 ? aterrizar(b) : { ...b, restanteMs };
}

export const pausarBanco = (b: Banco): Banco => (b.pausado ? b : { ...b, pausado: true });

/** Al reanudar en vuelo se pasa directamente al resultado ya decidido, sin consumir azar. */
export function reanudarBanco(b: Banco): Banco {
  if (!b.pausado) return b;
  const sigue = { ...b, pausado: false };
  return b.fase === 'vuelo' ? aterrizar(sigue) : sigue;
}

/** «Otra vez»: de vuelta a la espera. No durante el vuelo ni en pausa. */
export function otraVezBanco(b: Banco): Banco {
  if (b.pausado || b.fase === 'vuelo' || (b.fase === 'espera' && !b.tirada)) return b;
  return { ...b, fase: 'espera', tirada: null, duracionMs: 0, restanteMs: 0 };
}

/** Interruptor «Reducir movimiento» (simula la preferencia del sistema). No durante el vuelo. */
export function cambiarReducirBanco(b: Banco, reducirMovimiento: boolean): Banco {
  if (b.fase === 'vuelo' || b.reducirMovimiento === reducirMovimiento) return b;
  return { ...b, reducirMovimiento };
}

/** Banco nuevo con los contadores a 0, conservando el ajuste de «reducir movimiento». */
export const reiniciarBanco = (b: Banco): Banco => crearBanco({ reducirMovimiento: b.reducirMovimiento });

// =============================================================================================
// Etapa 2: el juego completo (SPEC §2, §3 y §5). Mismas reglas: puro, sin modificar lo recibido.
// La app solo sortea quién empieza: quién pregunta, a quién y a quién se señala lo gestiona el grupo
// fuera del móvil. La regla de no repetir es solo un aviso en pantalla (pantallaPregunta).

export type Fase = 'configuracion' | 'sorteo' | 'preguntar' | 'moneda' | 'tirando' | 'resultado' | 'fin';

export interface Jugador {
  id: number;
  /** Nombre limpio tal como lo escribieron (con tildes y mayúsculas). */
  nombre: string;
}

export type ErrorJugador = 'vacio' | 'largo' | 'repetido' | 'lleno' | 'fase';

export interface Partida {
  fase: Fase;
  pausado: boolean;
  confirmandoFin: boolean;
  reducirMovimiento: boolean;
  /** Número de preguntas sugeridas (N). La lógica no conoce el archivo. */
  totalPreguntas: number;
  jugadores: Jugador[];
  /** Id del próximo jugador: nunca se reutiliza dentro de la misma montura. */
  siguienteId: number;
  turno: number;
  /** Id del jugador sorteado para empezar (null hasta el sorteo). */
  empieza: number | null;
  tirada: PlanTirada | null;
  /** Tiempo que le queda a la fase con reloj (sorteo o tirando); 0 en las demás. */
  restanteMs: number;
  /** Turnos que llegaron a `resultado`. */
  turnosTerminados: number;
  caras: number;
  cruces: number;
  /** Mazo de ideas: permutación de 0…N−1 (vacío hasta la primera idea). */
  mazo: number[];
  /** Siguiente posición del mazo. */
  posMazo: number;
  /** Última idea mostrada (para no repetirla al barajar de nuevo). */
  ultimaIdea: number | null;
  /** Idea visible en `preguntar` (índice de la pregunta) o null. */
  idea: number | null;
}

export interface ResultadoJugador {
  estado: Partida;
  error?: ErrorJugador;
}

export interface Resumen {
  turnos: number;
  caras: number;
  cruces: number;
  texto: string;
}

/** Lo que muestra la pantalla de `preguntar`: el nombre (solo turno 1) y si va el aviso (turno ≥ 2). */
export interface PantallaPregunta {
  nombre: string | null;
  aviso: boolean;
}

/** Quita los espacios de los extremos y junta los seguidos en uno. */
export const normalizarNombre = (texto: string): string => String(texto).trim().replace(/\s+/g, ' ');

/** Clave para comparar nombres: minúsculas, sin tildes ni diéresis (ñ → n) y espacios juntos. */
export const claveNombre = (texto: string): string =>
  normalizarNombre(texto).toLowerCase().normalize('NFD').replace(/\p{M}/gu, '');

const largoNombre = (nombre: string): number => Array.from(nombre).length;

const FASES_TERMINABLES: readonly Fase[] = ['sorteo', 'preguntar', 'moneda', 'resultado'];

/** Puede actuar: sin pausa ni confirmación abierta, y no en el fin. */
const activa = (e: Partida): boolean => !e.pausado && !e.confirmandoFin && e.fase !== 'fin';

/** Se pueden añadir o quitar jugadores ahora: solo en la configuración, sin pausa. */
export const puedeEditarJugadores = (e: Partida): boolean => activa(e) && e.fase === 'configuracion';

/** Índice floor(azar() × n) defensivo, siempre en 0…n−1. */
const indiceAzar = (azar: Azar, n: number): number => Math.floor(valorAzar(azar) * n);

export function crearPartida(opciones: { totalPreguntas?: number; reducirMovimiento?: boolean } = {}): Partida {
  const n = opciones.totalPreguntas;
  return {
    fase: 'configuracion',
    pausado: false,
    confirmandoFin: false,
    reducirMovimiento: opciones.reducirMovimiento === true,
    totalPreguntas: typeof n === 'number' && Number.isFinite(n) && n > 0 ? Math.floor(n) : 0,
    jugadores: [],
    siguienteId: 1,
    turno: 0,
    empieza: null,
    tirada: null,
    restanteMs: 0,
    turnosTerminados: 0,
    caras: 0,
    cruces: 0,
    mazo: [],
    posMazo: 0,
    ultimaIdea: null,
    idea: null,
  };
}

/** Busca un jugador por id. */
export const jugador = (e: Partida, id: number | null): Jugador | undefined =>
  id === null ? undefined : e.jugadores.find((j) => j.id === id);

export function anadirJugador(e: Partida, texto: string): ResultadoJugador {
  if (!puedeEditarJugadores(e)) return { estado: e, error: 'fase' };
  const nombre = normalizarNombre(texto ?? '');
  if (largoNombre(nombre) === 0) return { estado: e, error: 'vacio' };
  if (largoNombre(nombre) > JUGADORES.nombreMax) return { estado: e, error: 'largo' };
  const clave = claveNombre(nombre);
  if (e.jugadores.some((j) => claveNombre(j.nombre) === clave)) return { estado: e, error: 'repetido' };
  if (e.jugadores.length >= JUGADORES.max) return { estado: e, error: 'lleno' };
  return {
    estado: { ...e, jugadores: [...e.jugadores, { id: e.siguienteId, nombre }], siguienteId: e.siguienteId + 1 },
  };
}

/** Quitar: solo en la configuración (hasta dejar 0). Un id que no existe no cambia nada. */
export function quitarJugador(e: Partida, id: number): ResultadoJugador {
  if (!puedeEditarJugadores(e)) return { estado: e, error: 'fase' };
  if (!e.jugadores.some((j) => j.id === id)) return { estado: e };
  return { estado: { ...e, jugadores: e.jugadores.filter((j) => j.id !== id) } };
}

/** «Empezar» con 4–12 jugadores: sorteo de quién empieza (floor(azar() × n)). */
export function empezar(e: Partida, azar: Azar): Partida {
  const n = e.jugadores.length;
  if (e.fase !== 'configuracion' || !activa(e) || n < JUGADORES.min || n > JUGADORES.max) return e;
  return {
    ...e,
    fase: 'sorteo',
    turno: 0,
    empieza: e.jugadores[indiceAzar(azar, n)].id,
    tirada: null,
    idea: null,
    restanteMs: e.reducirMovimiento ? SORTEO.duracionReducidaMs : SORTEO.duracionMs,
  };
}

/** Fin del sorteo: `preguntar` del turno 1. */
const acabarSorteo = (e: Partida): Partida => ({ ...e, fase: 'preguntar', turno: 1, restanteMs: 0, idea: null, tirada: null });

/** Fin de la tirada: resultado y se cuenta el turno, la cara o la cruz. */
function acabarTirada(e: Partida): Partida {
  if (!e.tirada) return e;
  const cara = e.tirada.resultado === 'cara';
  return {
    ...e,
    fase: 'resultado',
    restanteMs: 0,
    turnosTerminados: e.turnosTerminados + 1,
    caras: e.caras + (cara ? 1 : 0),
    cruces: e.cruces + (cara ? 0 : 1),
  };
}

/** Pasa el tiempo del sorteo o de la tirada. ms ≤ 0 o no finito, en pausa o confirmando: nada. */
export function avanzar(e: Partida, ms: number): Partida {
  if (!activa(e) || !Number.isFinite(ms) || ms <= 0) return e;
  if (e.fase !== 'sorteo' && e.fase !== 'tirando') return e;
  const restanteMs = Math.max(0, e.restanteMs - ms);
  if (restanteMs > 0) return { ...e, restanteMs };
  return e.fase === 'sorteo' ? acabarSorteo(e) : acabarTirada(e);
}

/**
 * Pantalla de `preguntar`: turno 1 → nombre de quien empieza y sin aviso; turno ≥ 2 → sin nombre y con
 * el aviso «No puedes preguntar a quien respondió la pregunta anterior» (con idea mostrada o sin ella). Otras fases: nada.
 */
export function pantallaPregunta(e: Partida): PantallaPregunta {
  if (e.fase !== 'preguntar') return { nombre: null, aviso: false };
  if (e.turno <= 1) return { nombre: jugador(e, e.empieza)?.nombre ?? null, aviso: false };
  return { nombre: null, aviso: true };
}

/** Fisher–Yates con el azar recibido: para i de N−1 a 1, j = floor(azar() × (i + 1)). */
function barajar(n: number, azar: Azar): number[] {
  const mazo = Array.from({ length: n }, (_, i) => i);
  for (let i = n - 1; i >= 1; i--) {
    const j = indiceAzar(azar, i + 1);
    const t = mazo[i];
    mazo[i] = mazo[j];
    mazo[j] = t;
  }
  return mazo;
}

/** «Dame una idea» (solo en `preguntar`): la siguiente del mazo, sin repetir hasta que salgan las N. */
export function pedirIdea(e: Partida, azar: Azar): Partida {
  const n = e.totalPreguntas;
  if (e.fase !== 'preguntar' || !activa(e) || n <= 0) return e;
  let { mazo, posMazo } = e;
  if (mazo.length !== n || posMazo >= mazo.length) {
    mazo = barajar(n, azar);
    posMazo = 0;
    if (n > 1 && mazo[0] === e.ultimaIdea) mazo = [mazo[1], mazo[0], ...mazo.slice(2)];
  }
  const idea = mazo[posMazo];
  return { ...e, mazo, posMazo: posMazo + 1, ultimaIdea: idea, idea };
}

/** «Pregunta realizada»: a la moneda. La idea mostrada se oculta. */
export const preguntaRealizada = (e: Partida): Partida =>
  e.fase === 'preguntar' && activa(e) ? { ...e, fase: 'moneda', idea: null } : e;

/** Tira la moneda. El resultado se decide aquí, antes de cualquier animación. */
export function tirar(e: Partida, azar: Azar, forzado?: Lado): Partida {
  if (e.fase !== 'moneda' || !activa(e)) return e;
  return {
    ...e,
    fase: 'tirando',
    tirada: planearTirada(azar, forzado),
    restanteMs: duracionTirada(e.reducirMovimiento),
  };
}

/** «Siguiente turno» (solo en `resultado`): `preguntar` del turno siguiente. No consume azar. */
export const siguienteTurno = (e: Partida): Partida =>
  e.fase === 'resultado' && activa(e) ? { ...e, fase: 'preguntar', turno: e.turno + 1, tirada: null, idea: null, restanteMs: 0 } : e;

export const pausar = (e: Partida): Partida => (e.pausado ? e : { ...e, pausado: true });

/** Reanudar: en `tirando` pasa al resultado ya decidido; en `sorteo`, a `preguntar` del turno 1. */
export function reanudar(e: Partida): Partida {
  if (!e.pausado) return e;
  const sigue = { ...e, pausado: false };
  if (e.confirmandoFin) return sigue;
  if (e.fase === 'tirando') return acabarTirada(sigue);
  if (e.fase === 'sorteo') return acabarSorteo(sigue);
  return sigue;
}

/** «Terminar»: abre la confirmación en `sorteo`, `preguntar`, `moneda` y `resultado`. */
export const pedirTerminar = (e: Partida): Partida =>
  activa(e) && FASES_TERMINABLES.includes(e.fase) ? { ...e, confirmandoFin: true } : e;

export const cancelarTerminar = (e: Partida): Partida =>
  e.confirmandoFin && !e.pausado ? { ...e, confirmandoFin: false } : e;

export const confirmarTerminar = (e: Partida): Partida =>
  e.confirmandoFin && !e.pausado ? { ...e, fase: 'fin', confirmandoFin: false, restanteMs: 0, idea: null } : e;

/** Partida nueva con la misma lista de jugadores (mismos ids). El mazo de ideas conserva su posición. */
/**
 * Cambia «reducir movimiento» (botón «Animaciones» del juego, que manda sobre el ajuste del sistema).
 * No cambia mientras corre el tiempo (sorteo o tirada): esas duraciones ya están decididas.
 */
export function cambiarReducir(e: Partida, reducirMovimiento: boolean): Partida {
  if (e.fase === 'sorteo' || e.fase === 'tirando' || e.reducirMovimiento === reducirMovimiento) return e;
  return { ...e, reducirMovimiento };
}

export function reiniciar(e: Partida): Partida {
  return {
    ...crearPartida({ totalPreguntas: e.totalPreguntas, reducirMovimiento: e.reducirMovimiento }),
    jugadores: e.jugadores,
    siguienteId: e.siguienteId,
    mazo: e.mazo,
    posMazo: e.posMazo,
    ultimaIdea: e.ultimaIdea,
  };
}

const plural = (n: number, uno: string, varios: string) => `${n} ${n === 1 ? uno : varios}`;

/** Turnos terminados, caras y cruces. Texto: «8 turnos · 5 caras · 3 cruces». */
export function resumen(e: Partida): Resumen {
  const { turnosTerminados: turnos, caras, cruces } = e;
  return {
    turnos,
    caras,
    cruces,
    texto: `${plural(turnos, 'turno', 'turnos')} · ${plural(caras, 'cara', 'caras')} · ${plural(cruces, 'cruz', 'cruces')}`,
  };
}

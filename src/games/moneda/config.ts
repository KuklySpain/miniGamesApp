// Datos fijos y números de las reglas de «La Moneda» (ver SPEC.md).
// Constantes de la moneda (tirada y aspecto) y del juego completo (jugadores, sorteo y vista).
import type { ConfigJuegoLocal } from '../contrato.ts';

export const config: ConfigJuegoLocal = {
  id: 'moneda',
  nombre: 'La Moneda',
  icono: 'coin',
  controles: 'El móvil en el centro: preguntad al oído, señalad a alguien y que toque la moneda',
  orientacion: 'vertical',
  conPuntuacion: false,
};

/** Reglas de la tirada (SPEC §2.3 y §2.6). Tiempos en ms, alturas en unidades de la escena (100 de ancho). */
export const TIRADA = {
  /** azar() < probCara → cara (estricto). */
  probCara: 0.5,
  /** El azar se limita a [0, azarMax] para que floor(azar() × n) quede en 0…n−1. */
  azarMax: 0.999999,
  vueltasMin: 5,
  /** 5 + floor(azar() × 3) → 5, 6 o 7. */
  vueltasOpciones: 3,
  alturaMin: 90,
  /** 90 + azar() × 40 → [90, 130). */
  alturaRango: 40,
  /** Grados que se suman al giro final si sale cruz. */
  giroCruz: 180,

  /** Duración total de la tirada (fase de vuelo) y con «reducir movimiento». */
  duracionMs: 2_200,
  duracionReducidaMs: 300,
  /** Vuelo: sube frenando hasta picoMs y baja acelerando hasta vueloMs (cuando toca el suelo). */
  picoMs: 650,
  vueloMs: 1_300,
  escalaPico: 1.2,
  /** Rebotes: fracción de la altura máxima y duración de cada uno. */
  rebote1: { factor: 0.12, ms: 180 },
  rebote2: { factor: 0.04, ms: 140 },
  /** Balanceo tras los rebotes: desvíos de rotateX (grados) sobre el giro final, en tramos iguales. */
  balanceoMs: 180,
  balanceoDesvios: [8, -5, 2, 0],
  /** Suspense quieta antes del resultado (lo que queda hasta duracionMs). */
  suspenseMs: 400,
} as const;

/** Aspecto y efectos de la moneda (SPEC §4.5). Unidades de la escena salvo que diga ms o px. */
export const MONEDA = {
  escenaMaxPx: 360,
  /** Alto de la escena en unidades (el ancho es 100): 92 u de margen de vuelo sobre la moneda en reposo. */
  escenaAlto: 150,
  /** Sitio mínimo (px) que se deja sobre la moneda en su cima antes del borde de la pantalla. */
  margenCimaPx: 12,
  diametro: 44,
  /** Distancia del borde inferior de la moneda en reposo al suelo de la escena. */
  sueloMargen: 14,
  grosor: 3,
  capasCanto: 8,
  perspectivaPx: 800,
  flotarMs: 2_000,
  flotarAltura: 3,
  pulsacionEscala: 0.92,
  pulsacionMs: 100,
  sombraOpacidad: 0.35,
  /** opacidad = 0,35 − 0,25 × h / alturaMax; escala = 1 − 0,5 × h / alturaMax. */
  sombraOpacidadAltura: 0.25,
  sombraEscalaAltura: 0.5,
  destelloMs: 250,
  destelloOpacidad: 0.6,
  confetiPiezas: 24,
  confetiMs: 900,
  veloMs: 300,
  veloOpacidad: 0.55,
  candadoMs: 300,
  candadoEscalaInicial: 0.6,
  vibracionMs: 25,
  /** «Otra vez» tras un resultado: fundido breve de vuelta a la cara. */
  otraVezMs: 150,
} as const;

/** Jugadores (SPEC §2.1). */
export const JUGADORES = {
  min: 4,
  max: 12,
  /** Caracteres del nombre tras limpiar los espacios. */
  nombreMax: 16,
} as const;

/** Sorteo inicial (SPEC §2.2). */
export const SORTEO = {
  duracionMs: 2_400,
  duracionReducidaMs: 300,
} as const;

/** Detalles de la vista del juego (SPEC §4). */
export const VISTA = {
  /** Fundido de la tarjeta de idea. */
  ideaFundidoMs: 200,
  /** Se ignoran pulsaciones de «Dame una idea» a menos de esto de la anterior. */
  ideaEsperaMs: 300,
  /** Sorteo: el último nombre se ilumina a esta fracción de la duración; luego «¡Empieza …!». */
  sorteoFinFraccion: 0.72,
  /** Saltos mínimos de luz en el sorteo (se ajusta para acabar en el sorteado). */
  sorteoSaltos: 14,
  /** Fundido de «¡Empieza …!» con «reducir movimiento». */
  sorteoFundidoMs: 300,
  /** «Pregunta realizada» y «Siguiente turno» se ignoran durante esto tras aparecer su paso. */
  dobleToqueMs: 300,
} as const;

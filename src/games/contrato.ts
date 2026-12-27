// Contrato común de los juegos locales (un solo móvil). Los juegos de sala (varios móviles,
// reglas en el servidor) siguen usando GameModule de ./types.ts.
//
// Cada juego local vive en src/games/<id>/ con: SPEC.md, config.ts, logic.ts, view.ts y tests/.
// - logic.ts: reglas puras. Sin DOM, Motion, Date.now, Math.random ni temporizadores:
//   el tiempo (milisegundos transcurridos) y el azar llegan como parámetros.
// - view.ts: dibuja, recoge toques (eventos pointer) y llama a logic. Motion solo para efectos:
//   ninguna regla espera a que termine una animación.

/** Generador de azar en [0, 1). En la app es Math.random; en las pruebas, uno con semilla. */
export type Azar = () => number;

/** Orientación en la que se juega mejor. */
export type Orientacion = 'vertical' | 'horizontal' | 'cualquiera';

/** Datos fijos del juego (config.ts). Los textos van en español. */
export interface ConfigJuegoLocal {
  /** Identificador: el nombre de su carpeta. Solo minúsculas, números y guiones. */
  id: string;
  nombre: string;
  /** Nombre de un icono de src/components/icons.ts. */
  icono: string;
  /** Cómo se juega, en una frase (p. ej. «Toca los círculos antes de que desaparezcan»). */
  controles: string;
  orientacion: Orientacion;
  /** false en juegos sin puntos: la pantalla anfitriona oculta marcador y récord. Por defecto true. */
  conPuntuacion?: boolean;
}

export interface ResultadoPartida {
  puntos: number;
  /** Texto para la pantalla de fin en lugar de los puntos (p. ej. «8 turnos · 5 caras · 3 cruces»). */
  resumen?: string;
}

/** Lo que la pantalla que aloja el juego le da al montarlo. */
export interface ContextoJuego {
  /** Reloj en milisegundos (performance.now en la app). La vista calcula los intervalos con él. */
  ahora: () => number;
  /** Azar que la vista pasa a la lógica. */
  azar: Azar;
  /** El sistema pide reducir movimiento: las animaciones quedan en fundidos breves o desaparecen. */
  reducirMovimiento: boolean;
  /** Avisar cada vez que cambia la puntuación. */
  alPuntuar: (puntos: number) => void;
  /** Avisar una sola vez cuando termina la partida (hasta el siguiente reiniciar). */
  alTerminar: (resultado: ResultadoPartida) => void;
  /**
   * Hueco en la barra de la pantalla anfitriona, junto a la pausa, para botones propios del juego
   * (iconos redondos de 48 px, como el de pausa). El juego quita lo que ponga al destruirse.
   */
  hud?: HTMLElement;
}

/**
 * Un juego montado. La pantalla que lo aloja llama a pausar al salir de la app o al abrir
 * su menú, a reiniciar desde «Jugar otra vez» y a destruir al irse.
 */
export interface JuegoLocal {
  /** Pinta el juego dentro de raiz y empieza la partida. Se llama una vez. */
  montar(raiz: HTMLElement, ctx: ContextoJuego): void;
  /** Detiene el tiempo y los toques. Llamarlo dos veces no hace nada. */
  pausar(): void;
  /** Continúa donde se pausó, sin contar el tiempo en pausa. */
  reanudar(): void;
  /** Partida nueva desde cero (también tras el fin). Avisa de la puntuación 0. */
  reiniciar(): void;
  /** Quita listeners, bucles, animaciones y el DOM que creó. Después no se usa más. */
  destruir(): void;
}

/** Lo que exporta view.ts por defecto: crea un juego sin montar. */
export type CrearJuego = () => JuegoLocal;

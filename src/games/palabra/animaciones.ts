// Animaciones del turno de Palabra Prohibida con Motion (https://motion.dev), versión mini:
// usa las animaciones nativas del navegador (aceleradas) y los muelles de Motion, y pesa muy poco.
// Solo se cargan con este juego. Con «reducir movimiento» del sistema, quedan en un fundido rápido.
import { animate } from 'motion/mini';
import { spring } from 'motion';

const reducir = () => window.matchMedia('(prefers-reduced-motion: reduce)').matches;
const muelle = (stiffness: number, damping: number) => ({ type: spring, stiffness, damping });
const posicion = (x: number, giro: number) => `translateX(${x}px) rotate(${giro}deg)`;

/** La tarjeta nueva sube desde el mazo y ocupa su sitio con un pequeño rebote. */
export function entradaCarta(el: HTMLElement) {
  if (reducir()) return animate(el, { opacity: [0, 1] }, { duration: 0.15 });
  return animate(el, { transform: ['translateY(34px) scale(0.9)', 'translateY(0px) scale(1)'], opacity: [0.5, 1] }, muelle(420, 26));
}

/** El equipo rival ve llegar cada tarjeta nueva dándose la vuelta. */
export function volteoCarta(el: HTMLElement) {
  if (reducir()) return animate(el, { opacity: [0, 1] }, { duration: 0.15 });
  return animate(el, { transform: ['rotateY(-80deg)', 'rotateY(0deg)'], opacity: [0.3, 1] }, muelle(260, 20));
}

/**
 * La tarjeta sale volando hacia un lado: más rápido cuanto más fuerte se lanza.
 * dir 1 = derecha (acierto), −1 = izquierda (pasar). dx: dónde la soltó el dedo.
 */
export function lanzarCarta(el: HTMLElement, dir: 1 | -1, dx = 0, velocidad = 0): Promise<void> {
  if (reducir()) return animate(el, { opacity: [1, 0] }, { duration: 0.12 }).then(() => undefined);
  const destino = dir * (window.innerWidth + el.offsetWidth);
  const duracion = Math.min(0.34, Math.max(0.16, 0.34 - Math.abs(velocidad) / 9000));
  return animate(
    el,
    { transform: [posicion(dx, dx / 22), posicion(destino, dir * 26)], opacity: [1, 0.2] },
    { duration: duracion, ease: [0.25, 0.8, 0.4, 1] },
  ).then(() => undefined);
}

/** No ha llegado al límite: vuelve al centro con rebote. */
export function volverCarta(el: HTMLElement, dx: number) {
  const opciones = reducir() ? { duration: 0.12 } : muelle(600, 22);
  return animate(el, { transform: [posicion(dx, dx / 22), posicion(0, 0)] }, opciones);
}

/** Los puntos dan un salto al sumar. */
export function saltoPuntos(el: HTMLElement) {
  if (reducir()) return;
  animate(el, { transform: ['scale(1.5)', 'scale(1)'] }, muelle(520, 12));
}

/** El marcador tiembla al restar (pasar sin pases). */
export function sacudida(el: HTMLElement) {
  if (reducir()) return;
  const x = [0, -10, 10, -7, 7, -3, 0].map((n) => `translateX(${n}px)`);
  animate(el, { transform: x }, { duration: 0.45 });
}

// Vista de «Toca el objetivo»: dibuja, recoge toques y hace correr el tiempo con
// requestAnimationFrame. Las reglas están en logic.ts. Motion solo da efectos: el estado
// cambia al instante y ninguna regla espera a que termine una animación.
import './view.css';
import { animate } from 'motion/mini';
import { spring } from 'motion';
import type { ContextoJuego, CrearJuego, JuegoLocal } from '../contrato.ts';
import { REGLAS } from './config.ts';
import { avanzar, crearEstado, pausar, reanudar, tocar, type Estado } from './logic.ts';

/** Si el móvil se atasca o vuelve de segundo plano, no se cuenta de golpe más que esto. */
const MAX_PASO_MS = 100;

const crearJuego: CrearJuego = (): JuegoLocal => {
  let ctx: ContextoJuego | null = null;
  let estado: Estado | null = null;
  let el: HTMLElement | null = null;
  let tablero: HTMLElement | null = null;
  let objetivo: HTMLElement | null = null;
  let barra: HTMLElement | null = null;
  let raf = 0;
  let ultimo = 0;
  let objetivoPintado = 0;
  let avisadoFin = false;

  const pintar = () => {
    if (!estado || !objetivo || !barra) return;
    const { x, y, n } = estado.objetivo;
    objetivo.style.left = `${x}%`;
    objetivo.style.top = `${y}%`;
    objetivo.hidden = estado.fase === 'fin';
    barra.style.transform = `scaleX(${estado.restanteMs / REGLAS.duracionMs})`;
    if (n !== objetivoPintado) {
      objetivoPintado = n;
      if (ctx?.reducirMovimiento) animate(objetivo, { opacity: [0, 1] }, { duration: 0.12 });
      else animate(objetivo, { transform: ['translate(-50%, -50%) scale(0.6)', 'translate(-50%, -50%) scale(1)'] }, { type: spring, stiffness: 500, damping: 18 });
    }
  };

  const bucle = (t: number) => {
    if (!estado || !ctx) return;
    const dt = Math.min(MAX_PASO_MS, t - ultimo);
    ultimo = t;
    estado = avanzar(estado, dt, ctx.azar);
    pintar();
    if (estado.fase === 'fin') {
      if (!avisadoFin) {
        avisadoFin = true;
        ctx.alTerminar({ puntos: estado.puntos });
      }
      return; // sin más fotogramas hasta reiniciar
    }
    if (estado.fase === 'jugando') raf = requestAnimationFrame(bucle);
  };

  const arrancar = () => {
    cancelAnimationFrame(raf);
    if (!ctx) return;
    ultimo = ctx.ahora();
    raf = requestAnimationFrame(bucle);
  };

  const alTocar = (e: PointerEvent) => {
    if (!estado || !ctx || !tablero || estado.fase !== 'jugando') return;
    const r = tablero.getBoundingClientRect();
    const x = ((e.clientX - r.left) / r.width) * REGLAS.tablero;
    const y = ((e.clientY - r.top) / r.height) * REGLAS.tablero;
    const res = tocar(estado, x, y, ctx.azar);
    estado = res.estado;
    if (res.acierto) {
      ctx.alPuntuar(estado.puntos);
      if (!ctx.reducirMovimiento) animate(tablero, { opacity: [0.75, 1] }, { duration: 0.18 });
      pintar();
    }
  };

  return {
    montar(raiz, contexto) {
      ctx = contexto;
      el = document.createElement('div');
      el.className = 'tpl';
      el.innerHTML = `
        <div class="tpl__tiempo" aria-hidden="true"><span></span></div>
        <div class="tpl__tablero" role="application" aria-label="Tablero: toca el círculo">
          <div class="tpl__objetivo" aria-hidden="true"></div>
        </div>`;
      raiz.append(el);
      tablero = el.querySelector('.tpl__tablero');
      objetivo = el.querySelector('.tpl__objetivo');
      barra = el.querySelector('.tpl__tiempo span');
      tablero?.addEventListener('pointerdown', alTocar);
      estado = crearEstado(ctx.azar);
      ctx.alPuntuar(0);
      pintar();
      arrancar();
    },
    pausar() {
      if (!estado) return;
      estado = pausar(estado);
      cancelAnimationFrame(raf);
    },
    reanudar() {
      if (!estado || estado.fase !== 'pausa') return;
      estado = reanudar(estado);
      arrancar(); // el tiempo en pausa no cuenta: se mide desde ahora
    },
    reiniciar() {
      if (!ctx) return;
      estado = crearEstado(ctx.azar);
      avisadoFin = false;
      ctx.alPuntuar(0);
      pintar();
      arrancar();
    },
    destruir() {
      cancelAnimationFrame(raf);
      tablero?.removeEventListener('pointerdown', alTocar);
      el?.querySelectorAll<HTMLElement>('*').forEach((n) => n.getAnimations().forEach((a) => a.cancel()));
      el?.remove();
      el = tablero = objetivo = barra = null;
      estado = null;
      ctx = null;
    },
  };
};

export default crearJuego;

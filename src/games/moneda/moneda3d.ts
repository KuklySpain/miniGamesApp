// Moneda 3D de «La Moneda»: dos caras en SVG propio, canto con capas apiladas y la secuencia de
// tirada con Motion (mini, sobre las animaciones nativas del navegador). Solo se anima transform y
// opacity. La moneda no decide nada: anima el plan que le da la lógica y termina siempre en su
// giro final, así que la cara que se ve al caer es la decidida (nunca se corrige con un salto).
//
// Capas (de fuera adentro): escena (perspectiva del suelo, unidades cqw) > flota (espera, zona de
// toque) > pulso (encogerse al pulsar, fundidos) > alto (vuelo y rebotes; perspective) > moneda
// (rotateX, preserve-3d) > canto + caras. La sombra va aparte, en el suelo.
// Reutilizable en la etapa 2: no conoce el banco de pruebas.
import { animate } from 'motion/mini';
import type { Easing } from 'motion';
import { MONEDA, TIRADA } from './config.ts';
import { trayectoria, type Curva, type Lado, type PlanTirada } from './logic.ts';

type Control = ReturnType<typeof animate>;
type Opciones = NonNullable<Parameters<typeof animate>[2]>;
type Ease = Easing;

export interface OpcionesMoneda {
  reducirMovimiento: boolean;
  /** ¿Cuenta ahora un toque? (fase de espera, sin pausa). */
  puedeTirar: () => boolean;
  /** Se soltó dentro de la moneda: la vista llama a la lógica y, si acepta, a `lanzar`; si no, a `soltar`. */
  alTirar: () => void;
  /** Un dedo empezó a pulsar la moneda (p. ej. para preparar el audio dentro del gesto). */
  alPulsar?: () => void;
}

export interface Moneda3d {
  /** La escena (cuadro de 100 unidades de ancho). La vista puede añadirle capas propias. */
  el: HTMLElement;
  /**
   * Reposo mostrando la cara, flotando (sin flotar con «reducir movimiento»). Con `fundido`, si
   * venía de un resultado, el cambio a la cara y la retirada del velo se hacen con un fundido breve.
   */
  espera(fundido?: boolean): void;
  /** Vuelo, rebotes, balanceo y suspense del plan (o fundido con «reducir movimiento»). */
  lanzar(plan: PlanTirada): void;
  /** Cancela lo que se esté animando y deja la moneda en reposo con el giro final del plan. */
  colocarFinal(plan: PlanTirada): void;
  /** Efecto del resultado: destello y confeti (cara) o velo y candado (cruz). */
  mostrarResultado(lado: Lado): void;
  /** Detiene las animaciones donde estén (pausa). */
  congelar(): void;
  /** Sigue con las animaciones detenidas. */
  continuar(): void;
  /** La pulsación no terminó en tirada: vuelve a tamaño 1. */
  soltar(): void;
  setReducir(reducir: boolean): void;
  destruir(): void;
}

const CURVAS: Record<Curva, Ease> = {
  lineal: 'linear',
  frenando: [0.5, 1, 0.89, 1], // ease-out cuadrática: sube frenando como un tiro real
  acelerando: [0.11, 0, 0.5, 0], // ease-in cuadrática: cae acelerando
  suave: 'easeInOut',
};

let instancias = 0;

// Diseños de cara y cruz del usuario (viewBox 200×200). Sus animaciones internas (rayos que giran,
// estrellas que titilan) están en view.css y solo corren en la espera, para no repintar la moneda en vuelo.
const RAYOS_SOL = ["M94.4 54.3L100.0 25.0L105.6 54.3Z","M118.0 57.7L137.5 35.0L127.7 63.3Z","M136.7 72.3L165.0 62.5L142.3 82.0Z","M145.7 94.4L175.0 100.0L145.7 105.6Z","M142.3 118.0L165.0 137.5L136.7 127.7Z","M127.7 136.7L137.5 165.0L118.0 142.3Z","M105.6 145.7L100.0 175.0L94.4 145.7Z","M82.0 142.3L62.5 165.0L72.3 136.7Z","M63.3 127.7L35.0 137.5L57.7 118.0Z","M54.3 105.6L25.0 100.0L54.3 94.4Z","M57.7 82.0L35.0 62.5L63.3 72.3Z","M72.3 63.3L62.5 35.0L82.0 57.7Z"];

const ESTRELLAS_LUNA: ReadonlyArray<readonly [string, number]> = [
  ['M52 47Q52 56 61 56Q52 56 52 65Q52 56 43 56Q52 56 52 47Z', 0],
  ['M150 56Q150 62 156 62Q150 62 150 68Q150 62 144 62Q150 62 150 56Z', 0.6],
  ['M156 129Q156 138 165 138Q156 138 156 147Q156 138 147 138Q156 138 156 129Z', 1.2],
  ['M44 127Q44 132 49 132Q44 132 44 137Q44 132 39 132Q44 132 44 127Z', 1.8],
];

/** Cara: sol con gafas de sol. p prefija los id para que no choquen entre instancias. */
function svgCara(p: string): string {
  const rayos = RAYOS_SOL.map((d) => `<path d="${d}" fill="#F5A623" stroke="#4A2A0E" stroke-width="3" stroke-linejoin="round"/>`).join('');
  return `<svg viewBox="0 0 200 200" aria-hidden="true">
  <defs>
    <linearGradient id="${p}cara-rim" x1="0" y1="0" x2="1" y2="1"><stop offset="0" stop-color="#FFE08A"/><stop offset=".5" stop-color="#F2B52E"/><stop offset="1" stop-color="#C98A12"/></linearGradient>
    <radialGradient id="${p}cara-field" cx=".4" cy=".35" r=".8"><stop offset="0" stop-color="#FFE9A8"/><stop offset="1" stop-color="#F6C453"/></radialGradient>
  </defs>
  <circle cx="100" cy="100" r="96" fill="url(#${p}cara-rim)" stroke="#4A2A0E" stroke-width="5"/>
  <circle cx="100" cy="100" r="89" fill="none" stroke="#B8780E" stroke-width="3" stroke-dasharray="2 5" stroke-linecap="round"/>
  <circle cx="100" cy="100" r="82" fill="url(#${p}cara-field)" stroke="#B8780E" stroke-width="3"/>
  <g class="mon-rayos">${rayos}</g>
  <circle cx="100" cy="100" r="43" fill="#FFC247" stroke="#4A2A0E" stroke-width="5"/>
  <path d="M62 92Q100 80 138 92" fill="none" stroke="#4A2A0E" stroke-width="5" stroke-linecap="round"/>
  <rect x="63" y="90" width="31" height="23" rx="9" fill="#2A1A05" stroke="#4A2A0E" stroke-width="3"/>
  <rect x="106" y="90" width="31" height="23" rx="9" fill="#2A1A05" stroke="#4A2A0E" stroke-width="3"/>
  <path d="M94 97Q100 93 106 97" fill="none" stroke="#4A2A0E" stroke-width="4" stroke-linecap="round"/>
  <path d="M69 96l9-2M112 96l9-2" stroke="#FFF6E2" stroke-width="3" stroke-linecap="round"/>
  <path d="M82 124Q100 140 118 124" fill="none" stroke="#4A2A0E" stroke-width="5" stroke-linecap="round"/>
  <circle cx="72" cy="122" r="5" fill="#F58A23" opacity=".6"/><circle cx="128" cy="122" r="5" fill="#F58A23" opacity=".6"/>
</svg>`;
}

/** Cruz: luna con estrellas. */
function svgCruz(p: string): string {
  const estrellas = ESTRELLAS_LUNA.map(
    ([d, retraso]) =>
      `<path class="mon-estrella" style="animation-delay:${retraso}s" d="${d}" fill="#FFC247" stroke="#4A2A0E" stroke-width="2.5" stroke-linejoin="round"/>`,
  ).join('');
  return `<svg viewBox="0 0 200 200" aria-hidden="true">
  <defs>
    <linearGradient id="${p}cruz-rim" x1="0" y1="0" x2="1" y2="1"><stop offset="0" stop-color="#8DB4F5"/><stop offset=".5" stop-color="#3E7BE0"/><stop offset="1" stop-color="#1D4FA8"/></linearGradient>
    <radialGradient id="${p}cruz-field" cx=".4" cy=".3" r=".9"><stop offset="0" stop-color="#4F8CF0"/><stop offset="1" stop-color="#1B3F91"/></radialGradient>
  </defs>
  <circle cx="100" cy="100" r="96" fill="url(#${p}cruz-rim)" stroke="#4A2A0E" stroke-width="5"/>
  <circle cx="100" cy="100" r="89" fill="none" stroke="#BFD6FF" stroke-width="3" stroke-dasharray="2 5" stroke-linecap="round"/>
  <circle cx="100" cy="100" r="82" fill="url(#${p}cruz-field)" stroke="#BFD6FF" stroke-width="3"/>
  ${estrellas}
  <path d="M112 46A56 56 0 1 0 154 118A44 44 0 1 1 112 46Z" fill="#FFF6E2" stroke="#4A2A0E" stroke-width="5" stroke-linejoin="round"/>
  <path d="M84 100Q92 108 100 100" fill="none" stroke="#4A2A0E" stroke-width="4.5" stroke-linecap="round"/>
  <path d="M86 124Q96 132 106 124" fill="none" stroke="#4A2A0E" stroke-width="4.5" stroke-linecap="round"/>
  <circle cx="80" cy="114" r="5" fill="#F4A8A0" opacity=".7"/>
</svg>`;
}

const SVG_CANDADO = `<svg viewBox="0 0 48 48" aria-hidden="true">
  <path d="M15 21v-6a9 9 0 0 1 18 0v6" fill="none" stroke="#C9D3E3" stroke-width="5" stroke-linecap="round"/>
  <rect x="9" y="20" width="30" height="23" rx="6" fill="#2E3650" stroke="#C9D3E3" stroke-width="2"/>
  <circle cx="24" cy="29.5" r="3.4" fill="#C9D3E3"/>
  <path d="M22.6 31h2.8l1 6h-4.8z" fill="#C9D3E3"/>
</svg>`;

const COLORES_CONFETI = ['#F2B632', '#FFE38F', '#FFFFFF', '#E86A3A', '#5CC8A8', '#B7791F'];

export function crearMoneda3d(opciones: OpcionesMoneda): Moneda3d {
  const p = `mon${++instancias}-`;
  let reducir = opciones.reducirMovimiento;
  let enEspera = false;
  let congelado = false;
  let puntero: number | null = null;
  /** Giro con el que quedó la moneda en el último resultado (0 en la espera). */
  let ultimoGiro = 0;
  /** Brillo de la espera: se quita aparte al lanzar para que no se vea a través de la cara oculta. */
  let brillo: Control | null = null;
  const activas = new Set<Control>();

  const el = document.createElement('div');
  el.className = 'mon-escena';
  el.dataset.reducir = String(reducir);
  const capas = Array.from({ length: MONEDA.capasCanto }, (_, i) => {
    // Repartidas dentro del grosor (±1,5), sin tocar las caras
    const z = -MONEDA.grosor / 2 + (MONEDA.grosor * (i + 0.5)) / MONEDA.capasCanto;
    const lado = z >= 0 ? 'oro' : 'plata';
    return `<div class="mon-canto mon-canto--${lado}" style="--z:${z.toFixed(3)}"></div>`;
  }).join('');
  el.innerHTML = `
    <div class="mon-velo"></div>
    <div class="mon-sombra"></div>
    <div class="mon-flota" role="button" tabindex="0" aria-label="Tirar la moneda">
      <div class="mon-pulso">
        <div class="mon-alto">
          <div class="mon-moneda">
            ${capas}
            <div class="mon-cara mon-cara--cara">${svgCara(p)}<div class="mon-brillo"></div></div>
            <div class="mon-cara mon-cara--cruz">${svgCruz(p)}<div class="mon-brillo"></div></div>
          </div>
        </div>
      </div>
    </div>
    <div class="mon-destello"></div>
    <div class="mon-confeti"></div>
    <div class="mon-candado">${SVG_CANDADO}</div>`;

  const q = (sel: string) => el.querySelector<HTMLElement>(sel)!;
  const velo = q('.mon-velo');
  const sombra = q('.mon-sombra');
  const flota = q('.mon-flota');
  const pulso = q('.mon-pulso');
  const alto = q('.mon-alto');
  const moneda = q('.mon-moneda');
  const destello = q('.mon-destello');
  const confeti = q('.mon-confeti');
  const candado = q('.mon-candado');
  const brillos = Array.from(el.querySelectorAll<HTMLElement>('.mon-brillo'));
  const brilloCara = q('.mon-cara--cara .mon-brillo');
  const conEstilo = [velo, sombra, flota, pulso, alto, moneda, destello, candado, ...brillos];

  /** Píxeles por unidad de la escena (100 unidades de ancho). */
  const unidad = () => (el.clientWidth || 300) / 100;

  const anim = (objetivo: Element | Element[], kf: Parameters<typeof animate>[1], op: Opciones): Control => {
    const c = animate(objetivo, kf, op);
    activas.add(c);
    void c.then(() => activas.delete(c));
    if (congelado) c.pause();
    return c;
  };

  /** Cancela todo. Con `fijar`, cada valor se queda donde estaba (stop); si no, vuelve al estilo puesto. */
  const pararTodo = (fijar: boolean) => {
    for (const c of activas) {
      if (fijar) c.stop();
      else c.cancel();
    }
    activas.clear();
  };

  const limpiarConfeti = () => confeti.replaceChildren();

  const flotar = () => {
    if (reducir || !enEspera) return;
    const u = unidad();
    anim(flota, { transform: ['translateY(0px)', `translateY(${-MONEDA.flotarAltura * u}px)`, 'translateY(0px)'] }, {
      duration: MONEDA.flotarMs / 1000,
      repeat: Infinity,
      ease: 'easeInOut',
    });
    // En la espera siempre se ve la cara: solo brilla esa
    brillo = anim(brilloCara, { opacity: [0, 0.5, 0], transform: ['translateX(-45%)', 'translateX(0%)', 'translateX(45%)'] }, {
      duration: MONEDA.flotarMs / 1000,
      repeat: Infinity,
      ease: 'easeInOut',
    });
  };

  const quitarWillChange = () => {
    for (const n of [alto, moneda, sombra]) n.style.willChange = '';
  };

  const quitarBrillo = () => {
    if (brillo) {
      brillo.cancel();
      activas.delete(brillo);
      brillo = null;
    }
    for (const b of brillos) b.style.opacity = '0';
  };

  const espera = (fundido = false) => {
    const desdeResultado = fundido && el.dataset.estado === 'final';
    const giroAntes = ultimoGiro;
    const conVelo = el.dataset.resultado === 'cruz';
    brillo = null;
    pararTodo(false);
    limpiarConfeti();
    for (const n of conEstilo) {
      n.style.transform = '';
      n.style.opacity = '';
    }
    quitarWillChange();
    congelado = false;
    delete el.dataset.congelado;
    enEspera = true;
    el.dataset.estado = 'espera';
    delete el.dataset.resultado;
    ultimoGiro = 0;
    if (desdeResultado) {
      const d = MONEDA.otraVezMs / 1000;
      anim(pulso, { opacity: [1, 0, 1] }, { duration: d, ease: 'linear' });
      if (giroAntes % 360 !== 0) {
        anim(moneda, { transform: [`rotateX(${giroAntes}deg)`, `rotateX(${giroAntes}deg)`, 'rotateX(0deg)', 'rotateX(0deg)'] }, {
          duration: d,
          times: [0, 0.5, 0.5, 1],
          ease: 'linear',
        });
      }
      if (conVelo) {
        anim(velo, { opacity: [MONEDA.veloOpacidad, 0] }, { duration: d, ease: 'easeOut' });
        anim(candado, { opacity: [1, 0] }, { duration: d, ease: 'easeOut' });
      }
    }
    flotar();
  };

  /** Si en la cima la moneda se saldría por arriba de la pantalla, se desplaza la página antes de lanzar. */
  const hacerSitio = (plan: PlanTirada, u: number) => {
    const arriba = flota.getBoundingClientRect().top;
    const muesca = parseFloat(getComputedStyle(el).scrollMarginTop) || 0;
    const crece = (MONEDA.diametro * (TIRADA.escalaPico - 1)) / 2;
    const falta = (plan.altura + crece) * u + muesca + MONEDA.margenCimaPx - arriba;
    if (falta > 0) el.closest('.screen')?.scrollBy({ top: -falta, behavior: 'instant' });
  };

  const lanzar = (plan: PlanTirada) => {
    enEspera = false;
    el.dataset.estado = 'tirada';
    quitarBrillo();
    pararTodo(true);
    limpiarConfeti();
    const s = TIRADA.duracionMs / 1000;
    if (reducir) {
      // Sin vuelo: fundido de la moneda en reposo a la moneda con la cara del resultado
      const d = TIRADA.duracionReducidaMs / 1000;
      flota.style.transform = 'translateY(0px)';
      pulso.style.transform = 'scale(1)';
      anim(pulso, { opacity: [1, 0, 0, 1] }, { duration: d, times: [0, 0.5, 0.5, 1], ease: 'linear' });
      anim(moneda, { transform: ['rotateX(0deg)', 'rotateX(0deg)', `rotateX(${plan.giroFinal}deg)`, `rotateX(${plan.giroFinal}deg)`] }, {
        duration: d,
        times: [0, 0.5, 0.5, 1],
        ease: 'linear',
      });
      return;
    }
    const u = unidad();
    hacerSitio(plan, u);
    const t = trayectoria(plan);
    const H = plan.altura;
    for (const n of [alto, moneda, sombra]) n.style.willChange = 'transform';
    anim(flota, { transform: 'translateY(0px)' }, { duration: 0.12, ease: 'easeOut' });
    anim(pulso, { transform: 'scale(1)' }, { duration: 0.16, ease: 'easeOut' });

    const tiemposAlto = t.alto.map((f) => f.ms / t.duracionMs);
    const curvasAlto = t.alto.slice(1).map((f) => CURVAS[f.curva]);
    anim(alto, { transform: t.alto.map((f) => `translateY(${(-f.altura * u).toFixed(2)}px) scale(${f.escala})`) }, {
      duration: s,
      times: tiemposAlto,
      ease: curvasAlto,
    });
    // Sombra: más pequeña y más clara cuanto más alta va la moneda, con los mismos tiempos
    anim(sombra, {
      transform: t.alto.map((f) => `scale(${(1 - (MONEDA.sombraEscalaAltura * f.altura) / H).toFixed(4)})`),
      opacity: t.alto.map((f) => MONEDA.sombraOpacidad - (MONEDA.sombraOpacidadAltura * f.altura) / H),
    }, { duration: s, times: tiemposAlto, ease: curvasAlto });
    anim(moneda, { transform: t.giro.map((f) => `rotateX(${f.giro}deg)`) }, {
      duration: s,
      times: t.giro.map((f) => f.ms / t.duracionMs),
      ease: t.giro.slice(1).map((f) => CURVAS[f.curva]),
    });
  };

  const colocarFinal = (plan: PlanTirada) => {
    enEspera = false;
    el.dataset.estado = 'final';
    // Primero la pose final como estilo y después se quitan las animaciones: no hay parpadeo
    flota.style.transform = 'translateY(0px)';
    pulso.style.transform = 'scale(1)';
    pulso.style.opacity = '1';
    alto.style.transform = 'translateY(0px) scale(1)';
    moneda.style.transform = `rotateX(${plan.giroFinal}deg)`;
    ultimoGiro = plan.giroFinal;
    sombra.style.transform = 'scale(1)';
    sombra.style.opacity = String(MONEDA.sombraOpacidad);
    for (const b of brillos) b.style.opacity = '0';
    pararTodo(false);
    quitarWillChange();
    congelado = false;
    delete el.dataset.congelado;
  };

  const lanzarConfeti = () => {
    const u = unidad();
    const n = MONEDA.confetiPiezas;
    const piezas: HTMLElement[] = [];
    for (let i = 0; i < n; i++) {
      const pieza = document.createElement('i');
      pieza.className = 'mon-pieza';
      pieza.style.setProperty('--c', COLORES_CONFETI[i % COLORES_CONFETI.length]);
      confeti.append(pieza);
      piezas.push(pieza);
      // Abanico hacia arriba, repartido sin azar (es decoración: no toca el azar del juego)
      const ang = ((-165 + (150 * i) / (n - 1) + ((i * 37) % 11) - 5) * Math.PI) / 180;
      const dist = (26 + ((i * 53) % 22)) * u;
      const x1 = Math.cos(ang) * dist;
      const y1 = Math.sin(ang) * dist;
      const x2 = x1 * 1.25;
      const y2 = y1 + (30 + ((i * 29) % 14)) * u;
      const giro = (i % 2 === 0 ? 1 : -1) * (260 + ((i * 47) % 200));
      const c = anim(pieza, {
        transform: [
          'translate(0px, 0px) rotate(0deg) scale(0.6)',
          `translate(${x1.toFixed(1)}px, ${y1.toFixed(1)}px) rotate(${giro / 2}deg) scale(1)`,
          `translate(${x2.toFixed(1)}px, ${y2.toFixed(1)}px) rotate(${giro}deg) scale(0.9)`,
        ],
        opacity: [1, 1, 0],
      }, { duration: MONEDA.confetiMs / 1000, times: [0, 0.4, 1], ease: [CURVAS.frenando, CURVAS.acelerando] });
      void c.then(() => pieza.remove());
    }
  };

  const mostrarResultado = (lado: Lado) => {
    el.dataset.resultado = lado;
    if (lado === 'cara') {
      anim(destello, { opacity: [0, MONEDA.destelloOpacidad, 0] }, { duration: MONEDA.destelloMs / 1000, ease: 'easeOut' });
      if (!reducir) lanzarConfeti();
      return;
    }
    anim(velo, { opacity: [0, MONEDA.veloOpacidad] }, { duration: MONEDA.veloMs / 1000, ease: 'easeOut' });
    const d = MONEDA.candadoMs / 1000;
    if (reducir) {
      candado.style.transform = 'scale(1)';
      anim(candado, { opacity: [0, 1] }, { duration: d, ease: 'easeOut' });
    } else {
      anim(candado, { opacity: [0, 1], transform: [`scale(${MONEDA.candadoEscalaInicial})`, 'scale(1)'] }, { duration: d, ease: 'easeOut' });
    }
  };

  // ---- Toques: pulsar encoge, soltar dentro tira, cancelar o soltar fuera devuelve a 1 ----
  const dentro = (e: PointerEvent) => {
    const r = flota.getBoundingClientRect();
    const radio = r.width / 2;
    return Math.hypot(e.clientX - (r.left + radio), e.clientY - (r.top + r.height / 2)) <= radio;
  };

  const soltar = () => {
    if (!reducir && enEspera) anim(pulso, { transform: 'scale(1)' }, { duration: 0.12, ease: 'easeOut' });
  };

  const alBajar = (e: PointerEvent) => {
    if (puntero !== null || !e.isPrimary || !opciones.puedeTirar()) return;
    e.preventDefault();
    puntero = e.pointerId;
    try {
      flota.setPointerCapture(e.pointerId);
    } catch {
      /* sin captura: seguimos igual */
    }
    opciones.alPulsar?.();
    if (!reducir) anim(pulso, { transform: `scale(${MONEDA.pulsacionEscala})` }, { duration: MONEDA.pulsacionMs / 1000, ease: 'easeOut' });
  };

  const alSubir = (e: PointerEvent) => {
    if (e.pointerId !== puntero) return;
    puntero = null;
    if (dentro(e) && opciones.puedeTirar()) opciones.alTirar();
    else soltar();
  };

  const alCancelar = (e: PointerEvent) => {
    if (e.pointerId !== puntero) return;
    puntero = null;
    soltar();
  };

  const alTeclear = (e: KeyboardEvent) => {
    if ((e.key !== 'Enter' && e.key !== ' ') || e.repeat) return;
    e.preventDefault();
    if (opciones.puedeTirar()) opciones.alTirar();
  };

  const sinMenu = (e: Event) => e.preventDefault();
  /** La unidad (px) se mide al empezar la espera: si cambia el tamaño, se vuelve a medir. */
  const alRedimensionar = () => {
    if (enEspera && !congelado) espera();
  };

  flota.addEventListener('contextmenu', sinMenu);
  window.addEventListener('resize', alRedimensionar);
  flota.addEventListener('pointerdown', alBajar);
  flota.addEventListener('pointerup', alSubir);
  flota.addEventListener('pointercancel', alCancelar);
  flota.addEventListener('lostpointercapture', alCancelar);
  flota.addEventListener('keydown', alTeclear);

  return {
    el,
    espera,
    lanzar,
    colocarFinal,
    mostrarResultado,
    congelar() {
      if (congelado) return;
      congelado = true;
      el.dataset.congelado = 'true';
      for (const c of activas) c.pause();
    },
    continuar() {
      if (!congelado) return;
      congelado = false;
      delete el.dataset.congelado;
      for (const c of activas) c.play();
    },
    soltar,
    setReducir(v) {
      if (v === reducir) return;
      reducir = v;
      el.dataset.reducir = String(v);
      if (enEspera) espera();
    },
    destruir() {
      flota.removeEventListener('contextmenu', sinMenu);
      window.removeEventListener('resize', alRedimensionar);
      flota.removeEventListener('pointerdown', alBajar);
      flota.removeEventListener('pointerup', alSubir);
      flota.removeEventListener('pointercancel', alCancelar);
      flota.removeEventListener('lostpointercapture', alCancelar);
      flota.removeEventListener('keydown', alTeclear);
      pararTodo(false);
      el.querySelectorAll<HTMLElement>('*').forEach((n) => n.getAnimations().forEach((a) => a.cancel()));
      el.remove();
    },
  };
}

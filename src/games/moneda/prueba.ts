// «La Moneda»: banco de pruebas de la moneda 3D (etapa 1, SPEC §8), conservado para depurar:
// se abre con /jugar/moneda?banco (ver view.ts). La moneda en el centro y,
// debajo, el modo de la próxima tirada (forzar cara / forzar cruz / al azar), «Otra vez»,
// «Pausar / Reanudar», el interruptor «Reducir movimiento», el sonido y una línea de datos.
// Las reglas están en logic.ts: el resultado se decide al tirar, antes de animar, y el paso al
// resultado lo marca el tiempo de la lógica (un único bucle rAF, solo durante el vuelo).
import './view.css';
import type { ContextoJuego, CrearJuego, JuegoLocal } from '../contrato.ts';
import { icons } from '../../components/icons.ts';
import { getSettings, onSettingsChange, updateSettings } from '../../state/settings.ts';
import { MONEDA } from './config.ts';
import {
  avanzarBanco,
  cambiarReducirBanco,
  crearBanco,
  momentoCaida,
  momentosRebote,
  otraVezBanco,
  pausarBanco,
  reanudarBanco,
  reiniciarBanco,
  tirarBanco,
  transcurridoMs,
  type Banco,
  type Lado,
} from './logic.ts';
import { crearMoneda3d, type Moneda3d } from './moneda3d.ts';
import { crearSonidos, type Sonidos } from './sonidos.ts';

/** Si el móvil se atasca o vuelve de segundo plano, no se cuenta de golpe más que esto. */
const MAX_PASO_MS = 100;

type Modo = Lado | 'azar';

/** Icono de reanudar (triángulo), con el mismo trazo que los de src/components/icons.ts. */
const ICONO_SEGUIR =
  '<svg width="20" height="20" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2" stroke-linecap="round" stroke-linejoin="round" aria-hidden="true"><path d="M7 5v14l11-7Z"/></svg>';

const num = (n: number, dec = 0) => n.toLocaleString('es-ES', { minimumFractionDigits: dec, maximumFractionDigits: dec });

/** Banco de pruebas de la moneda (etapa 1). Se abre con /jugar/moneda?banco. */
export const crearBancoPruebas: CrearJuego = (): JuegoLocal => {
  let ctx: ContextoJuego | null = null;
  let banco: Banco | null = null;
  let el: HTMLElement | null = null;
  let moneda: Moneda3d | null = null;
  let sonidos: Sonidos | null = null;
  let quitarAjustes: (() => void) | null = null;
  let estadoEl: HTMLElement | null = null;
  let datosEl: HTMLElement | null = null;
  let cuentaEl: HTMLElement | null = null;
  let modo: Modo = 'azar';
  let raf = 0;
  let ultimo = 0;
  /** El reloj de la tirada empieza en el primer fotograma tras lanzar, como la animación nativa. */
  let sincronizar = false;
  /** Golpes contra el suelo ya sonados en la tirada en curso (caída y rebotes). */
  let golpes = 0;

  const vibrar = () => {
    if (getSettings().vibration && typeof navigator.vibrate === 'function') navigator.vibrate(MONEDA.vibracionMs);
  };

  const pintar = () => {
    if (!banco || !el || !estadoEl || !datosEl || !cuentaEl) return;
    const b = banco;
    const boton = (sel: string) => el?.querySelector<HTMLButtonElement>(sel);
    estadoEl.dataset.lado = b.fase === 'resultado' && b.tirada ? b.tirada.resultado : '';
    estadoEl.textContent = b.pausado
      ? 'En pausa'
      : b.fase === 'espera'
        ? 'Toca la moneda'
        : b.fase === 'vuelo'
          ? ' '
          : b.tirada?.resultado === 'cara'
            ? '¡Cara!'
            : 'Cruz';
    const t = b.fase === 'resultado' ? b.tirada : null;
    datosEl.textContent = [
      `Vueltas ${t ? t.vueltas : '–'}`,
      `Altura ${t ? num(t.altura, 1) : '–'}`,
      `Giro final ${t ? `${num(t.giroFinal)}°` : '–'}`,
    ].join(' · ');
    cuentaEl.textContent = `Caras ${b.caras} · Cruces ${b.cruces}`;
    el.dataset.reducir = String(b.reducirMovimiento);
    for (const m of ['cara', 'cruz', 'azar'] as const) {
      boton(`[data-modo="${m}"]`)?.setAttribute('aria-pressed', String(modo === m));
    }
    const pausa = boton('[data-accion="pausa"]');
    if (pausa) {
      pausa.innerHTML = `${b.pausado ? ICONO_SEGUIR : icons.pause}<span>${b.pausado ? 'Reanudar' : 'Pausar'}</span>`;
      pausa.setAttribute('aria-pressed', String(b.pausado));
    }
    const otra = boton('[data-accion="otra"]');
    if (otra) otra.disabled = b.pausado || b.fase !== 'resultado';
    const reducir = boton('[data-accion="reducir"]');
    if (reducir) {
      reducir.setAttribute('aria-checked', String(b.reducirMovimiento));
      reducir.disabled = b.fase === 'vuelo';
    }
    boton('[data-accion="sonido"]')?.setAttribute('aria-pressed', String(getSettings().sound));
  };

  /** La lógica pasó a resultado: pose final (misma cara que la animación) y efecto del resultado. */
  const alResultado = () => {
    if (!banco?.tirada || !moneda) return;
    moneda.colocarFinal(banco.tirada);
    moneda.mostrarResultado(banco.tirada.resultado);
    pintar();
  };

  /** Sonido y vibración al tocar el suelo, según el tiempo de la lógica (no suenan si se pausa antes). */
  const golpesSuelo = () => {
    if (!banco || !sonidos) return;
    const t = transcurridoMs(banco);
    const instantes = banco.reducirMovimiento ? [momentoCaida(true)] : [momentoCaida(false), ...momentosRebote()];
    while (golpes < instantes.length && t >= instantes[golpes]) {
      if (golpes === 0) {
        sonidos.caer(1);
        vibrar();
      } else sonidos.caer(golpes === 1 ? 0.45 : 0.2);
      golpes++;
    }
  };

  const bucle = () => {
    raf = 0;
    if (!banco || !ctx || banco.fase !== 'vuelo' || banco.pausado) return;
    const ahora = ctx.ahora();
    if (sincronizar) {
      sincronizar = false;
      ultimo = ahora;
      raf = requestAnimationFrame(bucle);
      return;
    }
    const dt = Math.min(MAX_PASO_MS, ahora - ultimo);
    ultimo = ahora;
    banco = avanzarBanco(banco, dt);
    golpesSuelo();
    if (banco.fase === 'resultado') {
      alResultado();
      return; // sin más fotogramas hasta la próxima tirada
    }
    raf = requestAnimationFrame(bucle);
  };

  const arrancar = () => {
    cancelAnimationFrame(raf);
    raf = 0;
    if (!ctx || !banco || banco.fase !== 'vuelo' || banco.pausado) return;
    ultimo = ctx.ahora();
    raf = requestAnimationFrame(bucle);
  };

  /** Primera vez tras lanzar: el reloj se pone en marcha en el siguiente fotograma. */
  const arrancarTirada = () => {
    arrancar();
    sincronizar = true;
  };

  const puedeTirar = () => !!banco && banco.fase === 'espera' && !banco.pausado;

  const tirar = () => {
    if (!banco || !ctx || !moneda) return;
    const nuevo = tirarBanco(banco, ctx.azar, modo === 'azar' ? undefined : modo);
    if (nuevo === banco || !nuevo.tirada) {
      moneda.soltar();
      return;
    }
    banco = nuevo;
    golpes = 0;
    sonidos?.lanzar();
    moneda.lanzar(nuevo.tirada);
    pintar();
    arrancarTirada();
  };

  const pausar = () => {
    if (!banco || banco.pausado) return;
    banco = pausarBanco(banco);
    cancelAnimationFrame(raf);
    raf = 0;
    moneda?.congelar();
    pintar();
  };

  const reanudar = () => {
    if (!banco || !banco.pausado) return;
    const enVuelo = banco.fase === 'vuelo';
    banco = reanudarBanco(banco);
    if (enVuelo) alResultado(); // resultado ya decidido, sin vuelo
    else moneda?.continuar();
    pintar();
  };

  const alPulsar = (e: MouseEvent) => {
    const objetivo = e.target instanceof Element ? e.target.closest<HTMLElement>('[data-modo], [data-accion]') : null;
    if (!objetivo || !banco || !moneda) return;
    const m = objetivo.dataset.modo;
    if (m === 'cara' || m === 'cruz' || m === 'azar') {
      modo = m;
    } else {
      switch (objetivo.dataset.accion) {
        case 'pausa':
          if (banco.pausado) reanudar();
          else pausar();
          return;
        case 'otra': {
          const nuevo = otraVezBanco(banco);
          if (nuevo !== banco) {
            banco = nuevo;
            moneda.espera(true);
          }
          break;
        }
        case 'reducir': {
          const nuevo = cambiarReducirBanco(banco, !banco.reducirMovimiento);
          if (nuevo !== banco) {
            banco = nuevo;
            moneda.setReducir(nuevo.reducirMovimiento);
          }
          break;
        }
        case 'sonido':
          sonidos?.preparar();
          updateSettings({ sound: !getSettings().sound });
          break;
      }
    }
    pintar();
  };

  return {
    montar(raiz, contexto) {
      ctx = contexto;
      banco = crearBanco({ reducirMovimiento: contexto.reducirMovimiento });
      el = document.createElement('div');
      el.className = 'mon-banco';
      el.innerHTML = `
        <div class="mon-banco__mesa"></div>
        <div class="mon-banco__modos" role="group" aria-label="Próxima tirada">
          <button type="button" class="mon-boton" data-modo="cara">Forzar cara</button>
          <button type="button" class="mon-boton" data-modo="cruz">Forzar cruz</button>
          <button type="button" class="mon-boton" data-modo="azar">Al azar</button>
        </div>
        <div class="mon-banco__controles">
          <button type="button" class="mon-boton mon-boton--corto" data-accion="pausa" aria-pressed="false"></button>
          <button type="button" class="mon-boton mon-boton--corto" data-accion="otra">${icons.refresh}<span>Otra vez</span></button>
          <button type="button" class="mon-boton mon-boton--corto mon-interruptor" data-accion="reducir" role="switch" aria-checked="false" aria-label="Reducir movimiento">
            <span class="mon-interruptor__pista" aria-hidden="true"><span></span></span>
            <span aria-hidden="true">Reducir</span>
          </button>
          <button type="button" class="mon-boton mon-boton--corto" data-accion="sonido" aria-pressed="true">${icons.sound}<span>Sonido</span></button>
        </div>`;
      raiz.append(el);
      sonidos = crearSonidos(() => getSettings().sound);
      moneda = crearMoneda3d({
        reducirMovimiento: banco.reducirMovimiento,
        puedeTirar,
        alTirar: tirar,
        alPulsar: () => sonidos?.preparar(),
      });
      // Textos dentro de la escena: estado y recuento arriba (zona de vuelo), datos abajo (suelo)
      const cabecera = document.createElement('div');
      cabecera.className = 'mon-banco__cabecera';
      estadoEl = document.createElement('p');
      estadoEl.className = 'mon-banco__estado';
      estadoEl.setAttribute('aria-live', 'polite');
      cuentaEl = document.createElement('p');
      cuentaEl.className = 'mon-banco__cuenta';
      cabecera.append(estadoEl, cuentaEl);
      datosEl = document.createElement('p');
      datosEl.className = 'mon-banco__datos';
      moneda.el.prepend(cabecera);
      moneda.el.append(datosEl);
      el.querySelector('.mon-banco__mesa')?.append(moneda.el);
      quitarAjustes = onSettingsChange(() => pintar());
      el.addEventListener('click', alPulsar);
      ctx.alPuntuar(0);
      moneda.espera();
      pintar();
    },
    pausar,
    reanudar,
    reiniciar() {
      if (!ctx || !banco || !moneda) return;
      cancelAnimationFrame(raf);
      raf = 0;
      banco = reiniciarBanco(banco);
      golpes = 0;
      moneda.espera();
      ctx.alPuntuar(0);
      pintar();
    },
    destruir() {
      cancelAnimationFrame(raf);
      raf = 0;
      el?.removeEventListener('click', alPulsar);
      quitarAjustes?.();
      moneda?.destruir();
      sonidos?.cerrar();
      el?.remove();
      el = estadoEl = datosEl = cuentaEl = null;
      moneda = null;
      sonidos = null;
      quitarAjustes = null;
      banco = null;
      ctx = null;
    },
  };
};



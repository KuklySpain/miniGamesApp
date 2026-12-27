// Pantalla que aloja un juego local (un solo móvil): marcador, pausa, fin de partida y récord.
// El juego cumple el contrato de src/games/contrato.ts; esta pantalla no conoce sus reglas.
import { t } from '../i18n';
import { navigate, type Screen } from '../router';
import { createTopbar } from '../components/topbar';
import { icons } from '../components/icons';
import { findJuegoLocal } from '../games/registry';
import type { JuegoLocal } from '../games/contrato';
import { feedback } from '../state/feedback';

/** Tras abrir la capa, ignora los toques un momento: el mismo toque que la abrió no debe pulsar sus botones. */
const BLOQUEO_CAPA_MS = 400;

const claveRecord = (id: string) => `brindis:record:${id}`;

function leerRecord(id: string): number {
  const n = Number(localStorage.getItem(claveRecord(id)));
  return Number.isFinite(n) && n > 0 ? n : 0;
}

export const jugar: Screen = (root, { id }) => {
  const meta = findJuegoLocal(id);
  if (!meta) {
    navigate('/juegos', { replace: true });
    return;
  }
  const topbar = createTopbar({ back: true });
  const el = document.createElement('main');
  el.className = 'screen jugar';
  el.style.setProperty('--game', meta.color);
  el.innerHTML = `
    <div class="jugar__hud">
      <h1 class="jugar__nombre">${t(`games.${meta.id}.name`)}</h1>
      <p class="jugar__puntos" aria-live="polite"><span class="sr-only">${t('jugar.puntos')}: </span><b data-puntos>0</b></p>
      <div class="jugar__extra" data-hud></div>
      <button class="jugar__pausa" data-act="pausa" aria-label="${t('jugar.pausa')}" disabled>${icons.pause}</button>
    </div>
    <p class="jugar__controles" data-controles></p>
    <div class="jugar__juego" data-juego></div>
    <div class="jugar__capa" data-capa hidden>
      <div class="jugar__panel" role="dialog" aria-modal="true" aria-labelledby="jugar-capa-titulo">
        <h2 class="jugar__titulo" id="jugar-capa-titulo" data-titulo></h2>
        <p class="jugar__resultado" data-resultado></p>
        <button class="btn" data-act="principal"></button>
        <button class="btn btn--ghost" data-act="reiniciar">${t('jugar.reiniciar')}</button>
        <button class="btn btn--ghost" data-act="salir">${t('jugar.salir')}</button>
      </div>
    </div>`;
  root.append(topbar.el, el);

  const q = <T extends HTMLElement>(sel: string) => el.querySelector<T>(sel)!;
  const puntosEl = q('[data-puntos]');
  const pausaBtn = q<HTMLButtonElement>('[data-act="pausa"]');
  const capa = q('[data-capa]');
  const titulo = q('[data-titulo]');
  const resultado = q('[data-resultado]');
  const principal = q<HTMLButtonElement>('[data-act="principal"]');
  const reiniciarBtn = q<HTMLButtonElement>('[data-act="reiniciar"]');

  let juego: JuegoLocal | null = null;
  let vivo = true;
  let terminado = false;
  let conPuntuacion = true;
  let capaAbiertaEn = 0;

  const cerrarCapa = () => {
    capa.hidden = true;
  };
  const abrirPausa = () => {
    if (!juego || terminado || !capa.hidden) return;
    juego.pausar();
    titulo.textContent = t('jugar.pausado');
    resultado.textContent = '';
    principal.textContent = t('jugar.reanudar');
    principal.dataset.modo = 'reanudar';
    reiniciarBtn.hidden = false;
    capa.hidden = false;
    capaAbiertaEn = performance.now();
    principal.focus();
  };
  const abrirFin = (puntos: number, resumen?: string) => {
    if (!conPuntuacion) {
      titulo.textContent = t('jugar.finSinPuntos');
      resultado.textContent = resumen ?? '';
      principal.textContent = t('jugar.otraVez');
      principal.dataset.modo = 'otra';
      reiniciarBtn.hidden = true;
      capa.hidden = false;
      capaAbiertaEn = performance.now();
      principal.focus();
      return;
    }
    const record = leerRecord(meta.id);
    const nuevo = puntos > record;
    if (nuevo) localStorage.setItem(claveRecord(meta.id), String(puntos));
    titulo.textContent = t('jugar.fin');
    resultado.innerHTML = `<b>${t(puntos === 1 ? 'jugar.resultadoUno' : 'jugar.resultado', { puntos })}</b><br>${
      nuevo ? t('jugar.nuevoRecord') : t('jugar.record', { puntos: record })
    }`;
    principal.textContent = t('jugar.otraVez');
    principal.dataset.modo = 'otra';
    reiniciarBtn.hidden = true;
    capa.hidden = false;
    capaAbiertaEn = performance.now();
    principal.focus();
  };
  const empezarDeNuevo = () => {
    terminado = false;
    pausaBtn.disabled = false;
    cerrarCapa();
    juego?.reiniciar();
  };

  el.addEventListener('click', (e) => {
    const act = (e.target as HTMLElement).closest<HTMLElement>('[data-act]')?.dataset.act;
    if (!act || !juego) return;
    if (act !== 'pausa' && !capa.hidden && performance.now() - capaAbiertaEn < BLOQUEO_CAPA_MS) return;
    feedback();
    if (act === 'pausa') abrirPausa();
    else if (act === 'reiniciar') empezarDeNuevo();
    else if (act === 'salir') navigate('/juegos');
    else if (act === 'principal') {
      if (principal.dataset.modo === 'otra') empezarDeNuevo();
      else {
        cerrarCapa();
        juego.reanudar();
      }
    }
  });

  // Al salir de la app (otra pestaña, bloqueo de pantalla, llamada) se pausa sola
  const alCambiarVisibilidad = () => {
    if (document.visibilityState === 'hidden') abrirPausa();
  };
  document.addEventListener('visibilitychange', alCambiarVisibilidad);

  meta
    .load()
    .then(({ crear, config }) => {
      if (!vivo) return;
      q('[data-controles]').textContent = config.controles;
      conPuntuacion = config.conPuntuacion !== false;
      q('.jugar__puntos').hidden = !conPuntuacion;
      juego = crear();
      juego.montar(q('[data-juego]'), {
        ahora: () => performance.now(),
        azar: Math.random,
        reducirMovimiento: matchMedia('(prefers-reduced-motion: reduce)').matches,
        hud: q('[data-hud]'),
        alPuntuar: (puntos) => {
          if (conPuntuacion) puntosEl.textContent = String(puntos);
        },
        alTerminar: ({ puntos, resumen }) => {
          if (terminado) return;
          terminado = true;
          pausaBtn.disabled = true;
          feedback('card');
          abrirFin(puntos, resumen);
        },
      });
      pausaBtn.disabled = false;
    })
    .catch(() => {
      if (vivo) q('[data-juego]').innerHTML = `<p class="jugar__error">${t('jugar.errorCarga')}</p>`;
    });

  return () => {
    vivo = false;
    document.removeEventListener('visibilitychange', alCambiarVisibilidad);
    juego?.destruir();
    juego = null;
    topbar.destroy();
  };
};

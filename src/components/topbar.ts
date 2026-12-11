import { t } from '../i18n';
import { navigate, goBack } from '../router';
import { getSettings, onSettingsChange, toggleTheme } from '../state/settings';
import { feedback } from '../state/feedback';
import { icons } from './icons';

interface TopbarOptions {
  back?: boolean;
  settings?: boolean;
  /** Fondo transparente pensado para flotar sobre color (carrusel, juego). */
  floating?: boolean;
}

/** Barra superior: volver (opcional), modo día/noche y ajustes. */
export interface Topbar {
  el: HTMLElement;
  destroy: () => void;
  /** Botón extra a la izquierda del de tema (p. ej. la corona del anfitrión). null lo oculta. */
  setExtra: (boton: { icon: string; label: string; onClick: () => void } | null) => void;
  /** Sustituye el lado izquierdo (p. ej. por la etiqueta del juego). null vuelve al botón de volver. */
  setLeft: (html: string | null) => void;
}

export function createTopbar({ back = false, settings = true }: TopbarOptions = {}): Topbar {
  const el = document.createElement('header');
  el.className = 'topbar';
  el.innerHTML = `
    <div class="topbar__side" data-side="left">
      ${back ? `<button class="icon-btn" data-act="back" aria-label="${t('topbar.back')}">${icons.back}</button>` : ''}
    </div>
    <div class="topbar__side">
      <button class="icon-btn" data-act="extra" hidden></button>
      <button class="icon-btn" data-act="theme"></button>
      ${settings ? `<button class="icon-btn" data-act="settings" aria-label="${t('topbar.settings')}">${icons.gear}</button>` : ''}
    </div>`;

  const themeBtn = el.querySelector<HTMLButtonElement>('[data-act="theme"]')!;
  const paintTheme = () => {
    const night = getSettings().theme === 'night';
    themeBtn.innerHTML = night ? icons.sun : icons.moon;
    themeBtn.setAttribute('aria-label', t(night ? 'topbar.toDay' : 'topbar.toNight'));
  };
  paintTheme();
  const off = onSettingsChange(paintTheme);

  const extraBtn = el.querySelector<HTMLButtonElement>('[data-act="extra"]')!;
  let extraClick: (() => void) | null = null;
  const setExtra: Topbar['setExtra'] = (boton) => {
    extraClick = boton?.onClick ?? null;
    extraBtn.hidden = !boton;
    if (boton) {
      extraBtn.innerHTML = boton.icon;
      extraBtn.setAttribute('aria-label', boton.label);
    }
  };

  const left = el.querySelector<HTMLElement>('[data-side="left"]')!;
  const leftDefault = left.innerHTML;
  let leftActual: string | null = null;
  const setLeft: Topbar['setLeft'] = (html) => {
    if (html === leftActual) return;
    leftActual = html;
    left.innerHTML = html ?? leftDefault;
  };

  el.addEventListener('click', (e) => {
    e.stopPropagation(); // la portada escucha toques en toda la pantalla
    const act = (e.target as HTMLElement).closest<HTMLElement>('[data-act]')?.dataset.act;
    if (!act) return;
    feedback();
    if (act === 'theme') toggleTheme();
    if (act === 'settings') navigate('/ajustes');
    if (act === 'back') goBack();
    if (act === 'extra') extraClick?.();
  });

  return { el, destroy: off, setExtra, setLeft };
}

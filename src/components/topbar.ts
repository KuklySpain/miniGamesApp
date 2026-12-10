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
export function createTopbar({ back = false, settings = true }: TopbarOptions = {}): {
  el: HTMLElement;
  destroy: () => void;
} {
  const el = document.createElement('header');
  el.className = 'topbar';
  el.innerHTML = `
    <div class="topbar__side">
      ${back ? `<button class="icon-btn" data-act="back" aria-label="${t('topbar.back')}">${icons.back}</button>` : ''}
    </div>
    <div class="topbar__side">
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

  el.addEventListener('click', (e) => {
    e.stopPropagation(); // la portada escucha toques en toda la pantalla
    const act = (e.target as HTMLElement).closest<HTMLElement>('[data-act]')?.dataset.act;
    if (!act) return;
    feedback();
    if (act === 'theme') toggleTheme();
    if (act === 'settings') navigate('/ajustes');
    if (act === 'back') goBack();
  });

  return { el, destroy: off };
}

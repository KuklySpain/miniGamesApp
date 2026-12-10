import { t } from '../i18n';
import type { Screen } from '../router';
import { createTopbar } from '../components/topbar';
import { icons } from '../components/icons';
import { getSettings, onSettingsChange, updateSettings, type Theme } from '../state/settings';
import { feedback } from '../state/feedback';

export const ajustes: Screen = (root) => {
  const topbar = createTopbar({ back: true });
  const el = document.createElement('main');
  el.className = 'screen ajustes';
  el.innerHTML = `
    <h1 class="ajustes__title">${t('settings.title')}</h1>

    <section aria-labelledby="s-apariencia">
      <h2 class="ajustes__label" id="s-apariencia">${t('settings.appearance')}</h2>
      <div class="segmented" role="radiogroup" aria-labelledby="s-apariencia">
        <button role="radio" data-theme-opt="day">${t('settings.day')}</button>
        <button role="radio" data-theme-opt="night">${t('settings.night')}</button>
      </div>
    </section>

    <section aria-labelledby="s-sonido">
      <h2 class="ajustes__label" id="s-sonido">${t('settings.soundAndVibration')}</h2>
      <div class="list">
        <label class="list__row">
          <span id="l-sound">${t('settings.sound')}</span>
          <button class="switch" role="switch" data-key="sound" aria-labelledby="l-sound"></button>
        </label>
        <label class="list__row">
          <span id="l-vib">${t('settings.vibration')}</span>
          <button class="switch" role="switch" data-key="vibration" aria-labelledby="l-vib"></button>
        </label>
      </div>
    </section>

    <section aria-labelledby="s-idioma">
      <h2 class="ajustes__label" id="s-idioma">${t('settings.language')}</h2>
      <div class="list" role="radiogroup" aria-labelledby="s-idioma">
        <div class="list__row" role="radio" aria-checked="true" tabindex="0">
          <span>${t('settings.spanish')}</span>${icons.check}
        </div>
      </div>
    </section>

    <p class="ajustes__version">${t('settings.version', { v: __APP_VERSION__ })}</p>`;

  const paint = () => {
    const s = getSettings();
    el.querySelectorAll<HTMLButtonElement>('[data-theme-opt]').forEach((b) => {
      b.setAttribute('aria-checked', String(b.dataset.themeOpt === s.theme));
    });
    el.querySelectorAll<HTMLButtonElement>('.switch').forEach((b) => {
      b.setAttribute('aria-checked', String(s[b.dataset.key as 'sound' | 'vibration']));
    });
  };
  paint();
  const off = onSettingsChange(paint);

  el.addEventListener('click', (e) => {
    const target = e.target as HTMLElement;
    const opt = target.closest<HTMLElement>('[data-theme-opt]');
    if (opt) {
      updateSettings({ theme: opt.dataset.themeOpt as Theme });
      feedback();
      return;
    }
    const sw = target.closest<HTMLElement>('.switch');
    if (sw) {
      e.preventDefault(); // evita el doble clic que provoca el <label>
      const key = sw.dataset.key as 'sound' | 'vibration';
      updateSettings({ [key]: !getSettings()[key] });
      feedback();
    }
  });

  root.append(topbar.el, el);
  return () => {
    topbar.destroy();
    off();
  };
};

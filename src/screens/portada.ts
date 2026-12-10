import logoUrl from '../assets/logo.webp';
import { t } from '../i18n';
import { navigate, type Screen } from '../router';
import { createTopbar } from '../components/topbar';
import { feedback } from '../state/feedback';

export const portada: Screen = (root) => {
  const topbar = createTopbar();
  const el = document.createElement('main');
  el.className = 'portada';
  el.innerHTML = `
    <div class="portada__logo">
      <img src="${logoUrl}" width="310" height="310" alt="${t('app.logoAlt')}" draggable="false" />
    </div>
    <h1 class="portada__title">${t('app.name')}</h1>
    <p class="portada__tagline">${t('app.tagline')}</p>
    <p class="portada__start" aria-hidden="true">${t('app.tapToStart')}</p>
    <button class="sr-only" data-start>${t('app.tapToStart')}</button>`;

  const go = () => {
    feedback();
    navigate('/juegos');
  };
  el.addEventListener('click', go); // el botón sr-only cubre teclado y lectores de pantalla

  root.append(topbar.el, el);
  return () => {
    topbar.destroy();
  };
};

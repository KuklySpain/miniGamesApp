import { t } from '../../i18n';
import { navigate } from '../../router';
import type { GameModule } from '../types';

/** Pantalla provisional para juegos que aún no están listos. */
export const comingSoon: GameModule = {
  ready: false,
  mount(root, meta) {
    const el = document.createElement('div');
    el.className = 'soon';
    el.innerHTML = `
      <div class="soon__art">${meta.illustration}</div>
      <div class="soon__panel">
        <h2>${t('game.soonTitle')}</h2>
        <p>${t('game.soonText')}</p>
        <button class="btn" data-go="/juego/yo-nunca">${t('games.yo-nunca.name')}</button>
        <button class="btn btn--ghost" data-go="/juegos">${t('game.backToMenu')}</button>
      </div>`;
    el.addEventListener('click', (e) => {
      const go = (e.target as HTMLElement).closest<HTMLElement>('[data-go]')?.dataset.go;
      if (go) navigate(go, { replace: true });
    });
    root.append(el);
    return () => {};
  },
};

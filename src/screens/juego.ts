import { t } from '../i18n';
import { navigate, type Screen } from '../router';
import { createTopbar } from '../components/topbar';
import { findGame } from '../games/registry';

export const juego: Screen = (root, { id }) => {
  const meta = findGame(id);
  if (!meta) {
    navigate('/juegos', { replace: true });
    return;
  }
  const topbar = createTopbar({ back: true });
  const el = document.createElement('main');
  el.className = 'juego';
  el.style.setProperty('--game', meta.color);
  el.setAttribute('aria-label', t(`games.${meta.id}.name`));
  root.append(topbar.el, el);

  let unmount: (() => void) | undefined;
  let alive = true;
  meta.load().then((mod) => {
    if (alive) unmount = mod.mount(el, meta);
  });

  return () => {
    alive = false;
    unmount?.();
    topbar.destroy();
  };
};

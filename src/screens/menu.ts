import { t } from '../i18n';
import { navigate, type Screen } from '../router';
import { createTopbar } from '../components/topbar';
import { icons } from '../components/icons';
import { juegosMenu as games } from '../games/registry';
import type { JuegoMenu } from '../games/types';
import { feedback } from '../state/feedback';

const KEY = 'brindis:menu-index';

/** Jugadores (juegos de sala) o «1 móvil» (juegos locales). */
const jugadores = (g: JuegoMenu) =>
  g.modo === 'local' ? t('menu.unMovil') : t('menu.players', { min: g.minPlayers, max: g.maxPlayers });

/** A dónde lleva «Jugar». */
const destino = (g: JuegoMenu) => (g.modo === 'local' ? `/jugar/${g.id}` : `/crear/${g.id}`);

export const menu: Screen = (root) => {
  const topbar = createTopbar();
  const el = document.createElement('main');
  el.className = 'menu';
  el.innerHTML = `
    <h1 class="sr-only">${t('menu.title')}</h1>
    <div class="menu__track" tabindex="0" aria-roledescription="carrusel" aria-label="${t('menu.title')}">
      ${games
        .map(
          (g, i) => `
        <section class="slide" style="--game:${g.color}" aria-roledescription="diapositiva"
          aria-label="${t('menu.slide', { n: i + 1, total: games.length })}">
          ${
            g.portada
              ? `<div class="slide__art slide__art--foto"><img src="${g.portada}" alt="" draggable="false" decoding="async" /></div>`
              : `<div class="slide__art">${g.illustration ?? ''}</div>`
          }
          <div class="slide__panel">
            <div class="slide__meta">
              <span class="chip">${t(`games.${g.id}.category`)}</span>
              <span class="slide__players">${icons.users}${jugadores(g)}</span>
            </div>
            <h2 class="slide__name">${t(`games.${g.id}.name`)}</h2>
            <p class="slide__desc">${t(`games.${g.id}.description`)}</p>
            <button class="btn" data-play="${i}">${t('menu.play')}</button>
          </div>
        </section>`,
        )
        .join('')}
    </div>
    <div class="menu__dots">
      ${games
        .map(
          (g, i) =>
            `<button class="dot" data-dot="${i}" aria-label="${t('menu.goTo', { n: i + 1, name: t(`games.${g.id}.name`) })}"></button>`,
        )
        .join('')}
    </div>`;

  const track = el.querySelector<HTMLElement>('.menu__track')!;
  const slides = [...el.querySelectorAll<HTMLElement>('.slide')];
  const dots = [...el.querySelectorAll<HTMLButtonElement>('.dot')];
  let active = -1;

  const width = () => track.clientWidth || 1;
  const setActive = (i: number) => {
    if (i === active) return;
    active = i;
    sessionStorage.setItem(KEY, String(i));
    dots.forEach((d, j) => d.setAttribute('aria-current', String(i === j)));
    slides.forEach((s, j) => s.toggleAttribute('inert', i !== j));
  };
  const goTo = (i: number, smooth = true) => {
    const idx = Math.max(0, Math.min(games.length - 1, i));
    track.scrollTo({ left: idx * width(), behavior: smooth ? 'smooth' : 'instant' });
    setActive(idx);
  };

  let raf = 0;
  track.addEventListener('scroll', () => {
    cancelAnimationFrame(raf);
    raf = requestAnimationFrame(() => setActive(Math.round(track.scrollLeft / width())));
  });

  // Arrastre con ratón en escritorio (en táctil manda el scroll nativo)
  let drag: { x: number; left: number; moved: boolean } | null = null;
  track.addEventListener('pointerdown', (e) => {
    if (e.pointerType !== 'mouse' || e.button !== 0) return;
    drag = { x: e.clientX, left: track.scrollLeft, moved: false };
  });
  window.addEventListener('pointermove', onMove);
  window.addEventListener('pointerup', onUp);
  function onMove(e: PointerEvent) {
    if (!drag) return;
    const dx = e.clientX - drag.x;
    if (!drag.moved && Math.abs(dx) > 5) {
      drag.moved = true;
      track.classList.add('is-dragging');
    }
    if (drag.moved) track.scrollLeft = drag.left - dx;
  }
  function onUp(e: PointerEvent) {
    if (!drag) return;
    const { x, left, moved } = drag;
    drag = null;
    if (!moved) return;
    const from = Math.round(left / width());
    const dx = e.clientX - x;
    track.classList.remove('is-dragging');
    goTo(Math.abs(dx) > 60 ? from + (dx < 0 ? 1 : -1) : from);
    // evita que el clic final del arrastre active "Jugar"
    track.addEventListener('click', (ev) => ev.stopPropagation(), { capture: true, once: true });
  }

  track.addEventListener('keydown', (e) => {
    if (e.key === 'ArrowRight') goTo(active + 1);
    if (e.key === 'ArrowLeft') goTo(active - 1);
  });

  el.addEventListener('click', (e) => {
    const target = e.target as HTMLElement;
    const play = target.closest<HTMLElement>('[data-play]')?.dataset.play;
    if (play) {
      feedback();
      navigate(destino(games[Number(play)]));
      return;
    }
    const dot = target.closest<HTMLElement>('[data-dot]')?.dataset.dot;
    if (dot) goTo(Number(dot));
  });

  const onResize = () => goTo(active, false);
  window.addEventListener('resize', onResize);

  root.append(topbar.el, el);
  goTo(Number(sessionStorage.getItem(KEY)) || 0, false);

  return () => {
    topbar.destroy();
    cancelAnimationFrame(raf);
    window.removeEventListener('pointermove', onMove);
    window.removeEventListener('pointerup', onUp);
    window.removeEventListener('resize', onResize);
  };
};

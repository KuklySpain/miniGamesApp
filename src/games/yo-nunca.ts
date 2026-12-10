import data from '../data/yo-nunca.json';
import { t } from '../i18n';
import { feedback } from '../state/feedback';
import { icons } from '../components/icons';
import { createDeck } from './shared/deck';
import type { GameModule } from './types';

const SWIPE = 80; // px para considerar que se ha deslizado la carta

const yoNunca: GameModule = {
  ready: true,
  mount(root) {
    const deck = createDeck(data.cartas);
    const el = document.createElement('div');
    el.className = 'cards';
    el.innerHTML = `
      <h1 class="cards__title">${t('games.yo-nunca.name')}</h1>
      <div class="cards__stage">
        <button class="card" aria-live="polite">
          <span class="card__prefix"></span>
          <span class="card__text"></span>
        </button>
      </div>
      <div class="cards__panel">
        <p class="cards__counter"></p>
        <button class="btn" data-act="next"></button>
        <p class="cards__note">${t('game.hint')} · ${t('game.responsible')}</p>
      </div>`;

    const card = el.querySelector<HTMLButtonElement>('.card')!;
    const prefix = el.querySelector<HTMLElement>('.card__prefix')!;
    const text = el.querySelector<HTMLElement>('.card__text')!;
    const counter = el.querySelector<HTMLElement>('.cards__counter')!;
    const nextBtn = el.querySelector<HTMLButtonElement>('[data-act="next"]')!;
    let finished = false;

    const show = (direction: 1 | -1 = 1) => {
      const statement = deck.next();
      finished = statement === null;
      if (finished) {
        prefix.textContent = '';
        text.textContent = t('game.finished');
        counter.textContent = t('game.finishedText');
        nextBtn.innerHTML = `${icons.shuffle}<span>${t('game.shuffle')}</span>`;
      } else {
        prefix.textContent = t('games.yo-nunca.prefix');
        text.textContent = statement;
        counter.textContent = t('game.counter', { n: deck.position, total: deck.total });
        nextBtn.textContent = t('game.next');
      }
      card.classList.toggle('card--end', finished);
      card.style.setProperty('--enter-from', `${direction * 40}px`);
      card.classList.remove('card--enter');
      void card.offsetWidth; // reinicia la animación de entrada
      card.classList.add('card--enter');
    };

    const advance = (direction: 1 | -1 = 1) => {
      feedback('card');
      if (finished) deck.reset();
      show(direction);
    };

    // Deslizar la carta con el dedo (o el ratón)
    let startX = 0;
    let dx = 0;
    let dragging = false;
    card.addEventListener('pointerdown', (e) => {
      dragging = true;
      startX = e.clientX;
      dx = 0;
      card.setPointerCapture(e.pointerId);
      card.classList.add('card--drag');
    });
    card.addEventListener('pointermove', (e) => {
      if (!dragging) return;
      dx = e.clientX - startX;
      card.style.transform = `translateX(${dx}px) rotate(${dx / 18}deg)`;
    });
    const release = () => {
      if (!dragging) return;
      dragging = false;
      card.classList.remove('card--drag');
      card.style.transform = '';
      if (Math.abs(dx) > SWIPE) advance(dx > 0 ? -1 : 1);
    };
    card.addEventListener('pointerup', release);
    card.addEventListener('pointercancel', release);
    card.addEventListener('click', () => {
      const moved = Math.abs(dx) > 6;
      dx = 0;
      if (!moved) advance(); // un toque sin arrastre (o Enter) también pasa
    });
    nextBtn.addEventListener('click', () => advance());

    show();
    root.append(el);
    return () => {};
  },
};

export default yoNunca;

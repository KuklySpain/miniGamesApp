import { t } from '../i18n';
import { navigate, type Screen } from '../router';
import { createTopbar } from '../components/topbar';
import { findGame } from '../games/registry';
import { feedback } from '../state/feedback';
import { MAX_PLAYER_NAME, MAX_ROOM_NAME } from '../realtime/limits';
import { savedName, saveName, gameChip, salaErrorMessage } from './sala-shared';

export const crearSala: Screen = (root, { juego }) => {
  const meta = findGame(juego);
  if (!meta) {
    navigate('/juegos', { replace: true });
    return;
  }
  const topbar = createTopbar({ back: true });
  const el = document.createElement('main');
  el.className = 'screen sala';
  el.style.setProperty('--game', meta.color);
  el.innerHTML = `
    <form class="sala__form" novalidate>
      ${gameChip(meta)}
      <h1 class="sala__title">${t('sala.crearTitulo')}</h1>
      <p class="sala__intro">${t('sala.crearIntro')}</p>

      <label class="field">
        <span class="field__label">${t('sala.nombreJugador')}</span>
        <input class="field__input" name="jugador" maxlength="${MAX_PLAYER_NAME}" autocomplete="nickname"
          placeholder="${t('sala.nombreJugadorEj')}" enterkeyhint="next" />
      </label>
      <label class="field">
        <span class="field__label">${t('sala.nombreSala')}</span>
        <input class="field__input" name="sala" maxlength="${MAX_ROOM_NAME}" autocomplete="off"
          placeholder="${t('sala.nombreSalaEj')}" enterkeyhint="go" />
      </label>

      <p class="sala__alert" role="alert"></p>
      <div class="sala__actions">
        <button class="btn" type="submit">${t('sala.crear')}</button>
      </div>
    </form>`;

  const form = el.querySelector('form')!;
  const jugador = form.elements.namedItem('jugador') as HTMLInputElement;
  const sala = form.elements.namedItem('sala') as HTMLInputElement;
  const alert = el.querySelector<HTMLElement>('.sala__alert')!;
  const submit = form.querySelector<HTMLButtonElement>('[type="submit"]')!;
  jugador.value = savedName();

  form.addEventListener('submit', async (e) => {
    e.preventDefault();
    const nombre = jugador.value.trim();
    const nombreSala = sala.value.trim();
    jugador.toggleAttribute('aria-invalid', !nombre);
    sala.toggleAttribute('aria-invalid', !nombreSala);
    if (!nombre || !nombreSala) {
      alert.textContent = t('sala.faltanDatos');
      (nombre ? sala : jugador).focus();
      return;
    }
    alert.textContent = '';
    submit.disabled = true;
    submit.textContent = t('sala.creando');
    feedback();
    try {
      const { createRoom } = await import('../realtime/salas');
      const codigo = await createRoom({
        juego: meta.id,
        nombreSala,
        nombreAnfitrion: nombre,
        maxJugadores: meta.maxPlayers,
      });
      saveName(nombre);
      navigate(`/sala/${codigo}`, { replace: true });
    } catch (err) {
      alert.textContent = salaErrorMessage(err);
      submit.disabled = false;
      submit.textContent = t('sala.crear');
    }
  });

  root.append(topbar.el, el);
  return () => topbar.destroy();
};

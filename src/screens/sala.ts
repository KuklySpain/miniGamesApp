import { t } from '../i18n';
import { navigate, type Screen } from '../router';
import { createTopbar } from '../components/topbar';
import { esc } from '../components/escape';
import { qrSvg } from '../components/qr';
import { findGame } from '../games/registry';
import type { GameMeta } from '../games/types';
import { feedback } from '../state/feedback';
import { CODE_RE, MAX_PLAYER_NAME } from '../realtime/limits';
import type { Sala } from '../realtime/salas';
import { savedName, saveName, gameChip, salaErrorMessage } from './sala-shared';

type Salas = typeof import('../realtime/salas');

export const sala: Screen = (root, params) => {
  const codigo = (params.codigo ?? '').toUpperCase();
  const topbar = createTopbar({ back: true });
  const el = document.createElement('main');
  el.className = 'screen sala';
  root.append(topbar.el, el);

  let api: Salas | null = null;
  let stopWatching: (() => void) | null = null;
  let expiryTimer = 0;
  let destroyed = false;
  let wasInside = false;
  let lobbyCode = ''; // sala cuyo lobby está pintado (para no regenerar el QR)

  // ---------- Estados de la pantalla ----------

  const showMessage = (title: string, text: string, retry = false) => {
    lobbyCode = '';
    el.style.removeProperty('--game');
    el.innerHTML = `
      <div class="sala__message">
        <h1 class="sala__title">${title}</h1>
        <p class="sala__intro">${text}</p>
        <div class="sala__actions">
          ${retry ? `<button class="btn" data-act="retry">${t('sala.reintentar')}</button>` : ''}
          <button class="btn ${retry ? 'btn--ghost' : ''}" data-act="home">${t('sala.volverInicio')}</button>
        </div>
      </div>`;
  };

  const showLoading = () => {
    lobbyCode = '';
    el.innerHTML = `<p class="sala__loading" role="status">${t('sala.cargando')}</p>`;
  };

  const showError = (err: unknown) => {
    const code = err instanceof Error ? err.message : '';
    if (code === 'sin-conexion' || !navigator.onLine) {
      showMessage(t('sala.sinConexionTitulo'), t('sala.sinConexionTexto'), true);
    } else if (code === 'no-existe') {
      showMessage(t('sala.noExisteTitulo'), t('sala.noExisteTexto'));
    } else {
      showMessage(t('sala.errorTitulo'), t('sala.errorTexto'), true);
    }
  };

  /** Pantalla de unirse (provisional, a la espera de su diseño). */
  const showJoin = (s: Sala, meta: GameMeta) => {
    lobbyCode = '';
    el.style.setProperty('--game', meta.color);
    el.innerHTML = `
      <form class="sala__form" novalidate>
        ${gameChip(meta)}
        <p class="sala__eyebrow">${t('sala.invitado')}</p>
        <h1 class="sala__title">${esc(s.nombre)}</h1>
        <p class="sala__intro">${t('sala.unirseIntro')}</p>
        <label class="field">
          <span class="field__label">${t('sala.nombreJugador')}</span>
          <input class="field__input" name="jugador" maxlength="${MAX_PLAYER_NAME}" autocomplete="nickname"
            placeholder="${t('sala.nombreJugadorEj')}" enterkeyhint="go" />
        </label>
        <p class="sala__alert" role="alert"></p>
        <div class="sala__actions">
          <button class="btn" type="submit">${t('sala.unirme')}</button>
        </div>
      </form>`;
    const form = el.querySelector('form')!;
    const input = form.elements.namedItem('jugador') as HTMLInputElement;
    const alert = el.querySelector<HTMLElement>('.sala__alert')!;
    const submit = form.querySelector<HTMLButtonElement>('[type="submit"]')!;
    input.value = savedName();

    form.addEventListener('submit', async (e) => {
      e.preventDefault();
      const nombre = input.value.trim();
      input.toggleAttribute('aria-invalid', !nombre);
      if (!nombre) {
        alert.textContent = t('sala.faltaNombre');
        input.focus();
        return;
      }
      submit.disabled = true;
      submit.textContent = t('sala.uniendo');
      feedback();
      try {
        await api!.joinRoom(codigo, nombre);
        saveName(nombre);
        // watchRoom recibirá el cambio y pintará el lobby
      } catch (err) {
        const code = err instanceof Error ? err.message : '';
        if (code === 'llena') return showMessage(t('sala.llenaTitulo'), t('sala.llenaTexto', { max: s.maxJugadores }));
        if (code === 'en-juego') return showMessage(t('sala.enJuegoTitulo'), t('sala.enJuegoTexto'));
        if (code === 'no-existe') return showMessage(t('sala.noExisteTitulo'), t('sala.noExisteTexto'));
        alert.textContent = salaErrorMessage(err);
        submit.disabled = false;
        submit.textContent = t('sala.unirme');
      }
    });
  };

  /** Lobby: QR (anfitrión) y lista de jugadores en tiempo real. */
  const showLobby = (s: Sala, meta: GameMeta, yo: string) => {
    const host = s.anfitrion === yo;
    if (lobbyCode !== s.codigo) {
      lobbyCode = s.codigo;
      el.style.setProperty('--game', meta.color);
      const link = `${location.origin}/sala/${s.codigo}`;
      const hora = new Date(s.caduca).toLocaleTimeString('es-ES', { hour: '2-digit', minute: '2-digit' });
      el.innerHTML = `
        <div class="sala__lobby">
          ${gameChip(meta)}
          <h1 class="sala__title sala__title--room">${esc(s.nombre)}</h1>
          <p class="sala__subtitle">${t('sala.privada')}</p>
          ${
            host
              ? `<div class="qr-card">${qrSvg(link, t('sala.qrAlt', { nombre: esc(s.nombre) }))}</div>
                 <p class="sala__help">${t('sala.qrAyuda')}</p>
                 <p class="sala__code">
                   <span>${t('sala.codigo', { codigo: `<strong>${s.codigo}</strong>` })}</span> ·
                   <button class="link-btn" data-act="share" data-link="${link}">${t('sala.compartir')}</button>
                 </p>`
              : ''
          }
          <div class="sala__players-head">
            <h2 class="sala__label">${t('sala.jugadores')}</h2>
            <span class="sala__count"></span>
          </div>
          <ul class="players" aria-live="polite"></ul>
          <p class="sala__expiry">${t('sala.caducaA', { hora })}</p>
          <p class="sala__alert" role="alert"></p>
          <div class="sala__actions">
            ${
              host
                ? `<button class="btn" data-act="start">${t('sala.empezar')}</button>`
                : `<button class="btn btn--ghost" data-act="leave">${t('sala.salir')}</button>`
            }
          </div>
        </div>`;
    }

    // Lista de jugadores (se repinta en cada cambio; texto escapado)
    const list = el.querySelector<HTMLElement>('.players')!;
    const jugadores = Object.entries(s.jugadores).sort(([, a], [, b]) => a.entrada - b.entrada);
    list.innerHTML =
      jugadores
        .map(([uid, j]) => {
          const off = j.conectado === false;
          return `<li class="player${off ? ' player--off' : ''}">
            <span class="player__avatar" aria-hidden="true">${esc(j.nombre.charAt(0).toUpperCase())}</span>
            <span class="player__name">${esc(j.nombre)}${uid === yo ? ` <span class="player__me">(${t('sala.tu')})</span>` : ''}
              ${off ? `<span class="player__status">${t('sala.sinConexionJugador')}</span>` : ''}</span>
            ${uid === s.anfitrion ? `<span class="chip">${t('sala.anfitrion')}</span>` : ''}
          </li>`;
        })
        .join('') +
      `<li class="player player--waiting">${t(host ? 'sala.esperandoJugadores' : 'sala.esperandoAnfitrion')}</li>`;
    el.querySelector<HTMLElement>('.sala__count')!.textContent = t('sala.jugadoresCuenta', {
      n: jugadores.length,
      max: s.maxJugadores,
    });
  };

  // ---------- Flujo ----------

  const onRoom = (s: Sala | null, yo: string) => {
    if (destroyed) return;
    if (!s || s.caduca <= Date.now()) {
      return showMessage(t('sala.noExisteTitulo'), t('sala.noExisteTexto'));
    }
    const meta = findGame(s.juego);
    if (!meta) return showMessage(t('sala.noExisteTitulo'), t('sala.noExisteTexto'));

    clearTimeout(expiryTimer);
    expiryTimer = window.setTimeout(() => onRoom(null, yo), Math.min(s.caduca - Date.now(), 2 ** 31 - 1));

    if (s.jugadores[yo]) {
      wasInside = true;
      showLobby(s, meta, yo);
    } else if (wasInside) {
      showMessage(t('sala.noExisteTitulo'), t('sala.expulsado'));
    } else if (lobbyCode === '' && !el.querySelector('form')) {
      if (s.estado === 'en_juego') return showMessage(t('sala.enJuegoTitulo'), t('sala.enJuegoTexto'));
      if (Object.keys(s.jugadores).length >= s.maxJugadores) {
        return showMessage(t('sala.llenaTitulo'), t('sala.llenaTexto', { max: s.maxJugadores }));
      }
      showJoin(s, meta);
    }
  };

  const start = async () => {
    if (!CODE_RE.test(codigo)) return showMessage(t('sala.noExisteTitulo'), t('sala.noExisteTexto'));
    if (!navigator.onLine) return showMessage(t('sala.sinConexionTitulo'), t('sala.sinConexionTexto'), true);
    showLoading();
    try {
      api ??= await import('../realtime/salas');
      const s = await api.getRoom(codigo);
      if (destroyed) return;
      if (!s) return showMessage(t('sala.noExisteTitulo'), t('sala.noExisteTexto'));
      stopWatching = await api.watchRoom(codigo, onRoom);
      if (destroyed) stopWatching();
    } catch (err) {
      showError(err);
    }
  };

  el.addEventListener('click', async (e) => {
    const btn = (e.target as HTMLElement).closest<HTMLElement>('[data-act]');
    if (!btn) return;
    const act = btn.dataset.act;
    const alert = el.querySelector<HTMLElement>('.sala__alert');
    if (act === 'home') navigate('/juegos', { replace: true });
    if (act === 'retry') start();
    if (act === 'start') {
      feedback();
      if (alert) alert.textContent = t('sala.empezarPronto');
    }
    if (act === 'leave') {
      feedback();
      wasInside = false;
      await api?.leaveRoom(codigo).catch(() => {});
      navigate('/juegos', { replace: true });
    }
    if (act === 'share') {
      const link = btn.dataset.link!;
      const title = el.querySelector('.sala__title')?.textContent ?? '';
      try {
        if (navigator.share) {
          await navigator.share({ title: 'Brindis al Sol', text: t('sala.compartirTexto', { nombre: title }), url: link });
        } else {
          await navigator.clipboard.writeText(link);
          btn.textContent = t('sala.copiado');
        }
      } catch {
        /* el usuario canceló */
      }
    }
  });

  const onOnline = () => {
    if (!stopWatching) start();
  };
  window.addEventListener('online', onOnline);

  start();

  return () => {
    destroyed = true;
    clearTimeout(expiryTimer);
    stopWatching?.();
    window.removeEventListener('online', onOnline);
    topbar.destroy();
  };
};

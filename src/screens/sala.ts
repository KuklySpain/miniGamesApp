import { t } from '../i18n';
import { navigate, type Screen } from '../router';
import { createTopbar } from '../components/topbar';
import { esc } from '../components/escape';
import { qrSvg } from '../components/qr';
import { avatar } from '../components/avatar';
import { icons } from '../components/icons';
import { findGame } from '../games/registry';
import type { GameMeta, GameModule, PartidaCtx } from '../games/types';
import { feedback } from '../state/feedback';
import { CODE_RE, MAX_PLAYER_NAME } from '../realtime/limits';
import { accion } from '../realtime/api';
import type { Sala } from '../realtime/salas';
import { savedName, saveName, gameChip, salaErrorMessage } from './sala-shared';

type Salas = typeof import('../realtime/salas');

function errorAccion(err: unknown): string {
  const code = err instanceof Error ? err.message : '';
  const txt = t(`sala.error.${code}`);
  return txt === `sala.error.${code}` ? t('sala.error.otro') : txt;
}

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
  let salaActual: Sala | null = null;
  let yoActual = '';
  const oyentes = new Set<(s: Sala) => void>();
  let juego: GameModule | null = null;
  /** Vista montada por el juego (ajustes o partida) y su limpieza. */
  type Vista = 'ajustes' | 'partida' | 'lobby';
  let montado: { tipo: Vista; limpiar: () => void } | null = null;
  let montando = false;
  let reclamarTimer = 0;
  let eraAnfitrion: boolean | null = null;

  const desmontar = () => {
    montado?.limpiar();
    montado = null;
    topbar.setExtra(null);
  };

  const ctxDe = (meta: GameMeta): PartidaCtx => ({
    meta,
    codigo,
    yo: yoActual,
    sala: () => salaActual!,
    onSala: (fn) => {
      oyentes.add(fn);
      return () => oyentes.delete(fn);
    },
    salir: async () => {
      wasInside = false;
      await api?.leaveRoom(codigo).catch(() => {});
      navigate('/juegos', { replace: true });
    },
    setHostButton: (onClick) =>
      topbar.setExtra(onClick ? { icon: icons.crown, label: t('sala.controles'), onClick } : null),
  });

  const cargarJuego = async (meta: GameMeta) => (juego ??= await meta.load());

  /** Monta la partida o los ajustes del juego dentro de la pantalla. */
  const montar = async (tipo: Vista, meta: GameMeta) => {
    if (montado?.tipo === tipo || montando) return;
    montando = true;
    try {
      const mod = await cargarJuego(meta);
      if (destroyed) return;
      desmontar();
      lobbyCode = '';
      el.style.setProperty('--game', meta.color);
      el.innerHTML = '<div class="sala__juego"></div>';
      el.scrollTo(0, 0);
      const host = el.firstElementChild as HTMLElement;
      const ctx = ctxDe(meta);
      const limpiar =
        tipo === 'lobby'
          ? mod.mountLobby!(host, ctx)
          : tipo === 'ajustes'
          ? mod.mountAjustes!(host, ctx, () => {
              desmontar();
              if (salaActual) onRoom(salaActual, yoActual);
            })
          : mod.mountPartida(host, ctx);
      montado = { tipo, limpiar };
    } catch (err) {
      showError(err);
    } finally {
      montando = false;
    }
    // Si la sala cambió mientras se cargaba el juego, se vuelve a decidir qué vista toca
    if (!destroyed && salaActual && montado?.tipo === tipo) {
      const esperada = salaActual.estado === 'en_juego' ? 'partida' : meta.lobbyPropio ? 'lobby' : null;
      if (esperada && esperada !== tipo && tipo !== 'ajustes') onRoom(salaActual, yoActual);
    }
  };

  /**
   * Si el anfitrión lleva 30 s sin conexión (o ya no está), el primer jugador conectado
   * pide al servidor quedarse con el control.
   */
  const vigilarAnfitrion = (s: Sala, yo: string) => {
    clearTimeout(reclamarTimer);
    const host = s.jugadores[s.anfitrion];
    if (host && host.conectado !== false) return;
    const candidato = Object.entries(s.jugadores)
      .filter(([id, j]) => id !== s.anfitrion && j.conectado !== false)
      .sort(([, a], [, b]) => a.entrada - b.entrada)[0]?.[0];
    if (candidato !== yo) return;
    const espera = host ? Math.max(0, (host.cambio ?? 0) + 31_000 - Date.now()) : 0;
    reclamarTimer = window.setTimeout(() => {
      accion('reclamar', { codigo }).catch(() => {});
    }, espera);
  };

  // ---------- Estados de la pantalla ----------

  const showMessage = (title: string, text: string, retry = false) => {
    desmontar();
    topbar.setLeft(null);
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
    if (montado) desmontar();
    if (lobbyCode !== s.codigo || eraAnfitrion !== host) {
      lobbyCode = s.codigo;
      eraAnfitrion = host;
      el.style.setProperty('--game', meta.color);
      const link = `${location.origin}/sala/${s.codigo}`;
      const hora = new Date(s.caduca).toLocaleTimeString('es-ES', { hour: '2-digit', minute: '2-digit' });
      el.innerHTML = `
        <div class="sala__lobby">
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
          ${
            host && meta.tieneAjustes
              ? `<button class="btn btn--ghost sala__ajustes" data-act="ajustes">${icons.gear}${t('sala.ajustesPartida')}</button>
                 <p class="sala__resumen"></p>`
              : ''
          }
          <p class="sala__expiry">${t('sala.caducaA', { hora })}</p>
          ${host ? `<button class="link-btn sala__close" data-act="close">${t('sala.cerrarSala')}</button>` : ''}
          <p class="sala__alert" role="alert"></p>
          <div class="sala__actions">
            ${
              host
                ? `<button class="btn" data-act="start">${t('sala.empezar')}</button>`
                : `<button class="btn btn--ghost" data-act="leave">${t('sala.salir')}</button>`
            }
          </div>
        </div>`;
      if (host && meta.tieneAjustes) {
        cargarJuego(meta)
          .then((m) => m.resumenAjustes?.(s.codigo))
          .then((txt) => {
            const r = el.querySelector('.sala__resumen');
            if (r && txt) r.textContent = txt;
          })
          .catch(() => {});
      }
    }

    // Lista de jugadores (se repinta en cada cambio; texto escapado)
    const list = el.querySelector<HTMLElement>('.players')!;
    const jugadores = Object.entries(s.jugadores).sort(([, a], [, b]) => a.entrada - b.entrada);
    list.innerHTML =
      jugadores
        .map(([uid, j]) => {
          const off = j.conectado === false;
          return `<li class="player${off ? ' player--off' : ''}">
            ${avatar(uid, j.nombre)}
            <span class="player__name">${esc(j.nombre)}${uid === yo ? ` <span class="player__me">(${t('sala.tu')})</span>` : ''}
              ${off ? `<span class="player__status">${t('sala.sinConexionJugador')}</span>` : ''}</span>
            ${uid === s.anfitrion ? `<span class="chip">${t('sala.anfitrion')}</span>` : ''}
            ${
              host && uid !== yo
                ? `<button class="icon-btn icon-btn--flat" data-kick="${uid}" aria-label="${t('sala.expulsar', { nombre: esc(j.nombre) })}">${icons.x}</button>`
                : ''
            }
          </li>`;
        })
        .join('') +
      `<li class="player player--waiting">${t(host ? 'sala.esperandoJugadores' : 'sala.esperandoAnfitrion')}</li>`;
    el.querySelector<HTMLElement>('.sala__count')!.textContent = t('sala.jugadoresCuenta', {
      n: jugadores.length,
      max: s.maxJugadores,
    });
    const startBtn = el.querySelector<HTMLButtonElement>('[data-act="start"]');
    if (startBtn && !startBtn.dataset.busy) startBtn.disabled = jugadores.length < meta.minPlayers;
    const alert = el.querySelector<HTMLElement>('.sala__alert');
    if (alert && host && jugadores.length < meta.minPlayers) alert.textContent = t('sala.minimoJugadores', { n: meta.minPlayers });
    else if (alert && alert.textContent === t('sala.minimoJugadores', { n: meta.minPlayers })) alert.textContent = '';
  };

  // ---------- Flujo ----------

  const onRoom = (s: Sala | null, yo: string) => {
    if (destroyed) return;
    yoActual = yo;
    if (!s || s.caduca <= Date.now()) {
      salaActual = null;
      clearTimeout(reclamarTimer);
      if (wasInside && s === null) return showMessage(t('sala.cerradaTitulo'), t('sala.cerradaTexto'));
      return showMessage(t('sala.noExisteTitulo'), t('sala.noExisteTexto'));
    }
    salaActual = s;
    const meta = findGame(s.juego);
    if (!meta) return showMessage(t('sala.noExisteTitulo'), t('sala.noExisteTexto'));

    clearTimeout(expiryTimer);
    expiryTimer = window.setTimeout(() => onRoom(null, yo), Math.min(s.caduca - Date.now(), 2 ** 31 - 1));

    if (s.jugadores[yo]) {
      wasInside = true;
      topbar.setLeft(gameChip(meta, true));
      vigilarAnfitrion(s, yo);
      if (s.estado === 'en_juego') {
        if (montado?.tipo !== 'partida') montar('partida', meta);
      } else if (meta.lobbyPropio) {
        if (montado?.tipo !== 'lobby') montar('lobby', meta);
      } else if (montado?.tipo !== 'ajustes' && !montando) {
        showLobby(s, meta, yo);
      }
      if (montado?.tipo === 'ajustes' && s.anfitrion !== yo) {
        desmontar();
        showLobby(s, meta, yo);
      }
      oyentes.forEach((fn) => fn(s));
    } else if (wasInside) {
      clearTimeout(reclamarTimer);
      showMessage(t('sala.noExisteTitulo'), t('sala.expulsado'));
    } else if (lobbyCode === '' && !el.querySelector('form')) {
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
    if (montado) return; // el juego gestiona sus propios toques
    const kick = (e.target as HTMLElement).closest<HTMLButtonElement>('[data-kick]');
    if (kick && !kick.disabled) {
      const uid = kick.dataset.kick!;
      const nombre = salaActual?.jugadores[uid]?.nombre ?? '';
      if (!confirm(t('sala.expulsarConfirmar', { nombre }))) return;
      kick.disabled = true;
      feedback();
      accion('expulsar', { codigo, jugador: uid }).catch((err) => {
        kick.disabled = false;
        const a = el.querySelector<HTMLElement>('.sala__alert');
        if (a) a.textContent = errorAccion(err);
      });
      return;
    }
    const btn = (e.target as HTMLElement).closest<HTMLElement>('[data-act]');
    if (!btn) return;
    const act = btn.dataset.act;
    const alert = el.querySelector<HTMLElement>('.sala__alert');
    if (act === 'home') navigate('/juegos', { replace: true });
    if (act === 'retry') start();
    if (act === 'start' && btn instanceof HTMLButtonElement && !btn.disabled) {
      feedback();
      btn.disabled = true;
      btn.dataset.busy = '1';
      btn.textContent = t('sala.empezando');
      if (alert) alert.textContent = '';
      try {
        await accion('iniciar', { codigo });
        // watchRoom recibirá estado en_juego y montará la partida
      } catch (err) {
        if (alert) alert.textContent = errorAccion(err);
        btn.disabled = false;
        delete btn.dataset.busy;
        btn.textContent = t('sala.empezar');
      }
    }
    if (act === 'ajustes') {
      feedback();
      const meta = salaActual && findGame(salaActual.juego);
      if (meta) montar('ajustes', meta);
    }
    if (act === 'close') {
      if (!confirm(t('sala.cerrarConfirmar'))) return;
      feedback();
      try {
        await accion('finalizar', { codigo });
      } catch (err) {
        if (alert) alert.textContent = errorAccion(err);
      }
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
    desmontar();
    oyentes.clear();
    clearTimeout(reclamarTimer);
    clearTimeout(expiryTimer);
    stopWatching?.();
    window.removeEventListener('online', onOnline);
    topbar.destroy();
  };
};

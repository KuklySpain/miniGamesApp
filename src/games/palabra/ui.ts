// Pantallas de Palabra Prohibida (docs/juego-PalabraProhibida.md). El móvil pinta lo que publica
// el servidor y le envía acciones; el tiempo se cuenta con la hora del servidor de Firebase.
import '../partida.css';
import './palabra.css';
import { t } from '../../i18n';
import { esc } from '../../components/escape';
import { icons } from '../../components/icons';
import { avatar } from '../../components/avatar';
import { qrSvg } from '../../components/qr';
import { feedback } from '../../state/feedback';
import { entradaCarta, lanzarCarta, sacudida, saltoPuntos, volteoCarta, volverCarta } from './animaciones';
import { accion } from '../../realtime/api';
import { escuchar, ahoraServidor } from '../../realtime/juego';
import type { Sala } from '../../realtime/salas';
import type { GameModule, PartidaCtx } from '../types';
import {
  CONFIG_POR_DEFECTO,
  EQUIPOS,
  MAX_PASOS,
  MAX_RONDAS,
  MIN_JUGADORES,
  MIN_POR_EQUIPO,
  PROHIBIDAS,
  TIEMPOS,
  normalizarConfig,
  rival,
  alternarMezcla,
  puntosCarta,
  tiposEnJuego,
  usaDificultad,
  MIN_MEZCLA,
  TIPOS,
  totalEquipo,
  turnoInfo,
  type ConfigPalabra,
  type Dificultad,
  type TipoCarta,
  type Equipo,
  type Jugada,
} from './logica';

// ---------- Datos que publica el servidor (api/_lib/palabra.ts) ----------

type Fase = 'lobby' | 'eleccion' | 'listo' | 'turno' | 'resumen' | 'marcador' | 'fin';
type Marcas = Record<string, true>;

interface Publico {
  config: ConfigPalabra;
  partida: number;
  fase: Fase;
  equipos?: Record<string, Equipo>;
  nombres?: Record<string, string>;
  t?: number;
  ronda?: number;
  equipo?: Equipo;
  jugaron?: Partial<Record<Equipo, Marcas>>;
  candidatos?: Marcas;
  votos?: Record<string, string>;
  saltados?: Marcas;
  limite?: number | null;
  elegido?: string | null;
  turno?: { inicio: number; fin: number; puntos: number; pasos: number; cartas: number } | null;
  resumen?: {
    descriptor?: string | null;
    equipo: Equipo;
    ronda: number;
    puntos: number;
    jugadas?: Anotada[];
    motivo: 'tiempo' | 'desconexion' | 'sin-jugadores';
  } | null;
  puntos?: Partial<Record<Equipo, Record<string, number>>>;
  ganador?: Equipo | 'empate' | null;
}

type Anotada = { palabra: string; jugada: Jugada; valor?: number; tipo?: TipoCarta };

interface Privado {
  carta: { palabra: string; prohibidas?: string[]; tipo: TipoCarta; puntos: number };
}

// ---------- Utilidades ----------

const nombreEquipo = (e: Equipo) => t(`palabra.equipo.${e}`);
const chipEquipo = (e: Equipo) => `<span class="pp-chip-equipo pp-chip-equipo--${e}">${nombreEquipo(e)}</span>`;

/** m:ss con los segundos redondeados hacia arriba (0:00 solo cuando se acaba). */
function reloj(ms: number): string {
  const s = Math.max(0, Math.ceil(ms / 1000));
  return `${Math.floor(s / 60)}:${String(s % 60).padStart(2, '0')}`;
}

function mensajeError(err: unknown): string {
  const code = err instanceof Error ? err.message : '';
  const txt = t(`sala.error.${code}`);
  return txt === `sala.error.${code}` ? t('sala.error.otro') : txt;
}

async function ejecutar(root: HTMLElement, btn: HTMLButtonElement | null, nombre: string, datos: Record<string, unknown>) {
  const alerta = root.querySelector<HTMLElement>('.sala__alert');
  if (alerta) alerta.textContent = '';
  if (btn) btn.disabled = true;
  feedback();
  try {
    await accion(nombre, datos);
    return true;
  } catch (err) {
    const a = root.querySelector<HTMLElement>('.sala__alert');
    if (a) a.textContent = mensajeError(err);
    if (btn?.isConnected) btn.disabled = false;
    return false;
  }
}

const orden = (sala: Sala) => (a: string, b: string) =>
  (sala.jugadores[a]?.entrada ?? Infinity) - (sala.jugadores[b]?.entrada ?? Infinity);

const nivel = (d: Dificultad) => t(`palabra.nivel.${d}`);

/** Nombre corto del tipo de tarjetas en juego: «Media», «Mímica» o «Combinado (Fácil + Mímica)». */
function modoCartas(c: ConfigPalabra): string {
  if (c.combinado) {
    const tipos = tiposEnJuego(c);
    return tipos.length === TIPOS.length
      ? t('palabra.ajustes.combinado')
      : t('palabra.ajustes.combinadoCon', { tipos: tipos.map((x) => t(`palabra.tipo.${x}`)).join(' + ') });
  }
  if (c.mimica) return t('palabra.ajustes.mimica');
  return t(`palabra.ajustes.${c.dificultad}`);
}

function resumenConfig(c: ConfigPalabra): string {
  return [
    c.rondas === 1 ? t('palabra.ajustes.unaRonda') : t('palabra.ajustes.rondasN', { n: c.rondas }),
    `${c.tiempo} s`,
    modoCartas(c),
    c.pasos === 1 ? t('palabra.ajustes.unPase') : t('palabra.ajustes.pasesN', { n: c.pasos }),
    ...(c.azar ? [t('palabra.ajustes.azarCorto')] : []),
  ].join(' · ');
}

/** Repinta solo si cambia el HTML; mantiene el scroll si es la misma pantalla. */
function pintor(root: HTMLElement) {
  let ultimo = '';
  let vistaAnterior = '';
  return {
    pintar(html: string, vista: string) {
      if (html === ultimo) return false;
      const scroller = root.closest('.screen');
      const scroll = scroller?.scrollTop ?? 0;
      ultimo = html;
      root.innerHTML = html;
      if (vista === vistaAnterior) scroller?.scrollTo(0, scroll);
      else scroller?.scrollTo(0, 0);
      vistaAnterior = vista;
      return true;
    },
    olvidar() {
      ultimo = '';
    },
  };
}

// ---------- Controles del anfitrión (corona), comunes a lobby y partida ----------

function controlesHtml(ctx: PartidaCtx, pub: Publico | null, subvista: 'menu' | 'ceder'): string {
  const sala = ctx.sala();
  const enLobby = !pub || pub.fase === 'lobby';
  const otros = Object.keys(sala.jugadores)
    .filter((u) => u !== ctx.yo)
    .sort(orden(sala));
  const sub = (uid: string) => {
    const e = pub?.equipos?.[uid];
    const off = sala.jugadores[uid]?.conectado === false;
    return [e ? nombreEquipo(e) : '', off ? t('palabra.controles.sinConexion') : ''].filter(Boolean).join(' · ');
  };
  if (subvista === 'ceder') {
    return `
      <div class="imp-head">
        <button class="icon-btn" data-ctl="menu" aria-label="${t('palabra.controles.volver')}">${icons.back}</button>
        <h1 class="imp-head__title">${t('palabra.controles.cederTitulo')}</h1>
      </div>
      <ul class="players">${otros
        .map(
          (uid) => `<li class="player${sala.jugadores[uid].conectado === false ? ' player--off' : ''}">
            ${avatar(uid, sala.jugadores[uid].nombre)}
            <span class="player__name">${esc(sala.jugadores[uid].nombre)}<span class="player__status">${sub(uid)}</span></span>
            <button class="btn-small" data-ceder="${uid}">${icons.crown}</button>
          </li>`,
        )
        .join('')}</ul>
      <p class="sala__alert" role="alert"></p>`;
  }
  return `
    <div class="imp-head">
      <button class="icon-btn" data-ctl="cerrar" aria-label="${t('palabra.controles.volver')}">${icons.back}</button>
      <h1 class="imp-head__title">${t('palabra.controles.titulo')}</h1>
    </div>
    <div class="list imp-menu">
      <button class="imp-menu__item" data-ctl="mover" ${enLobby ? '' : 'disabled'}>
        <span class="imp-menu__icon">${icons.users}</span>
        <span><strong>${t('palabra.controles.mover')}</strong><small>${t(enLobby ? 'palabra.controles.moverLobby' : 'palabra.controles.moverCerrado')}</small></span>
      </button>
      <button class="imp-menu__item" data-ctl="ceder" ${otros.length ? '' : 'disabled'}>
        <span class="imp-menu__icon">${icons.crown}</span>
        <span><strong>${t('palabra.controles.ceder')}</strong><small>${t('palabra.controles.cederAyuda')}</small></span>
      </button>
      <button class="imp-menu__item imp-menu__item--danger" data-ctl="reiniciar" ${enLobby ? 'disabled' : ''}>
        <span class="imp-menu__icon">${icons.refresh}</span>
        <span><strong>${t('palabra.controles.reiniciar')}</strong><small>${t('palabra.controles.reiniciarAyuda')}</small></span>
      </button>
      <button class="imp-menu__item imp-menu__item--danger" data-ctl="finalizar">
        <span class="imp-menu__icon">${icons.stop}</span>
        <span><strong>${t('palabra.controles.cerrar')}</strong><small>${t('palabra.controles.cerrarAyuda')}</small></span>
      </button>
    </div>
    <p class="sala__alert" role="alert"></p>
    <h2 class="ajustes__label imp-label">${t('palabra.controles.expulsarTitulo')}</h2>
    <ul class="players">${otros
      .map(
        (uid) => `<li class="player${sala.jugadores[uid].conectado === false ? ' player--off' : ''}">
          ${avatar(uid, sala.jugadores[uid].nombre)}
          <span class="player__name">${esc(sala.jugadores[uid].nombre)}<span class="player__status">${sub(uid)}</span></span>
          <button class="icon-btn icon-btn--flat" data-expulsar="${uid}" aria-label="${t('palabra.controles.expulsar', { nombre: esc(sala.jugadores[uid].nombre) })}">${icons.x}</button>
        </li>`,
      )
      .join('')}</ul>`;
}

/** Gestiona un toque dentro de los controles. Devuelve la nueva subvista o null para cerrarlos. */
async function manejarControl(
  root: HTMLElement,
  ctx: PartidaCtx,
  target: HTMLElement,
): Promise<'menu' | 'ceder' | null | undefined> {
  const exp = target.closest<HTMLButtonElement>('[data-expulsar]');
  if (exp) {
    const uid = exp.dataset.expulsar!;
    if (!confirm(t('palabra.controles.expulsarConfirmar', { nombre: ctx.sala().jugadores[uid]?.nombre ?? '' }))) return;
    await ejecutar(root, exp, 'expulsar', { codigo: ctx.codigo, jugador: uid });
    return;
  }
  const ced = target.closest<HTMLButtonElement>('[data-ceder]');
  if (ced) {
    const uid = ced.dataset.ceder!;
    if (!confirm(t('palabra.controles.cederConfirmar', { nombre: ctx.sala().jugadores[uid]?.nombre ?? '' }))) return;
    return (await ejecutar(root, ced, 'ceder', { codigo: ctx.codigo, jugador: uid })) ? null : 'ceder';
  }
  const btn = target.closest<HTMLButtonElement>('[data-ctl]');
  if (!btn || btn.disabled) return;
  const act = btn.dataset.ctl;
  feedback();
  if (act === 'cerrar' || act === 'mover') return null;
  if (act === 'menu') return 'menu';
  if (act === 'ceder') return 'ceder';
  if (act === 'reiniciar') {
    if (!confirm(t('palabra.controles.reiniciarConfirmar'))) return;
    return (await ejecutar(root, btn, 'reiniciar', { codigo: ctx.codigo })) ? null : 'menu';
  }
  if (act === 'finalizar') {
    if (!confirm(t('sala.cerrarConfirmar'))) return;
    await ejecutar(root, btn, 'finalizar', { codigo: ctx.codigo });
  }
  return;
}

// ---------- Lobby con equipos ----------

function mountLobby(root: HTMLElement, ctx: PartidaCtx) {
  const { codigo, yo } = ctx;
  let pub: Publico | null = null;
  let cargado = false;
  let vista: 'lobby' | 'ajustes' | 'controles' | 'ceder' = 'lobby';
  let cfg: ConfigPalabra = { ...CONFIG_POR_DEFECTO };
  let pidiendoEquipo = false;
  let meAsignaron = false;
  let arrastrando = false;
  let destruido = false;
  const p = pintor(root);
  root.classList.add('pp');

  const sala = () => ctx.sala();
  const esAnfitrion = () => sala().anfitrion === yo;

  /** Al entrar, el servidor nos mete en el equipo con menos gente. */
  const pedirEquipo = () => {
    if (pidiendoEquipo || !cargado || pub?.equipos?.[yo] || (pub && pub.fase !== 'lobby')) return;
    pidiendoEquipo = true;
    accion('asignar', { codigo })
      .then(() => {
        meAsignaron = true;
      })
      .catch(() => {})
      .finally(() => {
        window.setTimeout(() => {
          pidiendoEquipo = false;
          if (!destruido) pedirEquipo();
        }, 1500);
      });
  };

  const filaJugador = (uid: string, host: boolean) => {
    const j = sala().jugadores[uid];
    const off = j.conectado === false;
    const yoMismo = uid === yo;
    return `<li class="player pp-fila${off ? ' player--off' : ''}" data-uid="${uid}">
      ${host ? `<button class="pp-grip" data-grip="${uid}" aria-label="${t('palabra.lobby.mover', { nombre: esc(j.nombre) })}">${icons.grip}</button>` : ''}
      ${avatar(uid, j.nombre)}
      <span class="player__name">${esc(j.nombre)}${
        yoMismo ? `<span class="player__status">${t('sala.tu')}</span>` : off ? `<span class="player__status">${t('sala.sinConexionJugador')}</span>` : ''
      }</span>
      ${uid === sala().anfitrion ? `<span class="pp-anfitrion">${icons.crown}${t('sala.anfitrion')}</span>` : ''}
      ${host && !yoMismo ? `<button class="icon-btn icon-btn--flat" data-kick="${uid}" aria-label="${t('sala.expulsar', { nombre: esc(j.nombre) })}">${icons.x}</button>` : ''}
    </li>`;
  };

  const htmlLobby = () => {
    const s = sala();
    const host = esAnfitrion();
    const uids = Object.keys(s.jugadores).sort(orden(s));
    const equipos = pub?.equipos ?? {};
    const sinEquipo = uids.filter((u) => !equipos[u]);
    const porEquipo = (e: Equipo) => uids.filter((u) => equipos[u] === e);
    const incompleto = EQUIPOS.some((e) => porEquipo(e).length < MIN_POR_EQUIPO);
    const puede = uids.length >= MIN_JUGADORES && !incompleto && !sinEquipo.length;
    const link = `${location.origin}/sala/${s.codigo}`;
    const mio = equipos[yo];
    const anfitrion = s.jugadores[s.anfitrion]?.nombre ?? '';
    const config = normalizarConfig(pub?.config);

    const tarjetaEquipo = (e: Equipo) => {
      const m = porEquipo(e);
      const huecos = Math.max(0, MIN_POR_EQUIPO - m.length);
      return `<section class="pp-equipo pp-equipo--${e}" data-equipo="${e}">
        <header class="pp-equipo__head"><span>${nombreEquipo(e)}</span>
          <span>${m.length === 1 ? t('palabra.lobby.unJugador') : t('palabra.lobby.jugadores', { n: m.length })}</span></header>
        <ul class="pp-equipo__lista">
          ${m.map((u) => filaJugador(u, host)).join('')}
          ${Array.from({ length: huecos }, () => `<li class="pp-hueco">${t('palabra.lobby.esperandoJugador')}</li>`).join('')}
        </ul>
      </section>`;
    };

    return `
      <div class="pp-lobby">
        <h1 class="sala__title sala__title--room">${esc(s.nombre)}</h1>
        ${
          host
            ? `<div class="pp-qr">
                <div class="pp-qr__img">${qrSvg(link, t('sala.qrAlt', { nombre: esc(s.nombre) }))}</div>
                <div class="pp-qr__info">
                  <span class="pp-qr__label">${t('palabra.lobby.codigoSala')}</span>
                  <strong class="pp-qr__code">${s.codigo}</strong>
                  <span class="pp-qr__help">${t('palabra.lobby.qrTexto')}</span>
                  <button class="link-btn pp-qr__share" data-act="share" data-link="${link}">${t('sala.compartir')}</button>
                </div>
              </div>`
            : `<p class="sala__subtitle">${t('sala.privada')}</p>`
        }
        ${
          !host && mio
            ? `<p class="pp-aviso pp-aviso--ok">${icons.check}<span>${
                meAsignaron
                  ? t('palabra.lobby.asignado', { equipo: chipEquipo(mio) })
                  : t('palabra.lobby.estasEn', { equipo: chipEquipo(mio) })
              }</span></p>`
            : ''
        }
        ${incompleto ? `<p class="pp-aviso pp-aviso--warn">${icons.users}<span>${t('palabra.lobby.faltan')}</span></p>` : ''}
        ${tarjetaEquipo('rojo')}
        ${tarjetaEquipo('azul')}
        ${
          sinEquipo.length
            ? `<ul class="players pp-sin-equipo">${sinEquipo
                .map(
                  (u) => `<li class="player">${avatar(u, s.jugadores[u].nombre)}<span class="player__name">${esc(s.jugadores[u].nombre)}
                  <span class="player__status">${t('palabra.lobby.asignando')}</span></span></li>`,
                )
                .join('')}</ul>`
            : ''
        }
        ${host ? `<p class="pp-ayuda">${t('palabra.lobby.arrastra')}</p>` : ''}
        ${
          host
            ? `<button class="btn btn--ghost sala__ajustes" data-act="ajustes">${icons.gear}${t('palabra.ajustes.titulo')}</button>
               <p class="sala__resumen">${resumenConfig(config)}</p>
               <button class="link-btn sala__close" data-act="close">${t('sala.cerrarSala')}</button>`
            : `<p class="imp-wait">${t('palabra.lobby.esperandoAnfitrion', { nombre: esc(anfitrion) })}</p>`
        }
        <p class="sala__alert" role="alert"></p>
        <div class="sala__actions imp-actions">
          ${
            host
              ? `<button class="btn" data-act="start" ${puede ? '' : 'disabled'}>${
                  puede ? t('palabra.lobby.empezar') : t('palabra.lobby.empezarMin', { n: MIN_JUGADORES })
                }</button>`
              : `<button class="btn btn--ghost" data-act="leave">${t('sala.salir')}</button>`
          }
        </div>
      </div>`;
  };

  const htmlAjustes = () => {
    const seg = (clave: string, opciones: [string, string][], actual: string, apagado = false) => `
      <div class="segmented segmented--${opciones.length}" role="radiogroup">
        ${opciones
          .map(([v, txt]) => `<button type="button" role="radio" aria-checked="${v === actual && !apagado}" data-set="${clave}" data-val="${v}" ${apagado ? 'disabled' : ''}>${txt}</button>`)
          .join('')}
      </div>`;
    const stepper = (clave: string, valor: number, min: number, max: number) => `
      <div class="stepper">
        <button type="button" class="stepper__btn" data-step="${clave}" data-d="-1" aria-label="${t('palabra.ajustes.menos')}" ${valor <= min ? 'disabled' : ''}>${icons.minus}</button>
        <output class="stepper__value" aria-live="polite">${valor}</output>
        <button type="button" class="stepper__btn" data-step="${clave}" data-d="1" aria-label="${t('palabra.ajustes.mas')}" ${valor >= max ? 'disabled' : ''}>${icons.plus}</button>
      </div>`;
    // Con Combinado: qué tipos de tarjeta entran en la mezcla
    const selectorMezcla = () => `
          <div class="pp-mezcla" role="group" aria-labelledby="l-mezcla">
            <p id="l-mezcla" class="pp-mezcla__titulo">${t('palabra.ajustes.mezcla')}</p>
            <div class="pp-mezcla__tipos">
              ${TIPOS.map((x) => {
                const dentro = cfg.mezcla.includes(x);
                const puntos = puntosCarta(cfg, x);
                return `<button type="button" class="pp-tipo pp-tipo--${x}" aria-pressed="${dentro}" data-set="mezcla" data-val="${x}" ${dentro && cfg.mezcla.length <= MIN_MEZCLA ? 'disabled' : ''}>
                  <span class="pp-tipo__marca" aria-hidden="true">${dentro ? icons.check : ''}</span>
                  <span><strong>${t(`palabra.tipo.${x}`)}</strong><small>${puntos === 1 ? t('palabra.ajustes.unPunto') : t('palabra.ajustes.puntosN', { n: puntos })}</small></span></button>`;
              }).join('')}
            </div>
            <p class="imp-card__help">${t('palabra.ajustes.mezclaAyuda', { n: MIN_MEZCLA })}</p>
          </div>`;
    return `
      <div class="imp-ajustes">
        <div class="imp-head">
          <button class="icon-btn" data-act="volver" aria-label="${t('topbar.back')}">${icons.back}</button>
          <h1 class="imp-head__title">${t('palabra.ajustes.titulo')}</h1>
        </div>
        <h2 class="ajustes__label">${t('palabra.ajustes.rondas')}</h2>
        <div class="imp-card">${stepper('rondas', cfg.rondas, 1, MAX_RONDAS)}
          <p class="imp-card__help">${t('palabra.ajustes.rondasAyuda')}</p></div>
        <h2 class="ajustes__label">${t('palabra.ajustes.tiempo')}</h2>
        <div class="imp-card">${seg('tiempo', TIEMPOS.map((s) => [String(s), `${s} s`]), String(cfg.tiempo))}</div>
        <h2 class="ajustes__label">${t('palabra.ajustes.dificultad')}</h2>
        <div class="imp-card${usaDificultad(cfg) ? '' : ' pp-desactivado'}">${seg(
          'dificultad',
          (['facil', 'media', 'dificil'] as const).map((d) => [d, t(`palabra.ajustes.${d}`)]),
          cfg.dificultad,
          !usaDificultad(cfg),
        )}
          <p class="imp-card__help">${
            usaDificultad(cfg)
              ? t('palabra.ajustes.dificultadAyuda', { nivel: nivel(cfg.dificultad), n: PROHIBIDAS[cfg.dificultad] })
              : t('palabra.ajustes.dificultadDesactivada')
          }</p></div>
        <h2 class="ajustes__label">${t('palabra.ajustes.quienDescribe')}</h2>
        <div class="list imp-toggles">
          <div class="list__row imp-toggle">
            <span><span id="l-azar" class="imp-toggle__title">${icons.shuffle} ${t('palabra.ajustes.azar')}</span>
              <span class="imp-toggle__help">${t(cfg.azar ? 'palabra.ajustes.azarAyuda' : 'palabra.ajustes.votacionAyuda')}</span></span>
            <button type="button" class="switch" role="switch" aria-checked="${cfg.azar}" data-set="azar" aria-labelledby="l-azar"></button>
          </div>
        </div>
        <div class="list imp-toggles">
          <div class="list__row imp-toggle">
            <span><span id="l-comb" class="imp-toggle__title">${t('palabra.ajustes.combinado')}</span>
              <span class="imp-toggle__help">${t('palabra.ajustes.combinadoAyuda')}</span></span>
            <button type="button" class="switch" role="switch" aria-checked="${cfg.combinado}" data-set="combinado" aria-labelledby="l-comb"></button>
          </div>
          ${cfg.combinado ? selectorMezcla() : `<div class="list__row imp-toggle">
            <span><span id="l-mim" class="imp-toggle__title">${icons.hand} ${t('palabra.ajustes.mimica')}</span>
              <span class="imp-toggle__help">${t('palabra.ajustes.mimicaAyuda')}</span></span>
            <button type="button" class="switch" role="switch" aria-checked="${cfg.mimica}" data-set="mimica" aria-labelledby="l-mim"></button>
          </div>`}
        </div>
        <h2 class="ajustes__label">${t('palabra.ajustes.pasos')}</h2>
        <div class="imp-card">${stepper('pasos', cfg.pasos, 0, MAX_PASOS)}
          <p class="imp-card__help">${t('palabra.ajustes.pasosAyuda')}</p></div>
        <p class="sala__alert" role="alert"></p>
        <div class="sala__actions imp-actions">
          <button class="btn" data-act="guardar">${t('palabra.ajustes.guardar')}</button>
        </div>
      </div>`;
  };

  const pintar = () => {
    if (destruido || arrastrando || !ctx.sala()) return;
    const host = esAnfitrion();
    if (!host && vista !== 'lobby') vista = 'lobby';
    ctx.setHostButton(host && vista === 'lobby' ? () => ((vista = 'controles'), pintar()) : null);
    if (!cargado) return p.pintar(`<p class="sala__loading" role="status">${t('sala.cargando')}</p>`, 'carga');
    if (vista === 'ajustes') return p.pintar(htmlAjustes(), 'ajustes');
    if (vista === 'controles' || vista === 'ceder')
      return p.pintar(controlesHtml(ctx, pub, vista === 'ceder' ? 'ceder' : 'menu'), vista);
    p.pintar(htmlLobby(), 'lobby');
  };

  const offPub = escuchar<Publico>(
    `${codigo}/publico`,
    (v) => {
      pub = v;
      cargado = true;
      pintar();
      pedirEquipo();
    },
    () => {
      cargado = true;
      pintar();
    },
  );
  const offSala = ctx.onSala(() => {
    pintar();
    pedirEquipo();
  });

  // ----- Arrastrar jugadores entre equipos (anfitrión) -----
  let drag: { uid: string; x: number; y: number; fantasma: HTMLElement | null; destino: HTMLElement | null } | null = null;

  const destinoEn = (x: number, y: number) =>
    (document.elementFromPoint(x, y) as HTMLElement | null)?.closest<HTMLElement>('[data-equipo]') ?? null;

  root.addEventListener('pointerdown', (e) => {
    const grip = (e.target as HTMLElement).closest<HTMLElement>('[data-grip]');
    if (!grip || !esAnfitrion()) return;
    e.preventDefault();
    grip.setPointerCapture(e.pointerId);
    drag = { uid: grip.dataset.grip!, x: e.clientX, y: e.clientY, fantasma: null, destino: null };
  });
  root.addEventListener('pointermove', (e) => {
    if (!drag) return;
    if (!drag.fantasma && Math.hypot(e.clientX - drag.x, e.clientY - drag.y) > 8) {
      const fila = root.querySelector<HTMLElement>(`.pp-fila[data-uid="${drag.uid}"]`);
      if (!fila) return;
      arrastrando = true;
      const r = fila.getBoundingClientRect();
      const f = fila.cloneNode(true) as HTMLElement;
      f.classList.add('pp-fantasma');
      f.style.width = `${r.width}px`;
      document.body.append(f);
      fila.classList.add('pp-fila--origen');
      drag.fantasma = f;
    }
    if (drag.fantasma) {
      drag.fantasma.style.transform = `translate(${e.clientX - 40}px, ${e.clientY - 30}px)`;
      const d = destinoEn(e.clientX, e.clientY);
      if (d !== drag.destino) {
        drag.destino?.classList.remove('pp-equipo--destino');
        d?.classList.add('pp-equipo--destino');
        drag.destino = d;
      }
    }
  });
  const soltar = (e: PointerEvent) => {
    if (!drag) return;
    const { uid, fantasma } = drag;
    const actual = pub?.equipos?.[uid];
    let nuevo: Equipo | undefined;
    if (fantasma) {
      nuevo = destinoEn(e.clientX, e.clientY)?.dataset.equipo as Equipo | undefined;
      fantasma.remove();
      drag.destino?.classList.remove('pp-equipo--destino');
    } else if (actual) {
      nuevo = rival(actual); // un toque en ⠿ lo cambia al otro equipo
    }
    drag = null;
    arrastrando = false;
    p.olvidar();
    pintar();
    if (nuevo && nuevo !== actual) {
      feedback();
      accion('mover', { codigo, jugador: uid, equipo: nuevo }).catch((err) => {
        const a = root.querySelector<HTMLElement>('.sala__alert');
        if (a) a.textContent = mensajeError(err);
      });
    }
  };
  root.addEventListener('pointerup', soltar);
  root.addEventListener('pointercancel', soltar);

  root.addEventListener('click', async (e) => {
    const target = e.target as HTMLElement;
    if (vista === 'controles' || vista === 'ceder') {
      const r = await manejarControl(root, ctx, target);
      if (r !== undefined) {
        vista = r === null ? 'lobby' : r === 'menu' ? 'controles' : 'ceder';
        pintar();
      }
      return;
    }
    const kick = target.closest<HTMLButtonElement>('[data-kick]');
    if (kick && !kick.disabled) {
      const nombre = sala().jugadores[kick.dataset.kick!]?.nombre ?? '';
      if (!confirm(t('sala.expulsarConfirmar', { nombre }))) return;
      await ejecutar(root, kick, 'expulsar', { codigo, jugador: kick.dataset.kick });
      return;
    }
    const set = target.closest<HTMLButtonElement>('[data-set]');
    if (set) {
      feedback();
      if (set.dataset.set === 'tiempo') cfg.tiempo = Number(set.dataset.val) as ConfigPalabra['tiempo'];
      if (set.dataset.set === 'dificultad') cfg.dificultad = set.dataset.val as Dificultad;
      if (set.dataset.set === 'combinado') cfg.combinado = !cfg.combinado;
      if (set.dataset.set === 'mezcla') cfg.mezcla = alternarMezcla(cfg.mezcla, set.dataset.val as TipoCarta);
      if (set.dataset.set === 'mimica') cfg.mimica = !cfg.mimica;
      if (set.dataset.set === 'azar') cfg.azar = !cfg.azar;
      return pintar();
    }
    const step = target.closest<HTMLButtonElement>('[data-step]');
    if (step && !step.disabled) {
      feedback();
      const k = step.dataset.step as 'rondas' | 'pasos';
      cfg = normalizarConfig({ ...cfg, [k]: cfg[k] + Number(step.dataset.d) });
      return pintar();
    }
    const btn = target.closest<HTMLButtonElement>('[data-act]');
    if (!btn || btn.disabled) return;
    const act = btn.dataset.act;
    if (act === 'ajustes') {
      feedback();
      cfg = normalizarConfig(pub?.config);
      vista = 'ajustes';
      return pintar();
    }
    if (act === 'volver') {
      feedback();
      vista = 'lobby';
      return pintar();
    }
    if (act === 'guardar') {
      btn.textContent = t('palabra.ajustes.guardando');
      if (await ejecutar(root, btn, 'configurar', { codigo, config: cfg })) {
        vista = 'lobby';
        pintar();
      } else if (!destruido) btn.textContent = t('palabra.ajustes.guardar');
      return;
    }
    if (act === 'start') {
      btn.textContent = t('sala.empezando');
      if (!(await ejecutar(root, btn, 'iniciar', { codigo }))) {
        p.olvidar();
        const alerta = root.querySelector('.sala__alert')?.textContent ?? '';
        pintar();
        const a = root.querySelector<HTMLElement>('.sala__alert');
        if (a) a.textContent = alerta;
      }
      return;
    }
    if (act === 'close') {
      if (!confirm(t('sala.cerrarConfirmar'))) return;
      await ejecutar(root, btn, 'finalizar', { codigo });
      return;
    }
    if (act === 'leave') {
      feedback();
      await ctx.salir();
      return;
    }
    if (act === 'share') {
      const link = btn.dataset.link!;
      try {
        if (navigator.share) {
          await navigator.share({ title: 'Brindis al Sol', text: t('sala.compartirTexto', { nombre: sala().nombre }), url: link });
        } else {
          await navigator.clipboard.writeText(link);
          btn.textContent = t('sala.copiado');
        }
      } catch {
        /* cancelado */
      }
    }
  });

  pintar();
  return () => {
    destruido = true;
    drag?.fantasma?.remove();
    offPub();
    offSala();
    ctx.setHostButton(null);
    root.classList.remove('pp');
  };
}

// ---------- Partida ----------

function mountPartida(root: HTMLElement, ctx: PartidaCtx) {
  const { codigo, yo } = ctx;
  let pub: Publico | null = null;
  let priv: Privado | null = null;
  let vista: 'juego' | 'controles' | 'ceder' = 'juego';
  let miVoto: string | null = null;
  let enviando = false; // tarjeta enviada, esperando la siguiente
  let cartaEnviada = '';
  let deslizando = false;
  let volando = false; // la tarjeta está saliendo: no se repinta encima de la animación
  let ultimaCarta = ''; // para animar la entrada solo cuando cambia la tarjeta
  let ultimosPuntos: { t: number; puntos: number } | null = null;
  let ultimoTick = 0;
  let destruido = false;
  const p = pintor(root);
  root.classList.add('pp');

  const sala = () => ctx.sala();
  const esAnfitrion = () => sala().anfitrion === yo;
  const nombre = (uid: string | null | undefined) =>
    uid ? (pub?.nombres?.[uid] ?? sala().jugadores[uid]?.nombre ?? '') : '';
  const enSala = (uid: string) => Boolean(sala().jugadores[uid]);
  const miEquipo = () => pub?.equipos?.[yo];
  const participa = () => Boolean(pub?.nombres?.[yo]);
  const miembros = (e: Equipo) =>
    Object.keys(pub?.equipos ?? {})
      .filter((u) => pub!.equipos![u] === e && enSala(u))
      .sort(orden(sala()));

  const alerta = `<p class="sala__alert" role="alert"></p>`;
  const cabecera = () =>
    `<div class="imp-ronda"><span class="chip">${t('palabra.ronda', { r: pub!.ronda ?? 1, total: pub!.config.rondas })}</span>${
      pub!.equipo ? chipEquipo(pub!.equipo) : ''
    }</div>`;

  // ----- Pantallas -----

  const htmlEspectador = () => `
    <div class="imp-center"><div class="imp-card imp-card--hero">
      <span class="imp-icon">${icons.eye}</span>
      <h1 class="imp-hero__title">${t('palabra.espera.titulo')}</h1>
      <p class="imp-hero__text">${t('palabra.espera.texto')}</p>
    </div></div>`;

  const htmlEleccion = () => {
    const equipo = pub!.equipo!;
    const lista = miembros(equipo);
    const votos = pub!.votos ?? {};
    const cuenta = (u: string) => Object.values(votos).filter((v) => v === u).length;
    const votaron = lista.filter((u) => votos[u]).length;
    const temporizador = `<span class="pp-timer-mini">${icons.clock}<span data-reloj="${pub!.limite ?? 0}"></span></span>`;

    if (miEquipo() !== equipo) {
      return `
        <div class="pp-centro-top">
          <span class="chip">${t('palabra.ronda', { r: pub!.ronda ?? 1, total: pub!.config.rondas })}</span>
          <h1 class="imp-title pp-center-text">${t('palabra.eleccion.rivalTitulo', { equipo: nombreEquipo(equipo) })}</h1>
          <p class="imp-subtitle pp-center-text">${t('palabra.eleccion.rivalTexto')}</p>
        </div>
        <section class="pp-equipo pp-equipo--${equipo}">
          <header class="pp-equipo__head"><span>${nombreEquipo(equipo)}</span><span>${t('palabra.eleccion.listos', { n: votaron, m: lista.length })}</span></header>
          <ul class="pp-equipo__lista">${lista
            .map((u) => {
              const estado = !pub!.candidatos?.[u] && !votos[u]
                ? `<span class="imp-voto">${t('palabra.eleccion.yaJugo')}</span>`
                : votos[u]
                  ? `<span class="imp-voto imp-voto--ok">${icons.check}${t('palabra.eleccion.haVotado')}</span>`
                  : `<span class="imp-voto">${t('palabra.eleccion.pensando')}</span>`;
              return `<li class="player">${avatar(u, nombre(u))}<span class="player__name">${esc(nombre(u))}</span>${estado}</li>`;
            })
            .join('')}</ul>
        </section>
        <p class="pp-pie">${temporizador}</p>`;
    }

    const yaVote = Boolean(votos[yo]);
    const marcado = yaVote ? votos[yo] : miVoto;
    return `
      ${cabecera()}
      <h1 class="imp-title">${t('palabra.eleccion.titulo')}</h1>
      <p class="imp-subtitle">${t('palabra.eleccion.ayuda')}</p>
      <div class="imp-votos" role="radiogroup" aria-label="${t('palabra.eleccion.titulo')}">
        ${lista
          .map((u) => {
            const libre = Boolean(pub!.candidatos?.[u]);
            const n = cuenta(u);
            const etiqueta = libre
              ? `<span class="pp-votos">${n === 1 ? t('palabra.eleccion.unVoto') : t('palabra.eleccion.votos', { n })}</span>
                 <span class="imp-radio" aria-hidden="true">${icons.check}</span>`
              : `<span class="pp-bloqueado">${t('palabra.eleccion.yaJugo')}</span>`;
            return `<button type="button" class="imp-opcion${libre ? '' : ' pp-opcion--bloqueada'}" role="radio"
              aria-checked="${marcado === u}" ${libre && !yaVote ? `data-votar="${u}"` : 'disabled'}>
              ${avatar(u, nombre(u))}<span class="player__name">${esc(nombre(u))}</span>${etiqueta}</button>`;
          })
          .join('')}
      </div>
      <div class="pp-votos-pie"><span>${t('palabra.eleccion.cuenta', { n: votaron, m: lista.length })}</span>${temporizador}</div>
      <p class="imp-note">${t('palabra.eleccion.empate')}</p>
      ${alerta}
      <div class="sala__actions imp-actions">
        <button class="btn" data-act="votar" ${!yaVote && miVoto ? '' : 'disabled'}>${
          yaVote ? `${icons.check}${t('palabra.eleccion.enviado')}` : t('palabra.eleccion.confirmar')
        }</button>
      </div>`;
  };

  const htmlListo = () => {
    const el = pub!.elegido!;
    const c = pub!.config;
    if (el !== yo) {
      return `
        <div class="imp-center imp-result">
          ${avatar(el, nombre(el), 'avatar--xl')}
          <h1 class="imp-result__name">${t('palabra.listo.otrosTitulo', { nombre: esc(nombre(el)) })}</h1>
          ${chipEquipo(pub!.equipo!)}
          ${c.azar ? `<p class="imp-note">${icons.shuffle} ${t('palabra.listo.alAzar')}</p>` : ''}
          <p class="imp-hero__text">${t('palabra.listo.otrosTexto')}</p>
        </div>`;
    }
    return `
      <div class="imp-center imp-result">
        ${avatar(yo, nombre(yo), 'avatar--xl')}
        ${chipEquipo(pub!.equipo!)}
        <h1 class="imp-result__name">${t(c.azar ? 'palabra.listo.tituloAzar' : 'palabra.listo.titulo')}</h1>
        <p class="imp-hero__text">${t('palabra.listo.texto')}</p>
        <div class="pp-chips">
          <span class="chip">${c.tiempo} s</span>
          <span class="chip">${c.pasos === 1 ? t('palabra.listo.unPase') : t('palabra.listo.pases', { n: c.pasos })}</span>
          <span class="chip">${usaDificultad(c) ? t('palabra.dificultadChip', { nivel: nivel(c.dificultad) }) : modoCartas(c)}</span>
        </div>
      </div>
      ${alerta}
      <div class="sala__actions imp-actions">
        <button class="btn" data-act="listo">${icons.check}${t('palabra.listo.boton')}</button>
      </div>`;
  };

  const barraTiempo = (tr: NonNullable<Publico['turno']>, extra = '') => `
    <div class="pp-marcador-turno">
      <div class="pp-reloj">${icons.clock}<span data-reloj="${tr.fin}"></span></div>
      ${extra}
    </div>
    <div class="imp-progress pp-barra" aria-hidden="true"><span data-barra="${tr.inicio},${tr.fin}"></span></div>`;

  const cajaPuntos = (titulo: string, valor: number, clase = '', puntos = false) =>
    `<div class="pp-caja ${clase}" ${puntos ? 'data-puntos' : ''}><span>${titulo}</span><strong>${valor}</strong></div>`;

  const htmlCarta = (c: Privado['carta'], cabeza: string, swipe: boolean) => `
    <div class="pp-carta pp-carta--${c.tipo}" ${swipe ? 'data-swipe' : ''}>
      ${swipe ? `<span class="pp-sello pp-sello--ok">${t('palabra.turno.acierto')}</span><span class="pp-sello pp-sello--pasar">${t('palabra.turno.pasar')}</span>` : ''}
      <div class="pp-carta__tipo">
        <span>${c.tipo === 'mimica' ? icons.hand : ''}${t(`palabra.tipo.${c.tipo}`)}</span>
        ${pub!.config.combinado ? `<span class="pp-carta__valor">+${c.puntos}</span>` : ''}
      </div>
      <p class="pp-carta__cabeza">${cabeza}</p>
      <p class="pp-carta__palabra">${esc(c.palabra)}</p>
      ${
        c.tipo === 'mimica'
          ? `<div class="pp-mimica">${icons.hand}<strong>${t('palabra.turno.soloMimica')}</strong>
              <span>${t(swipe ? 'palabra.turno.soloMimicaTexto' : 'palabra.turno.soloMimicaRival')}</span></div>`
          : `<p class="pp-carta__label">${t('palabra.turno.prohibidas')}</p>
             <ul class="pp-carta__lista">${(c.prohibidas ?? []).map((x) => `<li>${icons.x}${esc(x)}</li>`).join('')}</ul>`
      }
    </div>`;

  const htmlTurno = () => {
    const tr = pub!.turno!;
    const ahora = ahoraServidor();
    const el = pub!.elegido!;
    if (ahora < tr.inicio) {
      const n = Math.ceil((tr.inicio - ahora) / 1000);
      return `
        <div class="imp-center pp-cuenta">
          <div class="pp-cuenta__num">${n}</div>
          <h1 class="imp-hero__title">${t('palabra.turno.preparate')}</h1>
          <p class="imp-hero__text">${el === yo ? t('palabra.turno.aparecen') : t('palabra.turno.describe', { nombre: esc(nombre(el)) })}</p>
        </div>`;
    }
    const acabado = ahora >= tr.fin;
    const equipo = pub!.equipo!;

    if (el === yo) {
      const carta = priv?.carta;
      const sinPases = tr.pasos <= 0;
      const cuerpo = acabado
        ? `<div class="pp-carta pp-carta--vacia"><h2 class="imp-hero__title">${t('palabra.turno.tiempo')}</h2></div>`
        : !carta || (enviando && carta.palabra === cartaEnviada)
          ? `<div class="pp-carta pp-carta--vacia"><p class="imp-hero__text">${t('palabra.turno.siguiente')}</p></div>`
          : htmlCarta(carta, t('palabra.turno.hazQue'), true);
      return `
        ${barraTiempo(tr, `${cajaPuntos(t('palabra.turno.pases'), tr.pasos)}${cajaPuntos(t('palabra.turno.puntos'), tr.puntos, '', true)}`)}
        ${sinPases && !acabado ? `<p class="pp-aviso pp-aviso--danger">${icons.minus}<span>${t('palabra.turno.sinPases')}</span></p>` : ''}
        <div class="pp-mesa">${acabado ? cuerpo : `<div class="pp-pila">${cuerpo}</div>`}</div>
        <div class="pp-pistas"><span>${icons.arrowLeft}${t('palabra.turno.pasar')}</span><span>${t('palabra.turno.acierto')}${icons.arrowRight}</span></div>
        ${alerta}
        <div class="sala__actions imp-actions pp-botones">
          <button class="btn btn--ghost ${sinPases ? 'btn--danger' : ''}" data-carta="pasar" ${acabado ? 'disabled' : ''}>${icons.arrowLeft}${
            sinPases ? t('palabra.turno.pasarMenos') : t('palabra.turno.pasar')
          }</button>
          <button class="btn pp-btn-ok" data-carta="acierto" ${acabado ? 'disabled' : ''}>${t('palabra.turno.aciertoBtn', { n: carta?.puntos ?? 1 })}${icons.arrowRight}</button>
        </div>`;
    }

    if (miEquipo() && miEquipo() !== equipo && priv?.carta) {
      return `
        ${barraTiempo(tr, cajaPuntos(nombreEquipo(equipo), tr.puntos, `pp-caja--${equipo}`, true))}
        <div class="pp-mesa">${acabado
          ? `<div class="pp-carta pp-carta--vacia"><h2 class="imp-hero__title">${t('palabra.turno.tiempo')}</h2></div>`
          : htmlCarta(priv.carta, `${icons.eye} ${t('palabra.turno.enDirecto')}`, false)}</div>
        <p class="imp-note">${t('palabra.turno.vigila', { nombre: esc(nombre(el)) })}</p>`;
    }

    return `
      ${barraTiempo(tr, cajaPuntos(t('palabra.turno.puntos'), tr.puntos, '', true))}
      <div class="pp-mesa"><div class="pp-carta pp-carta--oculta">
        <span class="imp-icon">${icons.eyeOff}</span>
        <h2 class="imp-hero__title">${acabado ? t('palabra.turno.tiempo') : t('palabra.turno.noVes')}</h2>
        <p class="imp-hero__text">${t('palabra.turno.noVesTexto', { nombre: esc(nombre(el)) })}</p>
      </div></div>
      <div class="pp-describe">${avatar(el, nombre(el), 'avatar--sm')}<span>${t('palabra.turno.describe', { nombre: esc(nombre(el)) })}</span>${chipEquipo(equipo)}</div>`;
  };

  const htmlResumen = () => {
    const r = pub!.resumen!;
    const jugadas = r.jugadas ?? [];
    const signo = (n: number) => (n > 0 ? `+${n}` : String(n));
    const fila = (j: Anotada) => {
      const v = j.valor ?? (j.jugada === 'acierto' ? 1 : j.jugada === 'penal' ? -1 : 0);
      const valor = v > 0 ? `+${v}` : v < 0 ? `−${-v}` : '0';
      const ic = j.jugada === 'acierto' ? icons.check : j.jugada === 'tiempo' ? icons.clock : j.jugada === 'penal' ? icons.minus : icons.arrowRight;
      return `<li class="pp-jugada pp-jugada--${j.jugada}"><span class="pp-jugada__palabra">${
        j.tipo && !usaDificultad(pub!.config) ? `<span class="pp-punto pp-punto--${j.tipo}" aria-hidden="true"></span>` : ''
      }${esc(j.palabra)}</span>
        <span class="pp-jugada__tipo">${ic}${t(`palabra.resumen.${j.jugada}`)}</span><span class="pp-jugada__valor">${valor}</span></li>`;
    };
    const motivo =
      r.motivo === 'desconexion'
        ? t('palabra.resumen.desconexion', { nombre: esc(nombre(r.descriptor)) })
        : r.motivo === 'sin-jugadores'
          ? t('palabra.resumen.sinJugadores', { equipo: nombreEquipo(r.equipo) })
          : jugadas.some((j) => j.jugada === 'tiempo')
            ? t('palabra.resumen.nota')
            : '';
    return `
      <div class="pp-resumen-head">
        ${r.descriptor ? avatar(r.descriptor, nombre(r.descriptor), 'avatar--lg') : ''}
        <h1 class="imp-title">${r.descriptor ? t('palabra.resumen.turnoDe', { nombre: esc(nombre(r.descriptor)) }) : nombreEquipo(r.equipo)}</h1>
        <div class="pp-chips">${chipEquipo(r.equipo)}<span class="chip">${t('palabra.ronda', { r: r.ronda, total: pub!.config.rondas })}</span></div>
        <p class="pp-puntos-grande ${r.puntos < 0 ? 'pp-neg' : ''}">${signo(r.puntos)}</p>
        <p class="imp-hero__text">${Math.abs(r.puntos) === 1 ? t('palabra.resumen.punto') : t('palabra.resumen.puntos')}</p>
      </div>
      ${jugadas.length ? `<ul class="pp-jugadas">${jugadas.map(fila).join('')}</ul>` : `<p class="imp-hint">${t('palabra.resumen.sinTarjetas')}</p>`}
      ${motivo ? `<p class="imp-note">${motivo}</p>` : ''}
      ${alerta}
      ${
        esAnfitrion()
          ? `<div class="sala__actions imp-actions"><button class="btn" data-act="continuar">${t('palabra.resumen.continuar')}</button></div>`
          : `<p class="imp-wait">${t('palabra.resumen.esperando')}</p>`
      }`;
  };

  const desglose = (e: Equipo) => {
    const pts = pub!.puntos?.[e] ?? {};
    return Object.keys(pts)
      .sort((a, b) => Number(a.slice(1)) - Number(b.slice(1)))
      .map((k) => `R${k.slice(1)}: ${pts[k]}`)
      .join(' · ');
  };

  const htmlMarcador = () => {
    const sig = turnoInfo((pub!.t ?? 0) + 1);
    const lista = miembros(sig.equipo);
    const jugaron = pub!.jugaron?.[sig.equipo] ?? {};
    const faltan = lista.filter((u) => !jugaron[u]);
    const nombres = (faltan.length ? faltan : lista).map((u) => esc(nombre(u)));
    const texto = !faltan.length
      ? t('palabra.marcador.todos')
      : t(faltan.length === 1 ? 'palabra.marcador.falta' : 'palabra.marcador.faltan', {
          nombres: nombres.length > 1 ? `${nombres.slice(0, -1).join(', ')} y ${nombres.at(-1)}` : nombres[0],
        });
    const lider = totalEquipo(pub!.puntos?.rojo) >= totalEquipo(pub!.puntos?.azul) ? 'rojo' : 'azul';
    return `
      <span class="chip imp-chip-top">${t('palabra.ronda', { r: sig.ronda, total: pub!.config.rondas })}</span>
      <h1 class="imp-title">${t('palabra.marcador.titulo')}</h1>
      ${EQUIPOS.map(
        (e) => `<div class="pp-score pp-score--${e}${e === lider ? ' pp-score--lider' : ''}">
          <span class="pp-score__barra"></span>
          <span class="pp-score__info"><strong>${nombreEquipo(e)}</strong><small>${desglose(e)}</small></span>
          <span class="pp-score__total">${totalEquipo(pub!.puntos?.[e])}</span>
        </div>`,
      ).join('')}
      <div class="imp-card pp-siguiente">
        <p class="imp-palabra__label">${t('palabra.marcador.siguienteTurno')}</p>
        <p class="pp-siguiente__titulo">${t('palabra.marcador.eligeDescriptor', { equipo: nombreEquipo(sig.equipo) })}</p>
        <p class="imp-palabra__pista">${texto}</p>
      </div>
      ${alerta}
      ${
        esAnfitrion()
          ? `<div class="sala__actions imp-actions"><button class="btn" data-act="siguiente">${t('palabra.marcador.boton')}</button></div>`
          : `<p class="imp-wait">${t('palabra.resumen.esperando')}</p>`
      }`;
  };

  const htmlFin = () => {
    const g = pub!.ganador ?? 'empate';
    const r = totalEquipo(pub!.puntos?.rojo);
    const a = totalEquipo(pub!.puntos?.azul);
    const rondas = Array.from({ length: pub!.config.rondas }, (_, i) => i + 1);
    const celda = (e: Equipo, n: number) => {
      const v = pub!.puntos?.[e]?.[`r${n}`] ?? 0;
      return `<td class="${v < 0 ? 'pp-neg' : ''}">${v}</td>`;
    };
    const hayNegativo = EQUIPOS.some((e) => Object.values(pub!.puntos?.[e] ?? {}).some((v) => v < 0));
    return `
      <div class="imp-status">
        <span class="imp-icon pp-trofeo ${g !== 'empate' ? `pp-trofeo--${g}` : ''}">${icons.trophy}</span>
        <h1 class="imp-hero__title imp-hero__title--big">${g === 'empate' ? t('palabra.fin.empate') : t('palabra.fin.gana', { equipo: nombreEquipo(g) })}</h1>
        <p class="imp-hero__text">${
          g === 'empate'
            ? t('palabra.fin.empateTexto', { a: r })
            : t('palabra.fin.contra', { a: Math.max(r, a), b: Math.min(r, a) })
        }</p>
      </div>
      <table class="pp-tabla">
        <thead><tr><th></th><th class="pp-th--rojo">${t('palabra.fin.rojo')}</th><th class="pp-th--azul">${t('palabra.fin.azul')}</th></tr></thead>
        <tbody>${rondas.map((n) => `<tr><th>${t('palabra.fin.rondaN', { r: n })}</th>${celda('rojo', n)}${celda('azul', n)}</tr>`).join('')}</tbody>
        <tfoot><tr><th>${t('palabra.fin.total')}</th><td>${r}</td><td>${a}</td></tr></tfoot>
      </table>
      ${hayNegativo ? `<p class="imp-note">${t('palabra.fin.negativo')}</p>` : ''}
      ${alerta}
      <div class="sala__actions imp-actions">
        ${
          esAnfitrion()
            ? `<button class="btn" data-act="otra">${icons.refresh}${t('palabra.fin.otraVez')}</button>
               <button class="btn btn--ghost btn--danger" data-act="cerrarSala">${t('palabra.fin.cerrar')}</button>`
            : `<p class="imp-count">${t('palabra.fin.esperando')}</p>
               <button class="btn btn--ghost" data-act="salir">${t('palabra.fin.salir')}</button>`
        }
      </div>`;
  };

  // ----- Pintado -----

  /** Identifica lo que se ve, para repintar al pasar la cuenta atrás o acabar el tiempo. */
  const momento = () => {
    if (pub?.fase !== 'turno' || !pub.turno) return '';
    const ahora = ahoraServidor();
    if (ahora < pub.turno.inicio) return `c${Math.ceil((pub.turno.inicio - ahora) / 1000)}`;
    return ahora >= pub.turno.fin ? 'fin' : 'juego';
  };

  const pintar = () => {
    if (destruido || deslizando || volando || !ctx.sala()) return;
    const host = esAnfitrion();
    if (!host && vista !== 'juego') vista = 'juego';
    ctx.setHostButton(host && vista === 'juego' ? () => ((vista = 'controles'), pintar()) : null);
    let html: string;
    let clave: string;
    if (vista !== 'juego') {
      html = controlesHtml(ctx, pub, vista === 'ceder' ? 'ceder' : 'menu');
      clave = vista;
    } else if (!pub) {
      html = `<p class="sala__loading" role="status">${t('sala.cargando')}</p>`;
      clave = 'carga';
    } else {
      clave = `${pub.partida}-${pub.fase}-${pub.t}`;
      if (pub.fase === 'fin') html = htmlFin();
      else if (!participa()) html = htmlEspectador();
      else if (pub.fase === 'eleccion') html = htmlEleccion();
      else if (pub.fase === 'listo') html = htmlListo();
      else if (pub.fase === 'turno' && pub.turno) html = htmlTurno();
      else if (pub.fase === 'resumen' && pub.resumen) html = htmlResumen();
      else if (pub.fase === 'marcador') html = htmlMarcador();
      else html = `<p class="sala__loading" role="status">${t('sala.cargando')}</p>`;
    }
    if (p.pintar(html, clave)) {
      relojes();
      animarTurno();
    }
  };

  /** Tras pintar el turno: entrada de la tarjeta nueva y salto o sacudida de los puntos. */
  const animarTurno = () => {
    if (pub?.fase !== 'turno' || !pub.turno) {
      ultimaCarta = '';
      ultimosPuntos = null;
      return;
    }
    const carta = root.querySelector<HTMLElement>('.pp-carta');
    const palabra = carta?.querySelector('.pp-carta__palabra')?.textContent ?? '';
    const clave = palabra ? `${pub.t}-${palabra}` : '';
    if (carta && clave && clave !== ultimaCarta) {
      if (carta.hasAttribute('data-swipe')) entradaCarta(carta);
      else volteoCarta(carta);
    }
    ultimaCarta = clave;
    const puntos = pub.turno.puntos;
    const caja = root.querySelector<HTMLElement>('[data-puntos]');
    const turno = pub.t ?? 0;
    const antes = ultimosPuntos;
    if (caja && antes && antes.t === turno && puntos !== antes.puntos) {
      if (puntos > antes.puntos) saltoPuntos(caja.querySelector('strong') ?? caja);
      else sacudida(caja);
    }
    ultimosPuntos = { t: turno, puntos };
  };

  // ----- Relojes y plazos -----

  let momentoVisto = '';
  const relojes = () => {
    const ahora = ahoraServidor();
    root.querySelectorAll<HTMLElement>('[data-reloj]').forEach((el) => {
      el.textContent = reloj(Number(el.dataset.reloj) - ahora);
    });
    root.querySelectorAll<HTMLElement>('[data-barra]').forEach((el) => {
      const [desde, hasta] = el.dataset.barra!.split(',').map(Number);
      const f = Math.min(1, Math.max(0, (hasta - ahora) / (hasta - desde)));
      el.style.width = `${f * 100}%`;
      el.classList.toggle('pp-barra--poco', hasta - ahora < 10_000);
    });
  };

  const necesitaTick = () => {
    if (!pub) return false;
    const ahora = ahoraServidor();
    if ((pub.fase === 'eleccion' || pub.fase === 'listo') && pub.limite && ahora > pub.limite + 400) return true;
    if (pub.fase === 'listo' && pub.elegido && !enSala(pub.elegido)) return true;
    if (pub.fase === 'turno' && pub.turno) {
      if (ahora > pub.turno.fin + 400) return true;
      const d = sala().jugadores[pub.elegido ?? ''];
      if (!d) return true;
      if (d.conectado === false && ahora - (d.cambio ?? ahora) > 10_500) return true;
    }
    return false;
  };

  const intervalo = window.setInterval(() => {
    if (destruido || !ctx.sala()) return;
    relojes();
    const m = momento();
    if (m !== momentoVisto) {
      momentoVisto = m;
      pintar();
    }
    if (necesitaTick() && Date.now() - ultimoTick > 2000) {
      ultimoTick = Date.now();
      accion('tick', { codigo }).catch(() => {});
    }
  }, 250);

  // ----- Datos -----

  const offPub = escuchar<Publico>(`${codigo}/publico`, (v) => {
    const antes = pub;
    pub = v;
    if (!antes || antes.fase !== v?.fase || antes.t !== v?.t) miVoto = null;
    pintar();
  });
  const offPriv = escuchar<Privado>(`${codigo}/privado/${yo}`, (v) => {
    priv = v;
    if (enviando && v?.carta?.palabra !== cartaEnviada) enviando = false;
    pintar();
  });
  const offSala = ctx.onSala(() => pintar());

  // ----- Tarjeta: deslizar o botones -----

  const enviarCarta = async (resultado: 'acierto' | 'pasar', carta: HTMLElement | null, dx = 0, velocidad = 0) => {
    if (enviando || !priv?.carta) return;
    enviando = true;
    cartaEnviada = priv.carta.palabra;
    feedback('card');
    // Derecha = acierto, izquierda = pasar. Se repinta al terminar el vuelo (o como mucho en 0,5 s).
    const dir = resultado === 'acierto' ? 1 : -1;
    if (carta) {
      const sello = carta.querySelector<HTMLElement>(resultado === 'acierto' ? '.pp-sello--ok' : '.pp-sello--pasar');
      if (sello) sello.style.opacity = '1';
      volando = true;
      Promise.race([lanzarCarta(carta, dir, dx, velocidad), new Promise((r) => window.setTimeout(r, 500))]).then(() => {
        volando = false;
        p.olvidar();
        pintar();
      });
    } else {
      p.olvidar();
      pintar();
    }
    try {
      await accion('carta', { codigo, resultado });
    } catch (err) {
      enviando = false;
      p.olvidar();
      pintar();
      const a = root.querySelector<HTMLElement>('.sala__alert');
      if (a) a.textContent = mensajeError(err);
    }
    // Por si la tarjeta siguiente coincide con la anterior (mazo rebarajado)
    window.setTimeout(() => {
      if (enviando) {
        enviando = false;
        p.olvidar();
        pintar();
      }
    }, 2500);
  };

  let gesto: { x: number; y: number; el: HTMLElement; muestras: { x: number; t: number }[] } | null = null;
  root.addEventListener('pointerdown', (e) => {
    const carta = (e.target as HTMLElement).closest<HTMLElement>('[data-swipe]');
    if (!carta || enviando || volando) return;
    gesto = { x: e.clientX, y: e.clientY, el: carta, muestras: [{ x: e.clientX, t: e.timeStamp }] };
    carta.setPointerCapture(e.pointerId);
    carta.style.transition = 'none';
    // Si aún está entrando (o volviendo), el dedo manda: se corta la animación
    carta.getAnimations().forEach((a) => a.cancel());
    carta.style.opacity = '';
  });
  /** Velocidad del dedo en px/s con las últimas muestras (para lanzar con fuerza). */
  const velocidadGesto = (m: { x: number; t: number }[]) => {
    const recientes = m.filter((s) => m[m.length - 1].t - s.t < 100);
    const a = recientes[0];
    const b = m[m.length - 1];
    return b.t > a.t ? ((b.x - a.x) / (b.t - a.t)) * 1000 : 0;
  };
  root.addEventListener('pointermove', (e) => {
    if (!gesto) return;
    const dx = e.clientX - gesto.x;
    if (!deslizando && Math.abs(dx) < 6) return;
    deslizando = true;
    gesto.muestras.push({ x: e.clientX, t: e.timeStamp });
    if (gesto.muestras.length > 8) gesto.muestras.shift();
    gesto.el.style.transform = `translateX(${dx}px) rotate(${dx / 22}deg)`;
    const ok = gesto.el.querySelector<HTMLElement>('.pp-sello--ok');
    const pasar = gesto.el.querySelector<HTMLElement>('.pp-sello--pasar');
    if (ok) ok.style.opacity = String(Math.min(1, Math.max(0, dx / 100)));
    if (pasar) pasar.style.opacity = String(Math.min(1, Math.max(0, -dx / 100)));
  });
  const fin = (e: PointerEvent) => {
    if (!gesto) return;
    const { el, x, muestras } = gesto;
    const dx = e.clientX - x;
    muestras.push({ x: e.clientX, t: e.timeStamp });
    const v = velocidadGesto(muestras);
    gesto = null;
    const estaba = deslizando;
    deslizando = false;
    // Cuenta si la lleva lejos o si la lanza con fuerza en esa dirección
    const lanzada = Math.abs(dx) > 90 || (Math.abs(dx) > 30 && Math.abs(v) > 700 && Math.sign(v) === Math.sign(dx));
    if (estaba && lanzada) {
      enviarCarta(dx > 0 ? 'acierto' : 'pasar', el, dx, v);
    } else {
      el.querySelectorAll<HTMLElement>('.pp-sello').forEach((s) => (s.style.opacity = '0'));
      if (estaba) volverCarta(el, dx);
      pintar();
    }
  };
  root.addEventListener('pointerup', fin);
  root.addEventListener('pointercancel', fin);

  root.addEventListener('click', async (e) => {
    const target = e.target as HTMLElement;
    if (vista !== 'juego') {
      const r = await manejarControl(root, ctx, target);
      if (r !== undefined) {
        vista = r === null ? 'juego' : r === 'menu' ? 'controles' : 'ceder';
        p.olvidar();
        pintar();
      }
      return;
    }
    const voto = target.closest<HTMLButtonElement>('[data-votar]');
    if (voto && !voto.disabled) {
      feedback();
      miVoto = voto.dataset.votar!;
      root.querySelectorAll<HTMLElement>('[data-votar]').forEach((b) => b.setAttribute('aria-checked', String(b === voto)));
      const btn = root.querySelector<HTMLButtonElement>('[data-act="votar"]');
      if (btn) btn.disabled = false;
      p.olvidar();
      return;
    }
    const c = target.closest<HTMLButtonElement>('[data-carta]');
    if (c && !c.disabled) {
      enviarCarta(c.dataset.carta as 'acierto' | 'pasar', root.querySelector('[data-swipe]'));
      return;
    }
    const btn = target.closest<HTMLButtonElement>('[data-act]');
    if (!btn || btn.disabled) return;
    const act = btn.dataset.act;
    const simple = async (nombreAccion: string, datos: Record<string, unknown> = {}) => {
      if (await ejecutar(root, btn, nombreAccion, { codigo, ...datos })) {
        p.olvidar();
        pintar();
      }
    };
    if (act === 'votar' && miVoto) await simple('votar', { jugador: miVoto });
    if (act === 'listo') await simple('listo');
    if (act === 'continuar') await simple('continuar');
    if (act === 'siguiente') await simple('siguiente');
    if (act === 'otra') await simple('reiniciar');
    if (act === 'cerrarSala') {
      if (!confirm(t('sala.cerrarConfirmar'))) return;
      await simple('finalizar');
    }
    if (act === 'salir') {
      feedback();
      await ctx.salir();
    }
  });

  pintar();
  return () => {
    destruido = true;
    clearInterval(intervalo);
    offPub();
    offPriv();
    offSala();
    ctx.setHostButton(null);
    root.classList.remove('pp');
  };
}

const palabra: GameModule = {
  mountLobby,
  mountPartida,
  resumenAjustes: async () => '',
};
export default palabra;

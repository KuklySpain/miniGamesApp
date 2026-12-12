// Pantallas de El Camino del Borracho (docs/Camino-del-Borracho.md). El móvil pinta lo que publica
// el servidor (api/_lib/camino.ts) y le envía acciones; el tiempo se cuenta con la hora de Firebase.
import '../partida.css';
import '../palabra/palabra.css';
import './camino.css';
import { t } from '../../i18n';
import { esc } from '../../components/escape';
import { icons } from '../../components/icons';
import { avatar } from '../../components/avatar';
import { qrSvg } from '../../components/qr';
import { feedback } from '../../state/feedback';
import { accion } from '../../realtime/api';
import { escuchar, ahoraServidor } from '../../realtime/juego';
import type { Sala } from '../../realtime/salas';
import type { GameModule, PartidaCtx } from '../types';
import tuUrl from '../../assets/camino/cb-tu.webp';
import victoriaUrl from '../../assets/camino/cb-victoria.webp';
import {
  CONFIG_POR_DEFECTO,
  EQUIPOS,
  MALAS,
  MAX_NIVELES,
  MAX_NORMAS,
  MAX_LARGO_NORMA,
  MAX_TRAGOS,
  MIN_JUGADORES,
  MIN_NIVELES,
  MIN_POR_EQUIPO,
  NORMAS_POR_DEFECTO,
  SEGURAS,
  T_JEFE,
  TRAGOS_POR_DEFECTO,
  ancho,
  esSegura,
  limpiarNorma,
  normalizarConfig,
  numCasillas,
  numFilas,
  numPasos,
  rival,
  salidas,
  tragosDe,
  type ConfigCamino,
  type Equipo,
  type Lado,
  type Pos,
  type Tipo,
} from './logica';

const imagenes = import.meta.glob<string>('../../assets/camino/cb-*.webp', { eager: true, query: '?url', import: 'default' });
const imagenTipo = (tipo: Tipo) => imagenes[`../../assets/camino/cb-${tipo}.webp`];

// ---------- Datos que publica el servidor ----------

type Fase = 'lobby' | 'votacion' | 'revelada' | 'siesta' | 'fin';

interface Revelada {
  equipo: Equipo;
  tipo: Tipo;
  lado: Lado | 'auto';
  azar: boolean;
  norma?: string | null;
  jefe?: { limite: number; elegido?: string | null; azar?: boolean } | null;
}

interface Publico {
  config: ConfigCamino;
  partida: number;
  fase: Fase;
  equipos?: Record<string, Equipo>;
  nombres?: Record<string, string>;
  turno?: Equipo;
  jugada?: number;
  votacion?: { inicio: number; limite: number; unico: boolean } | null;
  votos?: Record<string, Lado>;
  revelada?: Revelada | null;
  normas?: Partial<Record<Equipo, string[]>>;
  dobles?: Record<string, true>;
  siestas?: Partial<Record<Equipo, true>>;
  ganador?: Equipo | null;
  pasos?: Partial<Record<Equipo, number>>;
}

interface Privado {
  pos: Pos;
}

// ---------- Utilidades ----------

const nombreEquipo = (e: Equipo) => t(`camino.equipo.${e}`);
const chipEquipo = (e: Equipo) => `<span class="pp-chip-equipo pp-chip-equipo--${e}">${nombreEquipo(e)}</span>`;
const tragosTxt = (n: number) => (n === 1 ? t('camino.unTrago') : t('camino.tragos', { n }));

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


function resumenConfig(c: ConfigCamino): string {
  const n = c.normas.length || NORMAS_POR_DEFECTO.length;
  return [
    c.niveles === 1 ? t('camino.ajustes.unNivel') : t('camino.ajustes.nivelesN', { n: c.niveles }),
    t('camino.ajustes.pasosN', { n: numPasos(c.niveles) }),
    n === 1 ? t('camino.ajustes.unaNorma') : t('camino.ajustes.normasResumen', { n }),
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

// ---------- Mapa en rombo (SVG) ----------

interface OpcionesMapa {
  pos?: Pos | null;
  /** Casillas a las que se puede ir ahora (se resaltan con ← y →). */
  destinos?: Pos[];
  mini?: boolean;
  alt?: string;
}

/** Dibuja el rombo: Inicio abajo, FIN arriba, la casilla del equipo con el icono «Tú». */
export function mapaSvg(n: number, o: OpcionesMapa = {}): string {
  const DX = 62;
  const DY = 56;
  const R = 19;
  const PAD = 34;
  const filas = numFilas(n);
  const w = n * DX + PAD * 2;
  const h = (filas - 1) * DY + PAD * 2;
  const x = (f: number, c: number) => w / 2 + (c - (ancho(n, f) - 1) / 2) * DX;
  const y = (f: number) => h - PAD - f * DY;
  const es = (p: Pos | null | undefined, f: number, c: number) => !!p && p.f === f && p.c === c;

  let lineas = '';
  let nodos = '';
  for (let f = 0; f < filas; f++) {
    for (let c = 0; c < ancho(n, f); c++) {
      for (const s of salidas(n, { f, c })) {
        lineas += `<line x1="${x(f, c)}" y1="${y(f)}" x2="${x(s.f, s.c)}" y2="${y(s.f)}"/>`;
      }
    }
  }
  for (let f = 0; f < filas; f++) {
    for (let c = 0; c < ancho(n, f); c++) {
      const cx = x(f, c);
      const cy = y(f);
      const inicio = f === 0;
      const fin = f === filas - 1;
      const destino = o.destinos?.findIndex((d) => d.f === f && d.c === c) ?? -1;
      const clase = inicio ? 'cb-nodo cb-nodo--inicio' : fin ? 'cb-nodo cb-nodo--fin' : `cb-nodo${destino >= 0 ? ' cb-nodo--destino' : ''}`;
      const r = fin ? R + 5 : R;
      const texto = o.mini ? '' : inicio ? 'I' : fin ? 'FIN' : '?';
      nodos += `<g class="${clase}"><circle cx="${cx}" cy="${cy}" r="${r}"/>${
        texto ? `<text x="${cx}" y="${cy}" dy="0.35em">${texto}</text>` : ''
      }</g>`;
      if (destino >= 0 && !o.mini && o.destinos!.length > 1) {
        const flecha = destino === 0 ? '←' : '→';
        nodos += `<text class="cb-nodo__flecha" x="${cx + (destino === 0 ? -R - 12 : R + 12)}" y="${cy}" dy="0.35em">${flecha}</text>`;
      }
      if (es(o.pos, f, c)) {
        const s = o.mini ? R * 2.2 : R * 3.3;
        nodos += `<g class="cb-tu"><circle cx="${cx}" cy="${cy}" r="${s / 2}"/><image href="${tuUrl}" x="${cx - s / 2}" y="${cy - s / 2}" width="${s}" height="${s}"/></g>`;
      }
    }
  }
  return `<svg class="cb-mapa${o.mini ? ' cb-mapa--mini' : ''}" viewBox="0 0 ${w} ${h}" role="img" aria-label="${esc(o.alt ?? t('camino.ajustes.previa'))}">
    <g class="cb-lineas">${lineas}</g>${nodos}</svg>`;
}

// ---------- Controles del anfitrión (corona) ----------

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

// ---------- Lobby con equipos y ajustes ----------

function mountLobby(root: HTMLElement, ctx: PartidaCtx) {
  const { codigo, yo } = ctx;
  let pub: Publico | null = null;
  let cargado = false;
  let vista: 'lobby' | 'ajustes' | 'tragos' | 'normas' | 'controles' | 'ceder' = 'lobby';
  let cfg: ConfigCamino = normalizarConfig(CONFIG_POR_DEFECTO);
  let pidiendoEquipo = false;
  let meAsignaron = false;
  let arrastrando = false;
  let destruido = false;
  const p = pintor(root);
  root.classList.add('pp', 'cb');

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
        ${incompleto ? `<p class="pp-aviso pp-aviso--warn">${icons.users}<span>${t('camino.lobby.faltan')}</span></p>` : ''}
        ${host ? `<p class="pp-ayuda">${t('camino.lobby.arrastra')}</p>` : ''}
        ${tarjetaEquipo('naranja')}
        ${tarjetaEquipo('verde')}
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
        ${
          host
            ? `<button class="btn btn--ghost sala__ajustes" data-act="ajustes">${icons.gear}${t('camino.ajustes.titulo')}</button>
               <p class="sala__resumen">${resumenConfig(config)}</p>
               <button class="link-btn sala__close" data-act="close">${t('sala.cerrarSala')}</button>`
            : `<p class="imp-wait">${t('palabra.lobby.esperandoAnfitrion', { nombre: esc(anfitrion) })}</p>`
        }
        <p class="sala__alert" role="alert"></p>
        <div class="sala__actions imp-actions">
          ${
            host
              ? `<button class="btn" data-act="start" ${puede ? '' : 'disabled'}>${icons.send}${t('palabra.lobby.empezar')}</button>`
              : `<button class="btn btn--ghost" data-act="leave">${t('sala.salir')}</button>`
          }
        </div>
      </div>`;
  };

  const stepper = (clave: string, valor: number, min: number, max: number, etiqueta = '') => `
    <div class="stepper${etiqueta ? ' stepper--compacto' : ''}">
      <button type="button" class="stepper__btn" data-step="${clave}" data-d="-1" aria-label="${t('camino.ajustes.menos')} ${etiqueta}" ${valor <= min ? 'disabled' : ''}>${icons.minus}</button>
      <output class="stepper__value" aria-live="polite">${valor}</output>
      <button type="button" class="stepper__btn" data-step="${clave}" data-d="1" aria-label="${t('camino.ajustes.mas')} ${etiqueta}" ${valor >= max ? 'disabled' : ''}>${icons.plus}</button>
    </div>`;

  const cabeza = (titulo: string, volver: string) => `
    <div class="imp-head">
      <button class="icon-btn" data-act="${volver}" aria-label="${t('topbar.back')}">${icons.back}</button>
      <h1 class="imp-head__title">${titulo}</h1>
    </div>`;

  const htmlAjustes = () => {
    const n = cfg.niveles;
    return `
      <div class="imp-ajustes">
        ${cabeza(t('camino.ajustes.titulo'), 'volver')}
        <h2 class="ajustes__label">${t('camino.ajustes.niveles')}</h2>
        <div class="imp-card cb-niveles">
          ${stepper('niveles', n, MIN_NIVELES, MAX_NIVELES)}
          <div class="cb-previa">${mapaSvg(n, { mini: true })}</div>
          <div class="cb-cifras">
            <div><span>${t('camino.ajustes.filas')}</span><strong>${numFilas(n)}</strong></div>
            <div><span>${t('camino.ajustes.pasos')}</span><strong>${numPasos(n)}</strong></div>
            <div><span>${t('camino.ajustes.casillas')}</span><strong>${numCasillas(n)}</strong></div>
          </div>
          <p class="imp-card__help">${t('camino.ajustes.nivelesAyuda')}</p>
        </div>
        <div class="imp-card cb-fija">
          <span class="cb-fija__icono">${icons.clock}</span>
          <span><strong>${t('camino.ajustes.votacion')}</strong><small>${t('camino.ajustes.votacionAyuda')}</small></span>
        </div>
        <div class="cb-subajustes">
          <button class="btn btn--ghost" data-act="tragos">${icons.beer}${t('camino.ajustes.tragos')}</button>
          <button class="btn btn--ghost" data-act="normas">${icons.scroll}${t('camino.ajustes.normasN', { n: cfg.normas.length })}</button>
        </div>
        <p class="sala__alert" role="alert"></p>
        <div class="sala__actions imp-actions">
          <button class="btn" data-act="guardar">${t('camino.ajustes.guardar')}</button>
        </div>
      </div>`;
  };

  const htmlTragos = () => {
    const fila = (tipo: Tipo) => `
      <div class="list__row cb-trago">
        <span><strong>${t(`camino.tipo.${tipo}`)}</strong><small>${t(`camino.efecto.${tipo}`)}</small></span>
        ${stepper(`t:${tipo}`, cfg.tragos[tipo], 0, MAX_TRAGOS, t(`camino.tipo.${tipo}`))}
      </div>`;
    return `
      <div class="imp-ajustes">
        ${cabeza(t('camino.tragosAjuste.titulo'), 'aAjustes')}
        <p class="imp-subtitle">${t('camino.tragosAjuste.intro')}</p>
        <h2 class="ajustes__label cb-label--segura">${t('camino.tragosAjuste.seguras')}</h2>
        <div class="list">${SEGURAS.map(fila).join('')}</div>
        <h2 class="ajustes__label cb-label--mala">${t('camino.tragosAjuste.malas')}</h2>
        <div class="list">${MALAS.map(fila).join('')}</div>
        <p class="sala__alert" role="alert"></p>
        <div class="sala__actions imp-actions">
          <button class="btn" data-act="guardarSub">${t('camino.tragosAjuste.guardar')}</button>
          <button class="btn btn--ghost" data-act="tragosDefecto">${icons.refresh}${t('camino.tragosAjuste.restablecer')}</button>
        </div>
      </div>`;
  };

  const htmlNormas = () => `
    <div class="imp-ajustes">
      ${cabeza(t('camino.normasAjuste.titulo'), 'aAjustes')}
      <p class="imp-subtitle">${t('camino.normasAjuste.intro', { tragos: tragosTxt(cfg.tragos.norma) })}</p>
      ${
        cfg.normas.length
          ? `<ul class="list cb-normas-lista">${cfg.normas
              .map(
                (x, i) => `<li class="list__row"><span>${esc(x)}</span>
                <button type="button" class="icon-btn icon-btn--flat" data-borrar="${i}" aria-label="${t('camino.normasAjuste.borrar', { norma: esc(x) })}">${icons.trash}</button></li>`,
              )
              .join('')}</ul>`
          : `<p class="imp-note">${t('camino.normasAjuste.vacia')}</p>`
      }
      <form class="cb-nueva" data-form="norma">
        <input class="field__input" name="norma" maxlength="${MAX_LARGO_NORMA}" autocomplete="off" placeholder="${t('camino.normasAjuste.placeholder')}" aria-label="${t('camino.normasAjuste.placeholder')}" />
        <button type="submit" class="cb-nueva__btn" aria-label="${t('camino.normasAjuste.anadir')}">${icons.plus}</button>
      </form>
      <p class="sala__alert" role="alert"></p>
      <div class="sala__actions imp-actions">
        <button class="btn" data-act="guardarSub">${t('camino.normasAjuste.guardar')}</button>
        <button class="btn btn--ghost" data-act="normasDefecto">${icons.refresh}${t('camino.normasAjuste.restablecer')}</button>
      </div>
    </div>`;

  const pintar = () => {
    if (destruido || arrastrando || !ctx.sala()) return;
    const host = esAnfitrion();
    if (!host && vista !== 'lobby') vista = 'lobby';
    ctx.setHostButton(host && vista === 'lobby' ? () => ((vista = 'controles'), pintar()) : null);
    if (!cargado) return p.pintar(`<p class="sala__loading" role="status">${t('sala.cargando')}</p>`, 'carga');
    if (vista === 'ajustes') return p.pintar(htmlAjustes(), 'ajustes');
    if (vista === 'tragos') return p.pintar(htmlTragos(), 'tragos');
    if (vista === 'normas') return p.pintar(htmlNormas(), 'normas');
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

  const aviso = (txt: string) => {
    const a = root.querySelector<HTMLElement>('.sala__alert');
    if (a) a.textContent = txt;
  };

  /** Añade la norma escrita (Enter o botón +). */
  root.addEventListener('submit', (e) => {
    const form = (e.target as HTMLElement).closest<HTMLFormElement>('[data-form="norma"]');
    if (!form) return;
    e.preventDefault();
    const input = form.elements.namedItem('norma') as HTMLInputElement;
    const norma = limpiarNorma(input.value);
    if (!norma) return input.focus();
    if (cfg.normas.some((x) => x.toLowerCase() === norma.toLowerCase())) return aviso(t('camino.normasAjuste.repetida'));
    if (cfg.normas.length >= MAX_NORMAS) return aviso(t('camino.normasAjuste.llena', { n: MAX_NORMAS }));
    feedback();
    cfg = { ...cfg, normas: [...cfg.normas, norma] };
    pintar();
    root.querySelector<HTMLInputElement>('[data-form="norma"] input')?.focus();
  });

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
    const borrar = target.closest<HTMLButtonElement>('[data-borrar]');
    if (borrar) {
      feedback();
      cfg = { ...cfg, normas: cfg.normas.filter((_, i) => i !== Number(borrar.dataset.borrar)) };
      return pintar();
    }
    const step = target.closest<HTMLButtonElement>('[data-step]');
    if (step && !step.disabled) {
      feedback();
      const k = step.dataset.step!;
      const d = Number(step.dataset.d);
      if (k === 'niveles') cfg = normalizarConfig({ ...cfg, niveles: cfg.niveles + d });
      else if (k.startsWith('t:')) {
        const tipo = k.slice(2) as Tipo;
        cfg = normalizarConfig({ ...cfg, tragos: { ...cfg.tragos, [tipo]: cfg.tragos[tipo] + d } });
      }
      return pintar();
    }
    const btn = target.closest<HTMLButtonElement>('[data-act]');
    if (!btn || btn.disabled) return;
    const act = btn.dataset.act;
    const ir = (v: typeof vista) => {
      feedback();
      vista = v;
      pintar();
    };
    if (act === 'ajustes') {
      cfg = normalizarConfig(pub?.config);
      return ir('ajustes');
    }
    if (act === 'volver') return ir('lobby');
    if (act === 'aAjustes') return ir('ajustes');
    if (act === 'tragos') return ir('tragos');
    if (act === 'normas') return ir('normas');
    if (act === 'tragosDefecto') {
      cfg = { ...cfg, tragos: { ...TRAGOS_POR_DEFECTO } };
      return ir('tragos');
    }
    if (act === 'normasDefecto') {
      cfg = { ...cfg, normas: [...NORMAS_POR_DEFECTO] };
      return ir('normas');
    }
    if (act === 'guardar' || act === 'guardarSub') {
      const texto = btn.textContent;
      btn.textContent = t('camino.ajustes.guardando');
      if (await ejecutar(root, btn, 'configurar', { codigo, config: cfg })) {
        vista = act === 'guardar' ? 'lobby' : 'ajustes';
        pintar();
      } else if (!destruido) btn.textContent = texto;
      return;
    }
    if (act === 'start') {
      btn.textContent = t('sala.empezando');
      if (!(await ejecutar(root, btn, 'iniciar', { codigo }))) {
        p.olvidar();
        const alerta = root.querySelector('.sala__alert')?.textContent ?? '';
        pintar();
        aviso(alerta);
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
    root.classList.remove('pp', 'cb');
  };
}

// ---------- Partida ----------

function mountPartida(root: HTMLElement, ctx: PartidaCtx) {
  const { codigo, yo } = ctx;
  let pub: Publico | null = null;
  let priv: Privado | null = null;
  let vista: 'juego' | 'mapa' | 'pasar' | 'controles' | 'ceder' = 'juego';
  let miVoto: Lado | null = null;
  let ultimoTick = 0;
  let destruido = false;
  /** Cuándo se vio revelarse cada carta: el giro solo se pinta durante el primer segundo. */
  const giradas = new Map<string, number>();
  /** Normas recibidas que ya se han cerrado con «Entendido». */
  const entendidas = new Set<string>();
  const p = pintor(root);
  root.classList.add('pp', 'cb');

  const sala = () => ctx.sala();
  const esAnfitrion = () => sala().anfitrion === yo;
  const nombre = (uid: string | null | undefined) =>
    uid ? (pub?.nombres?.[uid] ?? sala().jugadores[uid]?.nombre ?? '') : '';
  const enSala = (uid: string) => Boolean(sala().jugadores[uid]);
  const miEquipo = () => pub?.equipos?.[yo];
  const participa = () => Boolean(pub?.nombres?.[yo] && miEquipo());
  const miembros = (e: Equipo) =>
    Object.keys(pub?.equipos ?? {})
      .filter((u) => pub!.equipos![u] === e && enSala(u) && pub!.nombres?.[u])
      .sort(orden(sala()));
  const n = () => pub!.config.niveles;
  const clave = () => `${pub!.partida}-${pub!.jugada}`;
  const nombreAnfitrion = () => esc(nombre(sala().anfitrion));

  const alerta = `<p class="sala__alert" role="alert"></p>`;
  const chipPaso = () => (priv?.pos ? `<span class="chip">${t('camino.paso', { p: priv.pos.f, n: numPasos(n()) })}</span>` : '');

  // ----- Cartas boca abajo -----

  const reverso = (lado: Lado | 'auto', votos: number | null, marcada: boolean, interactiva: boolean) => {
    const etiqueta =
      lado === 'auto'
        ? `<span>${icons.arrowRight}${t('camino.votacion.auto')}</span>`
        : `<span>${lado === 'izq' ? icons.arrowLeft : ''}${t(`camino.votacion.${lado}`)}${lado === 'der' ? icons.arrowRight : ''}</span>`;
    const pie = `<span class="cb-reverso__pie">${etiqueta}${
      votos === null ? '' : `<small>${votos === 1 ? t('camino.votacion.unVoto') : t('camino.votacion.votos', { n: votos })}</small>`
    }</span>`;
    const dorso = `<span class="cb-reverso__dorso" aria-hidden="true"><span>?</span></span>`;
    const aria = lado === 'auto' ? t('camino.votacion.auto') : t('camino.votacion.cartaOculta', { lado: t(`camino.votacion.${lado}`) });
    return interactiva
      ? `<button type="button" class="cb-reverso" role="radio" aria-checked="${marcada}" data-lado="${lado}" aria-label="${aria}">${dorso}${pie}</button>`
      : `<div class="cb-reverso${marcada ? ' cb-reverso--marcada' : ''}" aria-label="${aria}">${dorso}${pie}</div>`;
  };

  const temporizador = (desde: number, hasta: number, etiqueta: string) => `
    <div class="cb-tiempo">
      <span class="pp-reloj">${icons.clock}<span data-reloj="${hasta}"></span></span>
      <span class="cb-tiempo__etq">${etiqueta}</span>
    </div>
    <div class="imp-progress pp-barra" aria-hidden="true"><span data-barra="${desde},${hasta}"></span></div>`;

  // ----- Pantallas -----

  const htmlEspectador = () => `
    <div class="imp-center"><div class="imp-card imp-card--hero">
      <span class="imp-icon">${icons.eye}</span>
      <h1 class="imp-hero__title">${t('camino.espera.titulo')}</h1>
      <p class="imp-hero__text">${t('camino.espera.texto')}</p>
    </div></div>`;

  const htmlNormas = () => {
    const mio = miEquipo()!;
    const mias = pub!.normas?.[mio] ?? [];
    const suyas = pub!.normas?.[rival(mio)] ?? [];
    const dobles = Object.keys(pub!.dobles ?? {}).filter((u) => pub!.nombres?.[u]);
    const listaNormas = (xs: string[]) =>
      `<ul class="list cb-activas">${xs.map((x) => `<li class="list__row">${icons.scroll}<span>${esc(x)}</span></li>`).join('')}</ul>`;
    return `
      ${mias.length ? `<h2 class="ajustes__label">${t('camino.mapa.vuestras', { n: mias.length })}</h2>${listaNormas(mias)}` : ''}
      ${suyas.length ? `<h2 class="ajustes__label">${t('camino.mapa.vigilais', { equipo: nombreEquipo(rival(mio)) })}</h2>${listaNormas(suyas)}` : ''}
      ${
        dobles.length
          ? `<h2 class="ajustes__label">${t('camino.mapa.dobles')}</h2>
             <ul class="players cb-dobles">${dobles
               .map((u) => `<li class="player">${avatar(u, nombre(u))}<span class="player__name">${esc(nombre(u))}</span>${chipEquipo(pub!.equipos![u])}<span class="cb-x2">×2</span></li>`)
               .join('')}</ul>`
          : ''
      }`;
  };

  const htmlMapa = (trasNorma = false) => {
    const mio = miEquipo()!;
    const turnoMio = pub!.fase === 'votacion' && pub!.turno === mio;
    const destinos = turnoMio && priv?.pos ? salidas(n(), priv.pos) : [];
    const estado = pub!.turno === mio ? t('camino.tuTurno') : t('camino.turnoDe', { equipo: nombreEquipo(pub!.turno!) });
    return `
      <div class="imp-ronda">${chipEquipo(mio)}${chipPaso()}<span class="chip">${estado}</span></div>
      <h1 class="imp-title">${t('camino.mapa.titulo')}</h1>
      <div class="imp-card cb-mapa-card">${mapaSvg(n(), {
        pos: priv?.pos,
        destinos,
        alt: t('camino.mapa.alt', { p: priv?.pos.f ?? 0, n: numPasos(n()) }),
      })}</div>
      <p class="imp-note">${t('camino.mapa.ayuda')}</p>
      ${pub!.turno !== mio && pub!.fase === 'votacion' ? `<p class="imp-note">${t('camino.mapa.esperaRival', { equipo: nombreEquipo(pub!.turno!) })}</p>` : ''}
      ${htmlNormas()}
      ${
        trasNorma
          ? esAnfitrion()
            ? `<div class="sala__actions imp-actions"><button class="btn" data-act="seguir">${t('camino.revelada.seguir')}${icons.arrowRight}</button></div>`
            : `<p class="imp-wait">${t('camino.revelada.sigueEspera', { equipo: nombreEquipo(pub!.turno!) })}</p>`
          : `<div class="sala__actions imp-actions">
              <button class="btn" data-act="juego">${pub!.fase === 'votacion' ? `${icons.eye}${t('camino.mapa.verCartas')}` : t('palabra.controles.volver')}</button>
            </div>`
      }`;
  };

  const htmlVotacion = () => {
    const v = pub!.votacion!;
    const equipo = pub!.turno!;
    const mio = miEquipo()!;
    const juego = mio === equipo;
    const votos = pub!.votos ?? {};
    const cuenta = (l: Lado) => Object.values(votos).filter((x) => x === l).length;
    const yaVote = votos[yo];
    const marcado = yaVote ?? miVoto;
    const cabecera = `<div class="imp-ronda">${chipEquipo(equipo)}${juego ? chipPaso() : `<span class="chip">${t('camino.turnoDe', { equipo: nombreEquipo(equipo) })}</span>`}</div>`;
    const verMapa = `<button class="btn btn--ghost cb-btn-mapa" data-act="mapa">${icons.map}${t('camino.votacion.verMapa')}</button>`;

    if (v.unico) {
      return `
        ${cabecera}
        <h1 class="imp-title">${t('camino.votacion.auto')}</h1>
        ${temporizador(v.inicio, v.limite, t('camino.votacion.seRevela'))}
        <div class="cb-cartas cb-cartas--una">${reverso('auto', null, true, false)}</div>
        <p class="imp-note">${t('camino.votacion.autoTexto')}</p>
        <div class="sala__actions imp-actions">${verMapa}</div>`;
    }

    if (!juego) {
      return `
        ${cabecera}
        <h1 class="imp-title">${t('camino.votacion.rivalTitulo', { equipo: nombreEquipo(equipo) })}</h1>
        <p class="imp-subtitle">${t('camino.votacion.rivalTexto')}</p>
        ${temporizador(v.inicio, v.limite, t('camino.votacion.etiqueta'))}
        <div class="cb-cartas">${reverso('izq', cuenta('izq'), false, false)}${reverso('der', cuenta('der'), false, false)}</div>
        <div class="sala__actions imp-actions">${verMapa}</div>`;
    }

    return `
      ${cabecera}
      <h1 class="imp-title">${t('camino.votacion.titulo')}</h1>
      ${temporizador(v.inicio, v.limite, t('camino.votacion.etiqueta'))}
      <div class="cb-cartas" role="radiogroup" aria-label="${t('camino.votacion.titulo')}">
        ${reverso('izq', cuenta('izq'), marcado === 'izq', !yaVote)}${reverso('der', cuenta('der'), marcado === 'der', !yaVote)}
      </div>
      <p class="imp-note">${t('camino.votacion.nota')}</p>
      ${alerta}
      <div class="sala__actions imp-actions">
        <button class="btn" data-act="votar" ${!yaVote && miVoto ? '' : 'disabled'}>${
          yaVote ? `${icons.check}${t('camino.votacion.enviado')}` : miVoto ? t('camino.votacion.enviar') : t('camino.votacion.elige')
        }</button>
        ${verMapa}
      </div>`;
  };

  /** Quién bebe y cuánto (con los que beben doble por el Trago del jefe). */
  const htmlTragos = (r: Revelada) => {
    const tr = tragosDe(r.tipo, pub!.config);
    const dobles = (e: Equipo, cant: number) =>
      miembros(e)
        .filter((u) => pub!.dobles?.[u] && !(r.tipo === 'jefe' && r.jefe?.elegido === u))
        .map((u) => `<p class="cb-doble">${t('camino.revelada.doble', { nombre: esc(nombre(u)), tragos: tragosTxt(cant * 2) })}</p>`)
        .join('');
    const circulo = (cant: number, texto: string) => `
      <div class="cb-bebe">
        <div class="cb-bebe__num"><strong>${cant}</strong><span>${cant === 1 ? t('camino.trago') : t('camino.tragosUnidad')}</span></div>
        <p class="cb-bebe__txt">${texto}</p>
      </div>`;
    if (tr.propio && tr.rival) {
      return `${circulo(tr.propio, t('camino.revelada.bebenAmbos'))}${dobles(r.equipo, tr.propio)}${dobles(rival(r.equipo), tr.rival)}`;
    }
    if (tr.rival) return `${circulo(tr.rival, t('camino.revelada.bebe', { equipo: nombreEquipo(rival(r.equipo)) }))}${dobles(rival(r.equipo), tr.rival)}`;
    if (tr.propio) return `${circulo(tr.propio, t('camino.revelada.bebe', { equipo: nombreEquipo(r.equipo) }))}${dobles(r.equipo, tr.propio)}`;
    return '';
  };

  const htmlJefe = (r: Revelada) => {
    const j = r.jefe;
    const cant = tragosTxt(pub!.config.tragos.jefe);
    if (!j) return '';
    if (j.elegido) {
      return `
        <div class="cb-jefe-ok">${avatar(j.elegido, nombre(j.elegido), 'avatar--lg')}
          <p class="cb-bebe__txt">${t('camino.jefe.elegido', { nombre: esc(nombre(j.elegido)), tragos: cant })}</p>
          ${j.azar ? `<p class="imp-note">${t('camino.jefe.azar')}</p>` : ''}
        </div>`;
    }
    if (j.azar) return `<p class="imp-note">${t('camino.jefe.nadie')}</p>`;
    const eligo = miEquipo() === rival(r.equipo);
    if (!eligo) {
      return `
        ${temporizador(j.limite - T_JEFE * 1000, j.limite, t('camino.tipo.jefe'))}
        <p class="imp-wait">${t('camino.jefe.eligiendo', { equipo: nombreEquipo(rival(r.equipo)) })}</p>`;
    }
    return `
      <h2 class="ajustes__label">${t('camino.jefe.elegir')}</h2>
      <p class="imp-subtitle">${t('camino.jefe.elegirTexto', { equipo: nombreEquipo(r.equipo), tragos: cant })}</p>
      ${temporizador(j.limite - T_JEFE * 1000, j.limite, t('camino.tipo.jefe'))}
      <div class="imp-votos">${miembros(r.equipo)
        .map(
          (u) => `<button type="button" class="imp-opcion" data-jefe="${u}">${avatar(u, nombre(u))}<span class="player__name">${esc(nombre(u))}</span>
            ${pub!.dobles?.[u] ? '<span class="cb-x2">×2</span>' : ''}</button>`,
        )
        .join('')}</div>
      ${alerta}`;
  };

  const htmlRevelada = () => {
    const r = pub!.revelada!;
    const mio = miEquipo()!;
    const propio = mio === r.equipo;
    const segura = esSegura(r.tipo);
    const k = clave();
    if (!giradas.has(k)) giradas.set(k, Date.now());
    const girar = Date.now() - giradas.get(k)! < 1200;

    // Norma recibida: tras «Entendido», el mapa (y el anfitrión puede seguir desde ahí)
    if (r.tipo === 'norma' && !propio && entendidas.has(k)) return htmlMapa(true);

    const descripcion = propio
      ? t(`camino.propio.${r.tipo}`, { rival: nombreEquipo(rival(r.equipo)) })
      : t(`camino.ajeno.${r.tipo}`, { equipo: nombreEquipo(r.equipo), tragos: tragosTxt(pub!.config.tragos.norma) });
    const nota = r.lado === 'auto' ? t('camino.revelada.automatico') : r.azar ? t('camino.revelada.azar') : '';

    const carta = `
      <article class="cb-carta cb-carta--${segura ? 'segura' : 'mala'} cb-carta--${r.tipo}${girar ? ' cb-carta--gira' : ''}">
        <div class="cb-carta__img"><img src="${imagenTipo(r.tipo)}" alt="" decoding="async" /></div>
        <div class="cb-carta__texto">
          <p class="cb-carta__cabeza">${propio ? t('camino.revelada.hasPisado') : t('camino.revelada.hanPisado', { equipo: nombreEquipo(r.equipo) })}</p>
          <h1 class="cb-carta__titulo">${t(`camino.tipo.${r.tipo}`)}</h1>
          <p class="cb-carta__desc">${descripcion}</p>
        </div>
      </article>`;

    let extra = '';
    if (r.tipo === 'norma' && r.norma) {
      const lista = pub!.normas?.[rival(r.equipo)] ?? [];
      extra = propio
        ? `<div class="cb-norma"><span>${t('camino.norma.puesta', { equipo: nombreEquipo(rival(r.equipo)) })}</span>
             <strong>${esc(r.norma)}</strong><small>${t('camino.norma.vigilad', { tragos: tragosTxt(pub!.config.tragos.norma) })}</small></div>`
        : `<div class="cb-norma"><span>${t('camino.norma.nueva')}</span>
             <strong>${esc(r.norma)}</strong><small>${t('camino.norma.cuesta', { tragos: tragosTxt(pub!.config.tragos.norma) })}</small></div>
           <h2 class="ajustes__label">${t('camino.norma.activas', { n: lista.length })}</h2>
           <ul class="list cb-activas">${lista.map((x) => `<li class="list__row">${icons.scroll}<span>${esc(x)}</span></li>`).join('')}</ul>`;
    } else if (r.tipo === 'jefe') {
      extra = htmlJefe(r);
    } else {
      extra = htmlTragos(r);
    }

    const jefePendiente = r.tipo === 'jefe' && r.jefe && !r.jefe.elegido;
    const chips = `<div class="pp-chips cb-chips">
        <span class="chip">${segura ? (propio ? t('camino.revelada.sigues') : t('camino.revelada.sigue')) : t('camino.revelada.pasaTurno')}</span>
      </div>`;

    let acciones = '';
    if (r.tipo === 'norma' && !propio) {
      acciones = `<div class="sala__actions imp-actions"><button class="btn" data-act="entendido">${t('camino.norma.entendido')}</button></div>`;
    } else if (segura) {
      acciones =
        propio || esAnfitrion()
          ? `<div class="sala__actions imp-actions"><button class="btn" data-act="seguir">${t('camino.revelada.seguir')}${icons.arrowRight}</button></div>`
          : `<p class="imp-wait">${t('camino.revelada.sigueEspera', { equipo: nombreEquipo(r.equipo) })}</p>`;
    } else if (!jefePendiente) {
      acciones = esAnfitrion()
        ? `<div class="sala__actions imp-actions"><button class="btn" data-act="aPasar">${icons.crown}${t('camino.revelada.pasarBoton')}</button></div>`
        : `<p class="imp-wait">${t('camino.revelada.esperaPasar', { nombre: nombreAnfitrion(), equipo: nombreEquipo(rival(r.equipo)) })}</p>`;
    }
    return `
      <div class="pp-chips cb-chips">${chipEquipo(r.equipo)}<span class="chip">${propio ? t('camino.revelada.chipRevelada') : t('camino.revelada.chipHanPisado')}</span></div>
      ${carta}
      ${nota ? `<p class="imp-note cb-centro">${nota}</p>` : ''}
      ${chips}
      ${extra}
      ${alerta}
      ${acciones}`;
  };

  const htmlPasar = () => {
    const actual = pub!.turno!;
    const sig = rival(actual);
    const siesta = pub!.fase === 'siesta';
    return `
      <div class="imp-status">
        <span class="imp-icon">${icons.crown}</span>
        <h1 class="imp-hero__title">${t('camino.pasar.titulo')}</h1>
        <p class="imp-hero__text">${
          siesta
            ? t('camino.pasar.textoSiesta', { equipo: nombreEquipo(actual), siguiente: nombreEquipo(sig) })
            : t('camino.pasar.texto', { equipo: nombreEquipo(actual), siguiente: nombreEquipo(sig) })
        }</p>
      </div>
      <div class="list cb-tabla">
        <div class="list__row"><span>${t('camino.pasar.actual')}</span>${chipEquipo(actual)}</div>
        <div class="list__row"><span>${t('camino.pasar.siguiente')}</span>${chipEquipo(sig)}</div>
      </div>
      <p class="pp-aviso pp-aviso--warn">${icons.clock}<span>${t('camino.pasar.aviso')}</span></p>
      ${alerta}
      <div class="sala__actions imp-actions">
        <button class="btn" data-act="pasar">${icons.arrowRight}${t('camino.pasar.boton', { equipo: nombreEquipo(sig) })}</button>
        ${siesta ? '' : `<button class="btn btn--ghost" data-act="juego">${t('camino.pasar.volver')}</button>`}
      </div>`;
  };

  const htmlSiesta = () => {
    const dormido = pub!.turno!;
    const vuelve = rival(dormido);
    if (esAnfitrion()) return htmlPasar();
    return `
      <div class="imp-ronda">${chipEquipo(dormido)}</div>
      <article class="cb-carta cb-carta--mala cb-carta--siesta">
        <div class="cb-carta__img"><img src="${imagenTipo('siesta')}" alt="" decoding="async" /></div>
        <div class="cb-carta__texto">
          <h1 class="cb-carta__titulo">${t('camino.siesta.titulo')}</h1>
          <p class="cb-carta__desc">${t('camino.siesta.texto', { equipo: nombreEquipo(dormido) })}</p>
        </div>
      </article>
      <p class="imp-wait">${t('camino.siesta.espera', { nombre: nombreAnfitrion(), equipo: nombreEquipo(vuelve) })}</p>`;
  };

  const htmlFin = () => {
    const g = pub!.ganador ?? 'naranja';
    const perdedor = rival(g);
    const totalNormas = EQUIPOS.reduce((s, e) => s + (pub!.normas?.[e]?.length ?? 0), 0);
    return `
      <div class="imp-status cb-fin">
        <img class="cb-victoria" src="${victoriaUrl}" alt="${t('camino.fin.victoria')}" decoding="async" />
        ${chipEquipo(g)}
        <h1 class="imp-hero__title imp-hero__title--big">${t('camino.fin.titulo')}</h1>
        <p class="imp-hero__text">${t('camino.fin.texto', {
          ganador: nombreEquipo(g),
          perdedor: nombreEquipo(perdedor),
          p: pub!.pasos?.[perdedor] ?? 0,
          n: numPasos(n()),
        })}</p>
      </div>
      <div class="list cb-tabla">
        <div class="list__row"><span>${t('camino.fin.ganador')}</span>${chipEquipo(g)}</div>
        <div class="list__row"><span>${t('camino.fin.normas')}</span><strong>${totalNormas}</strong></div>
      </div>
      ${alerta}
      <div class="sala__actions imp-actions">
        ${
          esAnfitrion()
            ? `<button class="btn" data-act="otra">${icons.refresh}${t('camino.fin.otra')}</button>`
            : `<p class="imp-count">${t('camino.fin.esperando', { nombre: nombreAnfitrion() })}</p>`
        }
        <button class="btn btn--ghost" data-act="salir">${t('camino.fin.salir')}</button>
      </div>`;
  };

  // ----- Pintado -----

  const pintar = () => {
    if (destruido || !ctx.sala()) return;
    const host = esAnfitrion();
    if (!host && (vista === 'controles' || vista === 'ceder' || vista === 'pasar')) vista = 'juego';
    ctx.setHostButton(host && vista !== 'controles' && vista !== 'ceder' ? () => ((vista = 'controles'), pintar()) : null);
    let html: string;
    let k: string;
    if (vista === 'controles' || vista === 'ceder') {
      html = controlesHtml(ctx, pub, vista === 'ceder' ? 'ceder' : 'menu');
      k = vista;
    } else if (!pub) {
      html = `<p class="sala__loading" role="status">${t('sala.cargando')}</p>`;
      k = 'carga';
    } else if (pub.fase === 'fin') {
      html = htmlFin();
      k = `fin-${pub.partida}`;
    } else if (!participa()) {
      html = htmlEspectador();
      k = 'espera';
    } else {
      // «pasar» solo tiene sentido tras una casilla mala ya resuelta
      const r = pub.revelada;
      if (vista === 'pasar' && !(pub.fase === 'revelada' && r && !esSegura(r.tipo) && !(r.tipo === 'jefe' && !r.jefe?.elegido))) vista = 'juego';
      if (vista === 'mapa') html = htmlMapa();
      else if (vista === 'pasar') html = htmlPasar();
      else if (pub.fase === 'votacion' && pub.votacion) html = htmlVotacion();
      else if (pub.fase === 'revelada' && r) html = htmlRevelada();
      else if (pub.fase === 'siesta') html = htmlSiesta();
      else html = `<p class="sala__loading" role="status">${t('sala.cargando')}</p>`;
      k = `${vista}-${clave()}-${pub.fase}`;
    }
    if (p.pintar(html, k)) relojes();
  };

  // ----- Relojes y plazos -----

  const relojes = () => {
    const ahora = ahoraServidor();
    root.querySelectorAll<HTMLElement>('[data-reloj]').forEach((el) => {
      el.textContent = reloj(Number(el.dataset.reloj) - ahora);
    });
    root.querySelectorAll<HTMLElement>('[data-barra]').forEach((el) => {
      const [desde, hasta] = el.dataset.barra!.split(',').map(Number);
      const f = Math.min(1, Math.max(0, (hasta - ahora) / (hasta - desde)));
      el.style.width = `${f * 100}%`;
      el.classList.toggle('pp-barra--poco', hasta - ahora < 5_000);
    });
  };

  const necesitaTick = () => {
    if (!pub) return false;
    const ahora = ahoraServidor();
    if (pub.fase === 'votacion' && pub.votacion && ahora > pub.votacion.limite + 300) return true;
    const j = pub.revelada?.jefe;
    if (pub.fase === 'revelada' && pub.revelada?.tipo === 'jefe' && j && !j.elegido && ahora > j.limite + 300) return true;
    return false;
  };

  const intervalo = window.setInterval(() => {
    if (destruido || !ctx.sala()) return;
    relojes();
    if (necesitaTick() && Date.now() - ultimoTick > 1500) {
      ultimoTick = Date.now();
      accion('tick', { codigo }).catch(() => {});
    }
  }, 250);

  // ----- Datos -----

  const offPub = escuchar<Publico>(`${codigo}/publico`, (v) => {
    const antes = pub;
    pub = v;
    if (!antes || antes.jugada !== v?.jugada || antes.fase !== v?.fase) {
      miVoto = null;
      // Al revelarse la carta o cambiar de turno, se vuelve a la partida (salvo en los controles)
      if (vista === 'mapa' && v?.fase !== 'votacion') vista = 'juego';
      if (vista === 'pasar' && v?.fase !== 'revelada') vista = 'juego';
    }
    pintar();
  });
  const offPriv = escuchar<Privado>(`${codigo}/privado/${yo}`, (v) => {
    priv = v;
    pintar();
  });
  const offSala = ctx.onSala(() => pintar());

  root.addEventListener('click', async (e) => {
    const target = e.target as HTMLElement;
    if (vista === 'controles' || vista === 'ceder') {
      const r = await manejarControl(root, ctx, target);
      if (r !== undefined) {
        vista = r === null ? 'juego' : r === 'menu' ? 'controles' : 'ceder';
        p.olvidar();
        pintar();
      }
      return;
    }
    const lado = target.closest<HTMLButtonElement>('[data-lado]');
    if (lado && !lado.disabled && pub?.fase === 'votacion' && !pub.votos?.[yo]) {
      feedback();
      miVoto = lado.dataset.lado as Lado;
      root.querySelectorAll<HTMLElement>('[data-lado]').forEach((b) => b.setAttribute('aria-checked', String(b === lado)));
      const btn = root.querySelector<HTMLButtonElement>('[data-act="votar"]');
      if (btn) {
        btn.disabled = false;
        btn.textContent = t('camino.votacion.enviar');
      }
      p.olvidar();
      return;
    }
    const jefe = target.closest<HTMLButtonElement>('[data-jefe]');
    if (jefe && !jefe.disabled) {
      await ejecutar(root, jefe, 'jefe', { codigo, jugador: jefe.dataset.jefe });
      return;
    }
    const btn = target.closest<HTMLButtonElement>('[data-act]');
    if (!btn || btn.disabled) return;
    const act = btn.dataset.act;
    const ir = (v: typeof vista) => {
      feedback();
      vista = v;
      pintar();
    };
    const simple = async (nombreAccion: string, datos: Record<string, unknown> = {}) => {
      if (await ejecutar(root, btn, nombreAccion, { codigo, ...datos })) {
        p.olvidar();
        pintar();
      }
    };
    if (act === 'mapa') return ir('mapa');
    if (act === 'juego') return ir('juego');
    if (act === 'aPasar') return ir('pasar');
    if (act === 'entendido') {
      entendidas.add(clave());
      return ir('juego');
    }
    if (act === 'votar' && miVoto) await simple('votar', { lado: miVoto });
    if (act === 'seguir') await simple('seguir');
    if (act === 'pasar') {
      if (await ejecutar(root, btn, 'pasar', { codigo })) {
        vista = 'juego';
        p.olvidar();
        pintar();
      }
    }
    if (act === 'otra') await simple('reiniciar');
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
    root.classList.remove('pp', 'cb');
  };
}

const camino: GameModule = {
  mountLobby,
  mountPartida,
  resumenAjustes: async () => '',
};
export default camino;

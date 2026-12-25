// Pantallas de El Impostor (docs/juego-impostor.md). El móvil solo pinta lo que dice el servidor
// y le envía acciones: roles, votos y recuentos se deciden en /api/accion.
import '../partida.css';
import { t } from '../../i18n';
import { esc } from '../../components/escape';
import { icons } from '../../components/icons';
import { avatar } from '../../components/avatar';
import { feedback } from '../../state/feedback';
import { accion } from '../../realtime/api';
import { escuchar, leer } from '../../realtime/juego';
import type { GameModule, PartidaCtx } from '../types';
import {
  CONFIG_POR_DEFECTO,
  MIN_JUGADORES,
  maxImpostores,
  normalizarConfig,
  type ConfigImpostor,
  type Ganador,
  type Rol,
} from './logica';

// ---------- Datos que publica el servidor (api/_lib/impostor.ts) ----------

type Fase = 'lobby' | 'roles' | 'ronda' | 'resultado' | 'intento' | 'fin' | 'revelado';
type Marcas = Record<string, true>;

interface Resultado {
  eliminado: string;
  nombre: string;
  eraImpostor: boolean;
  empate: boolean;
  ultimoIntento: boolean;
  quedan: number;
  intento?: 'acertado' | 'fallado';
}

interface Intento {
  uid: string;
  nombre: string;
  siFalla: Ganador | null;
}

interface Final {
  ganador?: Ganador | null;
  motivo: 'votacion' | 'revelado' | 'abandono' | 'intento';
  palabra: string;
  pista: string;
  roles: Record<string, Rol>;
  pendienteIntento?: string | null;
}

interface Publico {
  config: ConfigImpostor;
  partida: number;
  fase: Fase;
  ronda: number;
  nombres?: Record<string, string>;
  participantes?: Marcas;
  vivos?: Marcas;
  vistos?: Marcas;
  votaron?: Marcas;
  empieza?: string | null;
  resultado?: Resultado | null;
  intento?: Intento | null;
  final?: Final | null;
}

interface Privado {
  rol: Rol;
  palabra?: string;
  pista?: string;
  companeros?: Record<string, string>;
}

// ---------- Utilidades ----------

const claves = (m?: Marcas | null) => Object.keys(m ?? {});

function mensajeError(err: unknown): string {
  const code = err instanceof Error ? err.message : '';
  const clave = `sala.error.${code}`;
  const txt = t(clave);
  return txt === clave ? t('sala.error.otro') : txt;
}

/** Ejecuta una acción con el botón bloqueado y muestra el error en la alerta de la pantalla. */
async function ejecutar(root: HTMLElement, btn: HTMLButtonElement | null, nombre: string, datos: Record<string, unknown>) {
  const alerta = root.querySelector<HTMLElement>('.sala__alert');
  if (alerta) alerta.textContent = '';
  if (btn) btn.disabled = true;
  feedback();
  try {
    await accion(nombre, datos);
    return true;
  } catch (err) {
    if (alerta) alerta.textContent = mensajeError(err);
    if (btn?.isConnected) btn.disabled = false;
    return false;
  }
}

const resumenPista = (c: ConfigImpostor) => t(c.pista ? 'impostor.ajustes.conPista' : 'impostor.ajustes.sinPista');

function resumenConfig(c: ConfigImpostor): string {
  const imp =
    c.modoImpostores === 'aleatorio'
      ? t('impostor.ajustes.impostoresAleatorio')
      : t(c.numImpostores === 1 ? 'impostor.ajustes.unImpostor' : 'impostor.ajustes.impostoresFijo', {
          n: c.numImpostores,
        });
  return `${resumenPista(c)} · ${imp}`;
}

// ---------- Ajustes de la partida (lobby, solo anfitrión) ----------

function mountAjustes(root: HTMLElement, ctx: PartidaCtx, onDone: () => void) {
  let config: ConfigImpostor = { ...CONFIG_POR_DEFECTO };
  let destruido = false;
  const jugadores = () => Math.max(MIN_JUGADORES, Object.keys(ctx.sala().jugadores).length);

  const pintar = () => {
    const n = Object.keys(ctx.sala().jugadores).length;
    const max = maxImpostores(jugadores());
    config.numImpostores = Math.min(config.numImpostores, max);
    const seg = (clave: string, valor: boolean, a: string, b: string) => `
      <div class="segmented" role="radiogroup">
        <button type="button" role="radio" aria-checked="${valor}" data-set="${clave}" data-val="1">${a}</button>
        <button type="button" role="radio" aria-checked="${!valor}" data-set="${clave}" data-val="0">${b}</button>
      </div>`;
    const fijo = config.modoImpostores === 'fijo';
    root.innerHTML = `
      <div class="imp-ajustes">
        <div class="imp-head">
          <button class="icon-btn" data-act="cerrar" aria-label="${t('topbar.back')}">${icons.back}</button>
          <h1 class="imp-head__title">${t('impostor.ajustes.titulo')}</h1>
        </div>
        <h2 class="ajustes__label">${t('impostor.ajustes.pista')}</h2>
        <div class="imp-card">
          ${seg('pista', config.pista, t('impostor.ajustes.conPista'), t('impostor.ajustes.sinPista'))}
          <p class="imp-card__help">${t(config.pista ? 'impostor.ajustes.pistaAyudaCon' : 'impostor.ajustes.pistaAyudaSin')}</p>
        </div>
        <h2 class="ajustes__label">${t('impostor.ajustes.numero')}</h2>
        <div class="imp-card">
          ${seg('fijo', fijo, t('impostor.ajustes.fijo'), t('impostor.ajustes.aleatorio'))}
          ${
            fijo
              ? `<div class="stepper">
                  <button type="button" class="stepper__btn" data-act="menos" aria-label="${t('impostor.ajustes.menos')}"
                    ${config.numImpostores <= 1 ? 'disabled' : ''}>${icons.minus}</button>
                  <output class="stepper__value" aria-live="polite">${config.numImpostores}</output>
                  <button type="button" class="stepper__btn" data-act="mas" aria-label="${t('impostor.ajustes.mas')}"
                    ${config.numImpostores >= max ? 'disabled' : ''}>${icons.plus}</button>
                </div>`
              : ''
          }
          <p class="imp-card__help">${t(fijo ? 'impostor.ajustes.maximo' : 'impostor.ajustes.aleatorioAyuda', {
            max,
            n: Math.max(n, MIN_JUGADORES),
          })}</p>
        </div>
        <div class="list imp-toggles">
          <div class="list__row imp-toggle">
            <span><span id="l-conocen" class="imp-toggle__title">${t('impostor.ajustes.seConocen')}</span>
              <span class="imp-toggle__help">${t('impostor.ajustes.seConocenAyuda')}</span></span>
            <button type="button" class="switch" role="switch" aria-checked="${config.seConocen}" data-set="seConocen" aria-labelledby="l-conocen"></button>
          </div>
          <div class="list__row imp-toggle">
            <span><span id="l-ultimo" class="imp-toggle__title">${t('impostor.ajustes.ultimo')}</span>
              <span class="imp-toggle__help">${t('impostor.ajustes.ultimoAyuda')}</span></span>
            <button type="button" class="switch" role="switch" aria-checked="${config.ultimoIntento}" data-set="ultimoIntento" aria-labelledby="l-ultimo"></button>
          </div>
        </div>
        <p class="sala__alert" role="alert"></p>
        <div class="sala__actions imp-actions">
          <button class="btn" data-act="guardar">${t('impostor.ajustes.guardar')}</button>
        </div>
      </div>`;
  };

  root.addEventListener('click', async (e) => {
    const el = (e.target as HTMLElement).closest<HTMLButtonElement>('[data-act],[data-set]');
    if (!el || el.disabled) return;
    const set = el.dataset.set;
    if (set) {
      feedback();
      if (set === 'pista') config.pista = el.dataset.val === '1';
      if (set === 'fijo') config.modoImpostores = el.dataset.val === '1' ? 'fijo' : 'aleatorio';
      if (set === 'seConocen') config.seConocen = !config.seConocen;
      if (set === 'ultimoIntento') config.ultimoIntento = !config.ultimoIntento;
      return pintar();
    }
    const act = el.dataset.act;
    if (act === 'menos' || act === 'mas') {
      feedback();
      config.numImpostores += act === 'mas' ? 1 : -1;
      return pintar();
    }
    if (act === 'cerrar') {
      feedback();
      return onDone();
    }
    if (act === 'guardar') {
      el.textContent = t('impostor.ajustes.guardando');
      const ok = await ejecutar(root, el, 'configurar', { codigo: ctx.codigo, config });
      if (ok) onDone();
      else if (!destruido) el.textContent = t('impostor.ajustes.guardar');
    }
  });

  pintar();
  leer<Publico>(`${ctx.codigo}/publico`)
    .then((p) => {
      if (destruido || !p?.config) return;
      config = normalizarConfig(p.config);
      pintar();
    })
    .catch(() => {});
  const off = ctx.onSala(() => {
    // Cambia el número de jugadores: se recalcula el máximo de impostores
    const scroll = root.closest('.screen')?.scrollTop ?? 0;
    pintar();
    root.closest('.screen')?.scrollTo(0, scroll);
  });

  return () => {
    destruido = true;
    off();
  };
}

/** Lee la configuración guardada para el resumen del lobby (o la de por defecto). */
async function configGuardada(codigo: string): Promise<ConfigImpostor> {
  const p = await leer<Publico>(`${codigo}/publico`).catch(() => null);
  return p?.config ? normalizarConfig(p.config) : { ...CONFIG_POR_DEFECTO };
}

// ---------- Partida ----------

function mountPartida(root: HTMLElement, ctx: PartidaCtx) {
  const { codigo, yo } = ctx;
  let pub: Publico | null = null;
  let priv: Privado | null = null;
  let privCargado = false;
  let verRol = false; // el jugador ha pulsado «Ver mi rol» en este móvil
  let seleccion: string | null = null;
  let partidaVista = 0; // para limpiar estado local al reiniciar
  let rondaVista = 0;
  let yaCargado = false;
  let controles = false;
  let ocupado = false; // acción en curso: no repintar encima del botón
  let destruido = false;

  root.classList.add('imp');

  const sala = () => ctx.sala();
  const esAnfitrion = () => sala().anfitrion === yo;
  const enSala = (uid: string) => Boolean(sala().jugadores[uid]);
  const nombre = (uid: string) => pub?.nombres?.[uid] ?? sala().jugadores[uid]?.nombre ?? '';
  const conectado = (uid: string) => sala().jugadores[uid]?.conectado !== false;
  /** Vivos que siguen en la sala, en orden de entrada. */
  const vivos = () =>
    claves(pub?.vivos)
      .filter(enSala)
      .sort((a, b) => sala().jugadores[a].entrada - sala().jugadores[b].entrada);
  const participantes = () =>
    claves(pub?.participantes).sort(
      (a, b) => (sala().jugadores[a]?.entrada ?? Infinity) - (sala().jugadores[b]?.entrada ?? Infinity),
    );

  const fila = (uid: string, derecha = '', sub = '') => `
    <li class="player${enSala(uid) && !conectado(uid) ? ' player--off' : ''}">
      ${avatar(uid, nombre(uid))}
      <span class="player__name">${esc(nombre(uid))}${sub ? `<span class="player__status">${sub}</span>` : ''}</span>
      ${derecha}
    </li>`;

  const botonesFin = () =>
    esAnfitrion()
      ? `<div class="sala__actions imp-actions">
          <button class="btn" data-act="reiniciar">${icons.refresh}${t('impostor.fin.reiniciar')}</button>
          <button class="btn btn--ghost btn--danger" data-act="finalizar">${icons.stop}${t('impostor.fin.finalizar')}</button>
        </div>`
      : `<p class="imp-wait">${t('impostor.fin.esperandoAnfitrion')}</p>`;

  const alerta = `<p class="sala__alert" role="alert"></p>`;

  // ----- Pantallas -----

  const pantallaCarga = () => `<p class="sala__loading" role="status">${t('sala.cargando')}</p>`;

  const pantallaEspectador = () => `
    <div class="imp-center">
      <div class="imp-card imp-card--hero">
        <span class="imp-icon">${icons.eye}</span>
        <h1 class="imp-hero__title">${t('impostor.espera.titulo')}</h1>
        <p class="imp-hero__text">${t('impostor.espera.texto')}</p>
      </div>
    </div>`;

  const pantallaRoles = () => {
    const visto = Boolean(pub!.vistos?.[yo]);
    const vv = vivos();
    const n = vv.filter((u) => pub!.vistos?.[u]).length;
    const contador = `<p class="imp-count">${t('impostor.rol.vistos', { n, m: vv.length })}</p>`;

    if (!visto && verRol) {
      if (!priv) return `<div class="imp-center">${pantallaCarga()}</div>`;
      const pista = priv.pista
        ? `<span class="imp-pista"><span>${t('impostor.rol.pista')}</span> <strong>${esc(priv.pista)}</strong></span>`
        : '';
      const tarjeta =
        priv.rol === 'impostor'
          ? (() => {
              const comp = Object.entries(priv.companeros ?? {});
              return `
              <div class="imp-card imp-card--hero imp-card--impostor">
                <span class="imp-icon">${icons.mask}</span>
                <p class="imp-hero__small">${t('impostor.rol.tuRolEs')}</p>
                <p class="imp-secret imp-secret--impostor">${t('impostor.rol.impostor')}</p>
                ${pista}
                ${
                  comp.length
                    ? `<div class="imp-companeros">
                        <span class="imp-companeros__label">${t(comp.length === 1 ? 'impostor.rol.companero' : 'impostor.rol.companeros')}</span>
                        <span class="imp-companeros__list">${comp
                          .map(([uid, nom]) => `<span class="imp-companero">${avatar(uid, nom, 'avatar--sm')}${esc(nom)}</span>`)
                          .join('')}</span>
                      </div>`
                    : ''
                }
              </div>
              <p class="imp-hint">${t('impostor.rol.impostorAyuda')}</p>`;
            })()
          : `
              <div class="imp-card imp-card--hero">
                <span class="chip">${t('impostor.rol.eresJugador')}</span>
                <p class="imp-hero__small">${t('impostor.rol.palabraEs')}</p>
                <p class="imp-secret">${esc(priv.palabra ?? '')}</p>
                ${pista}
              </div>
              <p class="imp-hint">${t('impostor.rol.jugadorAyuda')}</p>`;
      return `
        <div class="imp-center">${tarjeta}</div>
        ${alerta}
        <div class="sala__actions imp-actions">
          <button class="btn" data-act="ocultar">${icons.eyeOff}${t('impostor.rol.ocultar')}</button>
        </div>`;
    }

    if (!visto) {
      return `
        <div class="imp-center">
          <div class="imp-card imp-card--hero">
            <span class="imp-icon">${icons.eyeOff}</span>
            <h1 class="imp-hero__title">${t('impostor.rol.secreto')}</h1>
            <p class="imp-hero__text">${t('impostor.rol.secretoTexto')}</p>
          </div>
        </div>
        <div class="sala__actions imp-actions">
          ${contador}
          <button class="btn" data-act="ver" ${privCargado && !priv ? 'disabled' : ''}>${icons.eye}${t('impostor.rol.ver')}</button>
        </div>`;
    }

    const todos = n === vv.length;
    return `
      <div class="imp-center">
        <div class="imp-card imp-card--hero">
          <span class="imp-icon imp-icon--ok">${icons.check}</span>
          <h1 class="imp-hero__title">${t('impostor.rol.yaVisto')}</h1>
          <p class="imp-hero__text">${t(!todos ? 'impostor.rol.esperandoTodos' : esAnfitrion() ? 'impostor.rol.listosAnfitrion' : 'impostor.rol.esperandoAnfitrion')}</p>
          <div class="imp-progress" aria-hidden="true"><span style="width:${vv.length ? (n / vv.length) * 100 : 0}%"></span></div>
          ${contador}
        </div>
      </div>
      ${alerta}
      ${
        esAnfitrion()
          ? `<div class="sala__actions imp-actions">
              ${todos ? '' : `<p class="imp-count">${t('impostor.ronda.faltanRoles')}</p>`}
              <button class="btn" data-act="siguiente" ${todos ? '' : 'disabled'}>${t('impostor.ronda.siguiente')}</button>
            </div>`
          : ''
      }`;
  };

  const cabeceraRonda = () => `
    <div class="imp-ronda">
      <span class="imp-ronda__num">${t('impostor.ronda.titulo', { n: pub!.ronda })}</span>
      ${
        pub!.empieza
          ? `<span class="imp-ronda__empieza">${avatar(pub!.empieza, nombre(pub!.empieza))}
              <span><small>${t('impostor.ronda.empiezaLabel')}</small><strong>${esc(nombre(pub!.empieza))}${pub!.empieza === yo ? ` (${t('impostor.ronda.tu')})` : ''}</strong></span></span>`
          : ''
      }
    </div>`;

  // Pantalla de «Ronda N» unos segundos al empezar cada ronda (encima de todo, se cierra al tocar)
  let intro: HTMLElement | null = null;
  let introTimer = 0;
  const cerrarIntro = () => {
    clearTimeout(introTimer);
    intro?.remove();
    intro = null;
  };
  const mostrarIntro = (p: Publico) => {
    cerrarIntro();
    const quien = p.empieza;
    intro = document.createElement('div');
    intro.className = 'imp-intro';
    intro.setAttribute('role', 'status');
    intro.innerHTML = `
      <div class="imp-intro__sol" aria-hidden="true"></div>
      <div class="imp-intro__caja">
        <p class="imp-intro__label">${t('impostor.ronda.rondaLabel')}</p>
        <p class="imp-intro__num">${p.ronda}</p>
        ${
          quien
            ? `<p class="imp-intro__empieza">${t('impostor.ronda.empiezaLabel')}</p>
               <p class="imp-intro__nombre">${esc(p.nombres?.[quien] ?? '')}${quien === yo ? ` (${t('impostor.ronda.tu')})` : ''}</p>`
            : ''
        }
      </div>`;
    intro.addEventListener('click', cerrarIntro);
    document.body.appendChild(intro);
    introTimer = window.setTimeout(cerrarIntro, 3200);
  };

  const pantallaRonda = () => {
    const vv = vivos();
    const vivo = vv.includes(yo);
    const votado = Boolean(pub!.votaron?.[yo]);

    if (vivo && !votado) {
      if (seleccion && !vv.includes(seleccion)) seleccion = null;
      const opciones = vv.filter((u) => u !== yo);
      return `
        ${cabeceraRonda()}
        <h1 class="imp-title">${t('impostor.ronda.votarTitulo')}</h1>
        <p class="imp-subtitle">${t('impostor.ronda.votarAyuda')}</p>
        <div class="imp-votos" role="radiogroup" aria-label="${t('impostor.ronda.votarTitulo')}">
          ${opciones
            .map(
              (uid) => `
            <button type="button" class="imp-opcion" role="radio" aria-checked="${seleccion === uid}" data-votar="${uid}">
              ${avatar(uid, nombre(uid))}
              <span class="player__name">${esc(nombre(uid))}</span>
              <span class="imp-radio" aria-hidden="true">${icons.check}</span>
            </button>`,
            )
            .join('')}
        </div>
        <p class="imp-note">${t('impostor.ronda.empate')}</p>
        ${alerta}
        <div class="sala__actions imp-actions">
          <button class="btn" data-act="votar" ${seleccion ? '' : 'disabled'}>${t('impostor.ronda.confirmar')}</button>
        </div>`;
    }

    const n = vv.filter((u) => pub!.votaron?.[u]).length;
    const host = esAnfitrion();
    return `
      ${cabeceraRonda()}
      <div class="imp-status">
        <span class="imp-icon ${vivo ? 'imp-icon--ok' : ''}">${vivo ? icons.check : icons.x}</span>
        <h1 class="imp-hero__title">${t(vivo ? 'impostor.ronda.enviado' : 'impostor.ronda.eliminadoTitulo')}</h1>
        <p class="imp-hero__text">${t(vivo ? 'impostor.ronda.esperandoVotos' : 'impostor.ronda.eliminadoTexto')}</p>
      </div>
      <div class="imp-votos-head"><span>${t('impostor.ronda.votos')}</span><span>${t('impostor.ronda.cuenta', { n, m: vv.length })}</span></div>
      <div class="imp-progress" aria-hidden="true"><span style="width:${vv.length ? (n / vv.length) * 100 : 0}%"></span></div>
      <ul class="players imp-lista">
        ${vv
          .map((uid) => {
            const ha = pub!.votaron?.[uid];
            const off = !conectado(uid);
            const derecha = ha
              ? `<span class="imp-voto imp-voto--ok">${icons.check}${t('impostor.ronda.haVotado')}</span>`
              : host && off && uid !== yo
                ? `<button class="btn-small btn-small--danger" data-expulsar="${uid}">${t('impostor.ronda.expulsar')}</button>`
                : `<span class="imp-voto">${t('impostor.ronda.pensando')}</span>`;
            const sub = uid === yo ? t('impostor.ronda.tu') : off ? t('impostor.ronda.sinConexion') : '';
            return fila(uid, derecha, sub);
          })
          .join('')}
      </ul>
      ${alerta}`;
  };

  const pantallaResultado = () => {
    const r = pub!.resultado;
    if (!r) return pantallaCarga();
    return `
      <div class="imp-center imp-result">
        <p class="imp-hero__small">${t('impostor.resultado.haSido')}</p>
        ${avatar(r.eliminado, r.nombre, 'avatar--xl')}
        <h1 class="imp-result__name">${esc(r.nombre)}</h1>
        <span class="imp-badge ${r.eraImpostor ? 'imp-badge--ok' : 'imp-badge--no'}">
          ${r.eraImpostor ? icons.check : icons.x}${t(r.eraImpostor ? 'impostor.resultado.eraImpostor' : 'impostor.resultado.noEraImpostor')}
        </span>
        <p class="imp-hero__text">${t('impostor.resultado.quedan', { n: r.quedan })}</p>
        ${r.empate ? `<p class="imp-note">${t('impostor.resultado.empate')}</p>` : ''}
      </div>
      ${r.intento === 'fallado' ? `<p class="imp-aviso">${t('impostor.intento.haFallado', { nombre: esc(r.nombre) })}</p>` : ''}
      ${r.ultimoIntento ? `<p class="imp-aviso">${t('impostor.resultado.ultimo', { nombre: esc(r.nombre) })}</p>` : ''}
      ${alerta}
      ${
        esAnfitrion()
          ? `<div class="sala__actions imp-actions"><button class="btn" data-act="siguiente">${t('impostor.ronda.siguiente')}</button></div>`
          : `<p class="imp-wait">${t('impostor.rol.esperandoAnfitrion')}</p>`
      }`;
  };

  // Último intento: nadie ve la palabra hasta que el anfitrión dice si ha acertado
  const pantallaIntento = () => {
    const it = pub!.intento;
    if (!it) return pantallaCarga();
    const soyYo = it.uid === yo;
    return `
      <div class="imp-center imp-result">
        <p class="imp-hero__small">${t('impostor.resultado.haSido')}</p>
        ${avatar(it.uid, it.nombre, 'avatar--xl')}
        <h1 class="imp-result__name">${esc(it.nombre)}</h1>
        <span class="imp-badge imp-badge--ok">${icons.check}${t('impostor.resultado.eraImpostor')}</span>
        <h2 class="imp-hero__title">${t('impostor.intento.titulo')}</h2>
        <p class="imp-hero__text">${soyYo ? t('impostor.intento.tuTurno') : t('impostor.intento.texto', { nombre: esc(it.nombre) })}</p>
      </div>
      ${
        !soyYo && priv?.palabra
          ? `<div class="imp-card imp-palabra">
               <p class="imp-palabra__label">${t('impostor.intento.paraComprobar')}</p>
               <p class="imp-palabra__word">${esc(priv.palabra)}</p>
             </div>`
          : ''
      }
      ${alerta}
      ${
        esAnfitrion()
          ? `<p class="imp-note">${t('impostor.intento.preguntaAnfitrion', { nombre: esc(it.nombre) })}</p>
             <div class="sala__actions imp-actions">
               <button class="btn" data-act="intento" data-acertado="1">${icons.check}${t('impostor.intento.acertado')}</button>
               <button class="btn btn--ghost" data-act="intento" data-acertado="0">${icons.x}${t('impostor.intento.fallado')}</button>
             </div>`
          : `<p class="imp-wait">${t('impostor.intento.esperando')}</p>`
      }`;
  };

  const chipRol = (rol: Rol) =>
    `<span class="imp-rol imp-rol--${rol}">${rol === 'impostor' ? icons.mask : ''}${t(`impostor.fin.${rol}`)}</span>`;

  const tarjetaPalabra = (f: Final) => `
    <div class="imp-card imp-palabra">
      <p class="imp-palabra__label">${t('impostor.fin.palabraEra')}</p>
      <p class="imp-palabra__word">${esc(f.palabra)}</p>
      ${pub!.config.pista ? `<p class="imp-palabra__pista">${t('impostor.fin.pista', { pista: esc(f.pista) })}</p>` : ''}
    </div>`;

  const pantallaFin = () => {
    const f = pub!.final;
    if (!f) return pantallaCarga();
    const roles = f.roles ?? {};
    const orden = participantes();
    if (pub!.fase === 'revelado') {
      const imps = orden.filter((u) => roles[u] === 'impostor');
      const resto = orden.filter((u) => roles[u] !== 'impostor');
      return `
        <span class="chip imp-chip-top">${t('impostor.fin.detenida')}</span>
        <h1 class="imp-title">${t('impostor.fin.eranTitulo')}</h1>
        <ul class="imp-impostores">${imps.map((u) => fila(u, chipRol('impostor'))).join('')}</ul>
        ${tarjetaPalabra(f)}
        <h2 class="ajustes__label imp-label">${t('impostor.fin.jugadores')}</h2>
        <ul class="players">${resto.map((u) => fila(u, chipRol('jugador'))).join('')}</ul>
        ${alerta}
        ${botonesFin()}`;
    }
    const ganaImp = f.ganador === 'impostores';
    const motivo = f.motivo === 'abandono' ? 'porAbandono' : f.motivo === 'intento' ? 'porIntento' : 'porVotacion';
    return `
      <div class="imp-status">
        <span class="imp-icon imp-icon--${ganaImp ? 'imp' : 'ok'}">${ganaImp ? icons.mask : icons.trophy}</span>
        <h1 class="imp-hero__title imp-hero__title--big">${t(ganaImp ? 'impostor.fin.ganaImpostores' : 'impostor.fin.ganaJugadores')}</h1>
        <p class="imp-hero__text">${t(`impostor.fin.${motivo}${ganaImp ? 'Impostores' : 'Jugadores'}`)}</p>
      </div>
      ${tarjetaPalabra(f)}
      <ul class="players imp-lista">${orden.map((u) => fila(u, chipRol(roles[u] ?? 'jugador'))).join('')}</ul>
      ${alerta}
      ${botonesFin()}`;
  };

  const pantallaControles = () => {
    const fase = pub?.fase;
    const enCurso = fase === 'roles' || fase === 'ronda' || fase === 'resultado' || fase === 'intento';
    const puedeReiniciar = fase === 'fin' || fase === 'revelado';
    const otros = Object.entries(sala().jugadores)
      .filter(([uid]) => uid !== yo)
      .sort(([, a], [, b]) => a.entrada - b.entrada);
    return `
      <div class="imp-head">
        <button class="icon-btn" data-act="cerrarControles" aria-label="${t('impostor.controles.volver')}">${icons.back}</button>
        <h1 class="imp-head__title">${t('impostor.controles.titulo')}</h1>
      </div>
      <div class="list imp-menu">
        <button class="imp-menu__item" data-act="revelar" ${enCurso ? '' : 'disabled'}>
          <span class="imp-menu__icon">${icons.eye}</span>
          <span><strong>${t('impostor.controles.revelar')}</strong><small>${t('impostor.controles.revelarAyuda')}</small></span>
        </button>
        <button class="imp-menu__item" data-act="reiniciar" ${puedeReiniciar ? '' : 'disabled'}>
          <span class="imp-menu__icon">${icons.refresh}</span>
          <span><strong>${t('impostor.controles.reiniciar')}</strong><small>${t('impostor.controles.reiniciarAyuda')}</small></span>
        </button>
        <button class="imp-menu__item imp-menu__item--danger" data-act="finalizar">
          <span class="imp-menu__icon">${icons.stop}</span>
          <span><strong>${t('impostor.controles.finalizar')}</strong><small>${t('impostor.controles.finalizarAyuda')}</small></span>
        </button>
      </div>
      ${alerta}
      <h2 class="ajustes__label imp-label">${t('impostor.controles.expulsarTitulo')}</h2>
      ${
        otros.length
          ? `<ul class="players">${otros
              .map(([uid, j]) =>
                `<li class="player${j.conectado === false ? ' player--off' : ''}">
                  ${avatar(uid, j.nombre)}
                  <span class="player__name">${esc(j.nombre)}${j.conectado === false ? `<span class="player__status">${t('impostor.ronda.sinConexion')}</span>` : ''}</span>
                  <button class="btn-small btn-small--danger" data-expulsar="${uid}">${t('impostor.controles.expulsar')}</button>
                </li>`,
              )
              .join('')}</ul>`
          : `<p class="imp-hint">${t('impostor.controles.nadie')}</p>`
      }`;
  };

  // ----- Pintado -----

  let ultimoHtml = '';
  const pintar = () => {
    if (ocupado || destruido || !ctx.sala()) return; // la sala puede haberse cerrado mientras tanto
    ctx.setHostButton(esAnfitrion() && !controles ? () => abrirControles() : null);
    if (controles && !esAnfitrion()) controles = false;

    let html: string;
    if (controles) html = pantallaControles();
    else if (!pub) html = pantallaCarga();
    else if (pub.fase === 'fin' || pub.fase === 'revelado') html = pantallaFin();
    else if (!pub.participantes?.[yo]) html = pantallaEspectador();
    else if (pub.fase === 'roles') html = pantallaRoles();
    else if (pub.fase === 'ronda') html = pantallaRonda();
    else if (pub.fase === 'resultado') html = pantallaResultado();
    else if (pub.fase === 'intento') html = pantallaIntento();
    else html = pantallaCarga();

    if (html === ultimoHtml) return; // evita parpadeos y no pierde el foco
    const mismaPantalla = root.dataset.vista === vistaActual();
    const scroll = root.closest('.screen')?.scrollTop ?? 0;
    ultimoHtml = html;
    root.dataset.vista = vistaActual();
    root.innerHTML = html;
    if (mismaPantalla) root.closest('.screen')?.scrollTo(0, scroll);
    else root.closest('.screen')?.scrollTo(0, 0);
  };

  const vistaActual = () => (controles ? 'controles' : `${pub?.partida}-${pub?.fase}-${pub?.ronda}`);

  const abrirControles = () => {
    controles = true;
    pintar();
  };

  const alNuevoPublico = (p: Publico | null) => {
    pub = p;
    if (p && p.partida !== partidaVista) {
      partidaVista = p.partida;
      verRol = false;
      seleccion = null;
    }
    if (p && p.ronda !== rondaVista) {
      // Solo si se ve el cambio en directo: al abrir la sala a mitad de ronda no sale
      if (yaCargado && p.fase === 'ronda' && p.ronda > 0) mostrarIntro(p);
      rondaVista = p.ronda;
      seleccion = null;
    }
    yaCargado = true;
    pintar();
  };

  const offPub = escuchar<Publico>(`${codigo}/publico`, alNuevoPublico);
  const offPriv = escuchar<Privado>(`${codigo}/privado/${yo}`, (v) => {
    priv = v;
    privCargado = true;
    pintar();
  });
  const offSala = ctx.onSala(() => pintar());

  root.addEventListener('click', async (e) => {
    const target = e.target as HTMLElement;
    const voto = target.closest<HTMLElement>('[data-votar]');
    if (voto) {
      feedback();
      seleccion = voto.dataset.votar!;
      root.querySelectorAll<HTMLElement>('[data-votar]').forEach((b) =>
        b.setAttribute('aria-checked', String(b === voto)),
      );
      const btn = root.querySelector<HTMLButtonElement>('[data-act="votar"]');
      if (btn) btn.disabled = false;
      ultimoHtml = ''; // la selección ya no coincide con el HTML guardado
      return;
    }
    const exp = target.closest<HTMLButtonElement>('[data-expulsar]');
    if (exp && !exp.disabled) {
      const uid = exp.dataset.expulsar!;
      const nom = sala().jugadores[uid]?.nombre ?? nombre(uid);
      if (!confirm(t('impostor.controles.expulsarConfirmar', { nombre: nom }))) return;
      await ejecutar(root, exp, 'expulsar', { codigo, jugador: uid });
      return;
    }
    const btn = target.closest<HTMLButtonElement>('[data-act]');
    if (!btn || btn.disabled) return;
    const act = btn.dataset.act;

    if (act === 'ver') {
      feedback('card');
      verRol = true;
      return pintar();
    }
    if (act === 'cerrarControles') {
      feedback();
      controles = false;
      return pintar();
    }
    const llamar = async (nombreAccion: string, datos: Record<string, unknown> = {}) => {
      ocupado = true;
      const ok = await ejecutar(root, btn, nombreAccion, { codigo, ...datos });
      ocupado = false;
      if (ok) ultimoHtml = '';
      pintar();
      return ok;
    };
    if (act === 'ocultar') {
      const ok = await llamar('ocultar');
      if (ok) verRol = false;
      pintar();
    }
    if (act === 'siguiente') await llamar('siguiente');
    if (act === 'intento') await llamar('intento', { acertado: btn.dataset.acertado === '1' });
    if (act === 'votar' && seleccion) await llamar('votar', { jugador: seleccion });
    if (act === 'revelar') {
      if (!confirm(t('impostor.controles.revelarConfirmar'))) return;
      if (await llamar('revelar')) {
        controles = false;
        pintar();
      }
    }
    if (act === 'reiniciar') {
      if (await llamar('iniciar')) {
        controles = false;
        pintar();
      }
    }
    if (act === 'finalizar') {
      if (!confirm(t('impostor.controles.finalizarConfirmar'))) return;
      await llamar('finalizar');
      // la sala desaparece y la pantalla de sala muestra el cierre
    }
  });

  pintar();

  return () => {
    destruido = true;
    cerrarIntro();
    offPub();
    offPriv();
    offSala();
    ctx.setHostButton(null);
    root.classList.remove('imp');
  };
}

const impostor: GameModule = {
  mountAjustes,
  mountPartida,
  resumenAjustes: async (codigo) => resumenConfig(await configGuardada(codigo)),
};
export default impostor;

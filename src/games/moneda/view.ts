// «La Moneda», juego completo (SPEC §4). Dibuja cada fase, recoge toques (eventos pointer) y llama a
// logic.ts. La moneda 3D es moneda3d.ts y los sonidos, sonidos.ts. Motion solo da efectos: el estado
// cambia al instante y el paso del sorteo y de la tirada lo marca el tiempo de la lógica (un único
// bucle rAF, activo solo en `sorteo` y `tirando`, parado en pausa, en la confirmación y en el fin).
//
// El banco de pruebas de la moneda (etapa 1) sigue en prueba.ts: se abre con /jugar/moneda?banco.
import './view.css';
import { animate } from 'motion/mini';
import type { ContextoJuego, CrearJuego, JuegoLocal } from '../contrato.ts';
import { icons } from '../../components/icons.ts';
import { getSettings, onSettingsChange, updateSettings } from '../../state/settings.ts';
import { JUGADORES, MONEDA, VISTA } from './config.ts';
import {
  anadirJugador,
  avanzar,
  cancelarTerminar,
  confirmarTerminar,
  crearPartida,
  empezar,
  jugador,
  momentoCaida,
  momentosRebote,
  pantallaPregunta,
  pausar,
  pedirIdea,
  pedirTerminar,
  preguntaRealizada,
  quitarJugador,
  reanudar,
  reiniciar,
  resumen,
  siguienteTurno,
  tirar,
  type ErrorJugador,
  type Fase,
  type Partida, cambiarReducir } from './logic.ts';
import { crearMoneda3d, type Moneda3d } from './moneda3d.ts';
import { crearSonidos, type Sonidos } from './sonidos.ts';

/** Preferencia del botón «Animaciones» en este móvil: true, false o null (sin elegir: se sigue el sistema). */
const CLAVE_ANIMAR = 'brindis:moneda:animar';
function leerAnimar(): boolean | null {
  try {
    const v = localStorage.getItem(CLAVE_ANIMAR);
    return v === '1' ? true : v === '0' ? false : null;
  } catch {
    return null;
  }
}
function guardarAnimar(animar: boolean): void {
  try {
    localStorage.setItem(CLAVE_ANIMAR, animar ? '1' : '0');
  } catch {
    /* sin almacenamiento: vale solo para esta partida */
  }
}
import { crearBancoPruebas } from './prueba.ts';
import datosPreguntas from './preguntas.json';

/** Si el móvil se atasca o vuelve de segundo plano, no se cuenta de golpe más que esto. */
const MAX_PASO_MS = 100;

const PREGUNTAS: string[] = datosPreguntas.preguntas.map((p) => p.texto);

const ERRORES: Record<ErrorJugador, string> = {
  vacio: 'Escribe un nombre',
  largo: `Máximo ${JUGADORES.nombreMax} letras`,
  repetido: 'Ese nombre ya está',
  lleno: `Ya sois ${JUGADORES.max}`,
  fase: 'Ahora no se puede',
};

/** Trozos de una frase: texto normal o un nombre resaltado. Los nombres van siempre con textContent. */
type Trozo = string | { nombre: string };

/** Icono de aviso (triángulo con exclamación), con el trazo de src/components/icons.ts. */
const ICONO_AVISO =
  '<svg width="26" height="26" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2.2" stroke-linecap="round" stroke-linejoin="round" aria-hidden="true"><path d="M10.3 3.9 1.8 18a2 2 0 0 0 1.7 3h17a2 2 0 0 0 1.7-3L13.7 3.9a2 2 0 0 0-3.4 0Z"/><path d="M12 9v4M12 17h.01"/></svg>';

const conMoneda = (f: Fase) => f === 'moneda' || f === 'tirando' || f === 'resultado';
const enPartida = (f: Fase) => f !== 'configuracion' && f !== 'fin';

function crearElemento<K extends keyof HTMLElementTagNameMap>(etiqueta: K, clase: string, texto?: string): HTMLElementTagNameMap[K] {
  const n = document.createElement(etiqueta);
  n.className = clase;
  if (texto !== undefined) n.textContent = texto;
  return n;
}

function boton(clase: string, accion: string, texto: string, id?: number): HTMLButtonElement {
  const b = crearElemento('button', clase, texto);
  b.type = 'button';
  b.dataset.accion = accion;
  if (id !== undefined) b.dataset.id = String(id);
  return b;
}

let instancias = 0;

const crearJuegoCompleto: CrearJuego = (): JuegoLocal => {
  const idTitulo = `mon-capa-titulo-${++instancias}`;
  let ctx: ContextoJuego | null = null;
  let estado: Partida = crearPartida({ totalPreguntas: PREGUNTAS.length });
  let el: HTMLElement | null = null;
  let moneda: Moneda3d | null = null;
  let sonidos: Sonidos | null = null;
  let quitarAjustes: (() => void) | null = null;
  const q = <T extends HTMLElement>(sel: string): T => el!.querySelector<T>(sel)!;

  let raf = 0;
  let ultimo = 0;
  /** Al lanzar, el reloj de la tirada empieza en el primer fotograma, como la animación nativa. */
  let sincronizar = false;
  let golpes = 0;
  let avisadoFin = false;
  /** Momento (ctx.ahora) en que apareció el paso actual: protege «Pregunta realizada» y «Siguiente turno» del doble toque. */
  let pasoDesdeMs = -Infinity;
  let errorEditor: ErrorJugador | null = null;
  let ideaPintada: number | null = null;
  let ultimaIdeaMs = -Infinity;
  /** Toque en curso sobre un botón: solo cuenta si se suelta dentro del mismo. */
  let toque: { id: number; el: HTMLElement } | null = null;

  // ---- Sorteo: secuencia de luces calculada para acabar en el sorteado ----
  let sorteo: { tiempos: number[]; ids: number[]; encendido: number; duracion: number; fundido: boolean } | null = null;

  // ---------------------------------------------------------------- utilidades de pintado
  const frase = (destino: HTMLElement, trozos: Trozo[]) => {
    // Sin repintar si no cambia: el texto tiene aria-live y se volvería a leer
    const clave = JSON.stringify(trozos);
    if (destino.dataset.clave === clave) return;
    destino.dataset.clave = clave;
    destino.replaceChildren(
      ...trozos.map((t) => (typeof t === 'string' ? document.createTextNode(t) : crearElemento('span', 'mon-nombre', t.nombre))),
    );
  };
  const nombreDe = (id: number | null): string => jugador(estado, id)?.nombre ?? '…';
  /** Capa abierta ahora y foco que tenía el juego antes de abrirla. */
  let capaAbierta = false;
  let focoPrevio: HTMLElement | null = null;
  /** Al llegar al resultado, una vez, se asegura que «Siguiente turno» se vea. */
  let verPie = false;

  // ---------------------------------------------------------------- editor de jugadores
  // Un único bloque (campo, error, contador y lista) de la configuración: no se vuelve a crear al
  // pintar, para no perder el foco ni el teclado del móvil.
  const editor = crearElemento('div', 'mon-editor');
  editor.innerHTML = `
    <div class="mon-editor__campo">
      <input class="mon-editor__input" type="text" maxlength="${JUGADORES.nombreMax}" enterkeyhint="done"
        autocomplete="off" autocapitalize="words" spellcheck="false" placeholder="Nombre" aria-label="Nombre del jugador">
      <button type="button" class="mon-btn mon-btn--principal mon-editor__anadir" data-accion="anadir">Añadir</button>
    </div>
    <p class="mon-editor__error" role="alert"></p>
    <p class="mon-editor__contador"></p>
    <ul class="mon-editor__lista"></ul>`;
  const input = editor.querySelector<HTMLInputElement>('.mon-editor__input')!;

  const pintarEditor = () => {
    const n = estado.jugadores.length;
    editor.querySelector('.mon-editor__error')!.textContent = errorEditor ? ERRORES[errorEditor] : '';
    editor.querySelector('.mon-editor__contador')!.textContent = `${n} / ${JUGADORES.max}`;
    const lista = editor.querySelector('.mon-editor__lista')!;
    lista.replaceChildren(
      ...estado.jugadores.map((j) => {
        const li = crearElemento('li', 'mon-editor__jugador');
        li.append(crearElemento('span', 'mon-editor__nombre', j.nombre));
        const quitar = boton('mon-editor__quitar', 'quitar', '', j.id);
        quitar.innerHTML = icons.x;
        quitar.setAttribute('aria-label', `Quitar a ${j.nombre}`);
        li.append(quitar);
        return li;
      }),
    );
  };

  // ---------------------------------------------------------------- pintado de cada fase
  const pintar = () => {
    if (!el || !ctx) return;
    const e = estado;
    const f = e.fase;
    el.dataset.fase = f;

    // Barra superior
    const turno = q('.mon-barra__turno');
    turno.textContent = f === 'sorteo' ? 'Sorteo' : enPartida(f) && e.turno > 0 ? `Turno ${e.turno}` : '';
    q('[data-accion="sonido"]').setAttribute('aria-pressed', String(getSettings().sound));
    const animarBtn = q<HTMLButtonElement>('[data-accion="animar"]');
    animarBtn.setAttribute('aria-pressed', String(!e.reducirMovimiento));
    animarBtn.disabled = f === 'sorteo' || f === 'tirando';
    q<HTMLButtonElement>('[data-accion="terminar"]').hidden = !enPartida(f) || f === 'tirando';

    const texto = q('.mon-texto');
    const cuerpo = q('.mon-cuerpo');
    const pie = q('.mon-pie');
    const mesa = q('.mon-mesa');
    mesa.hidden = !conMoneda(f);
    const pista = q('.mon-pista');
    pista.hidden = f !== 'moneda';
    const pieNodos: HTMLElement[] = [];

    switch (f) {
      case 'configuracion': {
        frase(texto, ['¿Quién juega?']);
        if (cuerpo.firstChild !== editor || cuerpo.childNodes.length !== 1) cuerpo.replaceChildren(editor);
        const n = e.jugadores.length;
        const faltan = JUGADORES.min - n;
        const b = boton(
          'mon-btn mon-btn--principal mon-btn--ancho',
          'empezar',
          faltan > 0 ? (faltan === 1 ? 'Falta 1 jugador' : `Faltan ${faltan} jugadores`) : 'Empezar',
        );
        b.disabled = faltan > 0 || n > JUGADORES.max;
        pieNodos.push(b);
        break;
      }
      case 'sorteo': {
        const fin = sorteo !== null && sorteo.encendido >= sorteo.tiempos.length - 1;
        if (fin || e.reducirMovimiento) frase(texto, ['¡Empieza ', { nombre: nombreDe(e.empieza) }, '!']);
        else frase(texto, ['¿Quién empieza?']);
        const rejilla = crearElemento('div', 'mon-nombres mon-nombres--sorteo');
        for (const j of e.jugadores) {
          const chip = crearElemento('div', 'mon-chip');
          chip.dataset.sorteoId = String(j.id);
          chip.append(crearElemento('span', 'mon-chip__luz'), crearElemento('span', 'mon-chip__nombre', j.nombre));
          rejilla.append(chip);
        }
        cuerpo.replaceChildren(rejilla);
        encenderSorteo(true);
        break;
      }
      case 'preguntar': {
        const p = pantallaPregunta(e);
        if (p.nombre !== null) frase(texto, [{ nombre: p.nombre }, ', pregunta al oído a quien quieras']);
        else frase(texto, ['Ahora pregunta la persona señalada: susurra una pregunta al oído a quien quieras']);
        const nodos: HTMLElement[] = [];
        // Aviso de no repetir (turno ≥ 2): justo bajo el texto y por encima de los botones; la idea va debajo
        if (p.aviso) {
          const aviso = crearElemento('p', 'mon-aviso');
          aviso.setAttribute('role', 'note');
          aviso.insertAdjacentHTML('afterbegin', ICONO_AVISO);
          aviso.append(crearElemento('span', '', 'No puedes preguntar a quien respondió la pregunta anterior'));
          nodos.push(aviso);
        }
        const acciones = crearElemento('div', 'mon-acciones');
        acciones.append(
          boton('mon-btn mon-btn--principal mon-btn--ancho', 'realizada', 'Pregunta realizada'),
          boton('mon-btn mon-btn--secundario mon-btn--ancho', 'idea', e.idea === null ? 'Dame una idea' : 'Otra idea'),
        );
        nodos.push(acciones);
        let tarjetaNueva: HTMLElement | null = null;
        if (e.idea !== null) {
          const tarjeta = crearElemento('p', 'mon-idea', PREGUNTAS[e.idea] ?? '');
          tarjeta.setAttribute('aria-live', 'polite');
          nodos.push(tarjeta);
          if (ideaPintada !== e.idea) {
            tarjetaNueva = tarjeta;
            if (!e.reducirMovimiento) animate(tarjeta, { opacity: [0, 1] }, { duration: VISTA.ideaFundidoMs / 1000 });
          }
        }
        ideaPintada = e.idea;
        cuerpo.replaceChildren(...nodos);
        // En móviles bajos la tarjeta puede quedar bajo el pliegue: que se vea al aparecer
        tarjetaNueva?.scrollIntoView({ block: 'nearest', behavior: e.reducirMovimiento ? 'auto' : 'smooth' });
        break;
      }
      case 'moneda':
      case 'tirando': {
        frase(texto, ['Quien ha sido preguntado, señala a quien más encaje con la pregunta. La persona señalada, toca la moneda']);
        cuerpo.replaceChildren();
        break;
      }
      case 'resultado': {
        if (e.tirada?.resultado === 'cara') frase(texto, ['¡Cara! El que ha señalado, di la pregunta en voz alta']);
        else frase(texto, ['Cruz. La pregunta queda en secreto']);
        cuerpo.replaceChildren();
        pieNodos.push(boton('mon-btn mon-btn--principal mon-btn--ancho', 'siguiente', 'Siguiente turno'));
        break;
      }
      case 'fin': {
        frase(texto, ['Partida terminada']);
        cuerpo.replaceChildren(crearElemento('p', 'mon-resumen', resumen(e).texto));
        break;
      }
    }
    if (f !== 'preguntar') ideaPintada = null;
    pie.replaceChildren(...pieNodos);
    pintarCapa();
    if (verPie && f === 'resultado') {
      verPie = false;
      pie.scrollIntoView({ block: 'nearest', behavior: e.reducirMovimiento ? 'auto' : 'smooth' });
    }
  };

  /** Capa por encima del juego: confirmación de «Terminar». */
  const pintarCapa = () => {
    if (!el) return;
    const capa = q('.mon-capa');
    const caja = q('.mon-capa__caja');
    const abrir = estado.confirmandoFin;
    const titulo = (texto: string) => {
      const h = crearElemento('h2', 'mon-capa__titulo', texto);
      h.id = idTitulo;
      return h;
    };
    if (abrir !== capaAbierta) {
      if (abrir && document.activeElement instanceof HTMLElement && el.contains(document.activeElement)) focoPrevio = document.activeElement;
      if (abrir) {
        caja.replaceChildren(
          titulo('¿Terminar la partida?'),
          boton('mon-btn mon-btn--principal mon-btn--ancho', 'si-terminar', 'Sí, terminar'),
          boton('mon-btn mon-btn--secundario mon-btn--ancho', 'seguir', 'Seguir jugando'),
        );
      } else caja.replaceChildren();
      capa.hidden = !abrir;
      capaAbierta = abrir;
      if (abrir) {
        // En la confirmación, el foco va a «Seguir jugando»: un Intro de más no debe terminar la partida
        caja.querySelector<HTMLButtonElement>('[data-accion="seguir"]')?.focus({ preventScroll: true });
      } else {
        // De vuelta al juego: el foco vuelve a donde estaba o, si ese botón ya no existe, al pie
        const destino = focoPrevio?.isConnected ? focoPrevio : el.querySelector<HTMLElement>('.mon-pie button, .mon-cuerpo button');
        destino?.focus({ preventScroll: true });
        focoPrevio = null;
      }
    }
    if (estado.fase === 'configuracion') pintarEditor();
  };

  // ---------------------------------------------------------------- sorteo
  const prepararSorteo = (e: Partida) => {
    const n = e.jugadores.length;
    const objetivo = e.jugadores.findIndex((j) => j.id === e.empieza);
    const duracion = e.restanteMs;
    if (e.reducirMovimiento || n === 0 || objetivo < 0) {
      sorteo = { tiempos: [0], ids: [e.empieza ?? -1], encendido: 0, duracion, fundido: false };
      return;
    }
    // Pasos: al menos VISTA.sorteoSaltos y el último cae en el sorteado (empezando por el primero)
    let pasos = VISTA.sorteoSaltos;
    while ((pasos - 1) % n !== objetivo) pasos++;
    const fin = duracion * VISTA.sorteoFinFraccion;
    // Intervalos cada vez más largos: t = fin × (i / (pasos − 1))²
    const tiempos = Array.from({ length: pasos }, (_, i) => fin * (i / (pasos - 1)) ** 2);
    const ids = Array.from({ length: pasos }, (_, i) => e.jugadores[i % n].id);
    sorteo = { tiempos, ids, encendido: -1, duracion, fundido: true };
  };

  /** Enciende el nombre que toca según el tiempo de la lógica. Con `repintar`, sin animar (DOM nuevo). */
  const encenderSorteo = (repintar = false) => {
    if (!el || !sorteo) return;
    const transcurrido = estado.fase === 'sorteo' ? sorteo.duracion - estado.restanteMs : sorteo.duracion;
    let i = sorteo.encendido;
    while (i + 1 < sorteo.tiempos.length && sorteo.tiempos[i + 1] <= transcurrido) i++;
    if (i === sorteo.encendido && !repintar) return;
    const antes = sorteo.encendido;
    sorteo.encendido = i;
    const luz = (id: number) => el?.querySelector<HTMLElement>(`[data-sorteo-id="${id}"] .mon-chip__luz`) ?? null;
    if (repintar) {
      for (const l of el.querySelectorAll<HTMLElement>('.mon-chip__luz')) l.style.opacity = '0';
      if (i >= 0) {
        const l = luz(sorteo.ids[i]);
        if (l) l.style.opacity = '1';
      }
      // Con «reducir movimiento», solo un fundido de 300 ms a «¡Empieza …!» (una vez)
      if (!sorteo.fundido) {
        sorteo.fundido = true;
        animate(q('.mon-texto'), { opacity: [0, 1] }, { duration: VISTA.sorteoFundidoMs / 1000 });
      }
      return;
    }
    if (antes >= 0) {
      const l = luz(sorteo.ids[antes]);
      if (l) animate(l, { opacity: 0 }, { duration: 0.12 });
    }
    const l = luz(sorteo.ids[i]);
    if (l) {
      animate(l, { opacity: 1 }, { duration: 0.06 });
      const chip = l.parentElement;
      if (chip) animate(chip, { transform: ['scale(1)', 'scale(1.06)', 'scale(1)'] }, { duration: 0.22 });
    }
    if (i === sorteo.tiempos.length - 1) {
      frase(q('.mon-texto'), ['¡Empieza ', { nombre: nombreDe(estado.empieza) }, '!']);
      if (l?.parentElement) animate(l.parentElement, { transform: ['scale(1)', 'scale(1.12)', 'scale(1)'] }, { duration: 0.4 });
    }
  };

  // ---------------------------------------------------------------- tiempo
  const corre = () => (estado.fase === 'sorteo' || estado.fase === 'tirando') && !estado.pausado && !estado.confirmandoFin;

  const vibrar = () => {
    if (getSettings().vibration && typeof navigator.vibrate === 'function') navigator.vibrate(MONEDA.vibracionMs);
  };

  /** Sonido y vibración al tocar el suelo, por el tiempo de la lógica (no suenan si se pausa antes). */
  const golpesSuelo = (transcurrido: number) => {
    if (!sonidos) return;
    const instantes = estado.reducirMovimiento ? [momentoCaida(true)] : [momentoCaida(false), ...momentosRebote()];
    while (golpes < instantes.length && transcurrido >= instantes[golpes]) {
      if (golpes === 0) {
        sonidos.caer(1);
        vibrar();
      } else sonidos.caer(golpes === 1 ? 0.45 : 0.2);
      golpes++;
    }
  };
  /** Duración de la tirada en curso (la fija la lógica al tirar). */
  let duracionEnCurso = 0;

  const bucle = () => {
    raf = 0;
    if (!ctx || !corre()) return;
    const ahora = ctx.ahora();
    if (sincronizar) {
      sincronizar = false;
      ultimo = ahora;
      raf = requestAnimationFrame(bucle);
      return;
    }
    const dt = Math.min(MAX_PASO_MS, ahora - ultimo);
    ultimo = ahora;
    const antes = estado;
    estado = avanzar(estado, dt);
    // Al acabar la tirada la lógica deja el tiempo en 0: cuenta como transcurrida entera
    if (antes.fase === 'tirando') golpesSuelo(duracionEnCurso - (estado.fase === 'tirando' ? estado.restanteMs : 0));
    if (antes.fase === 'sorteo') encenderSorteo();
    if (estado.fase !== antes.fase) {
      transicion(antes, estado);
      pintar();
    }
    if (corre()) raf = requestAnimationFrame(bucle);
  };

  /** Pone en marcha o para el bucle según la fase (sorteo o tirando, sin pausa ni confirmación). */
  const gestionarBucle = (alLanzar = false) => {
    cancelAnimationFrame(raf);
    raf = 0;
    if (!ctx || !corre()) return;
    ultimo = ctx.ahora();
    sincronizar = alLanzar;
    raf = requestAnimationFrame(bucle);
  };

  // ---------------------------------------------------------------- cambios de fase
  const transicion = (a: Partida, b: Partida) => {
    if (!el || !ctx || !moneda) return;
    if (a.fase === b.fase) return;
    q('.mon-mesa').hidden = !conMoneda(b.fase);
    if (conMoneda(a.fase) && !conMoneda(b.fase)) moneda.congelar();
    if (b.fase === 'moneda' && a.fase !== 'moneda') moneda.espera();
    if (b.fase === 'resultado') verPie = true;
    if (b.fase === 'preguntar' || b.fase === 'moneda' || b.fase === 'resultado') pasoDesdeMs = ctx.ahora();
    if (b.fase === 'resultado' && b.tirada) {
      moneda.colocarFinal(b.tirada);
      moneda.mostrarResultado(b.tirada.resultado);
    }
    if (b.fase === 'sorteo') prepararSorteo(b);
    if (a.fase === 'sorteo') sorteo = null;
    if (b.fase === 'fin' && !avisadoFin) {
      avisadoFin = true;
      ctx.alTerminar({ puntos: 0, resumen: resumen(b).texto });
    }
  };

  /** Aplica un estado nuevo de una acción del jugador. */
  const aplicar = (nuevo: Partida) => {
    if (nuevo === estado) return;
    const antes = estado;
    estado = nuevo;
    transicion(antes, nuevo);
    pintar();
    gestionarBucle();
  };

  // ---------------------------------------------------------------- moneda
  /** La moneda no cuenta un toque en los primeros 300 ms del paso (un doble toque en «Pregunta realizada»). */
  const puedeTirar = () =>
    estado.fase === 'moneda' && !estado.pausado && !estado.confirmandoFin && !!ctx && ctx.ahora() - pasoDesdeMs >= VISTA.dobleToqueMs;

  const alTirar = () => {
    if (!ctx || !moneda) return;
    const nuevo = tirar(estado, ctx.azar);
    if (nuevo === estado || !nuevo.tirada) {
      moneda.soltar();
      return;
    }
    estado = nuevo;
    duracionEnCurso = nuevo.restanteMs;
    golpes = 0;
    sonidos?.lanzar();
    moneda.lanzar(nuevo.tirada);
    pintar();
    gestionarBucle(true);
  };

  // ---------------------------------------------------------------- acciones
  const anadir = () => {
    const teniaFoco = document.activeElement === input;
    const r = anadirJugador(estado, input.value);
    errorEditor = r.error ?? null;
    if (!r.error) input.value = '';
    if (r.estado !== estado) aplicar(r.estado);
    else pintar();
    // En iOS el teclado se cierra si el campo pierde el foco al pulsar «Añadir»
    if (teniaFoco) input.focus({ preventScroll: true });
  };

  const accion = (b: HTMLElement) => {
    if (!ctx) return;
    const id = Number(b.dataset.id);
    switch (b.dataset.accion) {
      case 'animar': {
        const siguiente = cambiarReducir(estado, !estado.reducirMovimiento);
        if (siguiente === estado) return;
        guardarAnimar(!siguiente.reducirMovimiento);
        estado = siguiente;
        el!.dataset.reducir = String(siguiente.reducirMovimiento);
        moneda?.setReducir(siguiente.reducirMovimiento);
        pintar();
        return;
      }
      case 'sonido':
        sonidos?.preparar();
        updateSettings({ sound: !getSettings().sound });
        return;
      case 'anadir':
        anadir();
        return;
      case 'quitar': {
        const r = quitarJugador(estado, id);
        errorEditor = r.error ?? null;
        if (r.estado !== estado) aplicar(r.estado);
        else pintar();
        return;
      }
      case 'empezar':
        errorEditor = null;
        aplicar(empezar(estado, ctx.azar));
        return;
      case 'idea': {
        const ahora = ctx.ahora();
        if (ahora - ultimaIdeaMs < VISTA.ideaEsperaMs) return;
        ultimaIdeaMs = ahora;
        aplicar(pedirIdea(estado, ctx.azar));
        return;
      }
      case 'realizada':
        // Un doble toque no se salta la moneda: se ignora en los primeros 300 ms del paso
        if (ctx.ahora() - pasoDesdeMs < VISTA.dobleToqueMs) return;
        aplicar(preguntaRealizada(estado));
        return;
      case 'siguiente':
        if (ctx.ahora() - pasoDesdeMs < VISTA.dobleToqueMs) return;
        aplicar(siguienteTurno(estado));
        return;
      case 'terminar':
        aplicar(pedirTerminar(estado));
        return;
      case 'seguir':
        aplicar(cancelarTerminar(estado));
        return;
      case 'si-terminar':
        aplicar(confirmarTerminar(estado));
        return;
    }
  };

  // ---------------------------------------------------------------- toques (pointer) y teclado
  const botonDe = (t: EventTarget | null): HTMLElement | null =>
    t instanceof Element ? t.closest<HTMLElement>('[data-accion]') : null;
  const desactivado = (b: HTMLElement) => b instanceof HTMLButtonElement && b.disabled;

  const alBajar = (e: PointerEvent) => {
    sonidos?.preparar(); // el audio se crea dentro de un gesto del usuario
    if (!e.isPrimary) return;
    toque = null; // un toque nuevo siempre sustituye al anterior (por si aquel se quedó colgado)
    const b = botonDe(e.target);
    if (!b || desactivado(b)) return;
    // «Añadir» no le quita el foco al campo: así el teclado del móvil no se cierra
    if (b.dataset.accion === 'anadir') e.preventDefault();
    toque = { id: e.pointerId, el: b };
  };
  const alSubir = (e: PointerEvent) => {
    if (!toque || e.pointerId !== toque.id) return;
    const b = toque.el;
    toque = null;
    const r = b.getBoundingClientRect();
    const dentro = e.clientX >= r.left && e.clientX <= r.right && e.clientY >= r.top && e.clientY <= r.bottom;
    if (dentro && b.isConnected && !desactivado(b)) accion(b);
  };
  const alCancelar = (e: PointerEvent) => {
    if (toque && e.pointerId === toque.id) toque = null;
  };
  const alTeclear = (e: KeyboardEvent) => {
    if (e.target === input) {
      if (e.key === 'Enter') {
        e.preventDefault();
        anadir();
      }
      return;
    }
    if ((e.key !== 'Enter' && e.key !== ' ') || e.repeat) return;
    const b = botonDe(e.target);
    if (!b || desactivado(b)) return;
    e.preventDefault();
    accion(b);
  };
  const alEscribir = () => {
    if (errorEditor) {
      errorEditor = null;
      editor.querySelector('.mon-editor__error')!.textContent = '';
    }
  };

  return {
    montar(raiz, contexto) {
      ctx = contexto;
      // El botón «Animaciones» del juego manda sobre el ajuste del sistema; sin elegir nada, se sigue el sistema
      const animarGuardado = leerAnimar();
      const reducir = animarGuardado === null ? contexto.reducirMovimiento : !animarGuardado;
      estado = crearPartida({ totalPreguntas: PREGUNTAS.length, reducirMovimiento: reducir });
      el = crearElemento('div', 'mon-juego');
      el.dataset.reducir = String(reducir);
      el.innerHTML = `
        <div class="mon-barra">
          <span class="mon-barra__turno" aria-live="polite"></span>
          <button type="button" class="mon-icono" data-accion="animar" aria-label="Animaciones" aria-pressed="true">${icons.sparkles}</button>
          <button type="button" class="mon-icono" data-accion="sonido" aria-label="Sonido" aria-pressed="true">${icons.sound}</button>
          <button type="button" class="mon-btn mon-btn--secundario mon-btn--chico" data-accion="terminar">Terminar</button>
        </div>
        <p class="mon-texto" aria-live="polite"></p>
        <div class="mon-cuerpo"></div>
        <div class="mon-mesa" hidden></div>
        <div class="mon-pie"></div>
        <div class="mon-capa" hidden>
          <div class="mon-capa__caja" role="dialog" aria-modal="true" aria-labelledby="${idTitulo}"></div>
        </div>`;
      raiz.append(el);
      sonidos = crearSonidos(() => getSettings().sound);
      moneda = crearMoneda3d({ reducirMovimiento: reducir, puedeTirar, alTirar, alPulsar: () => sonidos?.preparar() });
      const pista = crearElemento('p', 'mon-pista', 'Toca la moneda');
      pista.hidden = true;
      moneda.el.prepend(pista);
      q('.mon-mesa').append(moneda.el);
      quitarAjustes = onSettingsChange(() => pintar());
      el.addEventListener('pointerdown', alBajar);
      el.addEventListener('pointerup', alSubir);
      el.addEventListener('pointercancel', alCancelar);
      el.addEventListener('lostpointercapture', alCancelar);
      el.addEventListener('keydown', alTeclear);
      input.addEventListener('input', alEscribir);
      ctx.alPuntuar(0);
      pintar();
    },
    pausar() {
      if (estado.pausado) return;
      estado = pausar(estado);
      toque = null;
      cancelAnimationFrame(raf);
      raf = 0;
      moneda?.congelar();
      pintar();
    },
    reanudar() {
      if (!estado.pausado || !moneda) return;
      const antes = estado;
      estado = reanudar(estado);
      if (antes.fase !== estado.fase) transicion(antes, estado);
      else if (estado.fase === 'moneda') moneda.espera(); // vuelve a medir por si cambió el tamaño
      else if (conMoneda(estado.fase)) moneda.continuar();
      pintar();
      gestionarBucle();
    },
    reiniciar() {
      if (!ctx || !moneda) return;
      cancelAnimationFrame(raf);
      raf = 0;
      estado = reiniciar(estado);
      avisadoFin = false;
      errorEditor = null;
      sorteo = null;
      toque = null;
      golpes = 0;
      input.value = '';
      moneda.congelar();
      ctx.alPuntuar(0);
      pintar();
    },
    destruir() {
      cancelAnimationFrame(raf);
      raf = 0;
      el?.removeEventListener('pointerdown', alBajar);
      el?.removeEventListener('pointerup', alSubir);
      el?.removeEventListener('pointercancel', alCancelar);
      el?.removeEventListener('lostpointercapture', alCancelar);
      el?.removeEventListener('keydown', alTeclear);
      input.removeEventListener('input', alEscribir);
      quitarAjustes?.();
      moneda?.destruir();
      sonidos?.cerrar();
      el?.querySelectorAll<HTMLElement>('*').forEach((n) => n.getAnimations().forEach((a) => a.cancel()));
      el?.remove();
      el = null;
      moneda = null;
      sonidos = null;
      quitarAjustes = null;
      toque = null;
      sorteo = null;
      ctx = null;
    },
  };
};

/** /jugar/moneda abre el juego; /jugar/moneda?banco, el banco de pruebas de la moneda. */
const crearJuego: CrearJuego = () =>
  new URLSearchParams(location.search).has('banco') ? crearBancoPruebas() : crearJuegoCompleto();

export default crearJuego;

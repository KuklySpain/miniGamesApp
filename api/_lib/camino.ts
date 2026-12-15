// Acciones de El Camino del Borracho (docs/Camino-del-Borracho.md).
// Los mapas (tipos de casilla) y los caminos de cada equipo solo los conoce el servidor.
import {
  CONFIG_POR_DEFECTO,
  INICIO,
  PROB_RESORTEO,
  T_AUTOMATICO,
  T_JEFE,
  T_VOTACION,
  aplicarCasilla,
  clave,
  destino,
  elegirLado,
  elegirNorma,
  equipoParaNuevo,
  esFin,
  esSegura,
  generarMapa,
  miembros,
  motivoNoEmpezar,
  normalizarConfig,
  rival,
  salidas,
  sortear,
  type ConfigCamino,
  type Equipo,
  type Lado,
  type Pos,
  type Tipo,
} from '../../src/games/camino/logica.js';
import { db, Fallo, leerSala, mutarJuego, presentes, renovar, rng, soloAnfitrion, type SalaDb } from './admin.js';

export type Fase = 'lobby' | 'votacion' | 'revelada' | 'siesta' | 'fin';

export interface Votacion {
  inicio: number;
  limite: number;
  /** Solo hay una salida: avance automático, sin votar. */
  unico: boolean;
}

export interface Revelada {
  equipo: Equipo;
  tipo: Tipo;
  lado: Lado | 'auto';
  /** La dirección se eligió al azar (empate o sin votos). */
  azar: boolean;
  norma?: string | null;
  /** Trago del jefe: el rival elige a un jugador del equipo que ha pisado la casilla. */
  jefe?: { limite: number; elegido?: string | null; azar?: boolean } | null;
}

export interface Publico {
  config: ConfigCamino;
  partida: number;
  fase: Fase;
  equipos?: Record<string, Equipo>;
  nombres?: Record<string, string>;
  /** Equipo que juega (en «siesta», el que pierde el turno). */
  turno?: Equipo;
  /** Contador de jugadas: cambia en cada votación nueva. */
  jugada?: number;
  votacion?: Votacion | null;
  votos?: Record<string, Lado>;
  revelada?: Revelada | null;
  /** Normas que ha recibido cada equipo. */
  normas?: Partial<Record<Equipo, string[]>>;
  /** Jugadores que beben doble (Trago del jefe). */
  dobles?: Record<string, true>;
  siestas?: Partial<Record<Equipo, true>>;
  ganador?: Equipo | null;
  /** Paso al que llegó cada equipo (solo al acabar). */
  pasos?: Partial<Record<Equipo, number>>;
}

/** Lo que ve cada jugador de su propio equipo: dónde está en su mapa. */
interface Privado {
  pos: Pos;
}

interface Secreto {
  mapas?: Partial<Record<Equipo, Record<string, Tipo>>>;
  /** Casillas recorridas desde Inicio; la última es donde está el equipo. */
  caminos?: Partial<Record<Equipo, Pos[]>>;
}

interface Juego {
  publico?: Publico;
  privado?: Record<string, Privado> | null;
  secreto?: Secreto;
}

const mutar = (codigo: string, fn: (j: Juego) => Juego, permitirVacio = false) =>
  mutarJuego<Juego>(codigo, fn, permitirVacio);

function nuevoPublico(): Publico {
  return { config: normalizarConfig(CONFIG_POR_DEFECTO), partida: 0, fase: 'lobby', equipos: {} };
}

function asignarPendientes(p: Publico, quienes: readonly string[]) {
  p.equipos ??= {};
  for (const uid of quienes) {
    if (!p.equipos[uid]) p.equipos[uid] = equipoParaNuevo(p.equipos, quienes, rng);
  }
}

function enFase(p: Publico | undefined, ...fases: Fase[]): Publico {
  if (!p || !fases.includes(p.fase)) throw new Fallo('fase-incorrecta', 409);
  return p;
}

const caminoDe = (j: Juego, e: Equipo): Pos[] => {
  const c = j.secreto?.caminos?.[e];
  return Array.isArray(c) && c.length ? c : [INICIO];
};
const posDe = (j: Juego, e: Equipo) => caminoDe(j, e).at(-1)!;

/** Cada jugador recibe la posición de su equipo (el rival no la ve). */
function publicarPosiciones(j: Juego) {
  const p = j.publico!;
  j.privado = Object.fromEntries(
    Object.keys(p.nombres ?? {})
      .filter((u) => p.equipos?.[u])
      .map((u) => [u, { pos: posDe(j, p.equipos![u]) }]),
  );
}

/** Empieza la jugada de un equipo: dos cartas boca abajo (o una, si solo hay un camino). */
function entrarTurno(j: Juego, equipo: Equipo, ahora: number) {
  const p = j.publico!;
  const unico = salidas(p.config.niveles, posDe(j, equipo)).length === 1;
  p.fase = 'votacion';
  p.turno = equipo;
  p.jugada = (p.jugada ?? 0) + 1;
  p.votos = {};
  p.revelada = null;
  p.votacion = { inicio: ahora, limite: ahora + (unico ? T_AUTOMATICO : T_VOTACION) * 1000, unico };
}

/** Cierra la votación: revela la carta elegida y aplica su efecto. */
function revelar(j: Juego, enSala: readonly string[], ahora: number) {
  const p = j.publico!;
  const s = (j.secreto ??= {});
  const n = p.config.niveles;
  const equipo = p.turno!;
  const unico = p.votacion?.unico ?? false;
  const { lado, azar } = unico ? { lado: 'izq' as Lado, azar: false } : elegirLado(p.votos ?? {}, rng);
  const camino = caminoDe(j, equipo);
  const pisada = destino(n, camino.at(-1)!, lado)!;
  p.votacion = null;
  s.caminos = { ...(s.caminos ?? {}), [equipo]: [...camino, pisada] };

  if (esFin(n, pisada)) {
    p.fase = 'fin';
    p.ganador = equipo;
    p.revelada = null;
    p.pasos = { [equipo]: 2 * n, [rival(equipo)]: posDe(j, rival(equipo)).f };
    publicarPosiciones(j);
    return;
  }

  const mapa = (s.mapas ??= {})[equipo] ?? (s.mapas[equipo] = generarMapa(n, rng));
  const tipo = mapa[clave(pisada)] ?? sortear(PROB_RESORTEO, rng);
  s.caminos[equipo] = aplicarCasilla(camino, pisada, tipo);
  // Las seguras no cambian; las malas se vuelven a sortear después de pisarlas
  if (!esSegura(tipo)) mapa[clave(pisada)] = sortear(PROB_RESORTEO, rng);

  const r: Revelada = { equipo, tipo, lado: unico ? 'auto' : lado, azar, norma: null, jefe: null };
  if (tipo === 'siesta') p.siestas = { ...(p.siestas ?? {}), [equipo]: true };
  if (tipo === 'norma') {
    const otro = rival(equipo);
    const activas = p.normas?.[otro] ?? [];
    r.norma = elegirNorma(p.config.normas, activas, rng);
    p.normas = { ...(p.normas ?? {}), [otro]: [...activas, r.norma] };
  }
  if (tipo === 'jefe') {
    const victimas = miembros(p.equipos ?? {}, equipo, enSala);
    const eligen = miembros(p.equipos ?? {}, rival(equipo), enSala);
    if (victimas.length <= 1 || !eligen.length) {
      const elegido = victimas.length ? victimas[Math.floor(rng() * victimas.length)] : null;
      r.jefe = { limite: ahora, elegido, azar: victimas.length > 1 };
      if (elegido) p.dobles = { ...(p.dobles ?? {}), [elegido]: true };
    } else {
      r.jefe = { limite: ahora + T_JEFE * 1000, elegido: null };
    }
  }
  p.revelada = r;
  p.fase = 'revelada';
  publicarPosiciones(j);
}

/** ¿Han votado ya todos los jugadores del equipo que juega que siguen en la sala? */
function todosVotaron(p: Publico, enSala: readonly string[]) {
  const equipo = miembros(p.equipos ?? {}, p.turno!, enSala).filter((u) => p.nombres?.[u]);
  return equipo.length > 0 && equipo.every((u) => p.votos?.[u]);
}

/** ¿Está pendiente que el rival elija al jugador del Trago del jefe? */
const jefePendiente = (p: Publico) => p.revelada?.tipo === 'jefe' && p.revelada.jefe != null && !p.revelada.jefe.elegido;

// ---------- Lobby ----------

export async function asignar(codigo: string, uid: string) {
  const sala = await leerSala(codigo);
  if (!sala.jugadores?.[uid]) throw new Fallo('no-participa', 403);
  await mutar(
    codigo,
    (j) => {
      j.publico ??= nuevoPublico();
      if (j.publico.fase !== 'lobby' || j.publico.equipos?.[uid]) return j;
      j.publico.equipos ??= {};
      j.publico.equipos[uid] = equipoParaNuevo(j.publico.equipos, presentes(sala), rng);
      return j;
    },
    true,
  );
}

export async function mover(codigo: string, uid: string, jugador: unknown, equipo: unknown) {
  const sala = await leerSala(codigo);
  soloAnfitrion(sala, uid);
  if (typeof jugador !== 'string' || !sala.jugadores?.[jugador]) throw new Fallo('no-participa');
  if (equipo !== 'naranja' && equipo !== 'verde') throw new Fallo('equipo-invalido');
  await mutar(
    codigo,
    (j) => {
      j.publico ??= nuevoPublico();
      enFase(j.publico, 'lobby');
      j.publico.equipos = { ...(j.publico.equipos ?? {}), [jugador]: equipo };
      return j;
    },
    true,
  );
}

export async function configurar(codigo: string, uid: string, config: unknown) {
  const sala = await leerSala(codigo);
  soloAnfitrion(sala, uid);
  await mutar(
    codigo,
    (j) => {
      j.publico ??= nuevoPublico();
      enFase(j.publico, 'lobby');
      j.publico.config = normalizarConfig(config);
      return j;
    },
    true,
  );
}

export async function iniciar(codigo: string, uid: string) {
  const sala = await leerSala(codigo);
  soloAnfitrion(sala, uid);
  const enSala = presentes(sala);
  const ahora = Date.now();
  await mutar(
    codigo,
    (j) => {
      j.publico ??= nuevoPublico();
      const p = enFase(j.publico, 'lobby');
      asignarPendientes(p, enSala);
      const motivo = motivoNoEmpezar(p.equipos!, enSala);
      if (motivo) throw new Fallo(motivo, 409);
      p.config = normalizarConfig(p.config);
      const n = p.config.niveles;
      p.partida = (p.partida ?? 0) + 1;
      p.nombres = Object.fromEntries(enSala.map((u) => [u, sala.jugadores![u].nombre]));
      p.equipos = Object.fromEntries(enSala.map((u) => [u, p.equipos![u]]));
      p.jugada = 0;
      p.normas = {};
      p.dobles = {};
      p.siestas = {};
      p.ganador = null;
      p.pasos = {};
      // Cada equipo tiene su propio mapa, distinto del del rival
      j.secreto = {
        mapas: { naranja: generarMapa(n, rng), verde: generarMapa(n, rng) },
        caminos: { naranja: [INICIO], verde: [INICIO] },
      };
      entrarTurno(j, rng() < 0.5 ? 'naranja' : 'verde', ahora);
      publicarPosiciones(j);
      return j;
    },
    true,
  );
  await db().ref(`salas/${codigo}/estado`).set('en_juego');
  await renovar(codigo, sala);
}

/** Vuelve al lobby de la misma sala con los mismos equipos («Jugar otra vez»). */
export async function reiniciar(codigo: string, uid: string) {
  const sala = await leerSala(codigo);
  soloAnfitrion(sala, uid);
  const enSala = presentes(sala);
  await mutar(codigo, (j) => {
    const p = j.publico!;
    if (p.fase === 'lobby') return j;
    j.publico = {
      config: p.config,
      partida: p.partida,
      fase: 'lobby',
      equipos: Object.fromEntries(Object.entries(p.equipos ?? {}).filter(([u]) => enSala.includes(u))),
    };
    asignarPendientes(j.publico, enSala);
    j.privado = null;
    j.secreto = {};
    return j;
  });
  await db().ref(`salas/${codigo}/estado`).set('esperando');
  await renovar(codigo, sala);
}

// ---------- Partida ----------

/**
 * Voto de un jugador del equipo que juega: izquierda o derecha. No se puede cambiar.
 * Cuando ya han votado todos, la carta se revela sin esperar al final de los 15 s.
 */
export async function votar(codigo: string, uid: string, lado: unknown) {
  if (lado !== 'izq' && lado !== 'der') throw new Fallo('voto-invalido');
  const sala = await leerSala(codigo);
  const enSala = presentes(sala);
  await mutar(codigo, (j) => {
    const p = enFase(j.publico, 'votacion');
    if (!p.nombres?.[uid] || p.equipos?.[uid] !== p.turno || !sala.jugadores?.[uid]) throw new Fallo('no-es-tu-turno', 403);
    if (p.votacion?.unico) throw new Fallo('voto-invalido');
    if (p.votos?.[uid]) throw new Fallo('ya-votado', 409);
    p.votos = { ...(p.votos ?? {}), [uid]: lado };
    if (todosVotaron(p, enSala)) revelar(j, enSala, Date.now());
    return j;
  });
}

/**
 * Lo pide cualquier móvil cuando cree que ha vencido un plazo (votación o elección del jefe).
 */
export async function tick(codigo: string, uid: string) {
  const sala = await leerSala(codigo);
  if (!sala.jugadores?.[uid]) throw new Fallo('no-participa', 403);
  const enSala = presentes(sala);
  const ahora = Date.now();
  await mutar(codigo, (j) => {
    const p = j.publico;
    if (!p) return j;
    if (p.fase === 'votacion' && p.votacion && (ahora >= p.votacion.limite || (!p.votacion.unico && todosVotaron(p, enSala)))) {
      revelar(j, enSala, ahora);
    }
    else if (p.fase === 'revelada' && jefePendiente(p) && ahora >= p.revelada!.jefe!.limite) {
      const victimas = miembros(p.equipos ?? {}, p.revelada!.equipo, enSala);
      const elegido = victimas.length ? victimas[Math.floor(rng() * victimas.length)] : null;
      p.revelada!.jefe = { ...p.revelada!.jefe!, elegido, azar: true };
      if (elegido) p.dobles = { ...(p.dobles ?? {}), [elegido]: true };
    }
    return j;
  });
}

/** Casilla segura: el mismo equipo sigue jugando con las dos cartas siguientes. */
export async function seguir(codigo: string, uid: string) {
  const sala = await leerSala(codigo);
  await mutar(codigo, (j) => {
    const p = enFase(j.publico, 'revelada');
    const r = p.revelada!;
    if (!esSegura(r.tipo)) throw new Fallo('fase-incorrecta', 409);
    if (p.equipos?.[uid] !== r.equipo && sala.anfitrion !== uid) throw new Fallo('no-es-tu-turno', 403);
    entrarTurno(j, r.equipo, Date.now());
    return j;
  });
}

/** Trago del jefe: un jugador del equipo rival elige a quién del otro equipo le toca beber doble. */
export async function jefe(codigo: string, uid: string, jugador: unknown) {
  const sala = await leerSala(codigo);
  const enSala = presentes(sala);
  await mutar(codigo, (j) => {
    const p = enFase(j.publico, 'revelada');
    if (!jefePendiente(p)) throw new Fallo('fase-incorrecta', 409);
    const r = p.revelada!;
    if (p.equipos?.[uid] !== rival(r.equipo)) throw new Fallo('no-es-tu-turno', 403);
    if (typeof jugador !== 'string' || p.equipos?.[jugador] !== r.equipo || !enSala.includes(jugador)) {
      throw new Fallo('voto-invalido');
    }
    r.jefe = { ...r.jefe!, elegido: jugador, azar: false };
    p.dobles = { ...(p.dobles ?? {}), [jugador]: true };
    return j;
  });
}

/**
 * El anfitrión pasa el turno al otro equipo (tras una casilla mala o una siesta).
 * Si ese equipo tiene una Siesta pendiente, la pierde y el turno vuelve a quien lo pasó.
 */
export async function pasar(codigo: string, uid: string) {
  const sala = await leerSala(codigo);
  soloAnfitrion(sala, uid);
  await mutar(codigo, (j) => {
    const p = enFase(j.publico, 'revelada', 'siesta');
    if (p.fase === 'revelada' && (esSegura(p.revelada!.tipo) || jefePendiente(p))) throw new Fallo('fase-incorrecta', 409);
    const siguiente = rival(p.turno!);
    if (p.siestas?.[siguiente]) {
      delete p.siestas[siguiente];
      p.fase = 'siesta';
      p.turno = siguiente;
      p.revelada = null;
      p.votacion = null;
      p.votos = {};
    } else {
      entrarTurno(j, siguiente, Date.now());
    }
    return j;
  });
  await renovar(codigo, sala);
}

/** Alguien ha salido o ha sido expulsado (ya no está en la sala). */
export async function alSalir(codigo: string, sala: SalaDb, objetivo: string) {
  const enSala = presentes(sala).filter((u) => u !== objetivo);
  await mutar(codigo, (j) => {
    const p = j.publico;
    if (!p) return j;
    if (p.fase === 'lobby') {
      delete p.equipos?.[objetivo];
      return j;
    }
    if (j.privado) delete j.privado[objetivo];
    if (p.votos) delete p.votos[objetivo];
    if (p.fase === 'votacion' && p.votacion && !p.votacion.unico && todosVotaron(p, enSala)) revelar(j, enSala, Date.now());
    return j;
  });
}

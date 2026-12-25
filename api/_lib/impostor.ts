// Acciones de El Impostor (docs/juego-impostor.md). Todo se decide aquí, nunca en el móvil.
import { createRequire } from 'node:module';
import {
  normalizarConfig,
  repartir,
  recontar,
  comprobarVictoria,
  elegirPalabra,
  quienEmpieza,
  CONFIG_POR_DEFECTO,
  MIN_JUGADORES,
  MAX_JUGADORES,
  type ConfigImpostor,
  type Rol,
  type Ganador,
} from '../../src/games/impostor/logica.js';
import { db, Fallo, leerSala, mutarJuego, presentes, renovar, rng, soloAnfitrion, type SalaDb } from './admin.js';

const require = createRequire(import.meta.url);
const PALABRAS: { palabra: string; pista: string }[] = require('../../src/data/impostor-palabras.json').palabras;

export type Fase = 'lobby' | 'roles' | 'ronda' | 'resultado' | 'intento' | 'fin' | 'revelado';
type Marcas = Record<string, true>;

export interface Resultado {
  eliminado: string;
  nombre: string;
  eraImpostor: boolean;
  empate: boolean;
  ultimoIntento: boolean;
  quedan: number;
  /** Resultado del último intento, cuando ya se ha resuelto. */
  intento?: 'acertado' | 'fallado';
}

/**
 * Impostor eliminado que está diciendo la palabra en voz alta. Mientras tanto nadie ve la palabra:
 * se revela al terminar la partida. «siFalla» es quien gana si falla (null: la partida sigue).
 */
export interface Intento {
  uid: string;
  nombre: string;
  siFalla: Ganador | null;
}

export interface Final {
  ganador: Ganador | null;
  motivo: 'votacion' | 'revelado' | 'abandono' | 'intento';
  palabra: string;
  pista: string;
  roles: Record<string, Rol>;
  /** Ya no se usa: el intento se resuelve antes de terminar (fase «intento»). */
  pendienteIntento: string | null;
}

/** Lo que ven todos los jugadores de la sala. */
export interface Publico {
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

/** Solo lo lee su dueño, y se borra al ocultar el rol. */
interface Privado {
  rol: Rol;
  palabra?: string;
  pista?: string;
  companeros?: Record<string, string>;
}

/** Nadie lo lee desde el móvil. */
interface Secreto {
  palabra: string;
  pista: string;
  roles: Record<string, Rol>;
  votos?: Record<string, string>;
  usadas?: number[];
}

interface Juego {
  publico?: Publico;
  privado?: Record<string, Privado> | null;
  secreto?: Secreto;
}

const claves = (m?: Marcas | null) => Object.keys(m ?? {});

const mutar = (codigo: string, fn: (j: Juego) => Juego, permitirVacio = false) =>
  mutarJuego<Juego>(codigo, fn, permitirVacio);

/** Vivos que siguen en la sala: quien se va cuenta como eliminado. */
const vivosPresentes = (p: Publico, sala: SalaDb, excluir?: string) =>
  claves(p.vivos).filter((uid) => uid !== excluir && sala.jugadores?.[uid]);

function terminar(j: Juego, ganador: Ganador | null, motivo: Final['motivo']) {
  const p = j.publico!;
  const s = j.secreto!;
  p.fase = motivo === 'revelado' ? 'revelado' : 'fin';
  p.intento = null;
  p.final = { ganador, motivo, palabra: s.palabra, pista: s.pista, roles: s.roles, pendienteIntento: null };
  p.votaron = {};
  j.privado = null; // ya no hace falta ocultar nada
  delete s.votos;
}

/** Cuenta los votos cuando han votado todos los vivos presentes. */
function resolverSiCompleto(j: Juego, vivos: string[]) {
  const p = j.publico!;
  const s = j.secreto!;
  if (p.fase !== 'ronda' || !vivos.length || !vivos.every((uid) => p.votaron?.[uid])) return;
  const r = recontar(s.votos ?? {}, vivos, rng);
  const eraImpostor = s.roles[r.eliminado] === 'impostor';
  const quedan = vivos.filter((uid) => uid !== r.eliminado);
  delete p.vivos![r.eliminado];
  delete s.votos; // los votos individuales no se guardan más allá del recuento
  p.votaron = {};
  p.resultado = {
    eliminado: r.eliminado,
    nombre: p.nombres?.[r.eliminado] ?? '',
    eraImpostor,
    empate: r.empate,
    ultimoIntento: p.config.ultimoIntento && eraImpostor,
    quedan: quedan.length,
  };
  const ganador = comprobarVictoria(s.roles, quedan);
  if (p.resultado.ultimoIntento && ganador !== 'impostores') {
    // Primero el intento, sin revelar la palabra; el anfitrión dice si ha acertado
    p.fase = 'intento';
    p.intento = { uid: r.eliminado, nombre: p.resultado.nombre, siFalla: ganador };
    // La palabra, para comprobar el intento: solo a los que no son impostores (nunca al que adivina)
    j.privado = Object.fromEntries(
      claves(p.participantes)
        .filter((u) => s.roles[u] === 'jugador')
        .map((u) => [u, { rol: 'jugador' as Rol, palabra: s.palabra, ...(p.config.pista && { pista: s.pista }) }]),
    );
  } else if (ganador) {
    terminar(j, ganador, 'votacion');
  } else {
    p.fase = 'resultado';
  }
}

/** Cierra el último intento: si acierta ganan los impostores; si falla, gana quien tocara o sigue la partida. */
function cerrarIntento(j: Juego, acertado: boolean) {
  const p = j.publico!;
  const it = p.intento!;
  if (p.resultado) p.resultado = { ...p.resultado, ultimoIntento: false, intento: acertado ? 'acertado' : 'fallado' };
  if (acertado) terminar(j, 'impostores', 'intento');
  else if (it.siFalla) terminar(j, it.siFalla, 'votacion');
  else {
    p.fase = 'resultado';
    p.intento = null;
    j.privado = null; // la partida sigue: la palabra vuelve a estar oculta
  }
}

// ---------- Acciones ----------

export async function configurar(codigo: string, uid: string, config: unknown) {
  const sala = await leerSala(codigo);
  soloAnfitrion(sala, uid);
  await mutar(
    codigo,
    (j) => {
      if (j.publico && j.publico.fase !== 'lobby') throw new Fallo('ya-empezada', 409);
      j.publico = { ...(j.publico ?? { partida: 0, fase: 'lobby', ronda: 0 }), config: normalizarConfig(config) };
      return j;
    },
    true,
  );
}

/** Empezar (desde el lobby) o reiniciar (tras revelar o terminar), con la misma configuración. */
export async function iniciar(codigo: string, uid: string) {
  const sala = await leerSala(codigo);
  soloAnfitrion(sala, uid);
  const jugadores = presentes(sala);
  if (jugadores.length < MIN_JUGADORES) throw new Fallo('pocos-jugadores');
  if (jugadores.length > MAX_JUGADORES) throw new Fallo('demasiados-jugadores');
  const nombres = Object.fromEntries(jugadores.map((id) => [id, sala.jugadores![id].nombre]));

  await mutar(
    codigo,
    (j) => {
      const previo = j.publico;
      if (previo && !['lobby', 'fin', 'revelado'].includes(previo.fase)) throw new Fallo('ya-empezada', 409);
      const config = normalizarConfig(previo?.config ?? CONFIG_POR_DEFECTO, jugadores.length);
      const roles = repartir(jugadores, config, rng);
      const { indice, usadas } = elegirPalabra(PALABRAS.length, j.secreto?.usadas ?? [], rng);
      const { palabra, pista } = PALABRAS[indice];
      const impostores = jugadores.filter((id) => roles[id] === 'impostor');

      const privado: Record<string, Privado> = {};
      for (const id of jugadores) {
        if (roles[id] === 'impostor') {
          const companeros = config.seConocen
            ? Object.fromEntries(impostores.filter((o) => o !== id).map((o) => [o, nombres[o]]))
            : {};
          privado[id] = { rol: 'impostor', ...(config.pista && { pista }), ...(Object.keys(companeros).length && { companeros }) };
        } else {
          privado[id] = { rol: 'jugador', palabra, ...(config.pista && { pista }) };
        }
      }
      const todos = Object.fromEntries(jugadores.map((id) => [id, true])) as Marcas;
      return {
        publico: {
          config,
          partida: (previo?.partida ?? 0) + 1,
          fase: 'roles',
          ronda: 0,
          nombres,
          participantes: todos,
          vivos: { ...todos },
          vistos: {},
          votaron: {},
          empieza: null,
          resultado: null,
          final: null,
        },
        privado,
        secreto: { palabra, pista, roles, usadas },
      };
    },
    true,
  );
  await db().ref(`salas/${codigo}/estado`).set('en_juego');
  await renovar(codigo, sala);
}

/** «Entendido, ocultar»: borra el rol del móvil del jugador para siempre. */
export async function ocultarRol(codigo: string, uid: string) {
  await mutar(codigo, (j) => {
    const p = j.publico!;
    if (!p.participantes?.[uid]) throw new Fallo('no-participa', 403);
    p.vistos = { ...(p.vistos ?? {}), [uid]: true };
    if (j.privado) delete j.privado[uid];
    return j;
  });
}

export async function siguienteRonda(codigo: string, uid: string) {
  const sala = await leerSala(codigo);
  soloAnfitrion(sala, uid);
  await mutar(codigo, (j) => {
    const p = j.publico!;
    if (p.fase !== 'roles' && p.fase !== 'resultado') throw new Fallo('fase-incorrecta', 409);
    const vivos = vivosPresentes(p, sala);
    if (p.fase === 'roles' && !vivos.every((id) => p.vistos?.[id])) throw new Fallo('faltan-roles', 409);
    const ganador = comprobarVictoria(j.secreto!.roles, vivos);
    if (ganador) {
      terminar(j, ganador, 'abandono');
      return j;
    }
    p.fase = 'ronda';
    p.ronda += 1;
    p.votaron = {};
    p.resultado = null;
    p.empieza = quienEmpieza(vivos, rng);
    delete j.secreto!.votos;
    return j;
  });
  await renovar(codigo, sala);
}

/** El anfitrión dice si el impostor eliminado ha acertado la palabra. */
export async function resolverIntento(codigo: string, uid: string, acertado: unknown) {
  if (typeof acertado !== 'boolean') throw new Fallo('accion-invalida');
  const sala = await leerSala(codigo);
  soloAnfitrion(sala, uid);
  await mutar(codigo, (j) => {
    if (j.publico?.fase !== 'intento' || !j.publico.intento) throw new Fallo('fase-incorrecta', 409);
    cerrarIntento(j, acertado);
    return j;
  });
}

export async function votar(codigo: string, uid: string, objetivo: unknown) {
  const sala = await leerSala(codigo);
  await mutar(codigo, (j) => {
    const p = j.publico!;
    if (p.fase !== 'ronda') throw new Fallo('fase-incorrecta', 409);
    const vivos = vivosPresentes(p, sala);
    if (!vivos.includes(uid)) throw new Fallo('no-puede-votar', 403);
    if (typeof objetivo !== 'string' || objetivo === uid || !vivos.includes(objetivo)) throw new Fallo('voto-invalido');
    if (p.votaron?.[uid]) throw new Fallo('ya-votado', 409);
    j.secreto!.votos = { ...(j.secreto!.votos ?? {}), [uid]: objetivo };
    p.votaron = { ...(p.votaron ?? {}), [uid]: true };
    resolverSiCompleto(j, vivos);
    return j;
  });
}

/** Alguien ha salido o ha sido expulsado (ya no está en la sala). Durante la partida cuenta como eliminado. */
export async function alSalir(codigo: string, sala: SalaDb, objetivo: string) {
  if (sala.estado !== 'en_juego') return;

  await mutar(codigo, (j) => {
    const p = j.publico;
    if (!p || !p.participantes?.[objetivo] || !['roles', 'ronda', 'resultado', 'intento'].includes(p.fase)) return j;
    if (p.fase === 'intento') {
      // Si se va quien tenía el intento, cuenta como fallado; si se va otro, se decide después
      delete p.vivos?.[objetivo];
      if (j.privado) delete j.privado[objetivo];
      if (p.intento?.uid === objetivo) cerrarIntento(j, false);
      return j;
    }
    delete p.vivos?.[objetivo];
    delete p.votaron?.[objetivo];
    if (j.privado) delete j.privado[objetivo];
    if (j.secreto?.votos) delete j.secreto.votos[objetivo];
    const vivos = vivosPresentes(p, sala, objetivo);
    const ganador = comprobarVictoria(j.secreto!.roles, vivos);
    if (ganador) terminar(j, ganador, 'abandono');
    else resolverSiCompleto(j, vivos); // por si era el último voto que faltaba
    return j;
  });
}

export async function revelar(codigo: string, uid: string) {
  const sala = await leerSala(codigo);
  soloAnfitrion(sala, uid);
  await mutar(codigo, (j) => {
    if (!['roles', 'ronda', 'resultado', 'intento'].includes(j.publico!.fase)) throw new Fallo('fase-incorrecta', 409);
    terminar(j, null, 'revelado');
    return j;
  });
}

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

export type Fase = 'lobby' | 'roles' | 'ronda' | 'resultado' | 'fin' | 'revelado';
type Marcas = Record<string, true>;

export interface Resultado {
  eliminado: string;
  nombre: string;
  eraImpostor: boolean;
  empate: boolean;
  ultimoIntento: boolean;
  quedan: number;
}

export interface Final {
  ganador: Ganador | null;
  motivo: 'votacion' | 'revelado' | 'abandono';
  palabra: string;
  pista: string;
  roles: Record<string, Rol>;
  /**
   * Último impostor eliminado con último intento pendiente (lo resuelve el grupo de palabra).
   * Mientras tanto «palabra» y «pista» van vacías: los jugadores las reciben en su privado
   * y los impostores no las ven: se lo dicen los demás en voz alta.
   */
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

function terminar(j: Juego, ganador: Ganador | null, motivo: Final['motivo'], pendienteIntento: string | null = null) {
  const p = j.publico!;
  const s = j.secreto!;
  p.fase = motivo === 'revelado' ? 'revelado' : 'fin';
  const oculta = pendienteIntento != null;
  p.final = { ganador, motivo, palabra: oculta ? '' : s.palabra, pista: oculta ? '' : s.pista, roles: s.roles, pendienteIntento };
  p.votaron = {};
  // Con intento pendiente, la palabra solo llega a quien no es impostor; si no, ya no hace falta ocultar nada
  j.privado = oculta
    ? Object.fromEntries(
        claves(p.participantes)
          .filter((u) => s.roles[u] === 'jugador')
          .map((u) => [u, { rol: 'jugador' as Rol, palabra: s.palabra, pista: s.pista }]),
      )
    : null;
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
  if (ganador) {
    const pendiente = ganador === 'jugadores' && p.resultado.ultimoIntento ? r.eliminado : null;
    terminar(j, ganador, 'votacion', pendiente);
  } else {
    p.fase = 'resultado';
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

/**
 * Tras revelar o terminar: vuelve a la sala de espera con la misma configuración.
 * Allí el anfitrión puede cambiar los ajustes, esperar a que entren más jugadores y empezar otra.
 */
export async function reiniciar(codigo: string, uid: string) {
  const sala = await leerSala(codigo);
  soloAnfitrion(sala, uid);
  await mutar(codigo, (j) => {
    const p = j.publico;
    if (!p || !['fin', 'revelado'].includes(p.fase)) throw new Fallo('fase-incorrecta', 409);
    j.publico = { config: p.config, partida: p.partida, fase: 'lobby', ronda: 0 };
    j.privado = null;
    j.secreto = { usadas: j.secreto?.usadas ?? [] } as Secreto; // no repetir palabras en la misma sala
    return j;
  });
  await db().ref(`salas/${codigo}/estado`).set('esperando');
  await renovar(codigo, sala);
}

/** Empezar desde la sala de espera (también tras reiniciar), con la configuración guardada. */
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
    if (!p || !p.participantes?.[objetivo] || !['roles', 'ronda', 'resultado'].includes(p.fase)) return j;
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
    if (!['roles', 'ronda', 'resultado'].includes(j.publico!.fase)) throw new Fallo('fase-incorrecta', 409);
    terminar(j, null, 'revelado');
    return j;
  });
}

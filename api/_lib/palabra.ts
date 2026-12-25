// Acciones de Palabra Prohibida (docs/juego-PalabraProhibida.md). Tiempo, cartas y puntos se deciden aquí.
import { createRequire } from 'node:module';
import {
  CONFIG_POR_DEFECTO,
  T_CUENTA,
  T_ELECCION,
  aplicarCarta,
  disponibles,
  elegirDescriptor,
  equipoParaNuevo,
  ganador,
  miembros,
  motivoNoEmpezar,
  normalizarConfig,
  puntosCarta,
  rival,
  siguienteCarta,
  tiposEnJuego,
  totalTurnos,
  turnoInfo,
  type ConfigPalabra,
  type Equipo,
  type Jugada,
  type TipoCarta,
} from '../../src/games/palabra/logica.js';
import { db, Fallo, leerSala, mutarJuego, presentes, renovar, rng, soloAnfitrion, type SalaDb } from './admin.js';

interface Carta {
  palabra: string;
  prohibidas?: string[]; // las de mímica no tienen: no se puede decir ninguna palabra
}
const require = createRequire(import.meta.url);
const CARTAS: Record<TipoCarta, Carta[]> = require('../../src/data/palabra-cartas.json');

/** Referencia a una tarjeta: «tipo:índice», p. ej. «media:42». */
type RefCarta = string;
/** null si la tarjeta ya no existe (sala abierta con una versión anterior). */
function leerRef(ref: RefCarta): { tipo: TipoCarta; carta: Carta } | null {
  const [tipo, i] = ref.split(':') as [TipoCarta, string];
  const carta = CARTAS[tipo]?.[Number(i)];
  return carta ? { tipo, carta } : null;
}
/** Los mazos se guardan como «12,5,301»: ocupan mucho menos que una lista y se escriben en cada tarjeta. */
const leerMazo = (tipo: TipoCarta, mazo: unknown) =>
  (typeof mazo === 'string' && mazo ? mazo.split(',').map(Number) : []).filter((i) => CARTAS[tipo][i]);
type Anotada = { palabra: string; jugada: Jugada; valor: number; tipo: TipoCarta };

/** Margen para la latencia: un toque justo al acabar el tiempo todavía cuenta. */
const MARGEN = 800;
/** Si el descriptor lleva este tiempo sin conexión, su turno termina. */
const DESCONEXION_DESCRIPTOR = 10_000;

export type Fase = 'lobby' | 'eleccion' | 'listo' | 'turno' | 'resumen' | 'marcador' | 'fin';
type Marcas = Record<string, true>;

export interface Turno {
  inicio: number;
  fin: number;
  puntos: number;
  pasos: number;
  cartas: number;
}

export interface Resumen {
  descriptor: string | null;
  equipo: Equipo;
  ronda: number;
  puntos: number;
  jugadas?: Anotada[];
  motivo: 'tiempo' | 'desconexion' | 'sin-jugadores';
}

export interface Publico {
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
  turno?: Turno | null;
  resumen?: Resumen | null;
  puntos?: Partial<Record<Equipo, Record<string, number>>>;
  ganador?: Equipo | 'empate' | null;
}

/** La tarjeta en juego: solo para el descriptor y el equipo rival. */
interface Privado {
  carta: { palabra: string; prohibidas: string[]; tipo: TipoCarta; puntos: number };
}

interface Secreto {
  /** Un mazo por tipo de tarjeta, con los índices que quedan por salir: «12,5,301». */
  mazos?: Record<string, string>;
  ultima?: RefCarta | null;
  carta?: RefCarta | null;
  jugadas?: Anotada[];
}

interface Juego {
  publico?: Publico;
  privado?: Record<string, Privado> | null;
  secreto?: Secreto;
}

const marcas = (uids: readonly string[]) => Object.fromEntries(uids.map((u) => [u, true])) as Marcas;
const mutar = (codigo: string, fn: (j: Juego) => Juego, permitirVacio = false) =>
  mutarJuego<Juego>(codigo, fn, permitirVacio);

function nuevoPublico(): Publico {
  return { config: { ...CONFIG_POR_DEFECTO }, partida: 0, fase: 'lobby', equipos: {} };
}

/** Mete en un equipo a los presentes que aún no tienen uno, equilibrando. */
function asignarPendientes(p: Publico, quienes: readonly string[]) {
  p.equipos ??= {};
  for (const uid of quienes) {
    if (!p.equipos[uid]) p.equipos[uid] = equipoParaNuevo(p.equipos, quienes, rng);
  }
}

function cartaActual(j: Juego): { tipo: TipoCarta; carta: Carta } | null {
  const ref = j.secreto?.carta;
  return typeof ref === 'string' ? leerRef(ref) : null;
}

/** Saca carta nueva y se la envía solo al descriptor y al equipo rival. */
function repartirCarta(j: Juego, enSala: readonly string[]) {
  const p = j.publico!;
  const tipos = tiposEnJuego(p.config);
  // Primero el tipo, todos con la misma probabilidad; después, la siguiente tarjeta de su mazo
  const tipo = tipos[Math.floor(rng() * tipos.length)];
  j.secreto ??= {};
  const s = j.secreto;
  s.mazos ??= {};
  const [tipoUltima, iUltima] = (s.ultima ?? '').split(':');
  const { carta: i, mazo } = siguienteCarta(
    leerMazo(tipo, s.mazos[tipo]),
    CARTAS[tipo].map((_, n) => n),
    tipoUltima === tipo ? Number(iUltima) : null,
    rng,
  );
  s.mazos[tipo] = mazo.join(',');
  s.carta = `${tipo}:${i}`;
  s.ultima = s.carta;
  const carta = CARTAS[tipo][i];
  const datos: Privado = {
    carta: { palabra: carta.palabra, prohibidas: carta.prohibidas ?? [], tipo, puntos: puntosCarta(p.config, tipo) },
  };
  const ven = [p.elegido!, ...miembros(p.equipos ?? {}, rival(p.equipo!), enSala)];
  j.privado = Object.fromEntries(ven.map((uid) => [uid, datos]));
}

/** Cierra el turno: suma los puntos, guarda el resumen y retira la tarjeta de los móviles. */
function cerrarTurno(j: Juego, motivo: Resumen['motivo']) {
  const p = j.publico!;
  const s = (j.secreto ??= {});
  const jugadas = [...(s.jugadas ?? [])];
  const enPantalla = cartaActual(j);
  if (enPantalla) jugadas.push({ palabra: enPantalla.carta.palabra, jugada: 'tiempo', valor: 0, tipo: enPantalla.tipo });
  const puntos = p.turno?.puntos ?? 0;
  const ronda = p.ronda!;
  const equipo = p.equipo!;
  p.puntos ??= {};
  p.puntos[equipo] = { ...(p.puntos[equipo] ?? {}), [`r${ronda}`]: (p.puntos[equipo]?.[`r${ronda}`] ?? 0) + puntos };
  p.resumen = { descriptor: p.elegido ?? null, equipo, ronda, puntos, jugadas, motivo };
  p.fase = 'resumen';
  p.limite = null;
  p.turno = null;
  p.votos = {};
  j.privado = null;
  s.carta = null;
  s.jugadas = [];
}

/** Prepara la elección del descriptor del turno p.t. */
function entrarEleccion(j: Juego, enSala: readonly string[], ahora: number) {
  const p = j.publico!;
  const { ronda, equipo } = turnoInfo(p.t ?? 0);
  p.ronda = ronda;
  p.equipo = equipo;
  p.votos = {};
  p.elegido = null;
  p.turno = null;
  p.resumen = null;
  const equipoEnSala = miembros(p.equipos ?? {}, equipo, enSala);
  if (!equipoEnSala.length) return cerrarTurno(j, 'sin-jugadores');
  const d = disponibles(equipoEnSala, p.jugaron?.[equipo], p.saltados);
  if (d.nuevoCiclo) p.jugaron = { ...(p.jugaron ?? {}), [equipo]: {} };
  p.candidatos = marcas(d.lista);
  if (d.lista.length === 1) return pasarAListo(j, d.lista[0]);
  // Al azar: sin votación, entre quienes aún no han jugado en este ciclo
  if (p.config.azar) return pasarAListo(j, d.lista[Math.floor(rng() * d.lista.length)]);
  p.fase = 'eleccion';
  p.limite = ahora + T_ELECCION * 1000;
}

function pasarAListo(j: Juego, elegido: string) {
  const p = j.publico!;
  p.elegido = elegido;
  p.fase = 'listo';
  p.limite = null; // sin prisa: se espera a que pulse «Listo» (solo se cambia si sale de la sala)
}

function resolverEleccion(j: Juego) {
  const p = j.publico!;
  pasarAListo(j, elegirDescriptor(p.votos ?? {}, Object.keys(p.candidatos ?? {}), rng));
}

/** ¿Han votado ya todos los del equipo que siguen en la sala? */
function todosVotaron(p: Publico, enSala: readonly string[]) {
  const equipo = miembros(p.equipos ?? {}, p.equipo!, enSala);
  return equipo.length > 0 && equipo.every((u) => p.votos?.[u]);
}

function enFase(p: Publico | undefined, ...fases: Fase[]): Publico {
  if (!p || !fases.includes(p.fase)) throw new Fallo('fase-incorrecta', 409);
  return p;
}

function deEquipo(p: Publico, uid: string): Equipo {
  const e = p.equipos?.[uid];
  if (!e) throw new Fallo('no-participa', 403);
  return e;
}

// ---------- Lobby ----------

/** Cada móvil pide equipo al entrar: va al que tiene menos gente. */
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
  if (equipo !== 'rojo' && equipo !== 'azul') throw new Fallo('equipo-invalido');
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
      p.partida = (p.partida ?? 0) + 1;
      p.nombres = Object.fromEntries(enSala.map((u) => [u, sala.jugadores![u].nombre]));
      p.equipos = Object.fromEntries(enSala.map((u) => [u, p.equipos![u]]));
      p.t = 0;
      p.jugaron = {};
      p.saltados = {};
      p.puntos = {};
      p.ganador = null;
      j.secreto = { ...(j.secreto ?? {}), carta: null, jugadas: [] };
      j.privado = null;
      entrarEleccion(j, enSala, ahora);
      return j;
    },
    true,
  );
  await db().ref(`salas/${codigo}/estado`).set('en_juego');
  await renovar(codigo, sala);
}

/** Vuelve al lobby de la misma sala, con los mismos equipos: se pueden mover y cambiar los ajustes. */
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
    j.secreto = { mazos: j.secreto?.mazos, ultima: j.secreto?.ultima ?? null };
    return j;
  });
  await db().ref(`salas/${codigo}/estado`).set('esperando');
  await renovar(codigo, sala);
}

// ---------- Partida ----------

export async function votar(codigo: string, uid: string, candidato: unknown) {
  const sala = await leerSala(codigo);
  const enSala = presentes(sala);
  await mutar(codigo, (j) => {
    const p = enFase(j.publico, 'eleccion');
    if (deEquipo(p, uid) !== p.equipo || !enSala.includes(uid)) throw new Fallo('no-es-tu-turno', 403);
    if (typeof candidato !== 'string' || !p.candidatos?.[candidato]) throw new Fallo('voto-invalido');
    if (p.votos?.[uid]) throw new Fallo('ya-votado', 409);
    p.votos = { ...(p.votos ?? {}), [uid]: candidato };
    if (todosVotaron(p, enSala)) resolverEleccion(j);
    return j;
  });
}

export async function listo(codigo: string, uid: string) {
  const sala = await leerSala(codigo);
  const enSala = presentes(sala);
  await mutar(codigo, (j) => {
    const p = enFase(j.publico, 'listo');
    if (p.elegido !== uid) throw new Fallo('no-eres-el-elegido', 403);
    const ahora = Date.now();
    const inicio = ahora + T_CUENTA * 1000;
    p.fase = 'turno';
    p.limite = null;
    p.turno = { inicio, fin: inicio + p.config.tiempo * 1000, puntos: 0, pasos: p.config.pasos, cartas: 0 };
    p.jugaron = { ...(p.jugaron ?? {}), [p.equipo!]: { ...(p.jugaron?.[p.equipo!] ?? {}), [uid]: true } };
    j.secreto = { ...(j.secreto ?? {}), jugadas: [] };
    repartirCarta(j, enSala);
    return j;
  });
  await renovar(codigo, sala);
}

/** Acierto (deslizar a la izquierda) o pasar (a la derecha). Solo el descriptor y dentro de tiempo. */
export async function carta(codigo: string, uid: string, accion: unknown) {
  if (accion !== 'acierto' && accion !== 'pasar') throw new Fallo('accion-invalida');
  const sala = await leerSala(codigo);
  const enSala = presentes(sala);
  await mutar(codigo, (j) => {
    const p = enFase(j.publico, 'turno');
    if (p.elegido !== uid) throw new Fallo('no-eres-el-descriptor', 403);
    const ahora = Date.now();
    const t = p.turno!;
    if (ahora < t.inicio - MARGEN) throw new Fallo('aun-no', 409);
    if (ahora > t.fin + MARGEN) throw new Fallo('tiempo-agotado', 409);
    const actual = cartaActual(j);
    if (!actual) throw new Fallo('sin-carta', 409);
    const r = aplicarCarta(t, accion, puntosCarta(p.config, actual.tipo));
    t.puntos = r.puntos;
    t.pasos = r.pasos;
    t.cartas += 1;
    const anotada: Anotada = { palabra: actual.carta.palabra, jugada: r.jugada, valor: r.valor, tipo: actual.tipo };
    j.secreto!.jugadas = [...(j.secreto!.jugadas ?? []), anotada];
    repartirCarta(j, enSala);
    return j;
  });
}

/**
 * Lo pide cualquier móvil de la sala cuando cree que ha vencido un plazo
 * (votación, «Listo», fin del turno) o el descriptor lleva un rato sin conexión.
 * El servidor comprueba la hora él mismo; si aún no toca, no cambia nada.
 */
export async function tick(codigo: string, uid: string) {
  const sala = await leerSala(codigo);
  if (!sala.jugadores?.[uid]) throw new Fallo('no-participa', 403);
  const enSala = presentes(sala);
  const ahora = Date.now();
  await mutar(codigo, (j) => {
    const p = j.publico;
    if (!p) return j;
    const vencido = p.limite != null && ahora >= p.limite;
    if (p.fase === 'eleccion' && (vencido || todosVotaron(p, enSala))) {
      // Si el elegido ya no está, se vuelve a elegir
      for (const c of Object.keys(p.candidatos ?? {})) if (!enSala.includes(c)) delete p.candidatos![c];
      if (!Object.keys(p.candidatos ?? {}).length) entrarEleccion(j, enSala, ahora);
      else resolverEleccion(j);
    } else if (p.fase === 'listo' && (vencido || !enSala.includes(p.elegido!))) {
      // El elegido ya no está en la sala (o una partida antigua con plazo): se elige a otro sin él
      p.saltados = { ...(p.saltados ?? {}), [p.elegido!]: true };
      entrarEleccion(j, enSala, ahora);
    } else if (p.fase === 'turno') {
      const d = sala.jugadores?.[p.elegido!];
      const desconectado =
        !d || (d.conectado === false && ahora - (d.cambio ?? 0) > DESCONEXION_DESCRIPTOR);
      if (ahora >= p.turno!.fin) cerrarTurno(j, 'tiempo');
      else if (desconectado) cerrarTurno(j, 'desconexion');
    }
    return j;
  });
}

export async function continuar(codigo: string, uid: string) {
  const sala = await leerSala(codigo);
  soloAnfitrion(sala, uid);
  await mutar(codigo, (j) => {
    const p = enFase(j.publico, 'resumen');
    if ((p.t ?? 0) + 1 >= totalTurnos(p.config.rondas)) {
      p.fase = 'fin';
      p.ganador = ganador(p.puntos ?? {});
    } else {
      p.fase = 'marcador';
    }
    return j;
  });
}

export async function siguiente(codigo: string, uid: string) {
  const sala = await leerSala(codigo);
  soloAnfitrion(sala, uid);
  const enSala = presentes(sala);
  await mutar(codigo, (j) => {
    const p = enFase(j.publico, 'marcador');
    p.t = (p.t ?? 0) + 1;
    p.saltados = {};
    entrarEleccion(j, enSala, Date.now());
    return j;
  });
  await renovar(codigo, sala);
}

/** Alguien ha salido o ha sido expulsado (ya no está en la sala). */
export async function alSalir(codigo: string, sala: SalaDb, objetivo: string) {
  const enSala = presentes(sala).filter((u) => u !== objetivo);
  const ahora = Date.now();
  await mutar(codigo, (j) => {
    const p = j.publico;
    if (!p) return j;
    if (p.fase === 'lobby') {
      delete p.equipos?.[objetivo];
      return j;
    }
    if (j.privado) delete j.privado[objetivo];
    if (p.fase === 'eleccion') {
      delete p.votos?.[objetivo];
      delete p.candidatos?.[objetivo];
      if (!Object.keys(p.candidatos ?? {}).length) entrarEleccion(j, enSala, ahora);
      else if (todosVotaron(p, enSala)) resolverEleccion(j);
    } else if (p.fase === 'listo' && p.elegido === objetivo) {
      entrarEleccion(j, enSala, ahora);
    } else if (p.fase === 'turno' && p.elegido === objetivo) {
      cerrarTurno(j, 'desconexion');
    }
    return j;
  });
}

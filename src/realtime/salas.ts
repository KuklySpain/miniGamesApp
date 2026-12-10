import {
  ref,
  get,
  set,
  update,
  remove,
  onValue,
  onDisconnect,
  serverTimestamp,
} from 'firebase/database';
import { db, currentUser } from './firebase';

import { CODE_ALPHABET as ALPHABET, CODE_LENGTH, CODE_RE, MAX_PLAYER_NAME, MAX_ROOM_NAME } from './limits';

const TTL_MS = 6 * 60 * 60 * 1000; // las salas caducan solas a las 6 horas
const HOUR = 60 * 60 * 1000;
const MAX_BUCKETS_PER_SWEEP = 96;

/** Tramo del índice de caducidad: fin de la hora en que caduca la sala (13 dígitos). */
function bucketOf(caduca: number): number {
  return Math.ceil(caduca / HOUR) * HOUR;
}

export type EstadoSala = 'esperando' | 'en_juego' | 'cerrada';

export interface Jugador {
  nombre: string;
  entrada: number;
  conectado?: boolean;
}

export interface Sala {
  codigo: string;
  juego: string;
  nombre: string;
  anfitrion: string;
  estado: EstadoSala;
  maxJugadores: number;
  creada: number;
  caduca: number;
  jugadores: Record<string, Jugador>;
  /** Datos de partida por jugador (vidas, puntos…). Solo los escribe el anfitrión. */
  marcadores?: Record<string, unknown>;
}

/** Códigos de error que las pantallas traducen a mensajes. */
export type SalaError = 'no-existe' | 'llena' | 'en-juego' | 'sin-conexion' | 'desconocido';

export class SalaFallo extends Error {
  constructor(public code: SalaError) {
    super(code);
  }
}

export function cleanText(raw: string, max: number): string {
  return raw.replace(/\s+/g, ' ').trim().slice(0, max);
}

function randomCode(): string {
  const bytes = crypto.getRandomValues(new Uint8Array(CODE_LENGTH));
  return Array.from(bytes, (b) => ALPHABET[b % ALPHABET.length]).join('');
}

/** Hora del servidor. Las rutas .info no admiten get(): se leen con una suscripción de una vez. */
function serverNow(): Promise<number> {
  return new Promise((resolve) => {
    onValue(
      ref(db(), '.info/serverTimeOffset'),
      (snap) => resolve(Date.now() + (Number(snap.val()) || 0)),
      () => resolve(Date.now()),
      { onlyOnce: true },
    );
  });
}

function ensureOnline(): void {
  if (!navigator.onLine) throw new SalaFallo('sin-conexion');
}

/**
 * Borra las salas caducadas. No hay servidor propio: lo hace cada anfitrión al crear sala.
 * Recorre los tramos horarios vencidos desde la última limpieza (y siempre las últimas 48 h).
 */
async function sweepExpired(): Promise<void> {
  try {
    const database = db();
    const last = Math.floor(((await serverNow()) - 5_000) / HOUR) * HOUR; // último tramo ya vencido
    const pointer = Number((await get(ref(database, 'limpieza'))).val()) || last - 48 * HOUR;
    let from = Math.min(pointer, last - 48 * HOUR) + HOUR;
    from = Math.max(from, last - (MAX_BUCKETS_PER_SWEEP - 1) * HOUR);

    const buckets: number[] = [];
    for (let fin = from; fin <= last; fin += HOUR) buckets.push(fin);
    const snaps = await Promise.all(buckets.map((fin) => get(ref(database, `caducidad/${fin}`))));

    const indexPatch: Record<string, null> = {};
    const codes: string[] = [];
    snaps.forEach((snap, i) =>
      snap.forEach((child) => {
        indexPatch[`caducidad/${buckets[i]}/${child.key}`] = null;
        codes.push(child.key!);
      }),
    );
    // Cada sala por separado: si un código se reutilizó y la sala nueva sigue activa, las reglas lo impiden.
    await Promise.all(codes.map((c) => remove(ref(database, `salas/${c}`)).catch(() => {})));
    if (codes.length) await update(ref(database), indexPatch);
    await set(ref(database, 'limpieza'), last);
  } catch (e) {
    if (import.meta.env.DEV) console.warn('[salas] limpieza fallida', e); // es oportunista: no bloquea nada
  }
}

export interface NuevaSala {
  juego: string;
  nombreSala: string;
  nombreAnfitrion: string;
  maxJugadores: number;
}

/** Crea la sala y devuelve su código. El anfitrión queda identificado por su ID anónimo. */
export async function createRoom({ juego, nombreSala, nombreAnfitrion, maxJugadores }: NuevaSala): Promise<string> {
  ensureOnline();
  const user = await currentUser();
  const caduca = Math.round((await serverNow()) + TTL_MS);

  for (let attempt = 0; attempt < 5; attempt++) {
    const codigo = randomCode();
    try {
      // Las reglas rechazan la escritura si el código ya está en uso.
      await update(ref(db()), {
        [`salas/${codigo}`]: {
          juego,
          nombre: cleanText(nombreSala, MAX_ROOM_NAME),
          anfitrion: user.uid,
          estado: 'esperando',
          maxJugadores,
          creada: serverTimestamp(),
          caduca,
          jugadores: {
            [user.uid]: { nombre: cleanText(nombreAnfitrion, MAX_PLAYER_NAME), entrada: serverTimestamp(), conectado: true },
          },
        },
        [`caducidad/${bucketOf(caduca)}/${codigo}`]: true,
      });
      void sweepExpired();
      return codigo;
    } catch (e) {
      if (!navigator.onLine) throw new SalaFallo('sin-conexion');
      if (import.meta.env.DEV) console.warn('[salas] intento fallido', e);
    }
  }
  throw new SalaFallo('desconocido');
}

/** Lee la sala una vez (sin suscribirse). null si no existe o ha caducado. */
export async function getRoom(codigo: string): Promise<Sala | null> {
  if (!CODE_RE.test(codigo)) return null;
  ensureOnline();
  await currentUser();
  try {
    const snap = await get(ref(db(), `salas/${codigo}`));
    return snap.exists() ? { codigo, jugadores: {}, ...snap.val() } : null;
  } catch {
    return null; // permiso denegado = no existe o caducada
  }
}

export async function joinRoom(codigo: string, nombre: string): Promise<void> {
  const sala = await getRoom(codigo);
  if (!sala || sala.estado === 'cerrada') throw new SalaFallo('no-existe');
  const user = await currentUser();
  if (!sala.jugadores[user.uid]) {
    if (sala.estado === 'en_juego') throw new SalaFallo('en-juego');
    if (Object.keys(sala.jugadores).length >= sala.maxJugadores) throw new SalaFallo('llena');
  }
  await set(ref(db(), `salas/${codigo}/jugadores/${user.uid}`), {
    nombre: cleanText(nombre, MAX_PLAYER_NAME),
    entrada: sala.jugadores[user.uid]?.entrada ?? serverTimestamp(),
    conectado: true,
  });
}

/**
 * Escucha la sala en tiempo real y mantiene la presencia del jugador:
 * si se cierra el móvil o se pierde la red, «conectado» pasa a false solo.
 */
export async function watchRoom(codigo: string, onChange: (sala: Sala | null, yo: string) => void): Promise<() => void> {
  const user = await currentUser();
  const yo = user.uid;
  const database = db();
  const conectadoRef = ref(database, `salas/${codigo}/jugadores/${yo}/conectado`);
  let dentro = false;

  const offRoom = onValue(
    ref(database, `salas/${codigo}`),
    (snap) => {
      const val = snap.val();
      if (!val) return onChange(null, yo);
      const sala: Sala = { codigo, jugadores: {}, ...val };
      const antes = dentro;
      dentro = Boolean(sala.jugadores[yo]);
      if (dentro && !antes) {
        onDisconnect(conectadoRef).set(false).catch(() => {});
      }
      onChange(sala, yo);
    },
    () => onChange(null, yo), // sin permiso: sala cerrada o caducada
  );

  const offConn = onValue(ref(database, '.info/connected'), (snap) => {
    if (snap.val() !== true || !dentro) return;
    onDisconnect(conectadoRef).set(false).catch(() => {});
    set(conectadoRef, true).catch(() => {});
  });

  return () => {
    offRoom();
    offConn();
  };
}

export async function leaveRoom(codigo: string): Promise<void> {
  const user = await currentUser();
  await onDisconnect(ref(db(), `salas/${codigo}/jugadores/${user.uid}/conectado`)).cancel();
  await remove(ref(db(), `salas/${codigo}/jugadores/${user.uid}`));
}

export async function kickPlayer(codigo: string, uid: string): Promise<void> {
  await remove(ref(db(), `salas/${codigo}/jugadores/${uid}`));
}

export async function closeRoom(codigo: string): Promise<void> {
  const sala = await getRoom(codigo);
  if (!sala) return;
  await update(ref(db()), { [`salas/${codigo}`]: null, [`caducidad/${bucketOf(sala.caduca)}/${codigo}`]: null });
}

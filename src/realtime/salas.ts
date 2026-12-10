import {
  ref,
  get,
  set,
  update,
  remove,
  onValue,
  onDisconnect,
  serverTimestamp,
  query,
  orderByValue,
  endAt,
  limitToFirst,
} from 'firebase/database';
import { db, currentUser } from './firebase';

import { CODE_ALPHABET as ALPHABET, CODE_LENGTH, CODE_RE, MAX_PLAYER_NAME, MAX_ROOM_NAME } from './limits';

const TTL_MS = 6 * 60 * 60 * 1000; // las salas caducan solas a las 6 horas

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

/** Borra algunas salas caducadas. Lo hace cada anfitrión al crear sala (no hay servidor propio). */
async function sweepExpired(): Promise<void> {
  try {
    const now = (await serverNow()) - 10_000;
    const snap = await get(query(ref(db(), 'caducidad'), orderByValue(), endAt(now), limitToFirst(20)));
    const patch: Record<string, null> = {};
    snap.forEach((child) => {
      patch[`salas/${child.key}`] = null;
      patch[`caducidad/${child.key}`] = null;
    });
    if (Object.keys(patch).length) await update(ref(db()), patch);
  } catch {
    /* la limpieza es oportunista: si falla, no pasa nada */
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
  const caduca = (await serverNow()) + TTL_MS;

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
        [`caducidad/${codigo}`]: caduca,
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
  await update(ref(db()), { [`salas/${codigo}`]: null, [`caducidad/${codigo}`]: null });
}

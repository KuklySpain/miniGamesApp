// Firebase Admin para las funciones de Vercel. Los archivos con «_» no son endpoints.
import { readFileSync } from 'node:fs';
import { initializeApp, cert, getApps, type ServiceAccount } from 'firebase-admin/app';
import { createRemoteJWKSet, jwtVerify } from 'jose';
import { getDatabase, type Database } from 'firebase-admin/database';

function credencial(): ServiceAccount {
  const env = process.env.FIREBASE_SERVICE_ACCOUNT;
  if (env) return JSON.parse(env);
  // Solo en local: archivo ignorado por git y por Vercel.
  return JSON.parse(readFileSync('firebase-admin.json', 'utf8'));
}

export function db(): Database {
  if (!getApps().length) {
    initializeApp({
      credential: cert(credencial()),
      databaseURL: process.env.VITE_FIREBASE_DATABASE_URL,
    });
  }
  return getDatabase();
}

/** Error que se devuelve al móvil con un código (las pantallas lo traducen). */
export class Fallo extends Error {
  constructor(
    public codigo: string,
    public status = 400,
  ) {
    super(codigo);
  }
}

// Claves públicas con las que Google firma los tokens de sesión de Firebase.
const CLAVES_GOOGLE = createRemoteJWKSet(
  new URL('https://www.googleapis.com/service_accounts/v1/jwk/securetoken@system.gserviceaccount.com'),
);

/**
 * Comprueba el token de sesión de Firebase (firma, emisor, proyecto y caducidad)
 * y devuelve el uid de quien hace la petición.
 */
export async function quien(request: Request): Promise<string> {
  const token = request.headers.get('authorization')?.replace(/^Bearer /, '');
  if (!token) throw new Fallo('sin-sesion', 401);
  const proyecto = process.env.VITE_FIREBASE_PROJECT_ID;
  try {
    const { payload } = await jwtVerify(token, CLAVES_GOOGLE, {
      issuer: `https://securetoken.google.com/${proyecto}`,
      audience: proyecto,
      algorithms: ['RS256'],
    });
    if (typeof payload.sub !== 'string' || !payload.sub) throw new Error('sin sub');
    return payload.sub;
  } catch {
    throw new Fallo('sin-sesion', 401);
  }
}

export interface JugadorSala {
  nombre: string;
  entrada: number;
  conectado?: boolean;
  cambio?: number;
}

export interface SalaDb {
  juego: string;
  nombre: string;
  anfitrion: string;
  estado: 'esperando' | 'en_juego' | 'cerrada';
  maxJugadores: number;
  caduca: number;
  jugadores?: Record<string, JugadorSala>;
}

export const HORA = 60 * 60 * 1000;
export const TTL = 6 * HORA;
export const tramo = (caduca: number) => Math.ceil(caduca / HORA) * HORA;

export async function leerSala(codigo: string): Promise<SalaDb> {
  if (!/^[A-HJ-NP-Z2-9]{6}$/.test(codigo)) throw new Fallo('no-existe', 404);
  const snap = await db().ref(`salas/${codigo}`).get();
  const sala = snap.val() as SalaDb | null;
  if (!sala || sala.caduca <= Date.now()) throw new Fallo('no-existe', 404);
  return sala;
}

/** Renueva la caducidad de la sala (6 h desde ahora) y mueve su entrada en el índice. */
export async function renovar(codigo: string, sala: SalaDb): Promise<void> {
  const caduca = Date.now() + TTL;
  await db()
    .ref()
    .update({
      [`salas/${codigo}/caduca`]: caduca,
      [`caducidad/${tramo(sala.caduca)}/${codigo}`]: null,
      [`caducidad/${tramo(caduca)}/${codigo}`]: true,
    });
}

/** Borra la sala y todo lo asociado (partida, roles, índice). */
export async function borrarSala(codigo: string, caduca?: number): Promise<void> {
  const patch: Record<string, null> = { [`salas/${codigo}`]: null, [`juegos/${codigo}`]: null };
  if (caduca) patch[`caducidad/${tramo(caduca)}/${codigo}`] = null;
  await db().ref().update(patch);
}

/** Números aleatorios criptográficos para repartir roles y desempatar. */
export function rng(): number {
  return crypto.getRandomValues(new Uint32Array(1))[0] / 2 ** 32;
}

/**
 * Aplica un cambio a juegos/<código> dentro de una transacción.
 * Si la primera lectura llega vacía (caché), se reintenta con el dato real.
 * Lanzar un Fallo dentro de fn aborta el cambio.
 */
export async function mutarJuego<J>(codigo: string, fn: (j: J) => J, permitirVacio = false): Promise<void> {
  let error: unknown = null;
  const res = await db()
    .ref(`juegos/${codigo}`)
    .transaction((actual: J | null) => {
      error = null;
      if (actual === null && !permitirVacio) return null;
      try {
        return fn(structuredClone(actual ?? ({} as J)));
      } catch (e) {
        error = e;
        return undefined; // aborta
      }
    });
  if (error) throw error;
  if (!res.committed) throw new Fallo('conflicto', 409);
  if (!permitirVacio && !res.snapshot.exists()) throw new Fallo('sin-partida', 404);
}

export const presentes = (sala: SalaDb) => Object.keys(sala.jugadores ?? {});

export function soloAnfitrion(sala: SalaDb, uid: string) {
  if (sala.anfitrion !== uid) throw new Fallo('solo-anfitrion', 403);
}

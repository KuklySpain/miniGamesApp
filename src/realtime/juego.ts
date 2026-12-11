import { ref, onValue, get } from 'firebase/database';
import { db } from './firebase';

/**
 * Escucha una rama de juegos/<código> (publico o privado/<uid>).
 * Firebase no guarda null ni objetos vacíos: quien lo use debe tratar lo que falte como vacío.
 */
export function escuchar<T>(ruta: string, fn: (valor: T | null) => void, onError?: () => void): () => void {
  return onValue(
    ref(db(), `juegos/${ruta}`),
    (snap) => fn(snap.exists() ? (snap.val() as T) : null),
    () => onError?.(),
  );
}

export async function leer<T>(ruta: string): Promise<T | null> {
  const snap = await get(ref(db(), `juegos/${ruta}`));
  return snap.exists() ? (snap.val() as T) : null;
}

let desfase = 0;
let midiendo = false;

/** Hora del servidor de Firebase (para que todos los móviles cuenten el mismo tiempo). */
export function ahoraServidor(): number {
  if (!midiendo) {
    midiendo = true;
    onValue(ref(db(), '.info/serverTimeOffset'), (snap) => {
      desfase = Number(snap.val()) || 0;
    });
  }
  return Date.now() + desfase;
}

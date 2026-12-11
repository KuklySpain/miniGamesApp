import { currentUser } from './firebase';

/** Llama a una acción del servidor (/api/accion) identificándose con la sesión anónima. */
export async function accion(nombre: string, datos: Record<string, unknown> = {}): Promise<void> {
  if (!navigator.onLine) throw new Error('sin-conexion');
  const user = await currentUser();
  let res: Response;
  try {
    res = await fetch('/api/accion', {
      method: 'POST',
      headers: { 'Content-Type': 'application/json', Authorization: `Bearer ${await user.getIdToken()}` },
      body: JSON.stringify({ accion: nombre, ...datos }),
    });
  } catch {
    throw new Error('sin-conexion');
  }
  if (!res.ok) {
    const { error } = (await res.json().catch(() => ({}))) as { error?: string };
    throw new Error(error ?? 'desconocido');
  }
}

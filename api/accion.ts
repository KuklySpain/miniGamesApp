// Único endpoint de acciones: POST /api/accion { accion, codigo, ... } con el token de Firebase.
import { db, Fallo, quien, leerSala, borrarSala } from './_lib/admin.js';
import * as impostor from './_lib/impostor.js';

const DESCONEXION_MAX = 30_000; // tras 30 s sin conexión del anfitrión, otro puede tomar el control

/** Pasa el control a otro jugador si el anfitrión lleva 30 s desconectado (o se ha ido). */
async function reclamarAnfitrion(codigo: string, uid: string) {
  const sala = await leerSala(codigo);
  if (!sala.jugadores?.[uid]) throw new Fallo('no-participa', 403);
  const actual = sala.jugadores?.[sala.anfitrion];
  const ausente = !actual || (actual.conectado === false && Date.now() - (actual.cambio ?? 0) > DESCONEXION_MAX);
  if (!ausente) throw new Fallo('anfitrion-activo', 409);
  const candidatos = Object.entries(sala.jugadores)
    .filter(([id, j]) => id !== sala.anfitrion && j.conectado !== false)
    .sort(([, a], [, b]) => a.entrada - b.entrada);
  if (!candidatos.length) throw new Fallo('sin-candidatos', 409);
  const nuevo = candidatos[0][0];
  const anterior = sala.anfitrion;
  // Transacción: si dos móviles reclaman a la vez, solo cuenta el primero.
  await db()
    .ref(`salas/${codigo}/anfitrion`)
    .transaction((a: string | null) => (a === null || a === anterior ? nuevo : undefined));
}

async function finalizar(codigo: string, uid: string) {
  const sala = await leerSala(codigo);
  if (sala.anfitrion !== uid) throw new Fallo('solo-anfitrion', 403);
  await borrarSala(codigo, sala.caduca);
}

export async function POST(request: Request): Promise<Response> {
  try {
    const uid = await quien(request);
    const body = (await request.json().catch(() => ({}))) as Record<string, unknown>;
    const codigo = String(body.codigo ?? '').toUpperCase();
    switch (body.accion) {
      case 'reclamar':
        await reclamarAnfitrion(codigo, uid);
        break;
      case 'finalizar':
        await finalizar(codigo, uid);
        break;
      case 'expulsar':
        await impostor.sacar(codigo, uid, String(body.jugador ?? ''));
        break;
      case 'salir':
        await impostor.sacar(codigo, uid, uid);
        break;
      case 'configurar':
        await impostor.configurar(codigo, uid, body.config);
        break;
      case 'iniciar':
        await impostor.iniciar(codigo, uid);
        break;
      case 'ocultar':
        await impostor.ocultarRol(codigo, uid);
        break;
      case 'siguiente':
        await impostor.siguienteRonda(codigo, uid);
        break;
      case 'votar':
        await impostor.votar(codigo, uid, body.jugador);
        break;
      case 'revelar':
        await impostor.revelar(codigo, uid);
        break;
      default:
        throw new Fallo('accion-desconocida');
    }
    return Response.json({ ok: true });
  } catch (e) {
    if (e instanceof Fallo) return Response.json({ error: e.codigo }, { status: e.status });
    console.error(e);
    return Response.json({ error: 'interno' }, { status: 500 });
  }
}

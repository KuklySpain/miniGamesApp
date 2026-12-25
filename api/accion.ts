// Único endpoint de acciones: POST /api/accion { accion, codigo, ... } con el token de Firebase.
// Las acciones comunes (anfitrión, salir, expulsar, finalizar) están aquí; las de cada juego, en su módulo.
import { db, Fallo, quien, leerSala, borrarSala, soloAnfitrion, type SalaDb } from './_lib/admin.js';
import * as impostor from './_lib/impostor.js';
import * as palabra from './_lib/palabra.js';
import * as camino from './_lib/camino.js';

type Accion = (codigo: string, uid: string, body: Record<string, unknown>) => Promise<void>;

interface ServidorJuego {
  acciones: Record<string, Accion>;
  /** Se llama cuando alguien ya no está en la sala (salió o fue expulsado). */
  alSalir: (codigo: string, sala: SalaDb, objetivo: string) => Promise<void>;
}

const JUEGOS: Record<string, ServidorJuego> = {
  impostor: {
    acciones: {
      configurar: (c, u, b) => impostor.configurar(c, u, b.config),
      iniciar: (c, u) => impostor.iniciar(c, u),
      ocultar: (c, u) => impostor.ocultarRol(c, u),
      siguiente: (c, u) => impostor.siguienteRonda(c, u),
      votar: (c, u, b) => impostor.votar(c, u, b.jugador),
      revelar: (c, u) => impostor.revelar(c, u),
      intento: (c, u, b) => impostor.resolverIntento(c, u, b.acertado),
    },
    alSalir: impostor.alSalir,
  },
  palabra: {
    acciones: {
      asignar: (c, u) => palabra.asignar(c, u),
      mover: (c, u, b) => palabra.mover(c, u, b.jugador, b.equipo),
      configurar: (c, u, b) => palabra.configurar(c, u, b.config),
      iniciar: (c, u) => palabra.iniciar(c, u),
      reiniciar: (c, u) => palabra.reiniciar(c, u),
      votar: (c, u, b) => palabra.votar(c, u, b.jugador),
      listo: (c, u) => palabra.listo(c, u),
      carta: (c, u, b) => palabra.carta(c, u, b.resultado),
      tick: (c, u) => palabra.tick(c, u),
      continuar: (c, u) => palabra.continuar(c, u),
      siguiente: (c, u) => palabra.siguiente(c, u),
    },
    alSalir: palabra.alSalir,
  },
  camino: {
    acciones: {
      asignar: (c, u) => camino.asignar(c, u),
      mover: (c, u, b) => camino.mover(c, u, b.jugador, b.equipo),
      configurar: (c, u, b) => camino.configurar(c, u, b.config),
      iniciar: (c, u) => camino.iniciar(c, u),
      reiniciar: (c, u) => camino.reiniciar(c, u),
      votar: (c, u, b) => camino.votar(c, u, b.lado),
      tick: (c, u) => camino.tick(c, u),
      seguir: (c, u) => camino.seguir(c, u),
      jefe: (c, u, b) => camino.jefe(c, u, b.jugador),
      pasar: (c, u) => camino.pasar(c, u),
    },
    alSalir: camino.alSalir,
  },
};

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
  await cambiarAnfitrion(codigo, sala.anfitrion, candidatos[0][0]);
}

/** Transacción: si dos móviles cambian el anfitrión a la vez, solo cuenta el primero. */
async function cambiarAnfitrion(codigo: string, anterior: string, nuevo: string) {
  await db()
    .ref(`salas/${codigo}/anfitrion`)
    .transaction((a: string | null) => (a === null || a === anterior ? nuevo : undefined));
}

/** «Pasar el control»: el anfitrión elige a otro jugador como anfitrión. */
async function ceder(codigo: string, uid: string, jugador: unknown) {
  const sala = await leerSala(codigo);
  soloAnfitrion(sala, uid);
  if (typeof jugador !== 'string' || jugador === uid || !sala.jugadores?.[jugador]) throw new Fallo('no-participa');
  await cambiarAnfitrion(codigo, uid, jugador);
}

async function finalizar(codigo: string, uid: string) {
  const sala = await leerSala(codigo);
  soloAnfitrion(sala, uid);
  await borrarSala(codigo, sala.caduca);
}

/** Expulsar (anfitrión) o salir (uno mismo). */
async function sacar(codigo: string, uid: string, objetivo: string) {
  const sala = await leerSala(codigo);
  if (objetivo !== uid) soloAnfitrion(sala, uid);
  if (objetivo === sala.anfitrion && objetivo !== uid) throw new Fallo('no-expulsar-anfitrion');
  if (!sala.jugadores?.[objetivo]) return;
  await db().ref(`salas/${codigo}/jugadores/${objetivo}`).remove();
  await JUEGOS[sala.juego]?.alSalir(codigo, sala, objetivo);
}

export async function POST(request: Request): Promise<Response> {
  try {
    const uid = await quien(request);
    const body = (await request.json().catch(() => ({}))) as Record<string, unknown>;
    const codigo = String(body.codigo ?? '').toUpperCase();
    const accion = String(body.accion ?? '');
    switch (accion) {
      case 'reclamar':
        await reclamarAnfitrion(codigo, uid);
        break;
      case 'ceder':
        await ceder(codigo, uid, body.jugador);
        break;
      case 'finalizar':
        await finalizar(codigo, uid);
        break;
      case 'expulsar':
        await sacar(codigo, uid, String(body.jugador ?? ''));
        break;
      case 'salir':
        await sacar(codigo, uid, uid);
        break;
      default: {
        const sala = await leerSala(codigo);
        const fn = JUEGOS[sala.juego]?.acciones[accion];
        if (!fn) throw new Fallo('accion-desconocida');
        await fn(codigo, uid, body);
      }
    }
    return Response.json({ ok: true });
  } catch (e) {
    if (e instanceof Fallo) return Response.json({ error: e.codigo }, { status: e.status });
    console.error(e);
    return Response.json({ error: 'interno' }, { status: 500 });
  }
}

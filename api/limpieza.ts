// Limpieza diaria (cron de Vercel): borra salas caducadas y partidas huérfanas.
import { db, HORA, borrarSala } from './_lib/admin.js';

export async function GET(request: Request): Promise<Response> {
  const secreto = process.env.CRON_SECRET;
  if (!secreto || request.headers.get('authorization') !== `Bearer ${secreto}`) {
    return new Response('No autorizado', { status: 401 });
  }
  const database = db();
  const ahora = Date.now();
  let borradas = 0;

  // 1. Tramos del índice ya vencidos
  const tramos = await database.ref('caducidad').orderByKey().endAt(String(Math.floor(ahora / HORA) * HORA)).get();
  const vencidos: string[] = [];
  tramos.forEach((t) => {
    t.forEach((c) => {
      vencidos.push(c.key!);
    });
    database.ref(`caducidad/${t.key}`).remove();
  });
  for (const codigo of vencidos) {
    const caduca = (await database.ref(`salas/${codigo}/caduca`).get()).val();
    if (!caduca || caduca <= ahora) {
      await borrarSala(codigo);
      borradas++;
    }
  }

  // 2. Partidas cuya sala ya no existe
  const juegos = await database.ref('juegos').get();
  const huerfanos: string[] = [];
  juegos.forEach((j) => {
    huerfanos.push(j.key!);
  });
  for (const codigo of huerfanos) {
    const sala = (await database.ref(`salas/${codigo}/caduca`).get()).val();
    if (!sala || sala <= ahora) {
      await borrarSala(codigo);
      borradas++;
    }
  }
  return Response.json({ borradas });
}

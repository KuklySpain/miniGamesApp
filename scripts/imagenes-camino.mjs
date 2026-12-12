// Convierte las imágenes de El Camino del Borracho (docs/referencia/CaminoBorracho/images, de 3 a 8 MB)
// a webp ligeros en src/assets/camino. Uso: node scripts/imagenes-camino.mjs
// Los originales no se suben al repositorio; los webp generados sí.
import sharp from 'sharp';
import { mkdirSync } from 'node:fs';

const SRC = 'docs/referencia/CaminoBorracho/images';
const OUT = 'src/assets/camino';
mkdirSync(OUT, { recursive: true });

// Cartas (1530×2720): una por tipo de casilla
const CARTAS = {
  segura: 'Segura.jpeg',
  fuerte: 'Segura Fuerte.jpeg',
  brindis: 'Brindis.jpeg',
  norma: 'Norma.jpeg',
  tropiezo: 'Tropiezo.jpeg',
  resbalon: 'Resbalon.jpeg',
  caida: 'Caida.jpeg',
  siesta: 'Siesta.jpeg',
  ronda: 'Ronda General.jpeg',
  jefe: 'TragoJefe.jpeg',
};

for (const [tipo, archivo] of Object.entries(CARTAS)) {
  await sharp(`${SRC}/${archivo}`).resize(540).webp({ quality: 74 }).toFile(`${OUT}/cb-${tipo}.webp`);
}
await sharp(`${SRC}/PortadaJuego.jpeg`).resize(720).webp({ quality: 76 }).toFile(`${OUT}/portada-camino.webp`);
// Con transparencia
await sharp(`${SRC}/iconoBorrachoMapa.png`).resize(144).webp({ quality: 82, alphaQuality: 90 }).toFile(`${OUT}/cb-tu.webp`);
await sharp(`${SRC}/logoVictoriaFin.png`).resize(560).webp({ quality: 80, alphaQuality: 90 }).toFile(`${OUT}/cb-victoria.webp`);
console.log('Imágenes de El Camino generadas en', OUT);

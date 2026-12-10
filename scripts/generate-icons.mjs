// Genera iconos PWA y el logo optimizado a partir de assets-src/logo.jpeg.
// El logo tiene fondo blanco: se funde en multiply sobre el crema #FFF3D6.
import sharp from 'sharp';
import { mkdirSync } from 'node:fs';

const SRC = 'assets-src/logo.jpeg';
const CREAM = '#FFF3D6';
mkdirSync('public/icons', { recursive: true });

async function icon(size, scale, out) {
  const inner = Math.round(size * scale);
  let img = sharp(SRC).resize(inner, inner);
  if (inner > size) {
    const off = Math.floor((inner - size) / 2);
    img = sharp(await img.toBuffer()).extract({ left: off, top: off, width: size, height: size });
  }
  const logo = await img.toBuffer();
  await sharp({ create: { width: size, height: size, channels: 3, background: CREAM } })
    .composite([{ input: logo, blend: 'multiply', gravity: 'center' }])
    .png({ compressionLevel: 9, palette: true, quality: 90 })
    .toFile(out);
}

await icon(192, 1.1, 'public/icons/icon-192.png');
await icon(512, 1.1, 'public/icons/icon-512.png');
await icon(512, 0.8, 'public/icons/icon-maskable-512.png'); // zona segura 80 %
await icon(180, 0.9, 'public/icons/apple-touch-icon.png');
await icon(64, 1.1, 'public/favicon.png');

// Logo de portada: 620 px (disco de 310 a 2x), webp.
await sharp(SRC).resize(620, 620).webp({ quality: 82 }).toFile('src/assets/logo.webp');
console.log('Iconos y logo generados.');

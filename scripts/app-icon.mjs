// Ikona desktopovej appky (1024 px) z public/icon.svg s okrajom podľa mriežky macOS.
import { mkdirSync } from 'node:fs';
import sharp from 'sharp';

mkdirSync('build', { recursive: true });
const icon = await sharp('public/icon.svg', { density: 288 }).resize(868, 868).png().toBuffer();
await sharp({ create: { width: 1024, height: 1024, channels: 4, background: { r: 0, g: 0, b: 0, alpha: 0 } } })
  .composite([{ input: icon, gravity: 'centre' }]).png().toFile('build/icon.png');
console.log('Ikona: build/icon.png');

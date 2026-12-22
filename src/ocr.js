// Čítanie textu zo screenshotov a záberov videí (Tesseract, WASM). Všetko lokálne, súbory sú v /tess.
import { videoFrames } from './video.js';

const WORKERS = Math.max(1, Math.min(3, Math.floor((navigator.hardwareConcurrency || 4) / 3)));
const SHORT_SIDE = 1000;
const MAX_LONG = 5000;
const MAX_TEXT = 5000;
const MIN_LINE_CONFIDENCE = 60; // pod týmto sú to väčšinou „písmená“ prečítané z textúry fotky

/** Zmenší obrázok, prevedie na odtiene šedej a tmavý režim invertuje (čierny text na bielom sa číta lepšie). */
function prepare(src) {
  const scale = Math.min(1.5, SHORT_SIDE / Math.min(src.width, src.height), MAX_LONG / Math.max(src.width, src.height));
  const c = new OffscreenCanvas(Math.max(1, Math.round(src.width * scale)), Math.max(1, Math.round(src.height * scale)));
  const ctx = c.getContext('2d', { willReadFrequently: true });
  ctx.imageSmoothingQuality = 'high';
  ctx.drawImage(src, 0, 0, c.width, c.height);
  const img = ctx.getImageData(0, 0, c.width, c.height);
  const d = img.data;
  let sum = 0;
  for (let i = 0; i < d.length; i += 4) {
    const g = d[i] * 0.299 + d[i + 1] * 0.587 + d[i + 2] * 0.114;
    d[i] = d[i + 1] = d[i + 2] = g;
    sum += g;
  }
  if (sum / (d.length / 4) < 110) for (let i = 0; i < d.length; i += 4) d[i] = d[i + 1] = d[i + 2] = 255 - d[i];
  ctx.putImageData(img, 0, 0);
  return c;
}

export class Ocr {
  async start() {
    const { createWorker, createScheduler, PSM } = await import('tesseract.js');
    const base = new URL('tess/', document.baseURI).href;
    this.scheduler = createScheduler();
    await Promise.all(Array.from({ length: WORKERS }, async () => {
      const w = await createWorker(['eng', 'slk'], 1, { workerPath: base + 'worker.min.js', corePath: base, langPath: base });
      await w.setParameters({ tessedit_pageseg_mode: PSM.SPARSE_TEXT });
      this.scheduler.addWorker(w);
    }));
    this.size = WORKERS;
  }

  stop() { return this.scheduler?.terminate(); }

  async read(rec) {
    const file = await rec.handle.getFile();
    let sources;
    if (rec.video) sources = (await videoFrames(file, SHORT_SIDE)).frames;
    else sources = [await createImageBitmap(file)];
    const texts = await Promise.all(sources.map(async (s) => {
      const canvas = prepare(s);
      s.close?.();
      const { data } = await this.scheduler.addJob('recognize', canvas, {}, { blocks: true });
      return (data.blocks || []).flatMap((b) => b.paragraphs.flatMap((p) => p.lines))
        .filter((l) => l.confidence >= MIN_LINE_CONFIDENCE).map((l) => l.text.trim()).join('\n');
    }));
    // riadky bez aspoň troch písmen/číslic sú väčšinou šum; rovnaký titulok z viacerých záberov len raz
    const lines = texts.join('\n').split('\n').map((l) => l.trim()).filter((l) => (l.match(/[\p{L}\p{N}]/gu) || []).length >= 3);
    return [...new Set(lines)].join('\n').slice(0, MAX_TEXT);
  }
}

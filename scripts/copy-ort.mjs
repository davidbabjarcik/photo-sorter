// Skopíruje ONNX Runtime WASM súbory do public/ort, aby appka nepotrebovala CDN a fungovala offline.
import { mkdirSync, copyFileSync, existsSync } from 'node:fs';
import { join } from 'node:path';

const src = 'node_modules/onnxruntime-web/dist';
const dst = 'public/ort';
mkdirSync(dst, { recursive: true });
for (const f of ['ort-wasm-simd-threaded.asyncify.mjs', 'ort-wasm-simd-threaded.asyncify.wasm']) {
  const from = join(src, f);
  if (!existsSync(from)) throw new Error(`Chýba ${from}`);
  copyFileSync(from, join(dst, f));
}
console.log('ORT súbory skopírované do public/ort');

// Tesseract (OCR): worker, WASM jadro a jazykové dáta do public/tess.
const tess = 'public/tess';
mkdirSync(tess, { recursive: true });
copyFileSync('node_modules/tesseract.js/dist/worker.min.js', join(tess, 'worker.min.js'));
for (const v of ['', '-simd', '-relaxedsimd']) {
  const f = `tesseract-core${v}-lstm.wasm.js`;
  copyFileSync(join('node_modules/tesseract.js-core', f), join(tess, f));
}
for (const l of ['eng', 'slk']) {
  copyFileSync(`node_modules/@tesseract.js-data/${l}/4.0.0_best_int/${l}.traineddata.gz`, join(tess, `${l}.traineddata.gz`));
}
console.log('Tesseract súbory skopírované do public/tess');

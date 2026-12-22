// Orchestrácia: pool Web Workerov na analýzu, CLIP worker, cache v IndexedDB, pauza/pokračovanie.
import { getPhotos, putPhotos, getTextEmb, setTextEmb } from './db.js';
import { extOf, VIDEO_RE } from './scan.js';
import { MODEL_ID, VIDEO_CATEGORY, activeCategories, activeSubTypes } from './settings.js';
import { classify, resolveDate } from './classify.js';
import { classifySub } from './subtypes.js';
import { analyzeVideo } from './video.js';
import { Ocr } from './ocr.js';

const STORED = ['key', 'path', 'name', 'ext', 'size', 'mtime', 'sha256', 'dhash', 'flat', 'width', 'height', 'thumb',
  'exifDate', 'make', 'model', 'software', 'lens', 'emb', 'error', 'duration', 'text'];
const toStored = (r) => Object.fromEntries(STORED.map((k) => [k, r[k] ?? null]));

class Pool {
  constructor(factory, size) {
    this.workers = Array.from({ length: size }, factory);
    this.idle = [...this.workers];
    this.waiting = [];
    this.seq = 0;
  }
  run(job) {
    return new Promise((resolve, reject) => {
      const go = (w) => {
        const id = ++this.seq;
        const onMsg = (e) => {
          if (e.data.id !== id) return;
          w.removeEventListener('message', onMsg);
          this.release(w);
          e.data.ok ? resolve(e.data.res) : reject(new Error(e.data.error));
        };
        w.addEventListener('message', onMsg);
        w.postMessage({ id, job });
      };
      const w = this.idle.pop();
      w ? go(w) : this.waiting.push(go);
    });
  }
  release(w) {
    const next = this.waiting.shift();
    next ? next(w) : this.idle.push(w);
  }
  terminate() { this.workers.forEach((w) => w.terminate()); }
}

class Clip {
  constructor(onEvent) {
    this.worker = new Worker(new URL('./workers/clip.worker.js', import.meta.url), { type: 'module' });
    this.seq = 0;
    this.pending = new Map();
    this.worker.onmessage = (e) => {
      const d = e.data;
      if (d.type) return onEvent(d);
      const p = this.pending.get(d.id);
      if (!p) return;
      this.pending.delete(d.id);
      d.ok ? p.resolve(d.res) : p.reject(new Error(d.error));
    };
  }
  call(type, payload) {
    const id = ++this.seq;
    return new Promise((resolve, reject) => {
      this.pending.set(id, { resolve, reject });
      this.worker.postMessage({ id, type, payload });
    });
  }
}

let clipSingleton = null;
let clipReady = null;
let clipInfo = null;
const clipListeners = new Set();

/** Načíta CLIP raz pre celú appku (triedenie aj vyhľadávanie). */
export function ensureClip(settings) {
  if (!clipReady) {
    clipSingleton = new Clip((ev) => clipListeners.forEach((fn) => fn(ev)));
    const ortBase = new URL('ort/', document.baseURI).href;
    clipReady = clipSingleton.call('init', { model: MODEL_ID, ortBase, forceWasm: !!settings.forceWasm })
      .then((info) => (clipInfo = info))
      .catch((err) => { clipReady = null; throw err; });
  }
  return clipReady;
}
export const onClipEvent = (fn) => { clipListeners.add(fn); return () => clipListeners.delete(fn); };
export const getClipInfo = () => clipInfo;

export async function embedTexts(texts, settings) {
  await ensureClip(settings);
  const out = new Array(texts.length);
  const missing = [];
  await Promise.all(texts.map(async (t, i) => {
    const v = await getTextEmb(MODEL_ID + '|' + t);
    if (v) out[i] = v; else missing.push(i);
  }));
  if (missing.length) {
    const embs = await clipSingleton.call('texts', { texts: missing.map((i) => texts[i]) });
    await Promise.all(missing.map((i, j) => { out[i] = embs[j]; return setTextEmb(MODEL_ID + '|' + texts[i], embs[j]); }));
  }
  return out;
}

/** Všetky úrovne triedenia: hlavné kategórie, typy screenshotov, témy videí. */
const levels = (settings) => ({
  cats: activeCategories(settings),
  screenshot: activeSubTypes(settings, 'screenshot'),
  video: activeSubTypes(settings, 'video'),
});
const mapLevels = (lv, fn) => Object.fromEntries(Object.entries(lv).map(([k, list]) => [k, list.map((cat) => ({ cat, embs: fn(cat) }))]));

/** Embeddingy promptov pre všetky úrovne. */
export async function categoryEmbeddings(settings) {
  const lv = levels(settings);
  const prompts = [...new Set(Object.values(lv).flat().flatMap((c) => c.prompts))];
  const embs = await embedTexts(prompts, settings);
  const map = new Map(prompts.map((p, i) => [p, embs[i]]));
  return mapLevels(lv, (cat) => cat.prompts.map((p) => map.get(p)));
}
/** Bez AI: heuristiky, názvy appiek a kľúčové slová fungujú aj tak. */
const noEmbeddings = (settings) => mapLevels(levels(settings), () => []);

/** Priradí záznamu kategóriu a pri screenshotoch a videách aj podkategóriu. */
function assign(rec, embs, settings) {
  const c = rec.video ? { cat: VIDEO_CATEGORY, p: 0, reason: 'video' } : classify(rec, embs.cats, settings);
  rec.cat = c.cat; rec.p = c.p; rec.reason = c.reason;
  const kind = rec.video ? 'video' : c.cat.screenshot ? 'screenshot' : null;
  rec.sub = kind ? classifySub(rec, embs[kind], kind) : null;
}

/** Priemer embeddingov záberov jedného videa (normovaný). */
function meanEmb(list) {
  const out = new Float32Array(list[0].length);
  for (const e of list) for (let i = 0; i < out.length; i++) out[i] += e[i];
  const len = Math.hypot(...out) || 1;
  return out.map((x) => x / len);
}

/**
 * Prečíta text zo screenshotov a videí, ktoré ho ešte nemajú, a uloží ho do cache.
 * @param {{onProgress?:(done:number,total:number)=>void, onLog?:(s:string)=>void, gate?:()=>Promise<void>, isCancelled?:()=>boolean}} o
 */
export async function readTexts(records, settings, { onProgress, onLog, gate, isCancelled } = {}) {
  if (!settings.readText) return;
  const todo = records.filter((r) => r.sub && r.text == null && !r.error && r.handle);
  if (!todo.length) return;
  const ocr = new Ocr();
  try {
    onProgress?.(0, todo.length);
    await ocr.start();
    let next = 0, done = 0;
    await Promise.all(Array.from({ length: ocr.size }, async () => {
      while (next < todo.length && !isCancelled?.()) {
        await gate?.();
        const r = todo[next++];
        if (!r) break;
        try {
          r.text = await ocr.read(r);
          await putPhotos([toStored(r)]);
        } catch (err) {
          onLog?.(`Text sa nepodarilo prečítať ${r.path}: ${err.message}`);
        }
        onProgress?.(++done, todo.length);
      }
    }));
  } catch (err) {
    onLog?.('Čítanie textu nie je dostupné: ' + err.message);
  } finally {
    await ocr.stop();
  }
}

export class Engine {
  /**
   * @param {{settings:any, onItem:(rec:any)=>void, onAnalyzed:(rec:any)=>void, onStatus:(s:string)=>void, onLog:(s:string)=>void}} o
   */
  constructor(o) {
    Object.assign(this, o);
    this.paused = false;
    this.cancelled = false;
    this.resumeFn = null;
    this.records = [];
    this.done = 0;
    this.elapsed = 0;
    this.aiError = null;
    this.videoQueue = Promise.resolve();
    const n = Math.max(1, Math.min(4, Math.floor((navigator.hardwareConcurrency || 4) / 2)));
    this.pool = new Pool(() => new Worker(new URL('./workers/process.worker.js', import.meta.url), { type: 'module' }), n);
  }

  pause() { this.paused = true; this.tickStop(); }
  resume() {
    this.paused = false;
    this.tickStart();
    const fn = this.resumeFn; this.resumeFn = null; fn?.();
  }
  cancel() { this.cancelled = true; this.resume(); }
  async gate() {
    if (this.paused) await new Promise((r) => (this.resumeFn = r));
  }
  tickStart() { this.t0 = performance.now(); }
  tickStop() { if (this.t0) { this.elapsed += performance.now() - this.t0; this.t0 = null; } }
  get seconds() { return (this.elapsed + (this.t0 ? performance.now() - this.t0 : 0)) / 1000; }

  async analyzeEntry(entry) {
    const ext = extOf(entry.name);
    let file;
    try {
      file = await entry.handle.getFile();
    } catch (err) {
      this.onLog?.(`Súbor sa nedá prečítať ${entry.path}: ${err.message}`);
      return { key: entry.path + '|?', path: entry.path, name: entry.name, ext, size: 0, mtime: Date.now(), error: err.message, unreadable: true };
    }
    const key = `${entry.path}|${file.size}|${file.lastModified}`;
    const base = { key, path: entry.path, name: entry.name, ext, size: file.size, mtime: file.lastModified };
    try {
      if (VIDEO_RE.test(entry.name)) {
        // prehrávač je len v hlavnom vlákne; videá idú po jednom, aby nezahltili pamäť
        const job = this.videoQueue.then(() => analyzeVideo(file, 256));
        this.videoQueue = job.catch(() => {});
        const res = await job;
        if (res.error) this.onLog?.(`${entry.path}: ${res.error}`);
        return { ...base, ...res, emb: null, fresh: true };
      }
      const res = await this.pool.run({ file, ext, thumbSize: 256 });
      return { ...base, ...res, emb: null, error: null, fresh: true };
    } catch (err) {
      this.onLog?.(`Nepodarilo sa spracovať ${entry.path}: ${err.message}`);
      return { ...base, error: err.message, fresh: true };
    }
  }

  /** @param {{name:string,path:string,handle:FileSystemFileHandle,parent:FileSystemDirectoryHandle}[]} entries */
  async run(entries) {
    const { settings } = this;
    this.total = entries.length;
    this.tickStart();

    // CLIP sa načítava paralelne s analýzou súborov.
    let catEmbs = noEmbeddings(settings);
    const aiPromise = ensureClip(settings)
      .then(() => categoryEmbeddings(settings))
      .then((c) => { catEmbs = c; })
      .catch((err) => { this.aiError = err; this.onLog?.('AI model sa nepodarilo načítať: ' + err.message); });

    const queue = [];
    let producerDone = false;
    let wakeConsumer = null;
    let wakeProducer = null;
    const notify = () => { const f = wakeConsumer; wakeConsumer = null; f?.(); };

    const CHUNK = 32;
    const producer = (async () => {
      for (let i = 0; i < entries.length && !this.cancelled; i += CHUNK) {
        await this.gate();
        while (queue.length > 512 && !this.cancelled) await new Promise((r) => (wakeProducer = r));
        const chunk = entries.slice(i, i + CHUNK);
        const files = await Promise.all(chunk.map(async (e) => {
          try { return await e.handle.getFile(); } catch { return null; }
        }));
        const keys = chunk.map((e, j) => (files[j] ? `${e.path}|${files[j].size}|${files[j].lastModified}` : '-'));
        const cached = await getPhotos(keys);
        const recs = await Promise.all(chunk.map((e, j) => (cached[j] && !cached[j].error ? cached[j] : this.analyzeEntry(e))));
        const fresh = recs.filter((r) => r.fresh);
        await putPhotos(fresh.map(toStored));
        recs.forEach((r, j) => {
          r.handle = chunk[j].handle;
          r.parent = chunk[j].parent;
          r.video = VIDEO_RE.test(r.name);
          Object.assign(r, resolveDate(r));
          this.onAnalyzed?.(r);
          queue.push(r);
        });
        notify();
      }
      producerDone = true;
      notify();
    })();

    const consumer = (async () => {
      await aiPromise;
      const B = Math.max(1, settings.batchSize || 8);
      while (!this.cancelled) {
        await this.gate();
        if (!queue.length) {
          if (producerDone) break;
          await new Promise((r) => (wakeConsumer = r));
          continue;
        }
        const batch = queue.splice(0, B);
        const w = wakeProducer; wakeProducer = null; w?.();
        const need = this.aiError ? [] : batch.filter((r) => !r.emb && r.thumb);
        if (need.length) {
          try {
            const embs = await clipSingleton.call('images', { blobs: need.flatMap((r) => r.frames || [r.thumb]) });
            let at = 0;
            for (const r of need) {
              const k = r.frames?.length || 1;
              r.emb = k > 1 ? meanEmb(embs.slice(at, at + k)) : embs[at];
              r.frames = null;
              at += k;
            }
            await putPhotos(need.map(toStored));
          } catch (err) {
            this.onLog?.('CLIP chyba: ' + err.message);
          }
        }
        for (const r of batch) {
          assign(r, catEmbs, settings);
          this.records.push(r);
          this.done++;
          this.onItem?.(r);
        }
      }
    })();

    await Promise.all([producer, consumer]);
    // Text sa číta až nakoniec – je pomalší a treba ho len pri screenshotoch a videách.
    if (!this.cancelled) {
      await readTexts(this.records, settings, {
        onProgress: this.onText, onLog: this.onLog, gate: () => this.gate(), isCancelled: () => this.cancelled,
      });
      for (const r of this.records) if (r.sub) assign(r, catEmbs, settings);
    }
    this.tickStop();
    this.pool.terminate();
    return this.records;
  }
}

/** Preklasifikuje už spracované záznamy (napr. po zmene kategórií v nastaveniach). */
export async function reclassify(records, settings) {
  let catEmbs;
  let error = null;
  try { catEmbs = await categoryEmbeddings(settings); } catch (err) { error = err; catEmbs = noEmbeddings(settings); }
  for (const r of records) {
    assign(r, catEmbs, settings);
  }
  if (error) throw error;
}

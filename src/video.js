// Videá: zábery cez <video> (náhľad, CLIP, OCR), dátum nakrútenia z MP4/MOV a odtlačok súboru.
const TIMEOUT = 15000;
const POINTS = [0.1, 0.4, 0.75];

const once = (el, ok) => new Promise((resolve, reject) => {
  const done = (fn, v) => { clearTimeout(t); el.removeEventListener(ok, onOk); el.removeEventListener('error', onErr); fn(v); };
  const onOk = () => done(resolve);
  const onErr = () => done(reject, new Error('Prehliadač toto video nevie prehrať (kodek)'));
  const t = setTimeout(() => done(reject, new Error('Video sa nepodarilo načítať včas')), TIMEOUT);
  el.addEventListener(ok, onOk);
  el.addEventListener('error', onErr);
});

/**
 * Vytiahne z videa niekoľko záberov.
 * @returns {Promise<{frames:OffscreenCanvas[], width:number, height:number, duration:number}>}
 */
export async function videoFrames(file, shortSide) {
  const v = document.createElement('video');
  const url = URL.createObjectURL(file);
  v.muted = true;
  v.playsInline = true;
  v.preload = 'auto';
  try {
    const loaded = once(v, 'loadeddata');
    v.src = url;
    await loaded;
    const width = v.videoWidth, height = v.videoHeight;
    if (!width) throw new Error('Súbor neobsahuje obraz');
    const duration = Number.isFinite(v.duration) ? v.duration : 0;
    const scale = Math.min(1, shortSide / Math.min(width, height));
    const frames = [];
    for (const p of duration ? POINTS : [0]) {
      const seeked = once(v, 'seeked');
      v.currentTime = duration * p;
      await seeked;
      const c = new OffscreenCanvas(Math.max(1, Math.round(width * scale)), Math.max(1, Math.round(height * scale)));
      c.getContext('2d').drawImage(v, 0, 0, c.width, c.height);
      frames.push(c);
    }
    return { frames, width, height, duration };
  } finally {
    v.removeAttribute('src');
    v.load();
    URL.revokeObjectURL(url);
  }
}

const hex = (buf) => [...new Uint8Array(buf)].map((b) => b.toString(16).padStart(2, '0')).join('');

/** SHA-256; pri veľkých videách z veľkosti a troch 8 MB úsekov, aby sa celý súbor nenačítal do pamäte. */
async function fingerprint(file) {
  const PART = 8 * 1024 * 1024;
  if (file.size <= PART * 8) return hex(await crypto.subtle.digest('SHA-256', await file.arrayBuffer()));
  const mid = Math.floor(file.size / 2);
  const blob = new Blob([String(file.size), file.slice(0, PART), file.slice(mid, mid + PART), file.slice(-PART)]);
  return 'cast-' + hex(await crypto.subtle.digest('SHA-256', await blob.arrayBuffer()));
}

/** Dátum nakrútenia z hlavičky MP4/MOV (box moov/mvhd). */
async function creationDate(file) {
  let pos = 0;
  for (let i = 0; i < 50 && pos + 16 <= file.size; i++) {
    const h = new DataView(await file.slice(pos, pos + 16).arrayBuffer());
    let size = h.getUint32(0);
    const type = String.fromCharCode(h.getUint8(4), h.getUint8(5), h.getUint8(6), h.getUint8(7));
    let head = 8;
    if (size === 1) { size = Number(h.getBigUint64(8)); head = 16; }
    if (type === 'moov') {
      const m = new DataView(await file.slice(pos + head, pos + head + 32).arrayBuffer());
      if (m.byteLength < 20 || m.getUint32(4) !== 0x6d766864) return null; // 'mvhd'
      const sec = m.getUint8(8) === 1 ? Number(m.getBigUint64(12)) : m.getUint32(12);
      const t = (sec - 2082844800) * 1000; // sekundy od 1904
      return t > Date.UTC(1995, 0) && t < Date.now() + 864e5 ? t : null;
    }
    if (size < 8) return null;
    pos += size;
  }
  return null;
}

/** Analýza videa; keď sa nedá prehrať, vráti aspoň odtlačok a dátum. */
export async function analyzeVideo(file, thumbSize) {
  const sha256 = await fingerprint(file);
  const exifDate = await creationDate(file).catch(() => null);
  try {
    const { frames, width, height, duration } = await videoFrames(file, thumbSize);
    const blobs = await Promise.all(frames.map((c) => c.convertToBlob({ type: 'image/jpeg', quality: 0.78 })));
    return { sha256, exifDate, width, height, duration, thumb: blobs[Math.floor(blobs.length / 2)], frames: blobs, error: null };
  } catch (err) {
    return { sha256, exifDate, error: err.message };
  }
}

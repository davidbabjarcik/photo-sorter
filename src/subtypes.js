// Druhý stupeň triedenia: typ screenshotu alebo téma videa. Rozhoduje text (OCR), appka v názve a CLIP.
import { categoryScores } from './classify.js';

const OTHER = {
  screenshot: { id: 'shot-other', name: 'Iné screenshoty', icon: '📱' },
  video: { id: 'video-other', name: 'Iné videá', icon: '🎞️' },
};
const MIN_CONFIDENCE = 0.25;

// Samsung: Screenshot_20240701_101500_WhatsApp.jpg · Xiaomi: Screenshot_2024-07-01-10-15-00-123_com.whatsapp.jpg
const APP_IN_NAME = /^screenshot[_-]\d[\d_-]*[_-]([a-z].*?)(?: ?\(\d+\))?\.[a-z]+$/i;

export function appFromName(name) {
  const m = name.match(APP_IN_NAME);
  return m ? m[1].trim() : null;
}

/** Malé písmená bez diakritiky, slová oddelené jednou medzerou. */
export const normText = (s) => String(s || '').normalize('NFD').replace(/[\u0300-\u036f]/g, '').toLowerCase().replace(/[^a-z0-9]+/g, ' ').trim();

// Poradie je dôležité (napr. „YouTube Music“ pred „YouTube“, „Google Maps“ pred „Google“).
const APPS = [
  ['shot-songs', /shazam|spotify|soundcloud|beatport|deezer|tidal|music|rekordbox|serato/],
  ['shot-ai', /openai|chatgpt|gemini|copilot|perplexity|midjourney/],
  ['shot-maps', /maps|waze|mapy|uber|bolt|citymapper|booking|airbnb/],
  ['shot-chat', /whatsapp|messenger|orca|telegram|signal|viber|discord|slack|teams|snapchat|messag|\bmms\b|spravy|wechat|skype/],
  ['shot-mail', /gmail|outlook|e ?mail|android gm|protonmail/],
  ['shot-social', /instagram|facebook|tiktok|musically|twitter|reddit|threads|pinterest|linkedin/],
  ['shot-bank', /bank|revolut|paypal|wallet|george|tatra|\bvub|csob|\bwise\b|finax|binance|coinbase/],
  ['shot-shop', /amazon|alza|ebay|aliexpress|temu|shein|zalando|vinted|bazos|heureka|\bshop|wolt|foodora|bistro/],
  ['shot-media', /youtube|netflix|\bhbo|disney|twitch|\bvlc\b/],
  ['shot-system', /settings|nastavenia|launcher|one ?ui|systemui|securitycenter|calculator|kalkula|clock|hodiny/],
  ['shot-web', /chrome|firefox|safari|internet|browser|opera|brave|\bedge\b|google/],
];

export function typeIdFromApp(app) {
  const s = normText(app);
  return s ? APPS.find(([, re]) => re.test(s))?.[0] ?? null : null;
}

/** Nájdené kľúčové slová; hviezdička na konci znamená „začína na“ (sklad* → skladba, skladby). */
export function keywordHits(text, keywords) {
  if (!text || !keywords?.length) return [];
  // OCR si pletie „AI“ s „Al“
  const hay = ` ${normText(text).replace(/\bal\b/g, 'ai')} `;
  return keywords.filter((k) => {
    const w = normText(k);
    return w && hay.includes(` ${w}${k.trim().endsWith('*') ? '' : ' '}`);
  });
}

/**
 * @param {any} rec
 * @param {{cat:any, embs:Float32Array[]}[]} types – typy z nastavení
 * @param {'screenshot'|'video'} kind
 * @returns {{type:any, p:number, reason:string}|null}
 */
export function classifySub(rec, types, kind) {
  if (!types.length) return null; // podtriedenie je vypnuté
  const clip = rec.emb && types.some((t) => t.embs.length)
    ? new Map(categoryScores(rec.emb, types.filter((t) => t.embs.length)).map((s) => [s.cat.id, s.p])) : new Map();
  // Téma môže byť aj v názve súboru, preto sa hľadá v texte aj v ňom.
  const text = `${rec.text || ''}\n${rec.name}`;
  const scored = types.map(({ cat }) => {
    const hits = keywordHits(text, cat.keywords);
    return { cat, hits, p: clip.get(cat.id) || 0 };
  }).sort((a, b) => b.hits.length - a.hits.length || b.p - a.p); // slová majú prednosť pred odhadom z obrazu
  const best = scored[0];
  const byText = () => ({ type: best.cat, p: 0, reason: `text: ${best.hits.slice(0, 3).join(', ')}` });

  if (best.hits.length >= 2) return byText();
  if (kind === 'screenshot') {
    const id = typeIdFromApp(appFromName(rec.name));
    const byApp = id && types.find((t) => t.cat.id === id);
    if (byApp) return { type: byApp.cat, p: 0, reason: 'appka v názve' };
  }
  if (best.hits.length) return byText();
  if (best.p >= MIN_CONFIDENCE) return { type: best.cat, p: best.p, reason: 'CLIP' };
  return { type: OTHER[kind], p: best.p, reason: clip.size ? 'nízka istota' : 'bez AI' };
}

// Predvolené kategórie a nastavenia. CLIP rozumie najlepšie anglicky, preto sú prompty v angličtine.
import { kvGet, kvSet } from './db.js';

export const MODEL_ID = 'Xenova/clip-vit-base-patch32';

const cat = (id, name, icon, prompts, extra = {}) => ({ id, name, icon, prompts, ...extra });

/** Podkategória druhého stupňa: rozhoduje text (keywords), potom CLIP (prompts). */
const sub = (id, name, icon, keywords, prompts) => ({ id, name, icon, prompts, keywords });

const SONG_WORDS = ['shazam', 'spotify', 'soundcloud', 'beatport', 'apple music', 'youtube music', 'deezer', 'tidal', 'tracklist*', 'track id', 'now playing', 'prave hra', 'skladb*', 'pesnick*', 'playlist*', 'remix', 'extended mix', 'original mix', 'radio edit', 'feat', 'lyrics'];
const DJ_WORDS = ['dj', 'djs', 'djing', 'rekordbox', 'serato', 'traktor', 'virtualdj', 'cdj*', 'ddj*', 'beatmatch*', 'hot cue*', 'cue point*', 'crossfader', 'harmonic mixing', 'mashup*', 'bpm'];
const AI_WORDS = ['chatgpt', 'openai', 'gpt*', 'claude', 'gemini', 'copilot', 'midjourney', 'perplexity', 'stable diffusion', 'llm*', 'prompt*', 'ai tip*', 'ai tool*', 'ai app*', 'ai agent*', 'ai video*', 'ai nastroj*', 'using ai', 'with ai', 'pomocou ai', 'umela inteligencia', 'umelej inteligencie', 'artificial intelligence'];

export const DEFAULT_SETS = [
  {
    id: 'general',
    name: 'Všeobecné',
    enabled: true,
    categories: [
      cat('selfie', 'Selfie', '🤳', ['a selfie', 'a close-up selfie of a person holding a phone', 'a front camera photo of a face']),
      cat('family', 'Rodina a priatelia', '👨‍👩‍👧', ['a photo of family members together', 'a group of friends posing for a photo', 'people smiling together at home', 'a child playing', 'a portrait photo of a person', 'a pet dog or cat at home']),
      cat('events', 'Eventy a svadby', '💍', ['a wedding ceremony', 'a bride and groom', 'a party celebration with guests', 'a birthday party with balloons', 'a sports match in a stadium']),
      cat('food', 'Jedlo', '🍽️', ['a photo of food on a plate', 'a meal in a restaurant', 'a birthday cake', 'a drink or cocktail', 'a cup of coffee', 'bread and pastries']),
      cat('travel', 'Cestovanie', '✈️', ['a travel photo of a famous landmark', 'a city street while traveling', 'an airport or airplane window view', 'a tourist on vacation', 'a beach resort']),
      cat('nature', 'Príroda a výhľady', '🏞️', ['a landscape with mountains', 'a forest or nature scene', 'a sunset over the sea', 'a scenic view', 'flowers and plants', 'a wild animal in nature', 'a beach with the ocean and sky']),
      cat('screenshots', 'Screenshoty', '📱', ['a screenshot of a phone screen', 'a screenshot of a website or app user interface', 'a screenshot of a chat conversation', 'a computer desktop screenshot'], { nonPhoto: true, screenshot: true }),
      cat('memes', 'Memy a preposlané', '😂', ['a meme with text caption', 'a funny internet meme', 'an image with large text overlay', 'a cartoon or comic image'], { nonPhoto: true }),
      cat('docs', 'Doklady a bločky', '🧾', ['a photo of a paper receipt', 'a scanned document', 'an ID card or passport', 'an invoice or bill', 'a page of printed text'], { nonPhoto: true }),
      cat('things', 'Veci a nákupy', '🛍️', ['a product photo of an object', 'an item for sale', 'clothes or shoes', 'a close-up of a gadget on a table', 'furniture in a store']),
    ],
  },
  {
    id: 'jef',
    name: 'Eventy (JEF PRODUCTION)',
    enabled: true,
    categories: [
      cat('stage', 'Stage a svetlá', '🎆', ['a concert stage with colorful lights', 'stage lighting and lasers in the dark', 'a performer on a stage', 'moving head lights and smoke on stage']),
      cat('crowd', 'Publikum', '🙌', ['a crowd of people at a concert', 'audience with raised hands', 'a festival crowd at night', 'people dancing at a club']),
      cat('dj', 'DJ pult', '🎧', ['a DJ mixing at a DJ booth', 'DJ controller and turntables', 'a DJ playing music with headphones']),
      cat('tech', 'Technika', '🔌', ['audio equipment and loudspeakers', 'a mixing console with cables', 'lighting equipment and stage truss rigging', 'technical equipment cases']),
      cat('backstage', 'Backstage', '🎬', ['a backstage area behind the scenes', 'a crew working backstage', 'artists in a dressing room', 'event setup before the show']),
      cat('posters', 'Plagáty a flyery', '🎟️', ['an event poster', 'a party flyer with text', 'a concert advertisement graphic', 'a festival line-up poster'], { nonPhoto: true }),
    ],
  },
  {
    // Druhý stupeň: delí len to, čo skončilo v kategórii Screenshoty.
    // Kľúčové slová sa hľadajú v prečítanom texte (OCR) a v názve súboru; „*“ na konci = začína na.
    id: 'shots',
    name: 'Typy screenshotov (podpriečinky v Screenshoty)',
    enabled: true,
    sub: 'screenshot',
    categories: [
      sub('shot-songs', 'Názvy skladieb', '🎵', SONG_WORDS, ['a screenshot of a music player with album cover', 'a screenshot of a playlist with song titles', 'a screenshot of a song recognition app']),
      sub('shot-dj', 'DJ tipy', '🎧', DJ_WORDS, ['a screenshot of DJ software with waveforms', 'a screenshot of a tutorial about DJ equipment']),
      sub('shot-ai', 'AI tipy', '🤖', AI_WORDS, ['a screenshot of a chat with an AI assistant', 'a screenshot of a post about artificial intelligence tools']),
      sub('shot-chat', 'Chaty a správy', '💬', ['napiste spravu', 'type a message', 'zadajte spravu', 'last seen', 'naposledy online', 'zmeskany hovor', 'missed call'], ['a screenshot of a chat conversation with message bubbles', 'a screenshot of a messaging app', 'a screenshot of text messages']),
      sub('shot-social', 'Sociálne siete', '❤️', ['followers', 'sledovatel*', 'liked by', 'paci sa mi to', 'suggested for you'], ['a screenshot of an instagram post', 'a screenshot of a social media feed with likes and comments', 'a screenshot of a social media profile']),
      sub('shot-mail', 'E-maily', '✉️', ['inbox', 'dorucena posta', 'predmet', 'unsubscribe'], ['a screenshot of an email', 'a screenshot of an email inbox']),
      sub('shot-bank', 'Banka a platby', '💳', ['iban', 'zostatok', 'platba*', 'prevod', 'transakci*', 'account balance', 'payment successful', 'variabilny symbol'], ['a screenshot of a banking app with account balance', 'a screenshot of a payment confirmation', 'a screenshot of a list of transactions']),
      sub('shot-shop', 'Nákupy a objednávky', '🛒', ['add to cart', 'do kosika', 'kosik', 'objednavk*', 'order number', 'doprava zdarma', 'free shipping'], ['a screenshot of an online shop product page with price', 'a screenshot of a shopping cart', 'a screenshot of an order confirmation']),
      sub('shot-maps', 'Mapy a cesty', '🗺️', ['directions', 'navigovat', 'prijazd', 'street view'], ['a screenshot of a map with streets', 'a screenshot of a navigation app with a route', 'a satellite map']),
      sub('shot-tickets', 'Lístky a QR kódy', '🎫', ['boarding pass', 'palubn*', 'vstupenk*', 'ticketportal', 'predpredaj', 'qr kod*', 'qr code'], ['a screenshot of a QR code', 'a screenshot of a ticket with a barcode', 'a screenshot of a boarding pass']),
      sub('shot-media', 'Videá a streamovanie', '📺', ['youtube', 'netflix', 'twitch', 'subscribers', 'odberatel*'], ['a screenshot of a video player', 'a screenshot of a movie streaming app']),
      sub('shot-games', 'Hry', '🎮', ['game over', 'high score'], ['a screenshot of a video game', 'a screenshot of a mobile game']),
      sub('shot-code', 'Kód a programy', '💻', ['npm', 'github', 'localhost', 'undefined', 'console', 'javascript', 'python'], ['a screenshot of source code in an editor', 'a screenshot of a terminal or developer console', 'a screenshot of desktop software with toolbars']),
      sub('shot-web', 'Web a články', '🌐', [], ['a screenshot of a website', 'a screenshot of a news article', 'a screenshot of search results']),
      sub('shot-system', 'Nastavenia a systém', '⚙️', ['bluetooth', 'mobilne data', 'software update', 'aktualizacia softveru'], ['a screenshot of phone settings', 'a screenshot of an error message dialog', 'a screenshot of a phone home screen with app icons']),
    ],
  },
  {
    id: 'videos',
    name: 'Témy videí a TikTokov (podpriečinky vo Videá)',
    enabled: true,
    sub: 'video',
    categories: [
      sub('video-dj', 'DJ tipy', '🎧', DJ_WORDS, ['a DJ mixing on a controller', 'a close-up of DJ decks and a mixer', 'DJ software with waveforms on a screen']),
      sub('video-ai', 'AI tipy', '🤖', AI_WORDS, ['a video about artificial intelligence tools', 'a screen recording of a chat with an AI assistant']),
      sub('video-songs', 'Hudba a skladby', '🎵', SONG_WORDS, ['a person singing into a microphone', 'a person playing a musical instrument', 'a music player with album cover']),
      sub('video-party', 'Koncerty a party', '🎉', ['festival', 'aftermovie', 'live set'], ['a concert crowd in front of a stage with lights', 'people dancing in a nightclub']),
      sub('video-food', 'Recepty a jedlo', '🍳', ['recept*', 'recipe*', 'ingredients', 'ingrediencie'], ['a person cooking food in a kitchen', 'a plate of food']),
      sub('video-fitness', 'Cvičenie', '💪', ['workout', 'trening*', 'cviceni*', 'cvik*'], ['a person working out in a gym', 'a person doing exercise']),
      sub('video-tech', 'Technika a návody', '🛠️', ['tutorial', 'navod*', 'iphone tip*', 'how to'], ['a screen recording of a computer program', 'a person repairing or assembling something', 'a review of an electronic gadget']),
      sub('video-travel', 'Cestovanie a príroda', '✈️', ['travel*', 'dovolenk*'], ['a travel video of a city or beach', 'a landscape with mountains']),
      sub('video-people', 'Ľudia a rodina', '👨‍👩‍👧', [], ['a home video of family and friends', 'a child playing', 'a birthday party at home']),
      sub('video-pets', 'Zvieratá', '🐾', [], ['a video of a dog', 'a video of a cat']),
      sub('video-cars', 'Autá', '🚗', [], ['a video of a car', 'driving on a road seen from inside a car']),
    ],
  },
];

export const FALLBACK_CATEGORY = { id: 'other', name: 'Ostatné', icon: '🗂️', prompts: [] };
export const VIDEO_CATEGORY = { id: 'videos', name: 'Videá', icon: '🎬', prompts: [] };
export const DUPES_FOLDER = '_Duplikáty';

export const DEFAULT_SETTINGS = {
  sets: DEFAULT_SETS,
  eventGapHours: 6,
  minConfidence: 0.2, // pod touto istotou ide fotka do „Ostatné“
  screenshotHeuristics: true,
  readText: true, // čítanie textu (OCR) zo screenshotov a videí
  videos: true, // hľadať v priečinku aj videá
  nearDupHamming: 5, // dHash vzdialenosť pre „takmer rovnaké“
  nearDupClip: 0.965, // podobnosť CLIP embeddingov (fotky blízko v čase)
  layout: 'cat-date', // 'cat' | 'date' | 'cat-date' | 'cam'
  dupes: 'folder', // 'folder' | 'skip' | 'keep'
  mode: 'copy', // 'copy' | 'move'
  forceWasm: false,
  batchSize: 8,
};

const clone = (o) => JSON.parse(JSON.stringify(o));

export async function loadSettings() {
  const saved = (await kvGet('settings')) || {};
  // Kategórie sa ukladajú len ak ich používateľ upravil – inak sa vždy použijú aktuálne predvolené.
  if (!saved.setsCustomized) delete saved.sets;
  // Upravené nastavenia zo staršej verzie nemusia obsahovať novšie sady – doplň ich.
  else for (const d of DEFAULT_SETS) if (!saved.sets.some((s) => s.id === d.id)) saved.sets.push(clone(d));
  return { ...clone(DEFAULT_SETTINGS), ...saved };
}

export async function saveSettings(s) {
  const out = clone(s);
  if (!out.setsCustomized) delete out.sets;
  await kvSet('settings', out);
}

export function resetSettings() {
  return clone(DEFAULT_SETTINGS);
}

export function activeCategories(settings) {
  return settings.sets.filter((s) => s.enabled && !s.sub).flatMap((s) => s.categories.filter((c) => c.prompts.length));
}

/** Druhý stupeň triedenia pre 'screenshot' alebo 'video'; prázdne pole = vypnuté. */
export function activeSubTypes(settings, kind) {
  return settings.sets.filter((s) => s.enabled && s.sub === kind).flatMap((s) => s.categories.filter((c) => c.prompts.length || c.keywords?.length));
}

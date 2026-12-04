/**
 * Son du jeu (Web Audio : boucles sans blanc).
 * Transitions façon DJ : fondu à puissance constante (cosinus pour la musique qui sort, sinus pour celle qui
 * entre : le volume perçu ne creuse pas) et balayage de filtre (la sortante perd ses aigus, l'entrante
 * s'ouvre). Une transition peut s'inverser en cours : chaque piste repart de son niveau actuel.
 * Les navigateurs bloquent le son avant une interaction : le contexte démarre au premier clic / touche.
 */
export type Track = 'menu' | 'game' | 'minigame';

const FILES: Record<Track | 'resume', string> = {
  menu: '/audio/menu.ogg',
  game: '/audio/intro.ogg',
  minigame: '/audio/main.ogg',
  resume: '/audio/interface_menu.ogg',
};
/** Filtre grand ouvert / fermé (Hz). */
const OPEN = 20000;
const CLOSED = 300;
/** Une musique qui entre démarre déjà audible (filtre entrouvert) : pas d'impression de retard. */
const IN_START = 1500;
/** Pas de mise à jour des fondus (ms) ; chaque pas est lissé par setTargetAtTime. */
const TICK = 30;

interface Voice {
  src: AudioBufferSourceNode;
  gain: GainNode;
  filter: BiquadFilterNode;
  stopTimer: number | null;
  /** Niveau et fréquence de coupure actuels (suivis ici : pas de lecture des AudioParam). */
  g: number;
  f: number;
  fade: { g0: number; f0: number; to: 0 | 1; t0: number; dur: number } | null;
}

let ctx: AudioContext | null = null;
let musicBus: GainNode | null = null;
let sfxBus: GainNode | null = null;
const buffers = new Map<string, Promise<AudioBuffer | null>>();
const voices = new Map<Track, Voice>();
let wanted: Track | null = null;
let wantedFade = 1.2;
let volumes = { music: 0.6, sfx: 0.8 };

function load(url: string) {
  if (!ctx) return Promise.resolve(null);
  const c = ctx;
  let p = buffers.get(url);
  if (!p) {
    p = fetch(url)
      .then((r) => r.arrayBuffer())
      .then((b) => c.decodeAudioData(b))
      .catch(() => null);
    buffers.set(url, p);
  }
  return p;
}

/** À appeler sur une interaction utilisateur : crée/relance le contexte audio. */
export function unlockAudio() {
  if (!ctx) {
    ctx = new AudioContext();
    musicBus = ctx.createGain();
    sfxBus = ctx.createGain();
    musicBus.connect(ctx.destination);
    sfxBus.connect(ctx.destination);
    setVolumes(volumes.music, volumes.sfx);
    for (const url of Object.values(FILES)) void load(url);
    if (wanted) void playMusic(wanted, wantedFade);
  }
  if (ctx.state === 'suspended') void ctx.resume();
}

export function setVolumes(music: number, sfx: number) {
  volumes = { music, sfx };
  if (!ctx || !musicBus || !sfxBus) return;
  musicBus.gain.setTargetAtTime(music, ctx.currentTime, 0.05);
  sfxBus.gain.setTargetAtTime(sfx, ctx.currentTime, 0.05);
}

/**
 * Amène une voix vers `to` (0 ou 1) en `dur` s, depuis son niveau actuel : courbe sinus en montée,
 * cosinus en descente (somme des puissances constante pendant un fondu enchaîné), filtre balayé en
 * fréquence logarithmique (perçu comme régulier). Piloté par un minuteur : inversable à tout moment.
 */
function ramp(v: Voice, to: 0 | 1, dur: number) {
  if (!ctx) return;
  v.fade = { g0: v.g, f0: v.f, to, t0: performance.now() / 1000, dur: Math.max(dur, 0.01) };
  startTicker();
}

let ticker: number | null = null;
function startTicker() {
  if (ticker !== null) return;
  ticker = window.setInterval(() => {
    if (!ctx) return;
    let active = false;
    for (const v of voices.values()) {
      const fd = v.fade;
      if (!fd) continue;
      const k = Math.min(1, (performance.now() / 1000 - fd.t0) / fd.dur);
      const shape = fd.to ? Math.sin((k * Math.PI) / 2) : 1 - Math.cos((k * Math.PI) / 2);
      v.g = fd.g0 + (fd.to - fd.g0) * shape;
      // Montée : le filtre s'ouvre vite (racine) ; descente : il se ferme régulièrement.
      v.f = fd.f0 * Math.pow((fd.to ? OPEN : CLOSED) / fd.f0, fd.to ? Math.sqrt(k) : k);
      v.gain.gain.setTargetAtTime(v.g, ctx.currentTime, 0.015);
      v.filter.frequency.setTargetAtTime(v.f, ctx.currentTime, 0.015);
      if (k >= 1) v.fade = null;
      else active = true;
    }
    if (!active && ticker !== null) {
      clearInterval(ticker);
      ticker = null;
    }
  }, TICK);
}

async function voiceFor(track: Track): Promise<Voice | null> {
  const existing = voices.get(track);
  if (existing) return existing;
  const buf = await load(FILES[track]);
  if (!buf || !ctx || !musicBus) return null;
  const again = voices.get(track); // créée pendant le chargement
  if (again) return again;
  const src = ctx.createBufferSource();
  src.buffer = buf;
  src.loop = true;
  const filter = ctx.createBiquadFilter();
  filter.type = 'lowpass';
  filter.Q.value = 0.7;
  filter.frequency.value = CLOSED;
  const gain = ctx.createGain();
  gain.gain.value = 0;
  src.connect(filter).connect(gain).connect(musicBus);
  src.start();
  filter.frequency.value = IN_START;
  const v: Voice = { src, gain, filter, stopTimer: null, g: 0, f: IN_START, fade: null };
  voices.set(track, v);
  return v;
}

/** Musique voulue, en fondu enchaîné de `fade` s avec la précédente ; null = silence. */
export async function playMusic(track: Track | null, fade = 1.2) {
  wanted = track;
  wantedFade = fade;
  if (!ctx) return;
  for (const [t, v] of voices) {
    if (t === track) continue;
    ramp(v, 0, fade);
    if (v.stopTimer !== null) clearTimeout(v.stopTimer);
    // Arrêt une fois silencieuse, sauf si elle est redevenue la piste voulue entre-temps.
    v.stopTimer = window.setTimeout(() => {
      if (wanted === t) return;
      v.src.stop();
      v.src.disconnect();
      voices.delete(t);
    }, fade * 1000 + 100);
  }
  if (!track) return;
  const v = await voiceFor(track);
  if (!v || wanted !== track) return;
  if (v.stopTimer !== null) {
    clearTimeout(v.stopTimer);
    v.stopTimer = null;
  }
  ramp(v, 1, fade);
}

/** Son « reprendre la visite ». */
export async function playResume() {
  if (!ctx || !sfxBus) return;
  const buf = await load(FILES.resume);
  if (!buf || !ctx || !sfxBus) return;
  const src = ctx.createBufferSource();
  src.buffer = buf;
  src.connect(sfxBus);
  src.start();
}

/** Debug (dev) : niveaux et coupures des musiques en cours, `window.__audio()`. */
if (import.meta.env.DEV && typeof window !== 'undefined') {
  Object.assign(window, {
    __audio: () => Object.fromEntries([...voices].map(([t, v]) => [t, { g: +v.g.toFixed(2), f: Math.round(v.f) }])),
  });
}

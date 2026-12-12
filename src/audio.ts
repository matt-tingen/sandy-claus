/**
 * Game sounds are made with Web Audio oscillators and noise. The win screen's waves, Santa's sigh and grumbles,
 * the rubber stamps and Mrs. Claus's envelopes and letters are recordings (CC0, see sounds/SOURCES.txt).
 * The music is "Jingle Bells" (public domain) as a calypso on steel drums.
 */
import ahhUrl from './sounds/santa-ahh.mp3';
import wavesUrl from './sounds/gentle-waves.mp3';
import grumbleUrl from './sounds/santa-grumble.mp3';
import stamp2Url from './sounds/stamp-2.mp3';
import stamp4Url from './sounds/stamp-4.mp3';
import unfoldUrl from './sounds/paper-unfold.mp3';
import envArriveUrl from './sounds/envelope-arrive.mp3';
import envFlipUrl from './sounds/envelope-flip.mp3';
import envTearUrl from './sounds/envelope-tear.mp3';
import envOutUrl from './sounds/letter-slide-out.mp3';
import envDropUrl from './sounds/envelope-drop.mp3';

const SETTINGS_KEY = 'sandy-claus-audio-v1';

export const settings: { sfx: boolean; music: boolean } = (() => {
  try {
    return { sfx: true, music: true, ...JSON.parse(localStorage.getItem(SETTINGS_KEY) ?? '{}') };
  } catch {
    return { sfx: true, music: true };
  }
})();

let ac: AudioContext | null = null;
let sfxBus: GainNode;
let musicBus: GainNode;
let noiseBuf: AudioBuffer;

const SFX_VOLUME = 0.5;
const MUSIC_VOLUME = 0.22;

/** Browsers only allow audio after a user gesture; call this from input handlers. */
export function unlock() {
  if (!ac) {
    ac = new AudioContext();
    sfxBus = ac.createGain();
    musicBus = ac.createGain();
    sfxBus.connect(ac.destination);
    musicBus.connect(ac.destination);
    noiseBuf = ac.createBuffer(1, ac.sampleRate, ac.sampleRate);
    const data = noiseBuf.getChannelData(0);
    for (let i = 0; i < data.length; i++) data[i] = Math.random() * 2 - 1;
    applySettings();
    if (musicOn) startScheduler();
    loadRecordings();
  }
  if (ac.state === 'suspended') void ac.resume();
}

function applySettings() {
  if (!ac) return;
  sfxBus.gain.value = settings.sfx ? SFX_VOLUME : 0;
  musicBus.gain.setTargetAtTime(settings.music && musicOn ? MUSIC_VOLUME : 0, ac.currentTime, 0.05);
}

function store() {
  try {
    localStorage.setItem(SETTINGS_KEY, JSON.stringify(settings));
  } catch {
    // Settings then last only for this visit.
  }
}

export function toggleSfx() {
  settings.sfx = !settings.sfx;
  store();
  applySettings();
}

export function toggleMusic() {
  settings.music = !settings.music;
  store();
  applySettings();
}

const hz = (midi: number) => 440 * 2 ** ((midi - 69) / 12);

function tone(dest: AudioNode, freq: number, t: number, dur: number, vol: number, type: OscillatorType = 'sine', slideTo?: number) {
  const o = ac!.createOscillator();
  const g = ac!.createGain();
  o.type = type;
  o.frequency.setValueAtTime(freq, t);
  if (slideTo) o.frequency.exponentialRampToValueAtTime(slideTo, t + dur);
  g.gain.setValueAtTime(0.0001, t);
  g.gain.exponentialRampToValueAtTime(vol, t + 0.01);
  g.gain.exponentialRampToValueAtTime(0.0001, t + dur);
  o.connect(g).connect(dest);
  o.start(t);
  o.stop(t + dur + 0.02);
}

function noise(dest: AudioNode, t: number, dur: number, vol: number, filter: number) {
  const src = ac!.createBufferSource();
  src.buffer = noiseBuf;
  const f = ac!.createBiquadFilter();
  f.type = 'highpass';
  f.frequency.value = filter;
  const g = ac!.createGain();
  g.gain.setValueAtTime(vol, t);
  g.gain.exponentialRampToValueAtTime(0.0001, t + dur);
  src.connect(f).connect(g).connect(dest);
  src.start(t, Math.random() * 0.5);
  src.stop(t + dur + 0.02);
}

/** A steel-drum hit: a few inharmonic partials with a fast decay. */
function steel(dest: AudioNode, midi: number, t: number, vol: number) {
  const f = hz(midi);
  tone(dest, f, t, 0.5, vol);
  tone(dest, f * 2.01, t, 0.25, vol * 0.4);
  tone(dest, f * 3.98, t, 0.12, vol * 0.15);
}

function bell(dest: AudioNode, midi: number, t: number, vol: number) {
  const f = hz(midi);
  tone(dest, f, t, 0.6, vol);
  tone(dest, f * 2.76, t, 0.3, vol * 0.3);
  tone(dest, f * 5.4, t, 0.15, vol * 0.15);
}

function play(fn: (t: number) => void) {
  if (!ac || !settings.sfx) return;
  fn(ac.currentTime + 0.005);
}

export const sfx = {
  gift: () => play((t) => [76, 79, 84].forEach((n, i) => bell(sfxBus, n, t + i * 0.07, 0.3))),
  coal: () => play((t) => {
    tone(sfxBus, 110, t, 0.25, 0.5, 'sine', 55);
    noise(sfxBus, t, 0.12, 0.25, 800);
  }),
  wrong: () => play((t) => {
    tone(sfxBus, 220, t, 0.18, 0.25, 'square', 180);
    tone(sfxBus, 165, t + 0.16, 0.3, 0.25, 'square', 120);
  }),
  chime: () => play((t) => [72, 67, 69, 60].forEach((n, i) => bell(sfxBus, n, t + i * 0.35, 0.3))),
  shiftOver: () => play((t) => [72, 76, 79, 84].forEach((n, i) => steel(sfxBus, n, t + i * 0.11, 0.35))),
  win: () => play((t) => [72, 76, 79, 84, 79, 84].forEach((n, i) => bell(sfxBus, n, t + i * 0.13, 0.32))),
  lose: () => play((t) => [67, 66, 65, 64].forEach((n, i) => tone(sfxBus, hz(n), t + i * 0.28, 0.4, 0.25, 'triangle'))),
  ui: () => play((t) => tone(sfxBus, 660, t, 0.05, 0.2, 'triangle')),
};

// ---------- music ----------

/** Jingle Bells chorus: [midi, beats]. 0 is a rest. */
const MELODY: [number, number][] = [
  [76, 1], [76, 1], [76, 2], [76, 1], [76, 1], [76, 2], [76, 1], [79, 1], [72, 1.5], [74, 0.5], [76, 4],
  [77, 1], [77, 1], [77, 1.5], [77, 0.5], [77, 1], [76, 1], [76, 1], [76, 0.5], [76, 0.5],
  [76, 1], [74, 1], [74, 1], [76, 1], [74, 2], [79, 2],
  [76, 1], [76, 1], [76, 2], [76, 1], [76, 1], [76, 2], [76, 1], [79, 1], [72, 1.5], [74, 0.5], [76, 4],
  [77, 1], [77, 1], [77, 1.5], [77, 0.5], [77, 1], [76, 1], [76, 1], [76, 0.5], [76, 0.5],
  [79, 1], [79, 1], [77, 1], [74, 1], [72, 4],
];
/** One bass root per bar (4 beats). */
const BASS = [48, 48, 48, 48, 53, 48, 50, 55, 48, 48, 48, 48, 53, 48, 55, 48];
const BEATS = BASS.length * 4;
const TEMPO = 132;
const TEMPO_FAST = 152;

let musicOn = false;
let fast = false;
let beat = 0;
let nextTime = 0;
let timer: number | undefined;
const STEP = 0.5;

/** Melody notes keyed by their start beat. */
const melodyAt = new Map<number, number>();
{
  let b = 0;
  for (const [n, len] of MELODY) {
    if (n) melodyAt.set(b, n);
    b += len;
  }
}

function schedule() {
  if (!ac) return;
  const spb = 60 / (fast ? TEMPO_FAST : TEMPO);
  while (nextTime < ac.currentTime + 0.2) {
    const b = beat % BEATS;
    const note = melodyAt.get(b);
    if (note) steel(musicBus, note, nextTime, 0.35);
    const root = BASS[Math.floor(b / 4)];
    const inBar = b % 4;
    // Calypso bass: root on 1, fifth on the "and" of 2, root on 3 and 4.
    if (inBar === 0 || inBar === 2 || inBar === 3) tone(musicBus, hz(root), nextTime, 0.3, 0.45, 'triangle');
    if (inBar === 1.5) tone(musicBus, hz(root + 7), nextTime, 0.2, 0.35, 'triangle');
    // Shaker on every eighth, accented off-beats.
    noise(musicBus, nextTime, 0.05, b % 1 ? 0.12 : 0.06, 6000);
    nextTime += spb * STEP;
    beat += STEP;
  }
}

function startScheduler() {
  nextTime = ac!.currentTime + 0.05;
  timer ??= window.setInterval(schedule, 50);
}

/** Music runs while `on`; `faster` speeds it up (Santa is working overtime). */
export function setMusic(on: boolean, faster = false) {
  fast = faster;
  if (on === musicOn) return;
  musicOn = on;
  if (!ac) return;
  applySettings();
  if (on) startScheduler();
  else if (timer !== undefined) {
    window.clearInterval(timer);
    timer = undefined;
  }
}

// ---------- recordings ----------

type Recording = 'ahh' | 'waves' | 'grumble' | 'stamp2' | 'stamp4' | 'unfold' | 'arrive' | 'flip' | 'tear' | 'out' | 'drop';
export type EnvelopeStep = 'arrive' | 'flip' | 'tear' | 'out' | 'drop' | 'settle';
const recordings: Record<Recording, { url: string; buf?: AudioBuffer }> = {
  ahh: { url: ahhUrl },
  waves: { url: wavesUrl },
  grumble: { url: grumbleUrl },
  stamp2: { url: stamp2Url },
  stamp4: { url: stamp4Url },
  unfold: { url: unfoldUrl },
  arrive: { url: envArriveUrl },
  flip: { url: envFlipUrl },
  tear: { url: envTearUrl },
  out: { url: envOutUrl },
  drop: { url: envDropUrl },
};

// Downloads start with the page, so the first tap only has to decode them.
const downloads = new Map(Object.values(recordings).map((r) => [r, fetch(r.url).then((res) => res.arrayBuffer())]));

function loadRecordings() {
  for (const [r, data] of downloads) {
    void data
      .then((bytes) => ac!.decodeAudioData(bytes))
      .then((buf) => {
        r.buf = buf;
        if (oceanOn) setOcean(true, true);
      });
  }
}

let oceanOn = false;
let ocean: GainNode | null = null;

/** The sea loops on the sound effects bus; MP3 padding at the ends is skipped so the loop has no gap. */
function startOcean(buf: AudioBuffer) {
  const a = ac!;
  ocean = a.createGain();
  ocean.gain.value = 0;
  ocean.connect(sfxBus);
  const src = a.createBufferSource();
  src.buffer = buf;
  src.loop = true;
  const data = buf.getChannelData(0);
  let first = 0;
  let last = data.length - 1;
  while (first < last && Math.abs(data[first]) < 1e-4) first++;
  while (last > first && Math.abs(data[last]) < 1e-4) last--;
  src.loopStart = first / buf.sampleRate;
  src.loopEnd = (last + 1) / buf.sampleRate;
  src.connect(ocean);
  src.start(a.currentTime, src.loopStart);
}

/** Calm waves on a sandy beach fade in while `on`. */
export function setOcean(on: boolean, force = false) {
  if (on === oceanOn && !force) return;
  oceanOn = on;
  if (!ac) return;
  const buf = recordings.waves.buf;
  if (!ocean && on && buf) startOcean(buf);
  // The recording is quiet (about -40 dB RMS); this makes it a soft bed under the sigh.
  ocean?.gain.setTargetAtTime(on ? 4 : 0, ac.currentTime, on ? 1 : 0.3);
}

/** Plays `from`–`to` seconds of a recording, with short fades so a cut never clicks. */
function playClip(buf: AudioBuffer | undefined, gain: number, delay = 0, from = 0, to = buf?.duration ?? 0) {
  play((t) => {
    if (!buf) return;
    const a = ac!;
    const start = t + delay;
    const end = start + to - from;
    const g = a.createGain();
    g.gain.setValueAtTime(0, start);
    g.gain.linearRampToValueAtTime(gain, start + 0.04);
    g.gain.setValueAtTime(gain, end - 0.12);
    g.gain.linearRampToValueAtTime(0, end);
    const src = a.createBufferSource();
    src.buffer = buf;
    src.connect(g).connect(sfxBus);
    src.start(start, from, to - from);
  });
}

/** Santa, at last on his sun lounger: a long, relieved "Ahhh". */
export function sayAhh() {
  playClip(recordings.ahh.buf, 2);
}

/** Seconds of single grumbles in santa-grumble.mp3. */
const GRUMBLE_CLIPS: [number, number][] = [[0.25, 2.6], [3.25, 5.3], [5.95, 8.2], [8.45, 10.9]];
let lastGrumble = -1;

/** One of Santa's grumbles, never the same one twice in a row. */
export function sayGrumble(delay = 0) {
  const n = GRUMBLE_CLIPS.length;
  lastGrumble = (lastGrumble + 1 + Math.floor(Math.random() * (n - 1))) % n;
  playClip(recordings.grumble.buf, 1.5, delay, ...GRUMBLE_CLIPS[lastGrumble]);
}

/** Single stamp hits: recording, seconds from–to, and gain to match their loudness. */
const STAMP_CLIPS: ['stamp2' | 'stamp4', number, number, number][] = [
  ['stamp2', 0.02, 0.45, 1.4],
  ['stamp2', 0.52, 0.95, 5],
  ['stamp4', 0.02, 0.32, 2.2],
];
/** The largest random change on each hit, tuned by ear: semitones, dB, distortion share, seconds, share of the clip. */
const STAMP_VARY = { pitch: 2, volume: 3, crunch: 0.04, skip: 0.005, tail: 0.03 };
let lastStamp = -1;

function crunchCurve(drive: number) {
  const k = 1 + drive * 40;
  return Float32Array.from({ length: 1024 }, (_, i) => Math.tanh(k * ((i / 1023) * 2 - 1)) / Math.tanh(k));
}

/**
 * A rubber stamp hitting the paper: a recorded hit (never the same one twice in a row), a little different each time
 * in pitch, loudness, grit, start and length, over a low thump at the same pitch.
 */
export function sayStamp() {
  const n = STAMP_CLIPS.length;
  lastStamp = (lastStamp + 1 + Math.floor(Math.random() * (n - 1))) % n;
  const [key, from, to, gain] = STAMP_CLIPS[lastStamp];
  const buf = recordings[key].buf;
  const spread = (max: number) => (Math.random() * 2 - 1) * max;
  const rate = 2 ** (spread(STAMP_VARY.pitch) / 12);
  const level = gain * 10 ** (spread(STAMP_VARY.volume) / 20);
  const start = from + Math.random() * STAMP_VARY.skip;
  const len = ((to - start) * (1 - Math.random() * STAMP_VARY.tail)) / rate;
  const shaper = crunchCurve(Math.random() * STAMP_VARY.crunch);
  play((t) => {
    tone(sfxBus, 95 * rate, t, 0.16, 0.45, 'sine', 45 * rate);
    if (!buf) return;
    const a = ac!;
    const src = a.createBufferSource();
    src.buffer = buf;
    src.playbackRate.value = rate;
    const crunch = a.createWaveShaper();
    crunch.curve = shaper;
    crunch.oversample = '4x';
    const g = a.createGain();
    g.gain.setValueAtTime(0, t);
    g.gain.linearRampToValueAtTime(level, t + 0.004);
    g.gain.setValueAtTime(level, t + Math.max(0.005, len - 0.03));
    g.gain.linearRampToValueAtTime(0, t + len);
    src.connect(crunch).connect(g).connect(sfxBus);
    src.start(t, start, len * rate + 0.01);
  });
}

/** Starts of the single paper snaps in the unfold recording, in seconds. */
const UNFOLD_SNAPS = [0.05, 0.7, 1.4, 2.05, 2.65, 3.2, 3.75, 4.5, 5.05, 5.55];
let lastUnfold = -1;

/** One panel of a folded letter snapping open, never the same snap twice in a row. */
export function sayUnfold() {
  const n = UNFOLD_SNAPS.length;
  lastUnfold = (lastUnfold + 1 + Math.floor(Math.random() * (n - 1))) % n;
  const from = UNFOLD_SNAPS[lastUnfold] - 0.03;
  playClip(recordings.unfold.buf, 0.9, 0, from, from + 0.5);
}

/** Each step of opening Mrs. Claus's envelope: recording, gain, and seconds from–to. */
const ENVELOPE_CLIPS: Record<EnvelopeStep, [Recording, number, number, number]> = {
  arrive: ['arrive', 3, 0, 0.37],
  flip: ['flip', 1.2, 0, 0.48],
  tear: ['tear', 3.5, 0.65, 1.2],
  out: ['out', 0.8, 0.55, 1.5],
  drop: ['drop', 6, 0, 0.45],
  settle: ['arrive', 1.5, 0.05, 0.37],
};

/** Returns false, playing nothing, while the recording is not decoded yet. */
export function sayEnvelope(step: EnvelopeStep) {
  const [key, gain, from, to] = ENVELOPE_CLIPS[step];
  const buf = recordings[key].buf;
  if (!buf) return false;
  playClip(buf, gain, 0, from, to);
  return true;
}

import * as ex from 'excalibur';
import { sayAhh, sayEnvelope, sayGrumble, sayStamp, sayUnfold, settings, setMusic, setOcean, sfx, toggleMusic, toggleSfx, unlock } from './audio';
import { drawBeach, rr, circle, type Rect } from './beach';
import { ADDON_ICONS, configFor, DAYS, GRUMBLES, memoFor, MRS_CLAUS, PAINT, rulesFor, SHIFT_SECONDS, TOYS, toyByName } from './content';
import {
  clipboardPaper, drawClipboard, drawDeskCalendar, drawDymo, drawInkRing, drawPaperclip, drawPinnedCard, drawSandTimer,
  drawPortaDesk, drawSheet, drawStamp, drawStickyNote, drawTape, drawThermometer, drawTray, drawWoodSign, thermometerFont,
} from './desk';
import { GROWNUP_FONT, letterImage, newFrame, pileTurn, type Fit, type LetterImage } from './letter';
import typewriterUrl from './fonts/SpecialElite-Regular.ttf';
import {
  choicesAt, choose, clockOf, currentWish, explain, isLastDay, newDay, overtime, rightAnswer, SLOTS, SPIRIT_MAX, SPIRIT_START, STRESS_MAX,
  STEP_LABELS, stepsFor, update, type Choice, type Day, type Wish,
} from './shift';

/**
 * Test params: `?speed=N` runs the shift clock N times faster; `?day=N` starts on shift N;
 * `?win` makes a new game go straight to the win screen.
 */
const params = new URLSearchParams(location.search);
const SPEED = Number(params.get('speed')) || 1;
const START_DAY = Math.min(DAYS.length, Math.max(1, Number(params.get('day')) || 1)) - 1;
const SKIP_TO_WIN = params.has('win');

/** Canvas pixels per screen pixel. */
const QUALITY = Math.min(2, Math.max(1, window.devicePixelRatio || 1));
const UI_FONT = 'system-ui, sans-serif';
const INK = '#3b2f2f';
/** Typewritten documents: the Elf Report, the Head Elf's memos, the time card. */
const TYPED = 'ui-monospace, "Courier New", monospace';

/** `intro` and `outro` are Mrs. Claus's letters before the first shift and after the last. */
type Mode = 'title' | 'intro' | 'memo' | 'play' | 'dayEnd' | 'review' | 'outro' | 'results';
let mode: Mode = 'title';
let day: Day = newDay(0, SPIRIT_START, 0);
/** Every finished day of the current game, for the results screen. */
let history: Day[] = [];
/** Which mistake the review screen shows. */
let reviewAt = 0;
let rulesOpen = false;
let clock = 0;
/** When the current mode began, on `clock`. */
let modeAt = 0;
/** When Mrs. Claus's envelope was tapped open, on `clock`; null while it waits. */
let openedAt: number | null = null;
/** Sounds of the current mode already played, by name. */
const cues = new Set<string>();

/** Touch, or mouse and keyboard. On desktop, menus say "click" and the game says "press". */
type Input = 'touch' | 'desktop';
let input: Input = matchMedia('(pointer: coarse)').matches ? 'touch' : 'desktop';
window.addEventListener('pointerdown', (e) => (input = e.pointerType === 'mouse' ? 'desktop' : 'touch'), true);

/** How to continue from a menu screen, e.g. "Tap" in "Tap to start". */
const goVerb = () => (input === 'touch' ? 'Tap' : 'Click');

const PICK_HOW: Record<Input, string> = {
  touch: 'tap it',
  desktop: 'press its first letter (shown underlined)',
};

let hits: (Rect & { fn: () => void })[] = [];
/** Results float over the status strip. */
const toasts: { text: string; color: string; t0: number }[] = [];
const fliers: { x: number; y: number; icon: string; t0: number }[] = [];

// ---------- layout ----------

/**
 * Everything is drawn in design units: the design space matches the viewport aspect,
 * and `scale` maps it to screen pixels. Outside the title, the beach and the results, the view is
 * Santa's Porta-Desk from above, filling the viewport. Extra height goes to the documents.
 */
interface Layout {
  scale: number;
  dw: number;
  dh: number;
  portrait: boolean;
  screen: Rect;
  /** Content column inside the desk's rim. */
  col: Rect;
  /** The row of desk things at the top: calendar, sand timer and the two thermometers. */
  headerH: number;
  calendar: Rect;
  timer: { x: number; y: number; r: number };
  spiritBar: Rect;
  stressBar: Rect;
  /** Pause during a shift; Summary while reviewing mistakes. */
  cornerBtn: Rect;
  /** Which letter of the day's pile is on the desk. */
  strip: Rect;
  letterDoc: Rect;
  reportDoc: Rect;
  stepLabel: { x: number; y: number };
  stepRow: Rect;
}

const LANDSCAPE_MIN = { w: 900, h: 630 };
const PORTRAIT_MIN = { w: 420, h: 632 };
const MAX_COL_W = 1000;

function landscapeLayout(a: number): Omit<Layout, 'scale'> {
  const dw = Math.max(LANDSCAPE_MIN.w, LANDSCAPE_MIN.h * a);
  const dh = dw / a;
  const extra = Math.min(200, dh - LANDSCAPE_MIN.h);
  const cw = Math.min(dw - 48, MAX_COL_W);
  const px = (dw - cw) / 2;
  const headerH = 84;
  const top = headerH + 6;
  const docW = (cw - 10) / 2;
  const docH = 318 + extra;
  const below = top + 36 + docH;
  return {
    dw, dh, portrait: false, screen: { x: 0, y: 0, w: dw, h: dh }, col: { x: px, y: 0, w: cw, h: dh }, headerH,
    calendar: { x: px, y: 16, w: 56, h: 62 },
    timer: { x: px + 100, y: 48, r: 24 },
    spiritBar: { x: px + cw - 300, y: 20, w: 300, h: 26 },
    stressBar: { x: px + cw - 300, y: 52, w: 300, h: 26 },
    cornerBtn: { x: px + cw - 110, y: top - 6, w: 110, h: 34 },
    strip: { x: px, y: top, w: cw, h: 24 },
    letterDoc: { x: px, y: top + 36, w: docW, h: docH },
    reportDoc: { x: px + docW + 10, y: top + 36, w: docW, h: docH },
    stepLabel: { x: px + 2, y: below + 18 },
    stepRow: { x: px, y: below + 34, w: cw, h: 116 },
  };
}

function portraitLayout(a: number): Omit<Layout, 'scale'> {
  const dw = Math.max(PORTRAIT_MIN.w, PORTRAIT_MIN.h * a);
  const dh = dw / a;
  const extra = dh - PORTRAIT_MIN.h;
  const docExtra = Math.min(80, extra);
  const rowExtra = Math.min(80, extra - docExtra);
  const ix = 18;
  const iw = dw - 36;
  let y = 92;
  const strip = { x: ix, y, w: iw, h: 24 };
  y += 34;
  const docW = (iw - 10) / 2;
  const docH = 346 + docExtra;
  const letterDoc = { x: ix, y, w: docW, h: docH };
  const reportDoc = { x: ix + docW + 10, y, w: docW, h: docH };
  y += docH;
  return {
    dw, dh, portrait: true, screen: { x: 0, y: 0, w: dw, h: dh }, col: { x: ix, y: 0, w: iw, h: dh }, headerH: 84,
    calendar: { x: ix, y: 18, w: 50, h: 58 },
    timer: { x: ix + 86, y: 50, r: 24 },
    spiritBar: { x: ix + 132, y: 20, w: iw - 132, h: 24 },
    stressBar: { x: ix + 132, y: 50, w: iw - 132, h: 24 },
    cornerBtn: { x: ix + iw - 84, y: strip.y - 6, w: 84, h: 34 },
    strip, letterDoc, reportDoc,
    stepLabel: { x: ix + 2, y: y + 16 },
    stepRow: { x: ix, y: y + 30, w: iw, h: 112 + rowExtra },
  };
}

function computeLayout(w: number, h: number): Layout {
  const a = w / h;
  const l = a >= 1 ? landscapeLayout(a) : portraitLayout(a);
  return { ...l, scale: w / l.dw };
}

// ---------- engine ----------

// Everything is drawn with the 2D canvas API. Drawing it straight onto a 2D screen canvas avoids copying a
// full-screen image into WebGL every frame, which made phones stutter.
ex.Flags.useCanvasGraphicsContext();
const game = new ex.Engine({
  displayMode: ex.DisplayMode.FillScreen,
  backgroundColor: ex.Color.fromHex('#fbf6ec'),
  pixelRatio: QUALITY,
  suppressPlayButton: true,
});

let L = computeLayout(game.screen.resolution.width, game.screen.resolution.height);

class Scene2D extends ex.Graphic {
  protected _drawImage(g: ex.ExcaliburGraphicsContext, x: number, y: number) {
    const ctx = (g as ex.ExcaliburGraphicsContext2DCanvas).__ctx;
    ctx.save();
    ctx.translate(x, y);
    draw(ctx);
    ctx.restore();
  }
  clone() {
    return new Scene2D();
  }
}
const canvas = new Scene2D();
const stage = new ex.Actor();
stage.graphics.use(canvas);
stage.on('preupdate', (e) => {
  const dt = e.elapsed / 1000;
  clock += dt;
  // The win screen is Santa's beach at last: only the sea.
  const beach = mode === 'results' && wonGame() && !document.hidden;
  setMusic(settings.music && !document.hidden && !beach, mode === 'play' && overtime(day) > 0);
  setOcean(beach);
  if (mode !== 'play' || paused) return;
  const wasOver = overtime(day) > 0;
  update(day, dt * SPEED);
  if (overtime(day) > 0 && (!wasOver || day.time >= nextGrumble)) grumble(!wasOver);
  for (const ev of day.events) {
    const o = ev.outcome;
    const kid = ev.wish.report.name;
    const msg = o.kind === 'gift' ? `${kid} is delighted!` : o.kind === 'coal' ? `Coal for ${kid}.` : o.reason;
    toasts.push({ text: msg, color: o.kind === 'wrong' ? '#c0392b' : '#1f8a3b', t0: clock });
    (o.kind === 'gift' ? sfx.gift : o.kind === 'coal' ? sfx.coal : sfx.wrong)();
    const icon = pickedChoices(ev.wish)[0].icon ?? '';
    leaving = { wish: ev.wish, t0: clock };
    fliers.push({ x: L.stepRow.x + L.stepRow.w / 2, y: L.stepRow.y + L.stepRow.h / 2, icon, t0: clock });
  }
  if (day.events.length) save();
  day.events.length = 0;
  if (day.result) {
    mode = 'dayEnd';
    (day.result === 'lost' ? sfx.lose : isLastDay(day) ? sfx.win : sfx.shiftOver)();
    history.push(day);
    rulesOpen = false;
    save();
  } else if (clock - lastSave > 1) save();
});
game.add(stage);

/** Santa's current complaint while working past 11 AM. */
let grumbleLine: { text: string; t0: number } | null = null;
let nextGrumble = 0;
const GRUMBLE_GAP = 9;

function grumble(first: boolean) {
  const options = GRUMBLES.filter((g) => g !== grumbleLine?.text);
  const text = first ? 'It’s 11 already? I should be on the beach!' : options[Math.floor(Math.random() * options.length)];
  grumbleLine = { text, t0: clock };
  if (first) {
    sfx.chime();
    sayGrumble(1.3);
  } else sayGrumble();
  nextGrumble = day.time + GRUMBLE_GAP;
}

function fit() {
  const { width, height } = game.screen.resolution;
  L = computeLayout(width, height);
  canvas.width = width;
  canvas.height = height;
  stage.pos = ex.vec(width / 2, height / 2);
  game.currentScene.camera.pos = stage.pos;
}
game.screen.events.on('resize', fit);
fit();

// ---------- input ----------

/** The day is over for good: lost, or the last day is done. */
const gameOver = () => day.result === 'lost' || isLastDay(day);
const wonGame = () => day.result === 'done' && isLastDay(day);

function setMode(next: Mode) {
  toasts.length = 0;
  fliers.length = 0;
  grumbleLine = null;
  leaving = null;
  paused = false;
  rulesOpen = false;
  confirmRestart = false;
  mode = next;
  modeAt = clock;
  openedAt = null;
  cues.clear();
  if (mode !== 'title') save();
  if (mode === 'results' && wonGame()) {
    window.setTimeout(sayAhh, 1500);
    unlockPlus();
  }
}

function startGame(plus = false) {
  clearSave();
  if (SKIP_TO_WIN) return skipToWin();
  day = newDay(START_DAY, SPIRIT_START, 0, plus);
  history = [];
  setMode(params.has('day') ? 'memo' : 'intro');
}

/** Winning once unlocks New Game+. */
const PLUS_KEY = 'sandy-claus-plus-v1';
let plusUnlocked = (() => {
  try {
    return localStorage.getItem(PLUS_KEY) === '1';
  } catch {
    return false;
  }
})();

function unlockPlus() {
  plusUnlocked = true;
  try {
    localStorage.setItem(PLUS_KEY, '1');
  } catch {
    // See save().
  }
}

/** `?win`: every shift done by 11 AM with no mistakes. */
function skipToWin() {
  history = DAYS.map((_, i) => {
    const d = newDay(i, SPIRIT_MAX, 0);
    d.letterTimes = d.queue.map(() => 50 / d.queue.length);
    d.gifts = d.queue.filter((w) => w.nice).length;
    d.coal = d.queue.length - d.gifts;
    d.time = 50;
    d.queue = [];
    d.result = 'done';
    return d;
  });
  day = history[history.length - 1];
  setMode('results');
}

// ---------- saving ----------

/** Progress survives a reload. A shift in progress comes back paused, where it was. */
const SAVE_KEY = 'sandy-claus-save-v2';
interface Save { mode: Mode; day: Day; history: Day[] }
let saved: Save | null = loadSave();
let lastSave = 0;

function save() {
  lastSave = clock;
  saved = { mode: mode === 'review' ? 'dayEnd' : mode, day: { ...day, events: [] }, history };
  try {
    localStorage.setItem(SAVE_KEY, JSON.stringify(saved));
  } catch {
    // Storage can be full or blocked; the game still plays without it.
  }
}

function clearSave() {
  saved = null;
  try {
    localStorage.removeItem(SAVE_KEY);
  } catch {
    // See save().
  }
}

function loadSave(): Save | null {
  try {
    const s = JSON.parse(localStorage.getItem(SAVE_KEY) ?? 'null') as Save | null;
    if (!s) return null;
    for (const d of [s.day, ...s.history]) d.cfg = configFor(d.index, !!d.cfg?.plus);
    return s;
  } catch {
    return null;
  }
}

function continueGame() {
  if (!saved) return startGame();
  day = saved.day;
  history = saved.history;
  setMode(saved.mode);
  if (mode === 'play') {
    paused = true;
    nextGrumble = day.time;
  }
}

window.addEventListener('pagehide', () => mode !== 'title' && save());

/** Restart asks first: it throws away the whole game. */
let confirmRestart = false;

function restart() {
  confirmRestart = false;
  startGame(day.cfg.plus);
}

function nextDay() {
  if (gameOver()) return setMode('outro');
  day = newDay(day.index + 1, day.spirit, day.stress, day.cfg.plus);
  setMode('memo');
}

function openReview() {
  reviewAt = 0;
  setMode('review');
}

function stepReview(d: number) {
  reviewAt = Math.max(0, Math.min(day.mistakes.length - 1, reviewAt + d));
}

function playAgain() {
  clearSave();
  setMode('title');
}

/** When each pick of a letter was stamped, for the stamp's landing animation. */
const stampTimes = new WeakMap<Wish, number[]>();

/** Picks an option and stamps it on the letter. */
function pickOption(value: string) {
  const w = currentWish(day);
  const before = w?.picks.length;
  choose(day, value);
  if (!w || w.picks.length === before) return;
  sayStamp();
  stampTimes.set(w, [...(stampTimes.get(w) ?? []), clock]);
}

/** Pausing stops the clock and hides the letter, so the player cannot study it for free. */
let paused = false;
document.addEventListener('visibilitychange', () => {
  if (document.hidden && mode === 'play') paused = true;
});

/** The keyboard drives the shift only: option letters, rules and pause. Menus use the mouse. */
window.addEventListener('keydown', (e) => {
  unlock();
  input = 'desktop';
  if (mode !== 'play') return;
  if (e.code === 'Space') e.preventDefault();
  const rulesKey = e.key === '?' || e.code === 'Slash';
  if (paused) {
    if (confirmRestart) return;
    if (rulesOpen && (rulesKey || e.code === 'Escape')) rulesOpen = false;
    else if (rulesKey) rulesOpen = true;
    else if (e.code === 'Space' || e.code === 'Escape') {
      paused = false;
      rulesOpen = false;
    }
    return;
  }
  if (e.code === 'Space' || e.code === 'Escape' || rulesKey) {
    paused = true;
    rulesOpen = rulesKey;
    return;
  }
  const key = /^Key([A-Z])$/.exec(e.code);
  const w = currentWish(day);
  if (!key || !w) return;
  const c = choicesAt(day, w, w.picks.length).find((c) => c.key === key[1]);
  if (c) pickOption(c.value);
});

game.input.pointers.primary.on('down', (e) => {
  unlock();
  const x = e.worldPos.x / L.scale;
  const y = e.worldPos.y / L.scale;
  for (let i = hits.length - 1; i >= 0; i--) {
    const h = hits[i];
    if (x >= h.x && x <= h.x + h.w && y >= h.y && y <= h.y + h.h) return h.fn();
  }
  if (mode === 'title' && !saved) startGame();
});

// ---------- drawing helpers ----------

function text(ctx: CanvasRenderingContext2D, s: string, x: number, y: number, font: string, color: string, align: CanvasTextAlign = 'left') {
  ctx.font = font;
  ctx.fillStyle = color;
  ctx.textAlign = align;
  ctx.textBaseline = 'middle';
  ctx.fillText(s, x, y);
}

function wrap(ctx: CanvasRenderingContext2D, s: string, maxW: number, font: string): string[] {
  ctx.font = font;
  const lines: string[] = [];
  let line = '';
  for (const word of s.split(' ')) {
    const next = line ? `${line} ${word}` : word;
    if (line && ctx.measureText(next).width > maxW) {
      lines.push(line);
      line = word;
    } else line = next;
  }
  lines.push(line);
  return lines;
}

/** Word-wrapped text; returns the y below the last line. */
function para(ctx: CanvasRenderingContext2D, s: string, x: number, y: number, maxW: number, font: string, color: string, lineH: number, align: CanvasTextAlign = 'center') {
  const lines = wrap(ctx, s, maxW, font);
  lines.forEach((l, i) => text(ctx, l, x, y + i * lineH, font, color, align));
  return y + lines.length * lineH;
}

/** A small heart drawn in pen, centered on `x`, `y`. */
function heart(ctx: CanvasRenderingContext2D, x: number, y: number, s: number, ink: string) {
  ctx.save();
  ctx.strokeStyle = ink;
  ctx.lineWidth = Math.max(1.2, s * 0.22);
  ctx.lineCap = 'round';
  ctx.lineJoin = 'round';
  ctx.beginPath();
  ctx.moveTo(x, y + s);
  ctx.bezierCurveTo(x - s * 1.6, y - s * 0.1, x - s * 0.8, y - s * 1.3, x, y - s * 0.4);
  ctx.bezierCurveTo(x + s * 0.8, y - s * 1.3, x + s * 1.6, y - s * 0.1, x + s * 0.05, y + s * 1.05);
  ctx.stroke();
  ctx.restore();
}

// ---------- scene ----------

function draw(ctx: CanvasRenderingContext2D) {
  hits = [];
  // No new renders while a letter slides away, so the slide stays smooth.
  newFrame(leaving ? 0 : 1);
  // The day's first letters render while the memo is read.
  if (mode === 'memo') for (const w of day.queue.slice(0, PILE_SHOWN)) letterImage(w, letterFit(), false);
  ctx.save();
  ctx.scale(L.scale, L.scale);
  if (mode === 'title') drawTitle(ctx);
  else if (mode === 'results') drawResults(ctx);
  else if (mode === 'intro' || mode === 'outro') drawMrsClaus(ctx);
  else drawScreen(ctx);
  drawFliers(ctx);
  ctx.restore();
}

function drawScreen(ctx: CanvasRenderingContext2D) {
  drawPortaDesk(ctx, L.dw, L.dh, deskPx(), clock);
  drawDeskProps(ctx);
  if (mode === 'play') {
    drawStrip(ctx);
    // Pausing puts the letter and the report away, so they cannot be studied for free.
    if (paused) drawPause(ctx);
    else {
      drawPanel(ctx);
      drawToasts(ctx);
      drawGrumble(ctx);
    }
    if (rulesOpen) drawRules(ctx);
  } else if (mode === 'memo') drawMemo(ctx);
  else if (mode === 'review') drawReview(ctx);
  else drawDayEnd(ctx);
}

function timeOfDay(minutes: number) {
  const h = Math.floor(minutes / 60);
  const m = Math.floor(minutes % 60);
  return `${((h + 11) % 12) + 1}:${String(m).padStart(2, '0')} ${h < 12 ? 'AM' : 'PM'}`;
}

const spiritColor = () => (day.spirit / SPIRIT_MAX > 0.5 ? '#40a85a' : day.spirit / SPIRIT_MAX > 0.25 ? '#e0a800' : '#d9363e');
const stressColor = () => (day.stress / STRESS_MAX < 0.5 ? '#e0a800' : day.stress / STRESS_MAX < 0.8 ? '#e8590c' : '#d9363e');
const deskPx = () => L.scale * QUALITY;

/**
 * The things at the top of the desk: a tear-off calendar for the date, a sand timer that runs out at 11 AM (and
 * that Santa shakes in bursts while he works late), and the Spirit and Stress thermometers. They show no numbers.
 */
function drawDeskProps(ctx: CanvasRenderingContext2D) {
  const [month, date] = day.cfg.date.split(' ');
  drawDeskCalendar(ctx, L.calendar, deskPx(), month, date);
  const late = overtime(day) > 0 && mode === 'play';
  const running = mode === 'play' && !paused;
  drawSandTimer(ctx, L.timer.x, L.timer.y, L.timer.r, clockOf(day) / SHIFT_SECONDS, running, late && clock % 3 < 0.8, clock);
  ctx.font = thermometerFont(L.spiritBar);
  const labelW = Math.max(ctx.measureText('Spirit').width, ctx.measureText('Stress').width);
  drawThermometer(ctx, L.spiritBar, 'Spirit', labelW, day.spirit / SPIRIT_MAX, spiritColor(), INK);
  const rising = late && Math.sin(clock * 8) > 0;
  drawThermometer(ctx, L.stressBar, 'Stress', labelW, day.stress / STRESS_MAX, stressColor(), rising ? '#c92a2a' : INK);
}

/** The choice behind each pick, for the stamps and the review. */
function pickedChoices(w: Wish): Choice[] {
  return w.picks.map((v, s) => choicesAt(day, w, s).find((c) => c.value === v)!);
}

function drawStrip(ctx: CanvasRenderingContext2D) {
  const r = L.strip;
  const total = day.cfg.letters;
  const n = Math.min(total, total - day.queue.length + 1);
  drawDymo(ctx, r.x, r.y + 2, `Letter ${n} of ${total}`, 20);
  deskButton(ctx, L.cornerBtn, 'Pause', INK, () => ((paused = true), (rulesOpen = false)), pauseBars);
}

/** An index card pinned to the desk; the label is written on it in `ink`. Runs `fn` on tap or click. */
function deskButton(ctx: CanvasRenderingContext2D, r: Rect, label: string, ink: string, fn: () => void, icon?: Icon) {
  drawPinnedCard(ctx, r, deskPx());
  const iconW = icon ? 18 : 0;
  const size = fitSize(ctx, label, r.w - 14 - iconW, L.portrait ? 15 : 16, 'bold');
  const font = `bold ${size}px ${UI_FONT}`;
  ctx.font = font;
  const x = r.x + r.w / 2 + iconW / 2;
  const y = r.y + r.h / 2 + 4;
  text(ctx, label, x, y, font, ink, 'center');
  icon?.(ctx, x - ctx.measureText(label).width / 2 - iconW / 2 - 2, y, size, ink);
  hits.push({ ...r, fn: () => (sfx.ui(), fn()) });
}

/** A small drawn symbol before a button label, centered on `x`, `y`, about `s` tall. */
type Icon = (ctx: CanvasRenderingContext2D, x: number, y: number, s: number, ink: string) => void;

const pauseBars: Icon = (ctx, x, y, s, ink) => {
  ctx.fillStyle = ink;
  const h = s * 0.8, bw = s * 0.22;
  ctx.beginPath();
  ctx.roundRect(x - bw * 1.6, y - h / 2, bw, h, 1);
  ctx.roundRect(x + bw * 0.6, y - h / 2, bw, h, 1);
  ctx.fill();
};

// ---------- letter pile ----------

/** Letters drawn in the pile, the top one included. */
const PILE_SHOWN = 4;
/** Seconds for an answered letter to leave the pile. */
const LEAVE_TIME = 0.45;
/** The answered letter on its way off the pile. */
let leaving: { wish: Wish; t0: number } | null = null;

/** Letter text is about as large as the rest of the desk's text. */
function letterFit(): Fit {
  const r = L.letterDoc;
  return { w: r.w - 16, h: r.h - 16, k: L.portrait ? 0.62 : 0.7, px: L.scale * QUALITY };
}

function placeLetter(ctx: CanvasRenderingContext2D, img: LetterImage, dx: number, dy: number, turn: number, w: Wish) {
  const r = L.letterDoc;
  ctx.save();
  ctx.translate(r.x + r.w / 2 + dx, r.y + r.h / 2 + dy);
  ctx.rotate(turn);
  ctx.drawImage(img.canvas, -img.w / 2, -img.h / 2, img.w, img.h);
  drawStamps(ctx, img, w);
  ctx.restore();
}

/** Seconds for a stamp to land. */
const STAMP_TIME = 0.14;

/**
 * One ink stamp per pick (centered coordinates): side by side in slots, or stacked when the sheet is too narrow.
 * They go in the blank space below the writing when it is big enough, else along the bottom of the sheet.
 */
function drawStamps(ctx: CanvasRenderingContext2D, img: LetterImage, w: Wish) {
  if (!w.picks.length) return;
  const steps = stepsFor(day.cfg);
  const n = steps.length;
  const times = stampTimes.get(w) ?? [];
  const p = img.paper;
  const pw = p.x1 - p.x0;
  const h = Math.max(22, Math.min(40, pw * 0.14));
  const stamps = pickedChoices(w).map((c, i) => {
    const ink = c.value === 'coal' ? '#1d1d1f' : c.color ? PAINT[c.color] : steps[i] === 'toy' ? '#b3262a' : '#1c5fb8';
    return stampImage(c.value === 'none' ? 'NO ADD-ON' : c.label.toUpperCase(), ink, h);
  });
  // All decided by the sheet alone, so stamps already down never move when the next one lands.
  const slot = (pw * 0.9) / n;
  const row = slot >= h * 3.2;
  const need = row ? h * 1.5 : n * h * 1.15 + h * 0.2;
  const bottom = p.y1 - (p.y1 - p.y0) * 0.04;
  const free = bottom - (img.inkBottom + 4);
  const top = free >= need ? img.inkBottom + 4 + (free - need) / 2 : bottom - need;
  stamps.forEach((stamp, i) => {
    const r = rng(`${w.report.name}|${w.template}|${i}`);
    const fit = Math.min(1, ((row ? slot : pw * 0.9) * 0.95) / stamp.w);
    const k = Math.min(1, (clock - (times[i] ?? -Infinity)) / STAMP_TIME);
    const scale = fit * (1 + 0.6 * (1 - k) ** 2);
    const x = row ? p.x0 + pw * 0.05 + slot * (i + 0.5) : p.x0 + pw / 2;
    const y = row ? top + h * (0.75 + 0.12 * ((i % 2) * 2 - 1)) : top + h * (0.6 + 1.15 * i);
    ctx.save();
    ctx.translate(x - img.w / 2 + (r() - 0.5) * h * 0.4, y - img.h / 2 + (r() - 0.5) * h * 0.1);
    ctx.rotate((r() - 0.5) * 0.3);
    ctx.scale(scale, scale);
    ctx.globalAlpha = 0.92 * k;
    ctx.globalCompositeOperation = 'multiply';
    ctx.drawImage(stamp.canvas, -stamp.w / 2, -h / 2, stamp.w, h);
    ctx.restore();
  });
}

/** A small seeded random generator, so a letter's stamps keep their places and wear. */
function rng(seed: string) {
  let s = 0;
  for (const ch of seed) s = (Math.imul(s, 31) + ch.charCodeAt(0)) | 0;
  return () => {
    s = (s + 0x6d2b79f5) | 0;
    let t = Math.imul(s ^ (s >>> 15), 1 | s);
    t = (t + Math.imul(t ^ (t >>> 7), 61 | t)) ^ t;
    return ((t ^ (t >>> 14)) >>> 0) / 4294967296;
  };
}

const stampCache = new Map<string, { canvas: HTMLCanvasElement; w: number }>();

/** A rubber-stamp impression: a double border and bold capitals, with uneven ink and bare specks. */
function stampImage(label: string, ink: string, h: number) {
  const px = L.scale * QUALITY;
  const key = `${label}|${ink}|${h.toFixed(1)}|${px.toFixed(3)}`;
  const hit = stampCache.get(key);
  if (hit) return hit;
  const size = h * 0.5;
  const font = `900 ${size}px ${UI_FONT}`;
  const m = document.createElement('canvas').getContext('2d')!;
  m.font = font;
  const w = m.measureText(label).width + h * 0.9;
  const c = document.createElement('canvas');
  c.width = Math.ceil(w * px);
  c.height = Math.ceil(h * px);
  const g = c.getContext('2d')!;
  g.scale(px, px);
  g.strokeStyle = g.fillStyle = ink;
  g.lineWidth = h * 0.08;
  rr(g, { x: h * 0.06, y: h * 0.06, w: w - h * 0.12, h: h * 0.88 }, h * 0.18);
  g.stroke();
  g.lineWidth = h * 0.03;
  rr(g, { x: h * 0.16, y: h * 0.16, w: w - h * 0.32, h: h * 0.68 }, h * 0.12);
  g.stroke();
  g.font = font;
  g.textAlign = 'center';
  g.textBaseline = 'middle';
  g.fillText(label, w / 2, h / 2 + size * 0.04);
  // Wear: bare specks and a few faint patches where the stamp did not press evenly.
  const r = rng(key);
  g.globalCompositeOperation = 'destination-out';
  for (let i = 0; i < (w * h) / 6; i++) {
    g.globalAlpha = 0.4 + r() * 0.6;
    g.beginPath();
    g.arc(r() * w, r() * h, (0.2 + r() * 0.6) * (h / 30), 0, Math.PI * 2);
    g.fill();
  }
  for (let i = 0; i < 3; i++) {
    g.globalAlpha = 0.25 + r() * 0.2;
    g.beginPath();
    g.ellipse(r() * w, r() * h, h * (0.3 + r() * 0.5), h * (0.2 + r() * 0.3), r() * Math.PI, 0, Math.PI * 2);
    g.fill();
  }
  const out = { canvas: c, w };
  stampCache.set(key, out);
  return out;
}

/**
 * The inbox tray with `ws` piled on it. The top letter lies straight; the ones below sit a little askew.
 * An answered letter slides off to the left while the next one straightens.
 */
function drawPile(ctx: CanvasRenderingContext2D, ws: Wish[]) {
  const r = L.letterDoc;
  drawTray(ctx, r);
  const fit = letterFit();
  const t = leaving ? Math.min(1, (clock - leaving.t0) / LEAVE_TIME) : 1;
  for (let i = Math.min(ws.length, PILE_SHOWN) - 1; i >= 0; i--) {
    const img = letterImage(ws[i], fit, i === 0);
    if (!img) continue;
    const p = pileTurn(ws[i]);
    const askew = i > 0 ? 1 : (1 - t) ** 2;
    const depth = Math.max(i, 1);
    placeLetter(ctx, img, (p.x + 2 * depth) * askew, (p.y + 4 * depth) * askew, p.a * askew, ws[i]);
  }
  if (!leaving) return;
  const img = t < 1 && letterImage(leaving.wish, fit, true);
  if (!img) return void (leaving = null);
  const e = t * t;
  placeLetter(ctx, img, -1.3 * (r.x + r.w) * e, 40 * e, -0.35 * e, leaving.wish);
}

function drawPanel(ctx: CanvasRenderingContext2D) {
  const w = currentWish(day);
  if (!w) return;
  drawPile(ctx, day.queue);
  drawReportDoc(ctx, w);
  drawStep(ctx, w);
}

/** The Elf Report, typed on a sheet on a clipboard. The type gets smaller until the report fits the sheet. */
function drawReportDoc(ctx: CanvasRenderingContext2D, w: Wish) {
  const r = L.reportDoc;
  drawClipboard(ctx, r, deskPx());
  const p = clipboardPaper(r.w, r.h);
  const x = r.x + p.x + 10;
  const maxW = p.w - 20;
  const ink = 'rgba(30,28,26,0.9)';
  const bottom = r.y + p.y + p.h - 12;
  const entries = (size: number, draw: boolean) => {
    let y = r.y + p.y + 92;
    for (const e of w.report.entries) {
      if (draw) text(ctx, e.good ? '✓' : '✗', x, y, `bold ${size + 2}px ${UI_FONT}`, e.good ? '#2b8a3e' : '#c92a2a');
      const lines = wrap(ctx, e.text, maxW - 18, `${size}px ${TYPED}`);
      if (draw) lines.forEach((l, i) => text(ctx, l, x + 18, y + i * (size + 4), `${size}px ${TYPED}`, ink));
      y += lines.length * (size + 4) + 6;
    }
    return y;
  };
  let size = L.portrait ? 13 : 14;
  while (size > 9 && entries(size, false) > bottom) size--;
  text(ctx, 'NORTH POLE WORKSHOP', x, r.y + p.y + 22, `${size - 3}px ${TYPED}`, 'rgba(47,111,58,0.85)');
  text(ctx, 'ELF REPORT', x, r.y + p.y + 38, `bold ${size + 1}px ${TYPED}`, 'rgba(47,111,58,0.95)');
  const name = `${w.report.name}, age ${w.report.age}`;
  text(ctx, name, x, r.y + p.y + 62, `bold ${fitSize(ctx, name, maxW, size + 2, 'bold', TYPED)}px ${TYPED}`, ink);
  ctx.fillStyle = 'rgba(60,50,40,0.35)';
  ctx.fillRect(x, r.y + p.y + 74, maxW, 1);
  entries(size, true);
  if (p.w > 190) {
    ctx.save();
    ctx.translate(r.x + p.x + p.w - 62, r.y + p.y + 30);
    ctx.rotate(-0.18);
    ctx.strokeStyle = 'rgba(200,40,40,0.5)';
    ctx.lineWidth = 2;
    ctx.strokeRect(-50, -10, 100, 20);
    text(ctx, 'CONFIDENTIAL', 0, 1, `bold 10px ${UI_FONT}`, 'rgba(200,40,40,0.6)', 'center');
    ctx.restore();
  }
}

function fitSize(ctx: CanvasRenderingContext2D, s: string, maxW: number, size: number, weight: string, family = UI_FONT) {
  for (; size > 9; size--) {
    ctx.font = `${weight} ${size}px ${family}`;
    if (ctx.measureText(s).width <= maxW) break;
  }
  return size;
}

/** Centered label with its hotkey letter bold and underlined. */
function keyedLabel(ctx: CanvasRenderingContext2D, label: string, key: string, cx: number, cy: number, size: number, color: string, prefix = '') {
  const i = label.toUpperCase().indexOf(key);
  const parts: [string, boolean][] = [[prefix + label.slice(0, i), false], [label[i], true], [label.slice(i + 1), false]];
  const font = (bold: boolean) => `${bold ? 900 : 500} ${size}px ${UI_FONT}`;
  let x = cx - parts.reduce((sum, [t, bold]) => ((ctx.font = font(bold)), sum + ctx.measureText(t).width), 0) / 2;
  for (const [t, bold] of parts) {
    text(ctx, t, x, cy, font(bold), color);
    const w = ctx.measureText(t).width;
    if (bold) ctx.fillRect(x, cy + size * 0.55, w, Math.max(1.5, size / 9));
    x += w;
  }
}

/** A label printed on a strip of masking tape stuck to the desk, from `x`, centered on `y`. */
function tapeNote(ctx: CanvasRenderingContext2D, s: string, x: number, y: number, size: number, ink = INK) {
  const font = `bold ${size}px ${UI_FONT}`;
  ctx.font = font;
  const w = ctx.measureText(s).width + 26;
  drawTape(ctx, { x, y: y - size * 0.8, w, h: size * 1.6 }, -0.015);
  text(ctx, s, x + 13, y + 1, font, ink);
}

/** The options for this step as wooden rubber stamps on the desk; a faint ink ring holds each empty place. */
function drawStep(ctx: CanvasRenderingContext2D, w: Wish) {
  const steps = stepsFor(day.cfg);
  const s = w.picks.length;
  const row = L.stepRow;
  if (s >= steps.length) {
    tapeNote(ctx, 'Order complete. Off to the elves!', row.x + 2, row.y + 36, 17, '#2b8a3e');
    return;
  }
  tapeNote(ctx, s === 0 ? 'Toy, or coal?' : STEP_LABELS[steps[s]], L.stepLabel.x, L.stepLabel.y, L.portrait ? 14 : 15);
  const step = steps[s];
  const { cols, rows } = SLOTS[step];
  const bw = (row.w - (cols - 1) * 8) / cols;
  const bh = rows === 1 ? Math.min(72, row.h) : (row.h - 8) / 2;
  const taken = new Set<number>();
  for (const c of choicesAt(day, w, s)) {
    taken.add(c.slot);
    const b = { x: row.x + (c.slot % cols) * (bw + 8), y: row.y + Math.floor(c.slot / cols) * (bh + 8), w: bw, h: bh };
    const coal = c.value === 'coal';
    drawStamp(ctx, b, deskPx(), coal);
    hits.push({ ...b, fn: () => pickOption(c.value) });
    const label = { x: b.x + 6, y: b.y + 6, w: b.w - 12, h: b.h - 12 };
    ctx.strokeStyle = c.tint ?? (c.color ? PAINT[c.color] : 'rgba(120,90,60,0.5)');
    ctx.lineWidth = 2;
    ctx.strokeRect(label.x + 3, label.y + 3, label.w - 6, label.h - 6);
    const small = bh < 60;
    const iy = label.y + label.h * 0.36;
    if (c.color) circle(ctx, b.x + b.w / 2, iy, small ? 8 : 10, PAINT[c.color]);
    if (c.icon) text(ctx, c.icon, b.x + b.w / 2, iy + 1, `${small ? 16 : 20}px ${UI_FONT}`, '#000', 'center');
    else if (c.value === 'none') {
      const k = small ? 5 : 7;
      ctx.strokeStyle = '#8a2a22';
      ctx.lineWidth = 2.5;
      ctx.lineCap = 'round';
      ctx.beginPath();
      ctx.moveTo(b.x + b.w / 2 - k, iy - k);
      ctx.lineTo(b.x + b.w / 2 + k, iy + k);
      ctx.moveTo(b.x + b.w / 2 + k, iy - k);
      ctx.lineTo(b.x + b.w / 2 - k, iy + k);
      ctx.stroke();
    }
    const size = fitSize(ctx, c.label, label.w - 10, small ? 13 : 15, '600');
    keyedLabel(ctx, c.label, c.key, b.x + b.w / 2, label.y + label.h - (small ? 9 : 12), size, INK);
  }
  for (let slot = 0; slot < cols * rows; slot++) {
    if (taken.has(slot)) continue;
    drawInkRing(ctx, { x: row.x + (slot % cols) * (bw + 8), y: row.y + Math.floor(slot / cols) * (bh + 8), w: bw, h: bh });
  }
}

/** Feedback after a letter: a slip of paper in the feedback color, rising and fading over the desk. */
function drawToasts(ctx: CanvasRenderingContext2D) {
  const s = L.screen;
  for (let i = toasts.length - 1; i >= 0; i--) {
    const t = toasts[i];
    const life = 1.8;
    const age = clock - t.t0;
    if (age > life) {
      toasts.splice(i, 1);
      continue;
    }
    const font = `bold 17px ${UI_FONT}`;
    ctx.font = font;
    const tw = Math.min(s.w - 16, ctx.measureText(t.text).width + 30);
    const y = L.strip.y + 12 - age * 24;
    const x = Math.min(s.x + s.w - tw / 2 - 6, Math.max(s.x + tw / 2 + 6, L.strip.x + L.strip.w / 2));
    ctx.save();
    ctx.globalAlpha = Math.min(1, 2 * (life - age));
    ctx.translate(x, y);
    ctx.rotate(-0.03);
    drawSheet(ctx, { x: -tw / 2, y: -18, w: tw, h: 36 }, deskPx());
    text(ctx, t.text, 0, 2, font, t.color, 'center');
    ctx.restore();
  }
}

const GRUMBLE_LIFE = 5;

/** Santa's complaint, on a slip of paper that rises over the bottom of the letter. */
function drawGrumble(ctx: CanvasRenderingContext2D) {
  if (!grumbleLine) return;
  const age = clock - grumbleLine.t0;
  if (age > GRUMBLE_LIFE) return;
  const d = L.letterDoc;
  const maxW = Math.min(560, L.col.w - 40);
  const font = `600 ${L.portrait ? 15 : 17}px ${UI_FONT}`;
  const lines = wrap(ctx, `Santa: “${grumbleLine.text}”`, maxW - 32, font);
  const lineH = L.portrait ? 20 : 22;
  ctx.font = font;
  const w = Math.max(...lines.map((l) => ctx.measureText(l).width)) + 32;
  const h = lines.length * lineH + 20;
  const x = L.col.x + (L.col.w - w) / 2;
  const y = d.y + d.h - h - 16 + Math.max(0, 0.3 - age) * 40;
  ctx.save();
  ctx.globalAlpha = Math.min(1, age * 5, (GRUMBLE_LIFE - age) * 2);
  ctx.translate(x + w / 2, y + h / 2);
  ctx.rotate(0.02);
  drawSheet(ctx, { x: -w / 2, y: -h / 2, w, h }, deskPx(), '#fdf0c8');
  lines.forEach((l, i) => text(ctx, l, 0, -h / 2 + 10 + lineH / 2 + i * lineH, font, '#7a4a00', 'center'));
  ctx.restore();
}

/** A sheet on the bare desk while the clock is stopped, with pinned cards for the choices. */
function drawPause(ctx: CanvasRenderingContext2D) {
  const s = L.screen;
  const pad = L.portrait ? 20 : 60;
  const bh = 48;
  if (confirmRestart) {
    const card = sheet(ctx, 250);
    const cx = card.x + card.w / 2;
    hits.push({ ...s, fn: () => (confirmRestart = false) });
    text(ctx, 'RESTART THE GAME?', cx, card.y + 48, `bold ${L.portrait ? 20 : 24}px ${TYPED}`, INK, 'center');
    para(ctx, `All progress is lost. You start again on ${DAYS[START_DAY].date}.`, cx, card.y + 92, card.w - 40, `17px ${UI_FONT}`, '#7a6a55', 22);
    const bw = (card.w - 2 * pad - 12) / 2;
    const by = card.y + card.h - 72;
    deskButton(ctx, { x: card.x + pad, y: by, w: bw, h: bh }, 'Cancel', INK, () => (confirmRestart = false));
    deskButton(ctx, { x: card.x + card.w - pad - bw, y: by, w: bw, h: bh }, 'Restart', '#c0392b', restart);
    return;
  }
  const card = sheet(ctx, 330);
  const cx = card.x + card.w / 2;
  hits.push({ ...s, fn: () => (paused = false) });
  text(ctx, 'PAUSED', cx, card.y + 50, `bold ${L.portrait ? 26 : 30}px ${TYPED}`, INK, 'center');
  text(ctx, 'The clock is stopped.', cx, card.y + 90, `17px ${UI_FONT}`, '#7a6a55', 'center');
  audioToggles(ctx, { x: card.x + pad, y: card.y + 120, w: card.w - 2 * pad, h: 44 }, false);
  deskButton(ctx, { x: card.x + pad, y: card.y + 178, w: card.w - 2 * pad, h: bh }, 'Rules', INK, () => (rulesOpen = true));
  const bw = (card.w - 2 * pad - 12) / 2;
  const by = card.y + card.h - 72;
  deskButton(ctx, { x: card.x + pad, y: by, w: bw, h: bh }, 'Restart game', INK, () => (confirmRestart = true));
  deskButton(ctx, { x: card.x + card.w - pad - bw, y: by, w: bw, h: bh }, 'Resume', '#2b8a3e', () => (paused = false));
}

function drawFliers(ctx: CanvasRenderingContext2D) {
  for (let i = fliers.length - 1; i >= 0; i--) {
    const f = fliers[i];
    const k = (clock - f.t0) / 0.9;
    if (k > 1) {
      fliers.splice(i, 1);
      continue;
    }
    const x = f.x + (L.dw + 40 - f.x) * k;
    const y = f.y + (-60 - f.y) * k - Math.sin(k * Math.PI) * 80;
    ctx.save();
    ctx.translate(x, y);
    ctx.rotate(-0.4 + k * 0.8);
    text(ctx, f.icon, 0, 0, `${34 - k * 10}px ${UI_FONT}`, '#000', 'center');
    ctx.restore();
  }
}

// ---------- overlays ----------

function sheet(ctx: CanvasRenderingContext2D, h: number): Rect {
  const s = L.screen;
  const w = L.portrait ? s.w - 28 : Math.min(760, s.w - 180);
  const top = s.y + L.headerH + (s.h - L.headerH - h) / 2;
  const card = { x: s.x + (s.w - w) / 2, y: top, w, h };
  drawSheet(ctx, card, deskPx());
  return card;
}

/** Santa on the beach, with the game title in the sky. */
function drawTitle(ctx: CanvasRenderingContext2D) {
  const { dw, dh, portrait } = L;
  const propsTop = drawBeach(ctx, dw, dh, clock, portrait);
  const cx = dw / 2;
  const size = Math.min(portrait ? 64 : 96, dw / 7);
  const ty = Math.max(size * 0.9, portrait ? propsTop * 0.4 : Math.min(propsTop * 0.35, dh * 0.2));
  ctx.save();
  ctx.lineJoin = 'round';
  ctx.font = `900 ${size}px ${UI_FONT}`;
  ctx.textAlign = 'center';
  ctx.textBaseline = 'middle';
  ctx.lineWidth = size * 0.16;
  ctx.strokeStyle = '#7a1d1a';
  ctx.strokeText('Sandy Claus', cx, ty);
  ctx.fillStyle = '#fff';
  ctx.fillText('Sandy Claus', cx, ty);
  ctx.restore();
  const sub = portrait ? 18 : 24;
  let y = ty + size * 0.75;
  for (const lineText of wrap(ctx, 'On vacation. The wishlists keep coming anyway.', dw - 40, `600 ${sub}px ${UI_FONT}`)) {
    ctx.save();
    ctx.shadowColor = 'rgba(0,40,80,0.5)';
    ctx.shadowBlur = 6;
    text(ctx, lineText, cx, y, `600 ${sub}px ${UI_FONT}`, '#fff', 'center');
    ctx.restore();
    y += sub * 1.3;
  }

  const tw = Math.min(320, dw - 170);
  audioToggles(ctx, { x: dw - tw - 10, y: 10, w: tw, h: 38 }, true);
  const by = y + 22;
  const bw = Math.min(260, (dw - 52) / 2);
  if (plusUnlocked) {
    actionButton(ctx, { x: cx - bw / 2, y: by + (saved ? 36 : 46), w: bw, h: 48 }, 'New Game+', () => startGame(true));
  }
  if (saved) {
    actionButton(ctx, { x: cx - bw - 6, y: by - 24, w: bw, h: 48 }, 'New game', () => startGame());
    actionButton(ctx, { x: cx + 6, y: by - 24, w: bw, h: 48 }, `Continue · ${saved.day.cfg.date}`, continueGame);
    return;
  }
  const label = `${goVerb()} to start`;
  ctx.font = `bold 22px ${UI_FONT}`;
  const pw = ctx.measureText(label).width + 56;
  const pulse = 1 + Math.sin(clock * 4) * 0.03;
  ctx.save();
  ctx.translate(cx, by);
  ctx.scale(pulse, pulse);
  drawWoodSign(ctx, { x: -pw / 2, y: -24, w: pw, h: 48 }, deskPx());
  paintedText(ctx, label, 0, 1, 22);
  ctx.restore();
}

/** White sign paint with a dark edge, readable on wood. */
function paintedText(ctx: CanvasRenderingContext2D, s: string, x: number, y: number, size: number, faded = false) {
  ctx.save();
  ctx.globalAlpha *= faded ? 0.55 : 1;
  ctx.font = `bold ${size}px ${UI_FONT}`;
  ctx.textAlign = 'center';
  ctx.textBaseline = 'middle';
  ctx.lineJoin = 'round';
  ctx.lineWidth = 3;
  ctx.strokeStyle = 'rgba(60,30,10,0.8)';
  ctx.strokeText(s, x, y);
  ctx.fillStyle = '#fff8e8';
  ctx.fillText(s, x, y);
  ctx.restore();
}

/** The desk below the row of things at the top, inside the rim. */
function deskArea(): Rect {
  const y = L.headerH + 4;
  return { x: L.col.x, y, w: L.col.w, h: L.dh - y - 16 };
}

/** The Head Elf's typewriter. Each character gets a fixed cell, so fallbacks keep the typewriter spacing. */
const TYPEWRITER = "'Special Elite', 'Courier New', Courier, monospace";
void new FontFace('Special Elite', `url(${typewriterUrl})`).load().then((face) => document.fonts.add(face));
const CELL = 0.6;

/** Characters of `s` with the cells each takes: emoji are about twice as wide as a letter. */
function cells(s: string) {
  return Array.from(s).map((ch) => [ch, /\p{Extended_Pictographic}/u.test(ch) ? 2 : 1] as const);
}

/** Word-wraps `s` to lines of at most `maxW` wide, counted in typewriter cells. */
function typeWrap(s: string, maxW: number, size: number): string[] {
  const max = Math.max(8, Math.floor(maxW / (size * CELL)));
  const width = (t: string) => cells(t).reduce((n, [, k]) => n + k, 0);
  const lines: string[] = [];
  let line = '';
  for (const word of s.split(' ')) {
    const next = line ? `${line} ${word}` : word;
    if (line && width(next) > max) {
      lines.push(line);
      line = word;
    } else line = next;
  }
  if (line) lines.push(line);
  return lines;
}

/**
 * One typed line: each strike lands in its own cell, a little off the line and a little turned, with uneven ink.
 * The same text always strikes the same way. Bold is struck twice.
 */
function typeLine(ctx: CanvasRenderingContext2D, s: string, x: number, y: number, size: number, color: string, bold = false) {
  const r = rng(s);
  ctx.save();
  ctx.font = `${size}px ${TYPEWRITER}`;
  ctx.textAlign = 'center';
  ctx.textBaseline = 'middle';
  ctx.fillStyle = color;
  let cx = x;
  for (const [ch, k] of cells(s)) {
    const w = size * CELL * k;
    const ink = 0.85 + 0.15 * r(), dy = (r() - 0.5) * size * 0.04, turn = (r() - 0.5) * 0.025;
    if (ch !== ' ') {
      ctx.save();
      ctx.globalAlpha = ink;
      ctx.translate(cx + w / 2, y + dy);
      ctx.rotate(turn);
      ctx.fillText(ch, 0, 0);
      if (bold) ctx.fillText(ch, size * 0.05, 0);
      ctx.restore();
    }
    cx += w;
  }
  ctx.restore();
}

/** The Head Elf's memo, typed on letterhead and clipped, with a sticky note on how to play on the first days. */
function drawMemo(ctx: CanvasRenderingContext2D) {
  const a = deskArea();
  const w = L.portrait ? a.w : Math.min(720, a.w);
  const bw = Math.min(260, w - 40);
  const btn = { x: L.dw / 2 - bw / 2, y: a.y + a.h - 50, w: bw, h: 50 };
  const page = { x: L.dw / 2 - w / 2, y: a.y + 6, w, h: btn.y - 14 - (a.y + 6) };
  const pad = L.portrait ? 18 : 34;
  const maxW = page.w - 2 * pad;
  const memo = memoFor(day.cfg, day.index ? configFor(day.index - 1, day.cfg.plus) : undefined);
  const pauseHow = input === 'touch' ? 'Tap Pause' : 'Press Space or Esc';
  const howTo = day.cfg.howTo?.map((l) => l.replace('{pick}', PICK_HOW[input]).replace('{pause}', pauseHow));
  const cx = page.x + page.w / 2;
  const layout = (size: number, draw: boolean) => {
    const put = (s: string, x: number, y: number, font: string, color: string, align: CanvasTextAlign = 'left') => draw && text(ctx, s, x, y, font, color, align);
    const lineH = size + 6;
    let y = page.y + 26;
    put('NORTH POLE WORKSHOP · OFFICE OF THE HEAD ELF', cx, y, `${size - 3}px ${UI_FONT}`, '#2f6b3a', 'center');
    y += size + 10;
    const type = (s: string, x: number, yy: number, color: string, bold = false) => draw && typeLine(ctx, s, x, yy, size, color, bold);
    if (draw) typeLine(ctx, 'M E M O', cx - size * CELL * 3.5, y, size, '#2b2522', true);
    y += size + 14;
    for (const [k, v] of [['TO:', 'Santa Claus'], ['DATE:', day.cfg.date]]) {
      type(k, page.x + pad, y, INK, true);
      type(v, page.x + pad + size * CELL * 7, y, INK);
      y += lineH;
    }
    if (draw) {
      ctx.fillStyle = 'rgba(60,50,40,0.45)';
      ctx.fillRect(page.x + pad, y - 4, maxW, 1.5);
    }
    y += 12;
    for (const line of memo) {
      const isNew = /^(NEW|NEW GAME\+|TOYS|NEW TOYS):/.test(line);
      const isFit = !isNew && /^\P{L}/u.test(line);
      const indent = isFit ? size * CELL * 3 : 0;
      // A two-color ribbon: what is new today is typed in red.
      const body = line.trimStart();
      // A list line's wrapped part lines up under its text, past the leading icon.
      const hang = isFit ? cells(`${body.split(' ')[0]} `).reduce((n, [, k]) => n + k, 0) * size * CELL : 0;
      const lines = typeWrap(body, maxW - indent - hang, size);
      lines.forEach((l, i) => type(l, page.x + pad + indent + (i ? hang : 0), y + i * lineH, isNew ? '#b3262a' : '#262220'));
      y += lines.length * lineH + (isFit ? 0 : 8);
    }
    if (howTo) {
      const font = `${size}px ${UI_FONT}`;
      const nlh = size + 8;
      const wrapped = howTo.map((l) => wrap(ctx, `• ${l}`, maxW - 28, font));
      const note = { x: page.x + pad - 4, y: y + 10, w: maxW + 8, h: 46 + wrapped.flat().length * nlh + (wrapped.length - 1) * 4 };
      if (draw) {
        drawStickyNote(ctx, note, deskPx(), 0);
        text(ctx, 'How to play', note.x + 14, note.y + 22, `bold ${size + 2}px ${UI_FONT}`, '#1864ab');
        let ly = note.y + 48;
        for (const lines of wrapped) {
          for (const l of lines) {
            text(ctx, l, note.x + 14, ly, font, INK);
            ly += nlh;
          }
          ly += 4;
        }
      }
      y = note.y + note.h;
    }
    return y;
  };
  let size = L.portrait ? 14 : 16;
  while (size > 10 && layout(size, false) > page.y + page.h - 12) size--;
  page.h = Math.min(page.h, layout(size, false) - page.y + 30);
  drawSheet(ctx, page, deskPx());
  layout(size, true);
  drawPaperclip(ctx, page.x + 10, page.y + 4, 46);
  deskButton(ctx, btn, 'Start the shift →', '#2b8a3e', () => setMode('play'));
}

/** The Head Elf's rules: a spiral notebook page laid over the desk, with the toy catalog. */
function drawRules(ctx: CanvasRenderingContext2D) {
  ctx.fillStyle = 'rgba(20,10,0,0.5)';
  ctx.fillRect(0, 0, L.dw, L.dh);
  hits.push({ ...L.screen, fn: () => (rulesOpen = false) });
  const a = deskArea();
  const w = L.portrait ? a.w : Math.min(760, a.w);
  const page = { x: L.dw / 2 - w / 2, y: a.y + 14, w, h: a.h - 14 };
  drawSheet(ctx, page, deskPx(), '#fffdf6');
  const pad = L.portrait ? 18 : 28;
  ctx.fillStyle = 'rgba(200,40,50,0.35)';
  ctx.fillRect(page.x + pad - 8, page.y, 1.5, page.h);
  for (let x = page.x + 18; x < page.x + page.w - 10; x += 22) {
    circle(ctx, x, page.y + 10, 3.5, 'rgba(60,40,20,0.55)');
    ctx.strokeStyle = '#9aa3ad';
    ctx.lineWidth = 2.5;
    ctx.beginPath();
    ctx.ellipse(x, page.y + 3, 4, 9, 0, Math.PI * 0.95, Math.PI * 2.05);
    ctx.stroke();
  }
  const maxW = page.w - 2 * pad;
  const close = input === 'touch' ? 'tap to close' : 'press ? or Esc to close';
  text(ctx, 'Head Elf’s rules', page.x + pad, page.y + 40, `bold 20px ${UI_FONT}`, '#b3262a');
  text(ctx, close, page.x + page.w - pad, page.y + 40, `13px ${UI_FONT}`, '#9c927e', 'right');
  const layout = (size: number, draw: boolean) => {
    let y = page.y + 76;
    const font = `${size}px ${TYPED}`;
    for (const rule of rulesFor(day.cfg)) {
      const lines = wrap(ctx, `• ${rule}`, maxW, font);
      if (draw) lines.forEach((l, i) => text(ctx, l, page.x + pad, y + i * (size + 5), font, INK));
      y += lines.length * (size + 5) + 4;
    }
    y += 14;
    if (draw) text(ctx, 'Catalog', page.x + pad, y, `bold ${size + 3}px ${UI_FONT}`, '#b3262a');
    y += size + 14;
    const notesX = page.x + pad + 0.45 * maxW;
    for (const t of TOYS) {
      if (!day.cfg.toys.includes(t.name)) continue;
      if (draw) {
        text(ctx, `${t.icon} ${t.name}`, page.x + pad, y, `bold ${size}px ${TYPED}`, INK);
        const notes: string[] = [];
        if (day.cfg.ageRatings && t.minAge) notes.push(`${t.minAge}+, else ${toyByName(t.junior!).icon} ${t.junior}`);
        if (day.cfg.addons) notes.push(t.addons.map((ad) => ADDON_ICONS[ad]).join(' '));
        text(ctx, notes.join('  ·  '), notesX, y, `${size - 1}px ${TYPED}`, '#5c4b37');
      }
      y += size + 12;
    }
    return y;
  };
  let size = L.portrait ? 13 : 15;
  while (size > 9 && layout(size, false) > page.y + page.h - 8) size--;
  layout(size, true);
}

/** A wooden sign with a painted label that runs `fn` on tap or click. */
function actionButton(ctx: CanvasRenderingContext2D, r: Rect, label: string, fn: () => void, faded = false) {
  drawWoodSign(ctx, r, deskPx());
  const size = fitSize(ctx, label, r.w - 30, L.portrait ? 16 : 17, 'bold');
  paintedText(ctx, label, r.x + r.w / 2, r.y + r.h / 2 + 1, size, faded);
  hits.push({ ...r, fn: () => (sfx.ui(), fn()) });
}

/** Sound and music switches; each half of `r` is one switch. Wooden signs on the beach, else pinned cards. */
function audioToggles(ctx: CanvasRenderingContext2D, r: Rect, beach: boolean) {
  const w = (r.w - 10) / 2;
  const items: [string, boolean, () => void][] = [
    [`Sound ${settings.sfx ? 'on' : 'off'}`, settings.sfx, toggleSfx],
    [`Music ${settings.music ? 'on' : 'off'}`, settings.music, toggleMusic],
  ];
  items.forEach(([label, on, fn], i) => {
    const b = { x: r.x + i * (w + 10), y: r.y, w, h: r.h };
    if (beach) actionButton(ctx, b, label, fn, !on);
    else deskButton(ctx, b, label, on ? INK : '#9a8c78', fn);
  });
}

/** The end of a shift: Santa's time card, punched and stamped with how it went. */
function drawDayEnd(ctx: CanvasRenderingContext2D) {
  const a = deskArea();
  const won = wonGame();
  const quit = day.lostBy === 'stress';
  const lost = day.result === 'lost';
  const minute = Math.floor(clockOf(day));
  const late = Math.max(0, minute - SHIFT_SECONDS);
  const early = Math.max(0, SHIFT_SECONDS - minute);
  const verdict = quit ? 'SANTA QUIT' : lost ? 'OUT OF SPIRIT' : won ? 'CHRISTMAS SAVED' : 'SHIFT OVER';
  const note = quit ? 'He threw the Porta-Desk into the sea.'
    : lost ? 'Too many mistakes. Christmas is ruined.'
    : won ? 'Back to the sun lounger. For real this time.'
    : late ? 'Finally. Back to the beach.' : 'Back to the beach!';
  const w = L.portrait ? a.w - 16 : 540;
  const card = { x: L.dw / 2 - w / 2, y: a.y + 10, w, h: Math.min(410, a.h - 84) };
  drawSheet(ctx, card, deskPx(), '#efe0b8');
  const pad = L.portrait ? 18 : 32;
  const cx = card.x + card.w / 2;
  const print = '#2f6b3a';
  text(ctx, 'NORTH POLE WORKSHOP', cx, card.y + 24, `12px ${TYPED}`, print, 'center');
  text(ctx, 'TIME CARD', cx, card.y + 48, `bold 24px ${TYPED}`, print, 'center');
  ctx.fillStyle = print;
  ctx.fillRect(card.x + pad, card.y + 66, card.w - 2 * pad, 2);
  text(ctx, 'NAME', card.x + pad, card.y + 88, `11px ${TYPED}`, print);
  const pen = '#1c3f8f';
  const hand = (px: number) => `${px}px '${GROWNUP_FONT}', cursive`;
  text(ctx, 'S. Claus', card.x + pad + 44, card.y + 86, hand(22), pen);
  text(ctx, 'SHIFT', card.x + card.w - pad - 110, card.y + 88, `11px ${TYPED}`, print);
  text(ctx, day.cfg.date, card.x + card.w - pad, card.y + 86, hand(22), pen, 'right');
  const loggedOff = `${timeOfDay(10 * 60 + minute)}${late ? ` (${late} min late)` : early ? ` (${early} min early)` : ''}`;
  const rows: [string, string][] = [
    ['GIFTS SENT', `${day.gifts}`],
    ['COAL DELIVERED', `${day.coal}`],
    ['MISTAKES', `${day.wrong}`],
    ['LOGGED OFF', loggedOff],
  ];
  const size = L.portrait ? 15 : 17;
  rows.forEach(([k, v], i) => {
    const y = card.y + 126 + i * 34;
    ctx.fillStyle = 'rgba(47,107,58,0.35)';
    ctx.fillRect(card.x + pad, y + 15, card.w - 2 * pad, 1);
    text(ctx, k, card.x + pad, y, `${size - 3}px ${TYPED}`, print);
    text(ctx, v, card.x + card.w - pad, y - 2, hand(size + 6), pen, 'right');
  });
  const stamp = stampImage(verdict, lost ? '#b3262a' : '#2b8a3e', 34);
  ctx.save();
  ctx.translate(cx, card.y + 288);
  ctx.rotate(-0.08);
  ctx.globalAlpha = 0.9;
  ctx.globalCompositeOperation = 'multiply';
  const k = Math.min(1, (card.w - 2 * pad) / stamp.w);
  ctx.drawImage(stamp.canvas, (-stamp.w * k) / 2, -17 * k, stamp.w * k, 34 * k);
  ctx.restore();
  const lines = wrap(ctx, note, card.w - 2 * pad, hand(size + 7));
  lines.forEach((l, i) => text(ctx, l, cx, card.y + 338 + i * (size + 10), hand(size + 7), pen, 'center'));

  const by = card.y + card.h + 18;
  const bw = Math.min(240, (w - 16) / 2);
  const next = gameOver() ? 'Continue →' : `Start ${DAYS[day.index + 1].date} →`;
  if (day.mistakes.length) {
    deskButton(ctx, { x: cx - 8 - bw, y: by, w: bw, h: 50 }, `Review mistakes (${day.mistakes.length})`, INK, openReview);
  }
  deskButton(ctx, { x: cx + 8, y: by, w: bw, h: 50 }, next, '#2b8a3e', nextDay);
}

/** One wrong letter at a time: the letter and report as they were, and a correction slip with the right call. */
function drawReview(ctx: CanvasRenderingContext2D) {
  const m = day.mistakes[reviewAt];
  const w = m.wish;
  const r = L.strip;
  drawDymo(ctx, r.x, r.y + 2, `Mistake ${reviewAt + 1} of ${day.mistakes.length}`, 20, '#8e1820');
  deskButton(ctx, L.cornerBtn, '← Summary', INK, () => setMode('dayEnd'));
  drawPile(ctx, [w]);
  drawReportDoc(ctx, w);

  const top = L.stepLabel.y - 14;
  const slip = { x: L.col.x, y: top, w: L.col.w, h: L.dh - 16 - top };
  const pad = 14;
  const sent = pickedChoices(w).map((c) => (c.icon ? `${c.icon} ${c.label}` : c.label)).join(' · ');
  const maxW = slip.w - 2 * pad;
  const body: [string, string, boolean][] = [
    [`Sent: ${sent}`, '#b3262a', true],
    [`Right call: ${rightAnswer(day.cfg, w).join(' · ')}`, '#2b8a3e', true],
    [explain(day.cfg, w), INK, false],
  ];
  const layout = (size: number, draw: boolean) => {
    let y = slip.y + 54;
    for (const [s, ink, bold] of body) {
      const font = `${bold ? 'bold ' : ''}${size}px ${TYPED}`;
      const lines = wrap(ctx, s, maxW, font);
      if (draw) lines.forEach((l, i) => text(ctx, l, slip.x + pad, y + i * (size + 5), font, ink));
      y += lines.length * (size + 5) + 6;
    }
    return y;
  };
  let size = L.portrait ? 14 : 15;
  while (size > 10 && layout(size, false) > slip.y + slip.h - 4) size--;
  slip.h = Math.min(slip.h, layout(size, false) - slip.y + 10);
  drawSheet(ctx, slip, deskPx(), '#f9dcd6');
  text(ctx, 'CORRECTION SLIP', slip.x + pad, slip.y + 22, `bold ${L.portrait ? 14 : 16}px ${TYPED}`, '#b3262a');
  const bw = L.portrait ? 76 : 110;
  const bx = slip.x + slip.w - pad - bw;
  if (reviewAt < day.mistakes.length - 1) deskButton(ctx, { x: bx, y: slip.y + 6, w: bw, h: 34 }, 'Next →', INK, () => stepReview(1));
  if (reviewAt > 0) deskButton(ctx, { x: bx - 8 - bw, y: slip.y + 6, w: bw, h: 34 }, '← Prev', INK, () => stepReview(-1));
  layout(size, true);
}

interface RunStats {
  days: number;
  letters: number;
  gifts: number;
  coal: number;
  mistakes: number;
  avgSeconds: number;
  fastest: number;
  overtime: number;
  early: number;
}

function runStats(): RunStats {
  const times = history.flatMap((d) => d.letterTimes);
  return {
    days: history.filter((d) => d.result === 'done').length,
    letters: times.length,
    gifts: history.reduce((n, d) => n + d.gifts, 0),
    coal: history.reduce((n, d) => n + d.coal, 0),
    mistakes: history.reduce((n, d) => n + d.wrong, 0),
    avgSeconds: times.length ? times.reduce((a, b) => a + b, 0) / times.length : 0,
    fastest: times.length ? Math.min(...times) : 0,
    overtime: history.reduce((n, d) => n + Math.floor(overtime(d)), 0),
    early: history.filter((d) => d.result === 'done' && clockOf(d) <= SHIFT_SECONDS).length,
  };
}

/** A nickname for the run, for sharing. */
function santaTitle(s: RunStats, won: boolean): string {
  if (!won) return day.lostBy === 'stress' ? 'Burnt-Out Claus' : 'Grinch in Training';
  if (s.mistakes === 0 && s.overtime === 0) return 'Certified Chill Claus';
  if (s.mistakes === 0) return 'Flawless (but Late) Claus';
  if (s.overtime === 0) return 'Beach-Ready Claus';
  if (s.overtime > 30) return 'Workaholic Claus';
  if (s.avgSeconds < 3) return 'Speedy Claus';
  return 'Jolly Old Claus';
}

/**
 * Mrs. Claus's letter comes in an envelope, address up. After a tap it turns over, the flap opens, and the letter
 * (folded in thirds, a little askew) slides out while the envelope drops away. The letter squares up, then the top
 * and the bottom panel snap open, and the letter slides up to make room for the button. Times are seconds after
 * the tap, as [start, end].
 */
const ENV = {
  arrive: 1.4,
  flip: [0, 1.2],
  flap: [1.4, 2.3],
  out: [2.4, 3.4],
  drop: [3.1, 4.3],
  square: [3.6, 4.5],
  top: [4.6, 5.8],
  bottom: [5.9, 7.1],
  rise: [7.1, 7.6],
} as const;
const unfoldSheet = document.createElement('canvas');
const clamp01 = (x: number) => Math.min(1, Math.max(0, x));
const easeOut = (x: number) => 1 - (1 - clamp01(x)) ** 3;
const easeInOut = (x: number) => (x = clamp01(x)) * x * (3 - 2 * x);
const phase = (u: number, [a, b]: readonly [number, number]) => (u - a) / (b - a);

/** A handwritten letter from Mrs. Claus on the beach, on her letterhead. The button is a sign below the letter. */
function drawMrsClaus(ctx: CanvasRenderingContext2D) {
  const { dw, dh, portrait } = L;
  drawBeach(ctx, dw, dh, clock, portrait);
  ctx.fillStyle = 'rgba(10,30,50,0.35)';
  ctx.fillRect(0, 0, dw, dh);
  const intro = mode === 'intro';
  const body = MRS_CLAUS[intro ? 'intro' : wonGame() ? 'won' : day.lostBy === 'stress' ? 'quit' : 'ruined'];
  const w = Math.min(560, dw - 24);
  const pad = portrait ? 22 : 34;
  const head = portrait ? 74 : 88;
  const foot = 24;
  const sign = 60;
  let size = portrait ? 20 : 23;
  let font: string;
  let paras: string[][];
  let h: number;
  do {
    size--;
    font = `${size}px '${GROWNUP_FONT}', cursive`;
    paras = body.map((p) => wrap(ctx, p, w - 2 * pad, font));
    // Greeting, paragraphs with a gap after each, and the two-line signature.
    h = head + pad * 0.6 + size * 1.5 * (1.4 + paras.flat().length + paras.length * 0.4 + 2.4) + foot;
  } while (h + sign > dh - 24 && size > 12);
  const lh = size * 1.5;
  const card = { x: (dw - w) / 2, y: (dh - h - sign) / 2, w, h };
  const paint = (g: CanvasRenderingContext2D) => {
    g.fillStyle = '#fffaf0';
    rr(g, card, 2);
    g.fill();
    drawLetterhead(g, card, head, pad, portrait);
    const ink = '#2c3e7a';
    const left = card.x + pad;
    const right = card.x + w - pad;
    let y = card.y + head + pad * 0.6 + lh / 2;
    text(g, 'Dear Santa,', left, y, font, ink);
    y += lh * 1.4;
    let signed = false;
    const sign = () => {
      text(g, 'Love,', right, y, font, ink, 'right');
      const hs = lh * 0.32;
      text(g, 'Mrs. Claus', right - hs * 2.6, y + lh, font, ink, 'right');
      heart(g, right - hs, y + lh, hs, ink);
      y += lh * 2.4;
      signed = true;
    };
    for (const lines of paras) {
      if (!signed && lines[0].startsWith('P.S.')) sign();
      for (const l of lines) {
        text(g, l, left, y, font, ink);
        y += lh;
      }
      y += lh * 0.4;
    }
    if (!signed) sign();
    drawTrifold(g, card);
  };

  if (openedAt === null || clock - openedAt < ENV.rise[1]) {
    drawEnvelopeScene(ctx, card, paint);
    return;
  }
  ctx.save();
  ctx.shadowColor = 'rgba(0,0,0,0.35)';
  ctx.shadowBlur = 24;
  ctx.shadowOffsetY = 4;
  ctx.fillStyle = '#fffaf0';
  rr(ctx, card, 2);
  ctx.fill();
  ctx.restore();
  paint(ctx);
  const bw = Math.min(260, w - 2 * pad);
  const go = intro ? () => setMode('memo') : () => setMode('results');
  actionButton(ctx, { x: card.x + (w - bw) / 2, y: card.y + h + 12, w: bw, h: 48 }, intro ? 'Open the Porta-Desk' : 'See results', go);
}

/** Plays `fn` once, when `now` first reaches `at`; tries again on later frames while `fn` returns false. */
function cue(name: string, now: number, at: number, fn: () => unknown) {
  if (now < at || cues.has(name) || fn() === false) return;
  cues.add(name);
}

/** The envelope's arrival, the wait for a tap, and the opening up to the moment the letter lies open. */
function drawEnvelopeScene(ctx: CanvasRenderingContext2D, card: Rect, paint: (g: CanvasRenderingContext2D) => void) {
  const { dw, dh } = L;
  const third = card.h / 3;
  const ew = Math.min(dw - 16, card.w + 24);
  const eh = third + 28;
  const ex = dw / 2;
  const ey = dh / 2 + eh * 0.3;
  const t = clock - modeAt;
  // The game's first tap starts the audio, so this recording may still be decoding when the envelope sets off.
  if (t < ENV.arrive / 2) cue('arrive', t, 0, () => sayEnvelope('arrive'));
  const arrive = easeOut(t / ENV.arrive);

  if (openedAt === null) {
    ctx.save();
    ctx.translate(ex, ey + (1 - arrive) * dh * 0.8);
    ctx.rotate(0.03 + 0.25 * (1 - arrive));
    drawEnvelopeFront(ctx, ew, eh);
    ctx.restore();
    if (t >= ENV.arrive) {
      ctx.save();
      ctx.globalAlpha = 0.7 + 0.3 * Math.sin((t - ENV.arrive) * 4);
      ctx.shadowColor = 'rgba(0,0,0,0.7)';
      ctx.shadowBlur = 6;
      text(ctx, `${input === 'touch' ? 'Tap' : 'Click'} to open`, ex, ey + eh / 2 + 34, `bold 20px ${UI_FONT}`, '#fff', 'center');
      ctx.restore();
      hits.push({ ...L.screen, fn: () => ((openedAt = clock), sayEnvelope('flip')) });
    }
    return;
  }

  const u = clock - openedAt;
  cue('tear', u, ENV.flap[0], () => sayEnvelope('tear'));
  cue('out', u, ENV.out[0], () => sayEnvelope('out'));
  cue('drop', u, ENV.drop[0], () => sayEnvelope('drop'));
  cue('settle', u, ENV.square[0], () => sayEnvelope('settle'));
  cue('top', u, ENV.top[0], sayUnfold);
  cue('bottom', u, ENV.bottom[0], sayUnfold);

  const flip = easeInOut(phase(u, ENV.flip));
  const flap = Math.cos(Math.PI * easeOut(phase(u, ENV.flap)));
  const out = easeInOut(phase(u, ENV.out));
  const drop = clamp01(phase(u, ENV.drop)) ** 2;
  const square = easeInOut(phase(u, ENV.square));
  const envRot = 0.03 + drop * 0.35;
  const envY = ey + drop * dh;

  const envelope = (part: 'behind' | 'front') => {
    if (drop >= 1) return;
    ctx.save();
    ctx.translate(ex, envY);
    ctx.rotate(envRot);
    if (flip < 1) {
      if (part === 'front') {
        const sx = Math.cos(Math.PI * flip);
        ctx.scale(Math.abs(sx) * (1 + 0.06 * Math.sin(Math.PI * flip)), 1 + 0.06 * Math.sin(Math.PI * flip));
        if (sx >= 0) drawEnvelopeFront(ctx, ew, eh);
        else {
          drawEnvelopeInside(ctx, ew, eh);
          drawEnvelopePocket(ctx, ew, eh);
          drawFlap(ctx, ew, eh, 1);
        }
        ctx.fillStyle = `rgba(40,30,20,${0.3 * (1 - Math.abs(sx))})`;
        ctx.fillRect(-ew / 2, -eh / 2, ew, eh);
      }
    } else if (part === 'behind') {
      if (flap < 0) drawFlap(ctx, ew, eh, flap);
      drawEnvelopeInside(ctx, ew, eh);
    } else {
      drawEnvelopePocket(ctx, ew, eh);
      if (flap > 0) drawFlap(ctx, ew, eh, flap);
    }
    ctx.restore();
  };

  envelope('behind');
  if (flip >= 1) {
    // In the envelope's frame while inside, then to the screen's middle, square.
    const outY = ey - (eh / 2 + third / 2 + 6) * out;
    const outRot = 0.03 - 0.1 * out;
    const cy = outY + (dh / 2 - outY) * square + (card.y + card.h / 2 - dh / 2) * easeInOut(phase(u, ENV.rise));
    const rot = outRot * (1 - square);
    const open = ([a, b]: readonly [number, number]) => -Math.cos(Math.PI * easeOut((u - a) / (b - a)));
    drawFoldedLetter(ctx, card, paint, open(ENV.top), open(ENV.bottom), ex, cy, rot);
  }
  envelope('front');
}

/** The address side: an airmail border, Mrs. Claus's return address, the address, a stamp and a postmark. */
function drawEnvelopeFront(ctx: CanvasRenderingContext2D, ew: number, eh: number) {
  const x0 = -ew / 2, y0 = -eh / 2;
  ctx.save();
  ctx.shadowColor = 'rgba(0,0,0,0.35)';
  ctx.shadowBlur = 18;
  ctx.shadowOffsetY = 4;
  ctx.fillStyle = '#f8f1e2';
  rr(ctx, { x: x0, y: y0, w: ew, h: eh }, 3);
  ctx.fill();
  ctx.restore();

  ctx.save();
  ctx.beginPath();
  ctx.rect(x0, y0, ew, eh);
  ctx.rect(x0 + 8, y0 + 8, ew - 16, eh - 16);
  ctx.clip('evenodd');
  const colors = ['#c0392b', '#f8f1e2', '#2f6b3a', '#f8f1e2'];
  for (let i = 0, x = x0 - eh; x < ew / 2; i++, x += 10) {
    ctx.fillStyle = colors[i % 4];
    ctx.beginPath();
    ctx.moveTo(x, y0 + eh);
    ctx.lineTo(x + 10, y0 + eh);
    ctx.lineTo(x + 10 + eh, y0);
    ctx.lineTo(x + eh, y0);
    ctx.fill();
  }
  ctx.restore();

  const sw = Math.max(40, ew * 0.13);
  const sh = sw * 1.2;
  const sx = ew / 2 - 18 - sw;
  const sy = y0 + 18;
  ctx.fillStyle = '#fff';
  ctx.fillRect(sx, sy, sw, sh);
  ctx.fillStyle = '#f8f1e2';
  for (let x = sx; x <= sx + sw; x += 5) for (const y of [sy, sy + sh]) circle(ctx, x, y, 1.6, '#f8f1e2');
  for (let y = sy; y <= sy + sh; y += 5) for (const x of [sx, sx + sw]) circle(ctx, x, y, 1.6, '#f8f1e2');
  ctx.fillStyle = '#b3262a';
  ctx.fillRect(sx + 4, sy + 4, sw - 8, sh - 8);
  ctx.fillStyle = '#2f6b3a';
  ctx.beginPath();
  ctx.moveTo(sx + sw / 2, sy + sh * 0.18);
  ctx.lineTo(sx + sw * 0.78, sy + sh * 0.68);
  ctx.lineTo(sx + sw * 0.22, sy + sh * 0.68);
  ctx.fill();
  circle(ctx, sx + sw / 2, sy + sh * 0.18, 2.5, '#f2c230');
  text(ctx, 'N.P.', sx + sw / 2, sy + sh * 0.82, `bold ${Math.round(sw * 0.2)}px ${UI_FONT}`, '#fff', 'center');

  const pr = sw * 0.42;
  const px = sx - pr * 0.2;
  const py = sy + sh * 0.78;
  ctx.strokeStyle = 'rgba(40,40,70,0.55)';
  ctx.lineWidth = 1.5;
  ctx.beginPath();
  ctx.arc(px, py, pr, 0, Math.PI * 2);
  ctx.stroke();
  text(ctx, 'NORTH', px, py - pr * 0.3, `bold ${Math.round(pr * 0.32)}px ${UI_FONT}`, 'rgba(40,40,70,0.6)', 'center');
  text(ctx, 'POLE', px, py + pr * 0.1, `bold ${Math.round(pr * 0.32)}px ${UI_FONT}`, 'rgba(40,40,70,0.6)', 'center');
  text(ctx, 'DEC', px, py + pr * 0.5, `${Math.round(pr * 0.26)}px ${UI_FONT}`, 'rgba(40,40,70,0.6)', 'center');
  for (let k = 0; k < 3; k++) {
    ctx.beginPath();
    for (let x = 0; x <= pr * 2.4; x += 2) {
      const lx = px - pr - 4 - x;
      const ly = py - pr * 0.4 + k * pr * 0.4 + Math.sin(x * 0.25) * 2;
      if (x === 0) ctx.moveTo(lx, ly); else ctx.lineTo(lx, ly);
    }
    ctx.stroke();
  }

  const ink = '#2c3e7a';
  const small = `${Math.round(Math.min(16, eh * 0.06))}px '${GROWNUP_FONT}', cursive`;
  text(ctx, 'Mrs. C.', x0 + 20, y0 + 26, small, ink);
  text(ctx, 'Claus Cottage, North Pole', x0 + 20, y0 + 26 + eh * 0.065, small, ink);
  const big = Math.round(Math.min(30, eh * 0.11));
  const ax = -ew * 0.22;
  ['Santa Claus', 'Under the Big Umbrella', 'The Beach'].forEach((l, i) =>
    text(ctx, l, ax, eh * 0.02 + i * big * 1.3, `${big}px '${GROWNUP_FONT}', cursive`, ink));
}

/** Where the side flaps meet: the bottom of the envelope's V-shaped mouth, as a share of its height. */
const MOUTH = 0.45;

/** The inside of the address side, seen through the mouth once the flap is open. */
function drawEnvelopeInside(ctx: CanvasRenderingContext2D, ew: number, eh: number) {
  const x0 = -ew / 2, y0 = -eh / 2;
  ctx.save();
  ctx.shadowColor = 'rgba(0,0,0,0.35)';
  ctx.shadowBlur = 18;
  ctx.shadowOffsetY = 4;
  ctx.fillStyle = '#d8c6a4';
  ctx.fillRect(x0, y0, ew, eh);
  ctx.restore();
}

/** The flap side without the top flap: two side flaps and the bottom flap, leaving a V-shaped mouth at the top. */
function drawEnvelopePocket(ctx: CanvasRenderingContext2D, ew: number, eh: number) {
  const x0 = -ew / 2, y0 = -eh / 2, x1 = ew / 2, y1 = eh / 2;
  const mouth = y0 + eh * MOUTH;
  ctx.save();
  ctx.shadowColor = 'rgba(60,40,20,0.35)';
  ctx.shadowBlur = 6;
  ctx.shadowOffsetY = 2;
  ctx.fillStyle = '#efe3cb';
  ctx.beginPath();
  ctx.moveTo(x0, y0);
  ctx.lineTo(0, mouth);
  ctx.lineTo(x1, y0);
  ctx.lineTo(x1, y1);
  ctx.lineTo(x0, y1);
  ctx.closePath();
  ctx.fill();
  ctx.restore();
  ctx.fillStyle = '#f5ecda';
  ctx.beginPath();
  ctx.moveTo(x0, y1);
  ctx.lineTo(0, mouth + eh * 0.06);
  ctx.lineTo(x1, y1);
  ctx.fill();
  ctx.strokeStyle = 'rgba(120,90,50,0.35)';
  ctx.lineWidth = 1;
  ctx.stroke();
  ctx.beginPath();
  ctx.moveTo(x0, y0);
  ctx.lineTo(0, mouth);
  ctx.lineTo(x1, y0);
  ctx.stroke();
}

/** The top flap; `c` is cos of its turn, 1 shut, -1 standing open above the envelope (its inside showing). */
function drawFlap(ctx: CanvasRenderingContext2D, ew: number, eh: number, c: number) {
  const y0 = -eh / 2;
  const depth = eh * 0.6;
  ctx.fillStyle = c >= 0 ? '#f7eedd' : '#e2d2b4';
  ctx.beginPath();
  ctx.moveTo(-ew / 2, y0);
  ctx.lineTo(ew / 2, y0);
  ctx.lineTo(0, y0 + depth * c);
  ctx.closePath();
  ctx.fill();
  ctx.strokeStyle = 'rgba(120,90,50,0.4)';
  ctx.lineWidth = 1;
  ctx.stroke();
  if (c <= 0) return;
  ctx.save();
  ctx.translate(0, y0 + depth * c * 0.84);
  ctx.scale(1, c);
  drawWaxSeal(ctx, eh * 0.11);
  ctx.restore();
}

/** A pool of red wax, pressed in the middle with a beaded ring and Mrs. Claus's script C. */
function drawWaxSeal(ctx: CanvasRenderingContext2D, r: number) {
  ctx.save();
  ctx.shadowColor = 'rgba(40,0,0,0.45)';
  ctx.shadowBlur = r * 0.25;
  ctx.shadowOffsetY = r * 0.12;
  const pool = ctx.createRadialGradient(-r * 0.35, -r * 0.4, r * 0.1, 0, 0, r * 1.3);
  pool.addColorStop(0, '#d23a42');
  pool.addColorStop(0.6, '#a11d27');
  pool.addColorStop(1, '#6e0f16');
  ctx.fillStyle = pool;
  ctx.beginPath();
  // An uneven rim, as poured wax spreads.
  for (let i = 0; i <= 96; i++) {
    const a = (i / 96) * Math.PI * 2;
    const k = r * (1.12 + 0.07 * Math.sin(a * 5 + 1.3) + 0.04 * Math.sin(a * 8 + 0.4) + 0.015 * Math.sin(a * 13));
    if (i === 0) ctx.moveTo(Math.cos(a) * k, Math.sin(a) * k);
    else ctx.lineTo(Math.cos(a) * k, Math.sin(a) * k);
  }
  ctx.fill();
  ctx.restore();

  const press = ctx.createRadialGradient(r * 0.2, r * 0.25, 0, 0, 0, r * 0.8);
  press.addColorStop(0, '#a01c26');
  press.addColorStop(1, '#841520');
  ctx.fillStyle = press;
  ctx.beginPath();
  ctx.arc(0, 0, r * 0.78, 0, Math.PI * 2);
  ctx.fill();
  ctx.lineWidth = r * 0.07;
  ctx.strokeStyle = 'rgba(60,0,5,0.6)';
  ctx.beginPath();
  ctx.arc(0, 0, r * 0.78, Math.PI * 1.0, Math.PI * 1.9);
  ctx.stroke();
  ctx.strokeStyle = 'rgba(255,170,170,0.35)';
  ctx.beginPath();
  ctx.arc(0, 0, r * 0.78, Math.PI * 0.05, Math.PI * 0.95);
  ctx.stroke();

  for (let i = 0; i < 18; i++) {
    const a = (i / 18) * Math.PI * 2;
    const bx = Math.cos(a) * r * 0.64, by = Math.sin(a) * r * 0.64;
    circle(ctx, bx + r * 0.015, by + r * 0.02, r * 0.045, 'rgba(60,0,5,0.55)');
    circle(ctx, bx - r * 0.01, by - r * 0.01, r * 0.04, '#b52a33');
  }

  const font = `${Math.round(r * 1.05)}px '${GROWNUP_FONT}', cursive`;
  text(ctx, 'C', r * 0.05, r * 0.1, font, 'rgba(255,175,175,0.45)', 'center');
  text(ctx, 'C', -r * 0.05, r * 0.02, font, 'rgba(55,0,5,0.75)', 'center');
  text(ctx, 'C', 0, r * 0.06, font, '#93202a', 'center');

  ctx.fillStyle = 'rgba(255,255,255,0.35)';
  ctx.beginPath();
  ctx.ellipse(-r * 0.5, -r * 0.62, r * 0.28, r * 0.11, -0.6, 0, Math.PI * 2);
  ctx.fill();
}

/**
 * The letter folded in thirds, its middle panel centered on `cx`, `cy` and turned by `rot`. `top` and `bottom` are
 * cos of each outer panel's turn: -1 folded over the middle (its back showing), 1 open. A panel's height on screen is
 * its height × that cos.
 */
function drawFoldedLetter(
  ctx: CanvasRenderingContext2D, card: Rect, paint: (g: CanvasRenderingContext2D) => void,
  top: number, bottom: number, cx: number, cy: number, rot: number,
) {
  const s = ctx.getTransform().a;
  const pw = Math.ceil(card.w * s);
  const ph = Math.ceil(card.h * s);
  if (unfoldSheet.width !== pw || unfoldSheet.height !== ph) Object.assign(unfoldSheet, { width: pw, height: ph });
  const g = unfoldSheet.getContext('2d')!;
  g.setTransform(1, 0, 0, 1, 0, 0);
  g.clearRect(0, 0, pw, ph);
  g.setTransform(s, 0, 0, s, -card.x * s, -card.y * s);
  paint(g);

  const third = card.h / 3;
  const y1 = card.y + third;
  const y2 = card.y + 2 * third;
  ctx.save();
  ctx.translate(cx, cy);
  ctx.rotate(rot);
  ctx.translate(-(card.x + card.w / 2), -(card.y + card.h / 2));
  const shadowTop = top > 0 ? y1 - third * top : y1;
  const shadowBottom = bottom > 0 ? y2 + third * bottom : y2;
  ctx.save();
  ctx.shadowColor = 'rgba(0,0,0,0.35)';
  ctx.shadowBlur = 24;
  ctx.shadowOffsetY = 4;
  ctx.fillStyle = '#fffaf0';
  ctx.fillRect(card.x, shadowTop, card.w, shadowBottom - shadowTop);
  ctx.restore();

  const front = (from: number, y: number, hh: number, c: number) => {
    if (hh < 0.5) return;
    ctx.drawImage(unfoldSheet, 0, from * s, pw, third * s, card.x, y, card.w, hh);
    ctx.fillStyle = `rgba(70,50,30,${0.3 * (1 - c)})`;
    ctx.fillRect(card.x, y, card.w, hh);
  };
  const back = (y: number, hh: number, c: number) => {
    if (hh < 0.5) return;
    ctx.fillStyle = '#f6efe0';
    ctx.fillRect(card.x, y, card.w, hh);
    ctx.fillStyle = `rgba(70,50,30,${0.25 * (1 - c)})`;
    ctx.fillRect(card.x, y, card.w, hh);
  };
  front(third, y1, third, 1);
  if (bottom < 0) back(y2 + third * bottom, -third * bottom, -bottom);
  else front(2 * third, y2, third * bottom, bottom);
  if (top < 0) back(y1, -third * top, -top);
  else front(0, y1 - third * top, third * top, top);
  ctx.restore();
}

/** Mrs. Claus's printed stationery: her name between holly sprigs, the address, and a red and green rule. */
function drawLetterhead(ctx: CanvasRenderingContext2D, card: Rect, head: number, pad: number, portrait: boolean) {
  const cx = card.x + card.w / 2;
  const nameSize = portrait ? 32 : 38;
  const nameY = card.y + head * 0.4;
  text(ctx, 'Mrs. Claus', cx, nameY, `${nameSize}px '${GROWNUP_FONT}', cursive`, '#a3242a', 'center');
  ctx.font = `${nameSize}px '${GROWNUP_FONT}', cursive`;
  const half = ctx.measureText('Mrs. Claus').width / 2;
  const gap = nameSize * 0.55;
  holly(ctx, cx - half - gap, nameY, nameSize * 0.42, -1);
  holly(ctx, cx + half + gap, nameY, nameSize * 0.42, 1);
  ctx.save();
  ctx.letterSpacing = '2px';
  text(ctx, 'CLAUS COTTAGE · 1 CANDY CANE LANE · NORTH POLE', cx, card.y + head * 0.76, `600 ${portrait ? 9 : 10}px Georgia, 'Times New Roman', serif`, '#2f6b3a', 'center');
  ctx.restore();
  const ruleY = card.y + head - 4;
  ctx.fillStyle = '#a3242a';
  ctx.fillRect(card.x + pad, ruleY, card.w - 2 * pad, 2);
  ctx.fillStyle = '#2f6b3a';
  ctx.fillRect(card.x + pad, ruleY + 4, card.w - 2 * pad, 1);
}

/** A sprig of two holly leaves and three berries, `dir` -1 leaning left or 1 right. */
function holly(ctx: CanvasRenderingContext2D, x: number, y: number, s: number, dir: number) {
  const leaf = (angle: number) => {
    ctx.save();
    ctx.translate(x, y);
    ctx.rotate(angle);
    ctx.beginPath();
    ctx.moveTo(0, 0);
    // Scalloped edges: three points on each side.
    for (let i = 1; i <= 3; i++) ctx.quadraticCurveTo(s * (i - 0.5) * 0.66, -s * 0.18, s * i * 0.66, -s * (i === 3 ? 0 : 0.36));
    for (let i = 2; i >= 0; i--) ctx.quadraticCurveTo(s * (i + 0.5) * 0.66, s * 0.18, s * i * 0.66, i === 0 ? 0 : s * 0.36);
    ctx.fillStyle = '#2f6b3a';
    ctx.fill();
    ctx.strokeStyle = 'rgba(255,255,255,0.35)';
    ctx.lineWidth = 0.8;
    ctx.beginPath();
    ctx.moveTo(s * 0.15, 0);
    ctx.lineTo(s * 1.8, 0);
    ctx.stroke();
    ctx.restore();
  };
  leaf(dir > 0 ? -0.35 : Math.PI + 0.35);
  leaf(dir > 0 ? 0.55 : Math.PI - 0.55);
  ctx.fillStyle = '#c0262d';
  for (const [bx, by] of [[0, -0.12], [0.22, 0.14], [-0.2, 0.16]]) {
    ctx.beginPath();
    ctx.arc(x + bx * s * dir, y + by * s, s * 0.19, 0, Math.PI * 2);
    ctx.fill();
  }
}

/** Two creases from folding the sheet in thirds; each panel tilts a little away from the light. */
function drawTrifold(ctx: CanvasRenderingContext2D, card: Rect) {
  const { x, w } = card;
  ctx.save();
  ctx.beginPath();
  rr(ctx, card, 2);
  ctx.clip();
  ctx.fillStyle = 'rgba(70,50,30,0.035)';
  ctx.fillRect(x, card.y + card.h / 3, w, card.h / 3);
  ctx.fillStyle = 'rgba(70,50,30,0.06)';
  ctx.fillRect(x, card.y + (2 * card.h) / 3, w, card.h / 3);
  for (const at of [card.y + card.h / 3, card.y + (2 * card.h) / 3]) {
    const shade = ctx.createLinearGradient(0, at - 16, 0, at);
    shade.addColorStop(0, 'rgba(70,50,30,0)');
    shade.addColorStop(1, 'rgba(70,50,30,0.14)');
    ctx.fillStyle = shade;
    ctx.fillRect(x, at - 16, w, 16);
    const lit = ctx.createLinearGradient(0, at, 0, at + 10);
    lit.addColorStop(0, 'rgba(255,255,255,0.5)');
    lit.addColorStop(1, 'rgba(255,255,255,0)');
    ctx.fillStyle = lit;
    ctx.fillRect(x, at, w, 10);
    ctx.fillStyle = 'rgba(70,50,30,0.25)';
    ctx.fillRect(x, at - 1, w, 1);
  }
  ctx.restore();
}

/** The end-of-game card on the beach, typed like a report: built to be screenshotted and shared. */
function drawResults(ctx: CanvasRenderingContext2D) {
  const { dw, dh, portrait } = L;
  drawBeach(ctx, dw, dh, clock, portrait);

  const s = runStats();
  const won = wonGame();
  const accuracy = s.letters ? Math.round((100 * (s.letters - s.mistakes)) / s.letters) : 0;
  const stars = !won ? 0 : accuracy >= 95 && s.overtime <= 10 ? 3 : accuracy >= 85 ? 2 : 1;

  const w = Math.min(600, dw - 24);
  const signs = 60;
  // Title and result take 206, each row of stats 36, the footer 50.
  const h = Math.min(dh - 24 - signs, 206 + 36 * (portrait ? 8 : 4) + 50);
  const card = { x: (dw - w) / 2, y: (dh - h - signs) / 2, w, h };
  drawSheet(ctx, card, deskPx(), '#fbf4e4');
  const cx = card.x + w / 2;
  const pad = portrait ? 18 : 28;
  text(ctx, `Sandy Claus${day.cfg.plus ? '+' : ''}`, cx, card.y + 40, `900 ${portrait ? 28 : 32}px ${UI_FONT}`, '#b8322d', 'center');
  ctx.fillStyle = '#b8322d';
  ctx.fillRect(card.x + pad, card.y + 66, w - 2 * pad, 2);
  ctx.fillStyle = '#2b8a3e';
  ctx.fillRect(card.x + pad, card.y + 70, w - 2 * pad, 1);

  let y = card.y + 104;
  const result = won ? 'Christmas is saved!' : day.lostBy === 'stress' ? `Santa quit on ${day.cfg.date}` : `Christmas ruined on ${day.cfg.date}`;
  text(ctx, result, cx, y, `bold ${portrait ? 22 : 26}px ${UI_FONT}`, won ? '#2b8a3e' : '#c0392b', 'center');
  y += 36;
  text(ctx, santaTitle(s, won), cx, y, `600 ${portrait ? 18 : 20}px ${UI_FONT}`, '#7a4a00', 'center');
  y += 32;
  text(ctx, '★'.repeat(stars) + '☆'.repeat(3 - stars), cx, y, `${portrait ? 28 : 32}px ${UI_FONT}`, '#e09a10', 'center');
  y += 34;

  const rows: [string, string][] = [
    ['SHIFTS DONE', `${s.days} / ${DAYS.length}`],
    ['LETTERS ANSWERED', `${s.letters}`],
    ['MISTAKES', `${s.mistakes}`],
    ['ACCURACY', `${accuracy}%`],
    ['AVERAGE PER LETTER', `${s.avgSeconds.toFixed(1)} s`],
    ['FASTEST LETTER', `${s.fastest.toFixed(1)} s`],
    ['OVERTIME', `${s.overtime} min`],
    ['DONE BY 11 AM', `${s.early}`],
  ];
  const cols = portrait ? 1 : 2;
  const gap = 24;
  const colW = (w - 2 * pad - (cols - 1) * gap) / cols;
  const footer = 34;
  const perCol = Math.ceil(rows.length / cols);
  const rowH = Math.min(36, (card.y + h - footer - y) / perCol);
  const size = Math.min(portrait ? 14 : 15, rowH * 0.5);
  rows.forEach(([label, value], i) => {
    const rx = card.x + pad + Math.floor(i / perCol) * (colW + gap);
    const ry = y + (i % perCol) * rowH + rowH / 2;
    ctx.fillStyle = 'rgba(59,47,47,0.25)';
    ctx.fillRect(rx, ry + size * 0.7, colW, 1);
    text(ctx, label, rx, ry, `${size - 2}px ${TYPED}`, '#7a6a55');
    text(ctx, value, rx + colW, ry, `bold ${size + 1}px ${TYPED}`, INK, 'right');
  });

  text(ctx, `${DAYS[0].date} – ${DAYS[DAYS.length - 1].date} · Winter Game Jam 2026`, cx, card.y + h - 18, `13px ${UI_FONT}`, '#9c927e', 'center');
  const bw = Math.min(260, (w - 12) / 2);
  const by = card.y + h + 12;
  if (won) {
    actionButton(ctx, { x: cx - bw - 6, y: by, w: bw, h: 48 }, 'Play again', playAgain);
    actionButton(ctx, { x: cx + 6, y: by, w: bw, h: 48 }, 'New Game+', () => startGame(true));
  } else actionButton(ctx, { x: cx - bw / 2, y: by, w: bw, h: 48 }, 'Play again', playAgain);
}

game.start();

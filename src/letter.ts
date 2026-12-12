import { PAINT, type ColorName } from './content';
import type { Highlight, Wish } from './shift';
import youngUrl from './fonts/LittleKidsHandwriting-Regular.otf';
import middleUrl from './fonts/GloriaHallelujah.woff2';
import olderUrl from './fonts/Schoolbell.woff2';
import grownupUrl from './fonts/Satisfy-Regular.ttf';

type FontKey = 'young' | 'middle' | 'older';
type PaperKind = 'notebook' | 'index' | 'sticky' | 'spiral' | 'stationery' | 'scrap' | 'construction';
type InkKind = 'pen' | 'pencil' | 'crayon';
type Fold = 'none' | 'hamburger' | 'both' | 'trifold' | 'crumpled';
type Rng = () => number;
type Pt = [number, number];
type Ctx = CanvasRenderingContext2D;

/** `outline` is set by calibrate(): the extra stroke that brings each font to the same measured weight. */
const FONTS: Record<FontKey, { family: string; url: string; outline: number }> = {
  young: { family: 'Little Kids Handwriting', url: youngUrl, outline: 0 },
  middle: { family: 'Gloria Hallelujah', url: middleUrl, outline: 0 },
  older: { family: 'Schoolbell', url: olderUrl, outline: 0 },
};
/** Grown-ups' handwriting, for Mrs. Claus. */
export const GROWNUP_FONT = 'Satisfy';
void new FontFace(GROWNUP_FONT, `url(${grownupUrl})`).load().then((face) => document.fonts.add(face));
const CENTERS = [5, 8, 11];
/** Mean of x-height and cap height, shared by all fonts. */
const LETTER_H = 15;
/** Room around the paper for its shadow and lifted corners. */
const PAD = 14;
/** Side of the repeating noise tiles, in device pixels. */
const TILE = 256;
/** Rows (or columns) copied per step when warping a sheet; the warp is smooth enough that strips don't show. */
const STRIP = 4;

const MARK_INK: Record<Exclude<Highlight, 'color'>, string> = { toy: '#6a2c91', addon: '#c76a00' };

const rng = (s: number): Rng => () => ((s = (s * 1664525 + 1013904223) >>> 0) / 4294967296);

function hash(s: string) {
  let h = 2166136261;
  for (let i = 0; i < s.length; i++) h = Math.imul(h ^ s.charCodeAt(i), 16777619);
  return h >>> 0;
}

function canvas(w: number, h: number) {
  const c = document.createElement('canvas');
  c.width = Math.max(1, Math.ceil(w));
  c.height = Math.max(1, Math.ceil(h));
  return c;
}
const ctx2d = (c: HTMLCanvasElement, opts?: CanvasRenderingContext2DSettings) => c.getContext('2d', opts)!;

// ---------- look ----------

interface Look {
  seed: number;
  paper: PaperKind;
  ink: InkKind;
  fold: Fold;
  /** Dog-eared corners, each on its own: 0 top left, then clockwise. */
  corners: { at: number; full: boolean }[];
}

function weighted<T>(r: Rng, opts: [T, number][]): T {
  let x = r() * opts.reduce((s, [, w]) => s + w, 0);
  for (const [v, w] of opts) if ((x -= w) < 0) return v;
  return opts[opts.length - 1][0];
}

/**
 * The same letter always looks the same. Ink and paper lean a little with age; younger kids crumple their
 * letters more. Each corner may be dog-eared on its own.
 */
function lookFor(w: Wish): Look {
  const seed = hash(`${w.report.name}|${w.report.age}|${w.signedAge}|${w.letter.map((s) => s.text).join('')}`) % 1_000_000;
  const r = rng(seed * 3 + 11);
  const y = (12 - w.report.age) / 8;
  const o = 1 - y;
  return {
    seed,
    ink: weighted<InkKind>(r, [['crayon', 0.2 + 0.3 * y], ['pencil', 0.3], ['pen', 0.2 + 0.3 * o]]),
    paper: weighted<PaperKind>(r, [
      ['construction', 0.7 + 0.8 * y], ['scrap', 0.7 + 0.6 * y], ['stationery', 0.8 + 0.4 * y], ['sticky', 1],
      ['index', 0.6 + 0.8 * o], ['spiral', 0.8 + 0.6 * o], ['notebook', 1 + 0.8 * o],
    ]),
    fold: weighted<Fold>(r, [['crumpled', 0.05 + 0.3 * y], ['none', 0.3], ['hamburger', 0.25], ['both', 0.15], ['trifold', 0.2]]),
    corners: [0, 1, 2, 3].flatMap((at) => {
      const x = r();
      return x < 0.24 ? [{ at, full: x >= 0.12 }] : [];
    }),
  };
}

// ---------- fonts ----------

/** Letters render only after the handwriting fonts load and their weights are matched. */
let ready = false;
void Promise.all(
  Object.values(FONTS).map((f) => new FontFace(f.family, `url(${f.url})`).load().then((face) => document.fonts.add(face))),
).then(() => {
  calibrate();
  ready = true;
});

/**
 * Font chances for this age: each band's font is weighted by how close the age is to that band's center.
 * Only bands within one band width (3 years) count, so an age mixes its own band with its nearest neighbor.
 */
function mixFor(a: number): [FontKey, number][] {
  const keys: FontKey[] = ['young', 'middle', 'older'];
  const w = CENTERS.map((c) => (Math.abs(a - c) <= 3 ? 1 - Math.abs(a - c) / 4.5 : 0));
  const sum = w.reduce((s, x) => s + x, 0);
  return keys.map((f, i): [FontKey, number] => [f, w[i] / sum]).filter(([, p]) => p > 0);
}

const pickFont = (mix: [FontKey, number][], r: Rng) => weighted(r, mix);

/**
 * Per-font size and baseline fix from real ink, drawn at 100 px: every font gets the same mean of median
 * lowercase and capital height, and `drop` moves glyphs that float above the baseline back down onto it.
 */
const metricsCache: Partial<Record<FontKey, { size: number; drop: number }>> = {};
function metricsFor(key: FontKey) {
  const hit = metricsCache[key];
  if (hit) return hit;
  const x = ctx2d(canvas(300, 300), { willReadFrequently: true });
  x.font = `100px '${FONTS[key].family}'`;
  const ink = (ch: string) => {
    x.clearRect(0, 0, 300, 300);
    x.fillText(ch, 50, 200);
    const d = x.getImageData(0, 0, 300, 300).data;
    let top = 300;
    let bot = -1;
    for (let j = 0; j < 300; j++) for (let i = 0; i < 300; i++) if (d[(j * 300 + i) * 4 + 3] > 128) { top = Math.min(top, j); bot = Math.max(bot, j); }
    return { h: bot - top + 1, gap: 200 - bot };
  };
  const med = (a: number[]) => a.sort((p, q) => p - q)[a.length >> 1];
  const lower = [...'acemnorsuvwxz'].map(ink);
  const caps = [...'ABDEHKLMNRT'].map(ink);
  const size = (100 * LETTER_H) / ((med(lower.map((g) => g.h)) + med(caps.map((g) => g.h))) / 2);
  const drop = (med([...lower, ...caps].map((g) => g.gap)) * size) / 100;
  return (metricsCache[key] = { size, drop });
}
const sizeFor = (key: FontKey) => metricsFor(key).size;

/** Per-letter baseline jitter; younger kids jump more. */
const jitter = (r: Rng, a: number) => (r() - 0.5) * Math.max(0.6, (13 - a) * 0.7);

/** Draws text with `outline` added to every stroke; a negative outline shaves the strokes thinner. */
let thinCanvas: HTMLCanvasElement | null = null;
function inkText(x: Ctx, t: string, px: number, py: number, outline: number) {
  x.lineJoin = 'round';
  if (outline > 0) {
    x.lineWidth = outline;
    x.strokeText(t, px, py);
    x.fillText(t, px, py);
    return;
  }
  if (outline === 0) return x.fillText(t, px, py);
  // Thin on a scratch canvas so the shaving does not cut into the paper below.
  const m = x.measureText(t);
  const pad = 8;
  const tr = x.getTransform();
  const s = Math.hypot(tr.a, tr.b);
  const w = Math.ceil((m.width + pad * 2) * s);
  const h = Math.ceil((m.actualBoundingBoxAscent + m.actualBoundingBoxDescent + pad * 2) * s);
  const c = (thinCanvas ??= document.createElement('canvas'));
  c.width = w;
  c.height = h;
  const g = ctx2d(c);
  g.scale(s, s);
  g.font = x.font;
  g.fillStyle = g.strokeStyle = x.fillStyle;
  g.lineJoin = 'round';
  g.fillText(t, pad, pad + m.actualBoundingBoxAscent);
  g.globalCompositeOperation = 'destination-out';
  g.lineWidth = -outline;
  g.strokeText(t, pad, pad + m.actualBoundingBoxAscent);
  x.drawImage(c, px - pad, py - pad - m.actualBoundingBoxAscent, w / s, h / s);
}

/** Typical stroke width: 2 × ink area / ink outline length, drawn at 4x. */
function strokeOf(key: FontKey, outline: number) {
  const S = 4;
  const c = canvas(520 * S, 40 * S);
  const x = ctx2d(c, { willReadFrequently: true });
  x.scale(S, S);
  x.font = `${sizeFor(key)}px '${FONTS[key].family}'`;
  inkText(x, 'Dear Santa, I want a blue train. Thank you!', 4, 28, outline);
  const d = x.getImageData(0, 0, c.width, c.height).data;
  const on = (i: number, j: number) => i >= 0 && j >= 0 && i < c.width && j < c.height && d[(j * c.width + i) * 4 + 3] > 128;
  let area = 0;
  let edge = 0;
  for (let j = 0; j < c.height; j++) for (let i = 0; i < c.width; i++) {
    if (!on(i, j)) continue;
    area++;
    edge += +!on(i + 1, j) + +!on(i - 1, j) + +!on(i, j + 1) + +!on(i, j - 1);
  }
  return (2 * area) / edge / S;
}

/** Brings every font to the median stroke weight: light fonts get an outline, heavy fonts are shaved. */
function calibrate() {
  const keys = Object.keys(FONTS) as FontKey[];
  const base = keys.map((k) => strokeOf(k, 0)).sort((a, b) => a - b);
  const target = base[base.length >> 1];
  for (const k of keys) {
    let lo = -2;
    let hi = 3;
    for (let n = 0; n < 12; n++) {
      const mid = (lo + hi) / 2;
      if (strokeOf(k, mid) < target) lo = mid;
      else hi = mid;
    }
    FONTS[k].outline = (lo + hi) / 2;
  }
}

const ascii = (s: string) => s.replace(/[’‘]/g, "'").replace(/[“”]/g, '"').replace(/[—–]/g, '-');

// ---------- mistakes ----------

/** A kid-style misspelling of `word`: a sound-alike swap, swapped or dropped or doubled letter, or a b/d flip. */
function misspell(word: string, r: Rng) {
  const sounds = [['ck', 'k'], ['ph', 'f'], ['th', 'f'], ['ee', 'ea'], ['oo', 'u'], ['c', 'k'], ['s', 'z'], ['y', 'ie'], ['b', 'd'], ['d', 'b']];
  const tries = [
    () => {
      const opts = sounds.filter(([a]) => word.includes(a));
      const [a, b] = opts[Math.floor(r() * opts.length)] ?? [];
      return a ? word.replace(a, b) : word;
    },
    () => { const i = 1 + Math.floor(r() * (word.length - 2)); return word.slice(0, i) + word[i + 1] + word[i] + word.slice(i + 2); },
    () => { const i = 1 + Math.floor(r() * (word.length - 1)); return word.length > 3 ? word.slice(0, i) + word.slice(i + 1) : word; },
    () => { const i = Math.floor(r() * word.length); return word.slice(0, i + 1) + word[i] + word.slice(i + 1); },
  ];
  for (let n = 0; n < 6; n++) {
    const out = tries[Math.floor(r() * tries.length)]();
    if (out !== word) return out;
  }
  return word + word[word.length - 1];
}

/**
 * Scratches out a wrong word from `x0` to `x1` above baseline `base`. Young kids scribble it out;
 * older ones strike it through with one or two lines.
 */
function scratch(g: Ctx, x0: number, x1: number, base: number, lw: number, age: number, r: Rng) {
  const h = LETTER_H * 1.1;
  g.save();
  g.lineWidth = lw;
  g.lineCap = g.lineJoin = 'round';
  g.beginPath();
  if (age <= 7) {
    // One continuous hand motion: uneven strokes, some doubling back, then often a second pass the other way.
    const pts: Pt[] = [];
    const passes = r() < 0.6 ? 2 : 1;
    const lo = x0 - 2 - r() * 3;
    const hi = x1 + 1 + r() * 4;
    let x = lo;
    let dir = 1;
    let up = r() < 0.5;
    for (let pass = 0; pass < passes; pass++) {
      while (dir > 0 ? x < hi : x > lo) {
        const top = h * (0.7 + r() * 0.45);
        const bottom = h * (r() * 0.25 - 0.08);
        pts.push([x, base - (up ? top : bottom)]);
        up = !up;
        x += dir * (r() < 0.15 ? -1.5 - r() * 2 : 2 + r() * 6);
      }
      pts.push([dir > 0 ? hi : lo, base - h * (0.3 + r() * 0.4)]);
      dir = -dir;
    }
    g.moveTo(...pts[0]);
    for (let i = 1; i < pts.length - 1; i++) {
      g.quadraticCurveTo(pts[i][0], pts[i][1], (pts[i][0] + pts[i + 1][0]) / 2, (pts[i][1] + pts[i + 1][1]) / 2);
    }
    g.lineTo(...pts[pts.length - 1]);
  } else {
    const lines = r() < 0.5 ? 1 : 2;
    for (let k = 0; k < lines; k++) {
      const y = base - h * (lines === 1 ? 0.45 : 0.3 + k * 0.3);
      const tilt = (r() - 0.5) * 3;
      g.moveTo(x0 - 3, y + tilt);
      g.lineTo((x0 + x1) / 2, y + (r() - 0.5) * 1.5);
      g.lineTo(x1 + 3, y - tilt);
    }
  }
  g.stroke();
  g.restore();
}

/** An eraser smudge: a soft gray haze where a pencil word was rubbed out. */
function erase(ctx: Ctx, x0: number, x1: number, base: number, r: Rng) {
  const h = LETTER_H * 1.6;
  ctx.save();
  ctx.filter = 'blur(3px)';
  ctx.fillStyle = `rgba(90,90,100,${0.1 + r() * 0.04})`;
  ctx.beginPath();
  ctx.ellipse((x0 + x1) / 2, base - h * 0.35, (x1 - x0) / 2 + 6, h * 0.6, (r() - 0.5) * 0.15, 0, Math.PI * 2);
  ctx.fill();
  ctx.filter = 'blur(1.5px)';
  ctx.fillStyle = 'rgba(70,70,80,0.07)';
  for (let i = 0; i < 3; i++) {
    ctx.beginPath();
    ctx.ellipse(x0 + (x1 - x0) * (0.2 + r() * 0.6), base - h * (0.15 + r() * 0.4), (x1 - x0) * (0.2 + r() * 0.2), 2 + r() * 2, (r() - 0.5) * 0.3, 0, Math.PI * 2);
    ctx.fill();
  }
  ctx.restore();
}

// ---------- paper ----------

/** One sheet being drawn: paper size in sheet units and device pixels per unit. */
interface Sheet { W: number; H: number; px: number }

interface Margins { first: number; left: number; right: number; bottom: number }

interface Paper extends Margins {
  w: number;
  h: number;
  line: number;
  back: string;
  /** Margins for a sheet `W` wide, when they depend on it. */
  margins?: (W: number) => Margins;
  /** Draws the blank sheet. May return a different back color, or the corners of a sheet that is not a rectangle. */
  draw: (ctx: Ctx, r: Rng, s: Sheet) => { back?: string; corners?: Pt[] } | void;
}

/** Plain sheet in `bg`, ruled lines from `first` every `step` units, and a red margin line at `margin` (or none). */
function ruled(ctx: Ctx, s: Sheet, bg: string, first: number, step: number, margin: number | null) {
  ctx.fillStyle = bg;
  ctx.fillRect(0, 0, s.W, s.H);
  ctx.strokeStyle = '#b9d3ea';
  ctx.lineWidth = 1;
  for (let y = first; y < s.H; y += step) { ctx.beginPath(); ctx.moveTo(0, y + 0.5); ctx.lineTo(s.W, y + 0.5); ctx.stroke(); }
  if (margin === null) return;
  ctx.strokeStyle = '#e8a0a0';
  ctx.beginPath(); ctx.moveTo(margin, 0); ctx.lineTo(margin, s.H); ctx.stroke();
}

/** How far a scrap's corners may sit inside its box; smaller scraps tear closer to the box. */
const scrapInset = (W: number) => 56 * Math.min(1, W / 480);

const PAPERS: Record<PaperKind, Paper> = {
  notebook: {
    w: 480, h: 620, first: 44, line: 34, left: 52, right: 16, bottom: 26, back: '#f3eddf',
    draw: (ctx, _r, s) => ruled(ctx, s, '#fffdf6', 44, 34, 40.5),
  },
  index: {
    w: 520, h: 312, first: 50, line: 28, left: 18, right: 16, bottom: 22, back: '#f2f2ee',
    draw: (ctx, _r, s) => {
      ruled(ctx, s, '#ffffff', 78, 28, null);
      ctx.fillStyle = '#e07b7b';
      ctx.fillRect(0, 50, s.W, 1.3);
    },
  },
  sticky: {
    w: 340, h: 340, first: 46, line: 30, left: 18, right: 16, bottom: 22, back: '#ece070',
    draw: (ctx, _r, s) => {
      ctx.fillStyle = '#fdf07a';
      ctx.fillRect(0, 0, s.W, s.H);
      // The glue strip along the top is a touch darker; the free end catches more light.
      const g = ctx.createLinearGradient(0, 0, 0, s.H);
      g.addColorStop(0, 'rgba(150,120,0,0.10)');
      g.addColorStop(Math.min(0.1, 34 / s.H), 'rgba(150,120,0,0.03)');
      g.addColorStop(Math.min(0.11, 37 / s.H), 'rgba(255,255,255,0)');
      g.addColorStop(1, 'rgba(255,255,255,0.18)');
      ctx.fillStyle = g;
      ctx.fillRect(0, 0, s.W, s.H);
    },
  },
  spiral: {
    w: 480, h: 620, first: 44, line: 34, left: 60, right: 16, bottom: 26, back: '#f3eddf',
    draw: (ctx, r, s) => {
      ruled(ctx, s, '#fffdf6', 44, 34, 50.5);
      // Torn out of a spiral notebook: a ragged strip, and every hole torn through to the edge. Most tears
      // gape open; on some the paper springs back, so the hole looks whole but a thin seam runs to the edge.
      ctx.save();
      ctx.globalCompositeOperation = 'destination-out';
      ctx.fillStyle = ctx.strokeStyle = '#000';
      ctx.beginPath();
      ctx.moveTo(0, 0);
      for (let y = 0; y <= s.H; y += 4) ctx.lineTo(1 + r() * 3.5, y);
      ctx.lineTo(0, s.H);
      ctx.fill();
      for (let y = 14; y < s.H - 6; y += 19) {
        const hx = 9 + r() * 1.5;
        const rx = 4.2;
        const ry = 5 + r();
        ctx.beginPath();
        ctx.ellipse(hx, y, rx, ry, 0, 0, Math.PI * 2);
        ctx.fill();
        if (r() < 0.65) {
          const top = y - ry * (0.5 + r() * 0.4);
          const bot = y + ry * (0.5 + r() * 0.4);
          ctx.beginPath();
          ctx.moveTo(0, top - r() * 2);
          ctx.lineTo(hx, top);
          ctx.lineTo(hx, bot);
          ctx.lineTo(0, bot + r() * 2);
          ctx.fill();
        } else {
          ctx.lineWidth = 0.7;
          ctx.beginPath();
          ctx.moveTo(hx - rx + 0.5, y + (r() - 0.5) * 2);
          ctx.lineTo(hx / 2, y + (r() - 0.5) * 3);
          ctx.lineTo(0, y + (r() - 0.5) * 4);
          ctx.stroke();
        }
      }
      ctx.restore();
    },
  },
  construction: {
    w: 480, h: 620, first: 64, line: 38, left: 40, right: 36, bottom: 40, back: '#d9b98a',
    draw: (ctx, r, s) => {
      // Light colors, so dark crayon stays readable.
      const colors = ['#d9b98a', '#9dbbe3', '#a9d39a', '#f2b0c3', '#f2d675', '#c9b3e6'];
      const back = colors[Math.floor(r() * colors.length)];
      ctx.fillStyle = back;
      ctx.fillRect(0, 0, s.W, s.H);
      // An even color with only fine grain, speckle and tiny fibers: one cached tile, repeated, at a random offset.
      ctx.save();
      const t = ctx.getTransform();
      ctx.setTransform(1, 0, 0, 1, 0, 0);
      ctx.globalCompositeOperation = 'source-atop';
      const pattern = ctx.createPattern(grainTile(s.px), 'repeat')!;
      pattern.setTransform(new DOMMatrix().translate(r() * TILE, r() * TILE));
      ctx.fillStyle = pattern;
      ctx.fillRect(t.e, t.f, s.W * s.px, s.H * s.px);
      ctx.restore();
      return { back };
    },
  },
  stationery: {
    w: 480, h: 620, first: 132, line: 34, left: 46, right: 40, bottom: 44, back: '#f6efe0',
    draw: (ctx, _r, s) => {
      const { W, H } = s;
      ctx.fillStyle = '#fffaf0';
      ctx.fillRect(0, 0, W, H);
      // Candy-cane frame: red and white diagonal stripes in a band just inside the edge.
      ctx.save();
      ctx.beginPath();
      ctx.rect(10, 10, W - 20, H - 20);
      ctx.rect(24, 24, W - 48, H - 48);
      ctx.clip('evenodd');
      ctx.fillStyle = '#fff';
      ctx.fillRect(10, 10, W - 20, H - 20);
      ctx.strokeStyle = '#d23a3a';
      ctx.lineWidth = 5;
      for (let k = -H; k < W + H; k += 14) { ctx.beginPath(); ctx.moveTo(k, 0); ctx.lineTo(k + H, H); ctx.stroke(); }
      ctx.restore();
      // Holly in the top corners: two leaves and three berries.
      for (const [hx, flip] of [[34, 1], [W - 34, -1]]) {
        ctx.fillStyle = '#2f8a3e';
        for (const a of [-0.5, 0.6]) {
          ctx.beginPath();
          ctx.ellipse(hx + flip * Math.cos(a) * 16, 34 + Math.sin(a) * 9, 15, 6, a * flip, 0, Math.PI * 2);
          ctx.fill();
        }
        ctx.fillStyle = '#c62828';
        for (const [bx, by] of [[0, 0], [6, 4], [-2, 7]]) { ctx.beginPath(); ctx.arc(hx + flip * bx, 32 + by, 4, 0, Math.PI * 2); ctx.fill(); }
      }
      ctx.fillStyle = '#b3262a';
      ctx.font = `bold ${Math.min(26, (W - 150) / 9)}px Georgia, 'Times New Roman', serif`;
      ctx.textAlign = 'center';
      ctx.fillText('My Letter to Santa', W / 2, 78);
      ctx.textAlign = 'left';
      ctx.strokeStyle = '#b8c9b0';
      ctx.lineWidth = 1;
      ctx.setLineDash([2, 4]);
      for (let y = 132; y < H - 40; y += 34) { ctx.beginPath(); ctx.moveTo(40, y + 0.5); ctx.lineTo(W - 40, y + 0.5); ctx.stroke(); }
      ctx.setLineDash([]);
    },
  },
  scrap: {
    w: 480, h: 380, first: 100, line: 30, left: 80, right: 80, bottom: 86, back: '#f3eee2',
    // Torn edges wander up to about 18 units in from the line between their corners.
    margins: (W) => { const i = scrapInset(W) + 18; return { first: 26 + i, left: 6 + i, right: 6 + i, bottom: 12 + i }; },
    draw: (ctx, r, s) => {
      const { W, H } = s;
      // A piece torn off a bigger sheet. Up to two edges (next to each other) are the sheet's own straight,
      // square edges; the rest are torn, wander, and meet at any angle.
      const straight = Math.floor(r() * 3);
      const first = Math.floor(r() * 4);
      const isStraight = (e: number) => (e - first + 4) % 4 < straight;
      const most = scrapInset(W);
      const inset = () => 6 + r() * most;
      const corners: Pt[] = [[inset(), inset()], [W - inset(), inset()], [W - inset(), H - inset()], [inset(), H - inset()]];
      const pin = [(p: Pt) => (p[1] = 0), (p: Pt) => (p[0] = W), (p: Pt) => (p[1] = H), (p: Pt) => (p[0] = 0)];
      for (let e = 0; e < 4; e++) if (isStraight(e)) { pin[e](corners[e]); pin[e](corners[(e + 1) % 4]); }

      const pts: [number, number, boolean][] = [];
      for (let e = 0; e < 4; e++) {
        const [x1, y1] = corners[e];
        const [x2, y2] = corners[(e + 1) % 4];
        const len = Math.hypot(x2 - x1, y2 - y1);
        const nx = (y1 - y2) / len;
        const ny = (x2 - x1) / len;
        const n = Math.ceil(len / 3);
        const wander = wiggle(r, n, 3);
        // Jags: random offsets at knots every 12–24 units, joined by straight runs, so the tear has facets, not fuzz.
        const knots = [{ d: 0, v: 0 }];
        while (knots[knots.length - 1].d < len) knots.push({ d: knots[knots.length - 1].d + 12 + r() * 12, v: (r() - 0.5) * 7 });
        let k = 0;
        for (let i = 0; i < n; i++) {
          const t = i / n;
          const d = t * len;
          let j = 0;
          if (!isStraight(e)) {
            while (knots[k + 1].d < d) k++;
            const a = knots[k];
            const b = knots[k + 1];
            const jag = a.v + ((b.v - a.v) * (d - a.d)) / (b.d - a.d);
            j = (wander(i) * 14 + jag) * Math.sin(Math.PI * t) + (r() - 0.5) * 1.2;
          }
          pts.push([x1 + (x2 - x1) * t + nx * j, y1 + (y2 - y1) * t + ny * j, !isStraight(e)]);
        }
      }
      ctx.beginPath();
      pts.forEach(([x, y]) => ctx.lineTo(x, y));
      ctx.closePath();
      ctx.fillStyle = '#fbf7ee';
      ctx.fill();
      // Torn fibers show as a thin bright rim, only along torn edges.
      ctx.strokeStyle = 'rgba(255,255,255,0.9)';
      ctx.lineWidth = 1.5;
      ctx.beginPath();
      pts.forEach(([x, y, torn], i) => {
        const [px, py, pTorn] = pts[(i + pts.length - 1) % pts.length];
        if (torn && pTorn) { ctx.moveTo(px, py); ctx.lineTo(x, y); }
      });
      ctx.stroke();
      return { corners };
    },
  },
};

// ---------- texture ----------

/** Repeating noise, TILE × TILE values in 0..1: a random grid of about `cell` px that wraps, blended smoothly. */
function tileNoise(cell: number, r: Rng) {
  const n = Math.max(1, Math.round(TILE / cell));
  const c = TILE / n;
  const g = new Float32Array(n * n).map(() => r());
  const out = new Float32Array(TILE * TILE);
  for (let y = 0; y < TILE; y++) {
    const gy = y / c, iy = Math.floor(gy), fy = gy - iy, sy = fy * fy * (3 - 2 * fy), y0 = iy % n, y1 = (iy + 1) % n;
    for (let x = 0; x < TILE; x++) {
      const gx = x / c, ix = Math.floor(gx), fx = gx - ix, sx = fx * fx * (3 - 2 * fx), x0 = ix % n, x1 = (ix + 1) % n;
      const a = g[y0 * n + x0], b = g[y0 * n + x1], cc = g[y1 * n + x0], d = g[y1 * n + x1];
      out[y * TILE + x] = a + (b - a) * sx + (cc - a) * sy + (a - b - cc + d) * sx * sy;
    }
  }
  return out;
}

/** Tiles depend on the pixel scale; scales are rounded so a few tiles serve every sheet. */
const tileScale = (px: number) => Math.max(0.5, Math.round(px * 4) / 4);

/** Construction paper grain as a repeating tile: light and dark speckle plus tiny fibers. */
const grainCache = new Map<number, HTMLCanvasElement>();
export function grainTile(px: number) {
  const s = tileScale(px);
  const hit = grainCache.get(s);
  if (hit) return hit;
  const r = rng(424242);
  const c = canvas(TILE, TILE);
  const g = ctx2d(c);
  const img = g.createImageData(TILE, TILE);
  const fine = tileNoise(s, r);
  for (let i = 0; i < TILE * TILE; i++) {
    const k = (fine[i] - 0.5) * 0.1 + (r() - 0.5) * 0.06;
    const v = k > 0 ? 255 : 40;
    img.data[i * 4] = img.data[i * 4 + 1] = img.data[i * 4 + 2] = v;
    img.data[i * 4 + 3] = Math.abs(k) * 255;
  }
  g.putImageData(img, 0, 0);
  // Fibers, drawn with wrap-around so the tile still repeats seamlessly.
  g.lineWidth = 0.5 * s;
  const count = Math.round((1500 * TILE * TILE) / (480 * 620 * s * s));
  for (let n = 0; n < count; n++) {
    const fx = r() * TILE, fy = r() * TILE, a = r() * Math.PI, l = (1.5 + r() * 3) * s;
    g.strokeStyle = r() < 0.5 ? 'rgba(255,255,255,0.12)' : 'rgba(60,40,20,0.08)';
    for (const ox of [-TILE, 0, TILE]) for (const oy of [-TILE, 0, TILE]) {
      g.beginPath(); g.moveTo(fx + ox, fy + oy); g.lineTo(fx + ox + Math.cos(a) * l, fy + oy + Math.sin(a) * l); g.stroke();
    }
  }
  grainCache.set(s, c);
  return c;
}

/** Paper-tooth and clump noise for dry media (pencil, crayon). */
const toothCache = new Map<number, { tooth: Float32Array; clump: Float32Array }>();
function toothTiles(px: number) {
  const s = tileScale(px);
  let hit = toothCache.get(s);
  if (!hit) {
    const r = rng(777);
    hit = { tooth: tileNoise(0.8 * s, r), clump: tileNoise(4 * s, r) };
    toothCache.set(s, hit);
  }
  return hit;
}

interface Medium { stroke: number; grow: number; gap: number; ink: string; tooth: number; streak: number; clump: number; lo: number; span: number; max: number }

/**
 * How each dry medium sits on paper. `stroke` widens the letters, `grow` and `gap` keep thick strokes legible.
 * The texture mixes fine tooth, slanted streaks and clumps into a value v; alpha keeps
 * clamp((v - lo) / span) × max of the ink.
 * Crayon is waxy and bold with small bare gaps. Pencil is thin graphite: never fully dark, grainy all over.
 */
const MEDIA: Partial<Record<InkKind, Medium>> = {
  crayon: { stroke: 2.8, grow: 1.12, gap: 1.6, ink: '#2a3a9e', tooth: 0.45, streak: 0.35, clump: 0.2, lo: 0.14, span: 0.34, max: 0.94 },
  pencil: { stroke: 0, grow: 1, gap: 0.4, ink: '#38383f', tooth: 0.7, streak: 0.2, clump: 0.1, lo: -0.3, span: 0.95, max: 0.9 },
};
const PEN_INK = '#2b3a8c';

/**
 * Breaks up a dry medium's ink layer the way it sits on paper's tooth: fine grain, faint diagonal streaks
 * along the stroke direction, and clumps. Only touches `box` (device pixels), the area the ink covers.
 */
function texturize(layer: HTMLCanvasElement, r: Rng, box: { x: number; y: number; w: number; h: number }, m: Medium, px: number) {
  const g = ctx2d(layer, { willReadFrequently: true });
  const bx = Math.max(0, Math.floor(box.x));
  const by = Math.max(0, Math.floor(box.y));
  const w = Math.min(layer.width - bx, Math.ceil(box.w));
  const h = Math.min(layer.height - by, Math.ceil(box.h));
  if (w <= 0 || h <= 0) return;
  const img = g.getImageData(bx, by, w, h);
  const { tooth, clump } = toothTiles(px);
  const ox = Math.floor(r() * TILE);
  const oy = Math.floor(r() * TILE);
  // Streaks: noise that only changes across a slanted direction, so it runs as fine lines along it.
  const lines = new Float32Array(Math.ceil((w + h) / px) + 4).map(() => r());
  for (let i = 0, y = 0; y < h; y++) {
    const ty = ((y + oy) % TILE) * TILE;
    for (let x = 0; x < w; x++, i++) {
      const a = img.data[i * 4 + 3];
      if (!a) continue;
      const u = (x + h - y * 0.6) / px / 1.4;
      const k = Math.floor(u);
      const f = u - k;
      const streak = lines[k] + (lines[k + 1] - lines[k]) * f;
      const t = ty + ((x + ox) % TILE);
      const v = tooth[t] * m.tooth + streak * m.streak + clump[t] * m.clump;
      img.data[i * 4 + 3] = a * Math.max(0, Math.min(1, (v - m.lo) / m.span)) * m.max;
    }
  }
  g.putImageData(img, bx, by);
}

// ---------- folds ----------

/**
 * One crease of an unfolded letter: a valley shadow on one side, a lit ridge on the other.
 * `horizontal` creases run left to right at `at`; vertical ones top to bottom.
 */
function crease(ctx: Ctx, s: Sheet, at: number, horizontal: boolean) {
  const len = horizontal ? s.W : s.H;
  const band = (from: number, to: number, stops: [number, string][]) => {
    const g = horizontal ? ctx.createLinearGradient(0, from, 0, to) : ctx.createLinearGradient(from, 0, to, 0);
    stops.forEach(([o, c]) => g.addColorStop(o, c));
    ctx.fillStyle = g;
    if (horizontal) ctx.fillRect(0, Math.min(from, to), len, Math.abs(to - from));
    else ctx.fillRect(Math.min(from, to), 0, Math.abs(to - from), len);
  };
  band(at - 46, at, [[0, 'rgba(70,50,30,0)'], [1, 'rgba(70,50,30,0.13)']]);
  band(at, at + 28, [[0, 'rgba(255,255,255,0.22)'], [1, 'rgba(255,255,255,0)']]);
  ctx.fillStyle = 'rgba(70,50,30,0.22)';
  if (horizontal) ctx.fillRect(0, at - 1, len, 1); else ctx.fillRect(at - 1, 0, 1, len);
  ctx.fillStyle = 'rgba(255,255,255,0.45)';
  if (horizontal) ctx.fillRect(0, at, len, 1); else ctx.fillRect(at, 0, 1, len);
}

/** Creases from the fold; each panel also tilts a little toward or away from the light. */
function drawFolds(ctx: Ctx, s: Sheet, fold: Fold) {
  const { W, H } = s;
  if (fold === 'trifold') {
    ctx.fillStyle = 'rgba(70,50,30,0.03)';
    ctx.fillRect(0, H / 3, W, H / 3);
    ctx.fillStyle = 'rgba(70,50,30,0.05)';
    ctx.fillRect(0, (2 * H) / 3, W, H / 3);
    crease(ctx, s, H / 3, true);
    crease(ctx, s, (2 * H) / 3, true);
    return;
  }
  if (fold !== 'hamburger' && fold !== 'both') return;
  ctx.fillStyle = 'rgba(70,50,30,0.04)';
  ctx.fillRect(0, H / 2, W, H / 2);
  if (fold === 'both') {
    ctx.fillStyle = 'rgba(70,50,30,0.03)';
    ctx.fillRect(W / 2, 0, W / 2, H);
    crease(ctx, s, W / 2, false);
  }
  crease(ctx, s, H / 2, true);
}

/**
 * Bends a sheet along one crease, one pixel row (or column) at a time. Each panel's edges bow out just past
 * the crease and ease back in by the end of the panel, and the panel gets a little shorter.
 * `bow` is [near side, far side] peak widening; `shift` slides each panel's far end sideways;
 * `reach` is how far each panel runs from the crease, in sheet units (default: to the sheet's edge).
 */
function bend(src: HTMLCanvasElement, s: Sheet, horizontal: boolean, at: number, bow: number[], shift: number[], reach?: number[]) {
  const out = canvas(src.width, src.height);
  const o = ctx2d(out);
  const n = horizontal ? src.height : src.width;
  const len = horizontal ? src.width : src.height;
  const half = (horizontal ? s.H : s.W) / 2;
  const span = (reach ?? [half, half]).map((v) => v * s.px);
  for (let i = 0; i < n; i++) {
    const side = i < at ? 0 : 1;
    const t = Math.min(1, Math.abs(i - at) / span[side]);
    // Rises fast from the crease, peaks about a third of the way out, and is back to zero at the panel's end.
    const u = Math.pow(t, 0.6);
    const sc = 1 + bow[side] * 4 * u * (1 - u);
    const d = Math.round(at + (i - at) * (1 - bow[side] * 0.3));
    const start = (len - len * sc) / 2 + shift[side] * t * s.px;
    if (horizontal) o.drawImage(src, 0, i, len, 1, start, d, len * sc, 1);
    else o.drawImage(src, i, 0, 1, len, d, start, 1, len * sc);
  }
  return out;
}

/** Smooth random wiggle over 0..n: a few sine waves with random frequencies and phases, in -1..1. */
function wiggle(r: Rng, n: number, waves = 4) {
  const w = Array.from({ length: waves }, (_, k) => ({ f: ((1 + k * 1.7 + r()) * Math.PI) / n, p: r() * 6.28, a: 1 / (k + 1) }));
  const total = w.reduce((s, x) => s + x.a, 0);
  return (i: number) => w.reduce((s, x) => s + Math.sin(i * x.f + x.p) * x.a, 0) / total;
}

/** Crumple look: facet count and tilt, crease line, light and shade strength, and the band beside each crease. */
const CRUMPLE = { facets: 60, slope: 0.012, line: 0.65, lineA: 36, lightA: 48, darkA: 26, creaseShade: 0.9, creaseWidth: 7 };

/**
 * Crumpled paper, per pixel on the flat sheet: random facets (Voronoi cells), each tilted toward or away from
 * the light, with a crease line where two facets meet. A crease is a valley (shadow on both sides) or a ridge
 * (light on one side, shadow on the other), picked per pair of facets.
 * Works at half the device resolution and scales up, and each pixel only checks facet centers near it.
 */
function crumple(cv: HTMLCanvasElement, s: Sheet, r: Rng) {
  const p = CRUMPLE;
  const S = s.px / 2;
  const w = Math.max(1, Math.round(s.W * S));
  const h = Math.max(1, Math.round(s.H * S));
  // Each facet is a tilted plane: brightness `b` at its seed, changing across it by (gx, gy) per pixel.
  const seeds = Array.from({ length: p.facets }, (_, i) => ({
    i, x: r() * w, y: r() * h, b: r() * 2 - 1,
    gx: ((r() - 0.5) * p.slope) / S, gy: ((r() - 0.5) * p.slope) / S,
  }));
  const kind = new Float32Array(p.facets * p.facets).map(() => r());

  // Each grid cell gets the list of seeds within 2 cells of it. Any seed outside that block is at least
  // 2 cells away from every pixel in the cell, so if the second-nearest found is closer than that, it is exact.
  const C = 50 * S;
  const gw = Math.ceil(w / C);
  const gh = Math.ceil(h / C);
  const reach = (2 * C) ** 2;
  const all = seeds.map((sd) => sd.i);
  const cand: number[][] = [];
  for (let cy = 0; cy < gh; cy++) for (let cx = 0; cx < gw; cx++) {
    cand.push(all.filter((i) => Math.abs(Math.floor(seeds[i].x / C) - cx) <= 2 && Math.abs(Math.floor(seeds[i].y / C) - cy) <= 2));
  }
  const sx = Float64Array.from(seeds, (sd) => sd.x);
  const sy = Float64Array.from(seeds, (sd) => sd.y);
  const near = [0, 0, 0, 0];
  const nearest = (list: number[], x: number, y: number) => {
    let d1 = Infinity, d2 = Infinity, i1 = 0, i2 = 1;
    for (let n = 0; n < list.length; n++) {
      const i = list[n], dx = sx[i] - x, dy = sy[i] - y, dd = dx * dx + dy * dy;
      if (dd < d1) { d2 = d1; i2 = i1; d1 = dd; i1 = i; } else if (dd < d2) { d2 = dd; i2 = i; }
    }
    near[0] = d1; near[1] = d2; near[2] = i1; near[3] = i2;
  };

  const img = new ImageData(w, h);
  const d = img.data;
  for (let y = 0; y < h; y++) for (let x = 0; x < w; x++) {
    nearest(cand[Math.floor(y / C) * gw + Math.floor(x / C)], x, y);
    if (near[1] > reach) nearest(all, x, y);
    const s1 = seeds[near[2]];
    const s2 = seeds[near[3]];
    // Distance to the border between the two nearest facets, in pixels.
    const edge = (near[1] - near[0]) / (2 * Math.hypot(s2.x - s1.x, s2.y - s1.y));
    const k = (y * w + x) * 4;
    if (edge < p.line * S) { d[k] = 70; d[k + 1] = 50; d[k + 2] = 30; d[k + 3] = p.lineA; continue; }
    let b = s1.b + s1.gx * (x - s1.x) + s1.gy * (y - s1.y);
    const kd = kind[Math.min(s1.i, s2.i) * p.facets + Math.max(s1.i, s2.i)];
    // Valley: dark both sides. Ridge: the lower-numbered facet catches the light, the other is shaded.
    const side = kd < 0.5 ? -1 : (s1.i < s2.i) === kd < 0.75 ? 1 : -1;
    b += side * p.creaseShade * Math.exp(-edge / (p.creaseWidth * S));
    b = Math.max(-1, Math.min(1, b));
    if (b > 0) { d[k] = d[k + 1] = d[k + 2] = 255; d[k + 3] = b * p.lightA; }
    else { d[k] = 70; d[k + 1] = 50; d[k + 2] = 30; d[k + 3] = -b * p.darkA; }
  }
  const overlay = canvas(w, h);
  ctx2d(overlay).putImageData(img, 0, 0);
  const g = ctx2d(cv);
  g.save();
  g.setTransform(1, 0, 0, 1, 0, 0);
  g.globalCompositeOperation = 'source-atop';
  g.imageSmoothingQuality = 'high';
  g.drawImage(overlay, PAD * s.px, PAD * s.px, s.W * s.px, s.H * s.px);
  g.restore();
}

/** Squeezes rows (or columns) by random smooth amounts, so the crumpled sheet's edges go wavy and uneven. */
function rumple(src: HTMLCanvasElement, horizontal: boolean, r: Rng, px: number) {
  const out = canvas(src.width, src.height);
  const o = ctx2d(out);
  const n = horizontal ? src.height : src.width;
  const len = horizontal ? src.width : src.height;
  const squeeze = wiggle(r, n, 5);
  const slide = wiggle(r, n, 3);
  for (let i = 0; i < n; i += STRIP) {
    const k = Math.min(STRIP, n - i);
    const mid = i + k / 2;
    const sc = 0.975 + squeeze(mid) * 0.018;
    const start = (len - len * sc) / 2 + slide(mid) * 4 * px;
    if (horizontal) o.drawImage(src, 0, i, len, k, start, i, len * sc, k);
    else o.drawImage(src, i, 0, k, len, i, start, k, len * sc);
  }
  return out;
}

export interface Box { x0: number; y0: number; x1: number; y1: number }

/** Whether a convex polygon and a box overlap: no separating axis among the box's and the polygon's edges. */
function overlaps(poly: { x: number; y: number }[], b: Box) {
  const corners = [{ x: b.x0, y: b.y0 }, { x: b.x1, y: b.y0 }, { x: b.x1, y: b.y1 }, { x: b.x0, y: b.y1 }];
  const axes = [{ x: 1, y: 0 }, { x: 0, y: 1 }, ...poly.map((p, i) => {
    const q = poly[(i + 1) % poly.length];
    return { x: q.y - p.y, y: p.x - q.x };
  })];
  return axes.every((a) => {
    const pr = poly.map((p) => p.x * a.x + p.y * a.y);
    const br = corners.map((p) => p.x * a.x + p.y * a.y);
    return Math.max(...pr) > Math.min(...br) && Math.max(...br) > Math.min(...pr);
  });
}

/**
 * Dog-ears corner `ci` of the flat sheet. The corner piece is cut away and drawn back over the sheet, turned over:
 * `full` lays it flat, mirrored across the crease; otherwise it is lifted, so its tip only gets part of the way.
 * The flap is the real cut-out piece, so torn edges and holes in it come along.
 * The fold gets smaller until neither the corner nor the flap touches the `writing`; if it cannot, the corner stays flat.
 */
function dogEar(ctx: Ctx, flat: HTMLCanvasElement, s: Sheet, cs: Pt[], ci: number, full: boolean, back: string, writing: Box[], r: Rng) {
  const { W, H, px } = s;
  const C = { x: cs[ci][0], y: cs[ci][1] };
  const along = (p: Pt, len: number) => {
    const dx = p[0] - C.x, dy = p[1] - C.y, l = Math.hypot(dx, dy);
    const k = Math.min(len, l * 0.45) / l;
    return { x: C.x + dx * k, y: C.y + dy * k };
  };
  // One short leg and one long one, on a random side, so the crease runs at a slant.
  const short = 35 + r() * 35;
  const ratio = 1.6 + r() * 1.4;
  const shortFirst = r() < 0.5;
  const lift = full ? 1 : 0.45;
  const fold = (scale: number) => {
    const legA = short * scale * (shortFirst ? 1 : ratio);
    const legB = short * scale * (shortFirst ? ratio : 1);
    const A = along(cs[(ci + 1) % 4], legA);
    const B = along(cs[(ci + 3) % 4], legB);
    // Mirror of the corner across the crease AB.
    const ul = Math.hypot(B.x - A.x, B.y - A.y), ux = (B.x - A.x) / ul, uy = (B.y - A.y) / ul;
    const R = [ux * ux - uy * uy, 2 * ux * uy, 2 * ux * uy, uy * uy - ux * ux];
    const mirror = { x: A.x + R[0] * (C.x - A.x) + R[1] * (C.y - A.y), y: A.y + R[2] * (C.x - A.x) + R[3] * (C.y - A.y) };
    // The tip swings from the corner over the crease; a lifted one stops about halfway between crease and flat.
    const M = { x: (A.x + B.x) / 2, y: (A.y + B.y) / 2 };
    const T = { x: M.x + (mirror.x - M.x) * lift, y: M.y + (mirror.y - M.y) * lift };
    return { A, B, ux, uy, mirror, M, T };
  };
  let scale = 1;
  let f0 = fold(scale);
  while (writing.some((b) => overlaps([C, f0.A, f0.B], b) || overlaps([f0.A, f0.B, f0.T], b))) {
    scale *= 0.85;
    if (short * scale < 12) return;
    f0 = fold(scale);
  }
  const { A, B, ux, uy, mirror, M, T } = f0;

  // Affine map that keeps A and B and sends the corner C to the tip T.
  const u1 = { x: B.x - A.x, y: B.y - A.y }, u2 = { x: C.x - A.x, y: C.y - A.y }, v2 = { x: T.x - A.x, y: T.y - A.y };
  const det = u1.x * u2.y - u2.x * u1.y;
  const inv = [u2.y / det, -u2.x / det, -u1.y / det, u1.x / det];
  const m = [u1.x * inv[0] + v2.x * inv[2], u1.x * inv[1] + v2.x * inv[3], u1.y * inv[0] + v2.y * inv[2], u1.y * inv[1] + v2.y * inv[3]];
  const affine: [number, number, number, number, number, number] = [m[0], m[2], m[1], m[3], A.x - (m[0] * A.x + m[1] * A.y), A.y - (m[2] * A.x + m[3] * A.y)];

  // Everything past the crease on the corner's side folds, so ragged or torn edges come along whole.
  const side = Math.sign((B.x - A.x) * (C.y - A.y) - (B.y - A.y) * (C.x - A.x));
  const nx = -uy * side, ny = ux * side, far = 2000;
  const beyond = (g: Ctx) => {
    g.beginPath();
    g.moveTo(A.x - ux * far, A.y - uy * far);
    g.lineTo(B.x + ux * far, B.y + uy * far);
    g.lineTo(B.x + ux * far + nx * far, B.y + uy * far + ny * far);
    g.lineTo(A.x - ux * far + nx * far, A.y - uy * far + ny * far);
    g.closePath();
  };

  // Where the flap lands: the part of the sheet past the crease, moved by the fold. Only that box gets a canvas.
  let piece = [[-PAD, -PAD], [W + PAD, -PAD], [W + PAD, H + PAD], [-PAD, H + PAD]].map(([x, y]) => ({ x, y }));
  const past = (q: { x: number; y: number }) => (q.x - A.x) * nx + (q.y - A.y) * ny;
  piece = piece.flatMap((q, k) => {
    const n = piece[(k + 1) % piece.length], a = past(q), b = past(n), out = a >= 0 ? [q] : [];
    if ((a >= 0) !== (b >= 0)) { const t = a / (a - b); out.push({ x: q.x + (n.x - q.x) * t, y: q.y + (n.y - q.y) * t }); }
    return out;
  });
  const moved = piece.map((q) => ({ x: affine[0] * q.x + affine[2] * q.y + affine[4], y: affine[1] * q.x + affine[3] * q.y + affine[5] }));
  const ox = Math.floor((Math.min(...moved.map((q) => q.x)) + PAD) * px) - 2;
  const oy = Math.floor((Math.min(...moved.map((q) => q.y)) + PAD) * px) - 2;
  const fw = Math.ceil((Math.max(...moved.map((q) => q.x)) + PAD) * px) + 2 - ox;
  const fh = Math.ceil((Math.max(...moved.map((q) => q.y)) + PAD) * px) + 2 - oy;

  // The flap: the corner piece moved into place. Its back is paper colored, with the front's lines and ink
  // showing through faintly, mirrored; darker at the crease and lit toward the tip.
  const flap = canvas(fw, fh);
  const f = ctx2d(flap);
  f.setTransform(px, 0, 0, px, PAD * px - ox, PAD * px - oy);
  f.save();
  f.transform(...affine);
  beyond(f);
  f.clip();
  f.drawImage(flat, -PAD, -PAD, W + PAD * 2, H + PAD * 2);
  f.restore();
  f.globalCompositeOperation = 'source-atop';
  f.globalAlpha = full ? 0.88 : 0.94;
  f.fillStyle = back;
  f.fillRect(-PAD, -PAD, W + PAD * 2, H + PAD * 2);
  f.globalAlpha = 1;
  const g = f.createLinearGradient(M.x, M.y, T.x, T.y);
  g.addColorStop(0, full ? 'rgba(70,50,30,0.10)' : 'rgba(70,50,30,0.22)');
  g.addColorStop(1, 'rgba(255,255,255,0.35)');
  f.fillStyle = g;
  f.fillRect(-PAD, -PAD, W + PAD * 2, H + PAD * 2);

  ctx.save();
  ctx.globalCompositeOperation = 'destination-out';
  ctx.fillStyle = '#000';
  beyond(ctx);
  ctx.fill();
  ctx.restore();

  // Lay the flap on, with the shadow it casts: tight when it lies flat, wider and softer when it is lifted.
  ctx.save();
  ctx.setTransform(1, 0, 0, 1, 0, 0);
  ctx.shadowColor = 'rgba(40,25,10,0.35)';
  ctx.shadowBlur = (full ? 4 : 12) * px;
  const off = full ? 1.5 : 6;
  ctx.shadowOffsetX = (mirror.x - C.x > 0 ? off : -off) * px;
  ctx.shadowOffsetY = (mirror.y - C.y > 0 ? off : -off) * px;
  ctx.drawImage(flap, ox, oy);
  ctx.restore();
  ctx.save();
  ctx.globalCompositeOperation = 'source-atop';
  ctx.strokeStyle = 'rgba(70,50,30,0.25)';
  ctx.lineWidth = 0.75;
  ctx.beginPath(); ctx.moveTo(A.x, A.y); ctx.lineTo(B.x, B.y); ctx.stroke();
  ctx.restore();
}

// ---------- writing ----------

/** `exact`: a toy, color or add-on word or the signature, which kids never misspell. */
interface Glyph { ch: string; font: FontKey; color: string | null; sig: boolean; exact: boolean }
type Token =
  | { kind: 'nl' }
  | { kind: 'space'; w: number }
  | { kind: 'word'; gs: Glyph[]; bad: Glyph[] | null; after: number; parts: Part[] };
/** Where a word lands. A scratched-out word has two parts: the wrong word, then the right one. */
interface Part { x: number; w: number; line: number }

/** Colored words: a color in its own paint; toys and add-ons in their own ink. */
function markColor(mark: Highlight | undefined, text: string) {
  if (!mark) return null;
  return mark === 'color' ? PAINT[text.toLowerCase() as ColorName] : MARK_INK[mark];
}

const measurer = ctx2d(canvas(1, 1));

/**
 * The letter as words of glyphs, each glyph in a font from the kid's age mix. Younger kids misspell more words;
 * toy, color and add-on words and the signature are always right.
 */
function planText(w: Wish, seed: number, grow: number, gap: number) {
  const age = w.report.age;
  const r = rng(seed * 7919 + age * 101);
  const mr = rng(seed * 53 + age * 7);
  const mix = mixFor(age);
  const glyphs: Glyph[] = [];
  for (const s of w.letter) {
    const color = w.plain ? null : markColor(s.mark, s.text);
    for (const ch of ascii(s.text)) glyphs.push({ ch, font: pickFont(mix, r), color, sig: false, exact: !!s.mark });
  }
  for (const ch of `\n- ${w.report.name}, age ${w.signedAge}`) glyphs.push({ ch, font: pickFont(mix, r), color: null, sig: true, exact: true });

  const width = (g: Glyph) => {
    measurer.font = `${sizeFor(g.font) * grow}px '${FONTS[g.font].family}'`;
    return measurer.measureText(g.ch).width + gap;
  };
  const odds = 0.02 + (12 - age) * 0.022;
  const tokens: Token[] = [];
  let cur: Glyph[] = [];
  const flush = () => {
    if (!cur.length) return;
    const letters = cur.filter((g) => /[a-z]/i.test(g.ch));
    const wrong = !cur[0].exact && letters.length >= 3 && mr() < odds ? misspell(letters.map((g) => g.ch).join(''), mr) : null;
    const bad = wrong ? [...wrong].map((ch): Glyph => ({ ch, font: pickFont(mix, r), color: null, sig: false, exact: false })) : null;
    tokens.push({ kind: 'word', gs: cur, bad, after: 7 + mr() * 4, parts: [] });
    cur = [];
  };
  for (const g of glyphs) {
    if (g.ch === '\n') { flush(); tokens.push({ kind: 'nl' }); }
    else if (g.ch === ' ') { flush(); tokens.push({ kind: 'space', w: 7 + (13 - age) * 0.4 * r() }); }
    else cur.push(g);
  }
  flush();
  return { tokens, width };
}

/** Places words on lines from `left` to `right`; returns the number of lines. */
function layout(tokens: Token[], width: (g: Glyph) => number, left: number, right: number, erases: boolean) {
  let x = left;
  let line = 0;
  const sum = (gs: Glyph[]) => gs.reduce((s, g) => s + width(g), 0);
  for (const t of tokens) {
    if (t.kind === 'nl') { line++; x = left; continue; }
    if (t.kind === 'space') { x += t.w; continue; }
    const ww = sum(t.gs);
    // Pencil: the wrong word is erased and the right one written over it.
    if (!t.bad || erases) {
      const w = t.bad ? Math.max(ww, sum(t.bad)) : ww;
      if (x + w > right && x > left) { line++; x = left; }
      t.parts = [{ x, w, line }];
      x += w;
      continue;
    }
    // Pen and crayon: the wrong word, scratched out, then the right word after it, or on the next line if
    // both do not fit.
    const badW = sum(t.bad);
    if (x + badW + t.after + ww > right && x > left) { line++; x = left; }
    const wrong = { x, w: badW, line };
    x += badW;
    if (x + t.after + ww > right) { line++; x = left; } else x += t.after;
    t.parts = [wrong, { x, w: ww, line }];
    x += ww;
  }
  return line + 1;
}

// ---------- rendering ----------

/** Where a letter goes: `w` × `h` design units, `k` design units per sheet unit, `px` device pixels per design unit. */
export interface Fit { w: number; h: number; k: number; px: number }

/**
 * A rendered letter: the paper with room around it, `w` × `h` design units in all. `paper` is where the sheet
 * lies and `inkBottom` is the lowest point of the writing, both from the image's top-left corner.
 */
export interface LetterImage { canvas: HTMLCanvasElement; w: number; h: number; paper: Box; inkBottom: number }

/**
 * Draws a letter as wide as its paper (up to the fit) and as tall as its paper or its text needs. A letter
 * too long for the fit at its text size is drawn smaller.
 */
function renderLetter(w: Wish, fit: Fit): LetterImage {
  const look = lookFor(w);
  const P = PAPERS[look.paper];
  const medium = MEDIA[look.ink];
  const age = w.report.age;
  const seed = look.seed;
  const room = { w: fit.w / fit.k, h: fit.h / fit.k };
  const W = Math.min(P.w, room.w - 2 * PAD);
  const m = P.margins?.(W) ?? P;
  const grow = medium?.grow ?? 1;
  const gap = medium?.gap ?? 0;
  const { tokens, width } = planText(w, seed, grow, gap);
  const lines = layout(tokens, width, m.left, W - m.right, look.ink === 'pencil');
  const H = Math.max(m.first + (lines - 1) * P.line + m.bottom, Math.min(P.h, room.h - 2 * PAD));
  const k = fit.k * Math.min(1, room.h / (H + 2 * PAD));
  const px = k * fit.px;
  const s: Sheet = { W, H, px };

  const flat = canvas((W + PAD * 2) * px, (H + PAD * 2) * px);
  const ctx = ctx2d(flat);
  ctx.setTransform(px, 0, 0, px, PAD * px, PAD * px);
  const drawn = P.draw(ctx, rng(seed * 17 + 5), s) || {};
  const back = drawn.back ?? P.back;

  // Pencil and crayon go on their own layer first, so the ink can break up on the paper's tooth before it
  // lands. That layer is read back pixel by pixel, so it is kept on the CPU.
  let layer: HTMLCanvasElement | null = null;
  let tc = ctx;
  if (medium) {
    layer = canvas(flat.width, flat.height);
    tc = ctx2d(layer, { willReadFrequently: true });
    tc.setTransform(px, 0, 0, px, PAD * px, PAD * px);
  }
  ctx.textBaseline = tc.textBaseline = 'alphabetic';
  const extra = medium?.stroke ?? 0;
  const ink = medium?.ink ?? PEN_INK;
  const colorOf = (g: Glyph) => g.color ?? ink;
  const jr = rng(seed * 7919 + age * 101 + 1);
  const sr = rng(seed * 59 + age);
  const box = { x0: Infinity, y0: Infinity, x1: -Infinity, y1: -Infinity };
  const baseOf = (line: number) => m.first + line * P.line - 4;

  /** Writes glyphs from `x0` on `line`; returns where the next one starts. */
  const write = (gs: Glyph[], x0: number, line: number) => {
    let gx = x0;
    for (const g of gs) {
      const size = sizeFor(g.font) * grow;
      tc.font = `${size}px '${FONTS[g.font].family}'`;
      const y = baseOf(line) + metricsFor(g.font).drop * grow + jitter(jr, age);
      tc.fillStyle = tc.strokeStyle = colorOf(g);
      inkText(tc, g.ch, gx, y, FONTS[g.font].outline + extra);
      const cw = width(g) - gap;
      box.x0 = Math.min(box.x0, gx - size * 0.3); box.x1 = Math.max(box.x1, gx + cw + size * 0.3);
      box.y0 = Math.min(box.y0, y - size * 1.2); box.y1 = Math.max(box.y1, y + size * 0.6);
      gx += cw + gap;
    }
    return gx;
  };

  for (const t of tokens) {
    if (t.kind !== 'word') continue;
    const [p, q = p] = t.parts;
    if (!t.bad) { write(t.gs, p.x, p.line); continue; }
    if (look.ink === 'pencil') {
      erase(ctx, p.x, p.x + t.bad.reduce((sum, g) => sum + width(g), 0), baseOf(p.line), sr);
      tc.globalAlpha = 0.22;
      write(t.bad, p.x, p.line);
      tc.globalAlpha = 1;
      write(t.gs, p.x, p.line);
    } else {
      const end = write(t.bad, p.x, p.line);
      tc.strokeStyle = colorOf(t.gs[0]);
      scratch(tc, p.x, end, baseOf(p.line), medium ? 3 : 1.4, age, sr);
      write(t.gs, q.x, q.line);
    }
  }
  if (layer && medium) {
    texturize(layer, rng(seed * 101 + 9), {
      x: (box.x0 + PAD) * px, y: (box.y0 + PAD) * px, w: (box.x1 - box.x0) * px, h: (box.y1 - box.y0) * px,
    }, medium, px);
    ctx.save();
    ctx.setTransform(1, 0, 0, 1, 0, 0);
    ctx.globalCompositeOperation = 'source-atop';
    ctx.drawImage(layer, 0, 0);
    ctx.restore();
  }

  // Fold shading only lands on paper, not in torn-out holes.
  ctx.save();
  ctx.globalCompositeOperation = 'source-atop';
  drawFolds(ctx, s, look.fold);
  ctx.restore();

  const fr = rng(seed * 31 + 7);
  const bow = () => [0.012 + fr() * 0.015, 0.012 + fr() * 0.015];
  const shift = () => [(fr() - 0.5) * 6, (fr() - 0.5) * 6];
  if (look.fold === 'crumpled') crumple(flat, s, fr);
  const cr = rng(seed * 13 + 3);
  const cs = drawn.corners ?? [[0, 0], [W, 0], [W, H], [0, H]];
  const writing = tokens.flatMap((t): Box[] => t.kind !== 'word' ? [] : t.parts.map((p) => ({
    x0: p.x - 4, x1: p.x + p.w + 4, y0: baseOf(p.line) - LETTER_H * 1.6, y1: baseOf(p.line) + LETTER_H * 0.8,
  })));
  for (const c of look.corners) dogEar(ctx, flat, s, cs, c.at, c.full, back, writing, cr);
  let sheet = flat;
  if (look.fold === 'hamburger' || look.fold === 'both') sheet = bend(sheet, s, true, (PAD + H / 2) * px, bow(), shift());
  if (look.fold === 'both') sheet = bend(sheet, s, false, (PAD + W / 2) * px, bow(), shift());
  if (look.fold === 'trifold') {
    // Each crease only bends the two thirds next to it.
    sheet = bend(sheet, s, true, (PAD + H / 3) * px, bow(), shift(), [H / 3, H / 3]);
    sheet = bend(sheet, s, true, (PAD + (2 * H) / 3) * px, bow(), shift(), [H / 3, H / 3]);
  }
  if (look.fold === 'crumpled') sheet = rumple(rumple(flat, true, fr, px), false, fr, px);

  // The sheet's own drop shadow, baked in.
  const out = canvas(flat.width, flat.height);
  const o = ctx2d(out);
  o.shadowColor = 'rgba(0,0,0,0.35)';
  o.shadowBlur = 3 * fit.px;
  o.shadowOffsetY = 2 * fit.px;
  o.drawImage(sheet, 0, 0);
  return {
    canvas: out, w: out.width / fit.px, h: out.height / fit.px,
    paper: { x0: PAD * k, y0: PAD * k, x1: (PAD + W) * k, y1: (PAD + H) * k },
    inkBottom: (PAD + box.y1) * k,
  };
}

// ---------- cache ----------

/** Rendered letters, most recently used last. A pile, a sheet on its way out and a review letter fit. */
const cache = new Map<Wish, { key: string; image: LetterImage }>();
const CACHE_SIZE = 8;
let budget = 0;

/** Allows `n` new letter renders this frame, so a pile fills in without a long stall. */
export function newFrame(n: number) {
  budget = n;
}

/**
 * The letter drawn for `fit`. A `now` letter renders at once; others wait for this frame's budget and
 * meanwhile give their last image, if any. Null until the fonts are ready.
 */
export function letterImage(w: Wish, fit: Fit, now: boolean): LetterImage | null {
  if (!ready) return null;
  const key = `${fit.w.toFixed(1)}|${fit.h.toFixed(1)}|${fit.k}|${fit.px.toFixed(3)}`;
  const hit = cache.get(w);
  if (hit && (hit.key === key || (!now && budget <= 0))) {
    cache.delete(w);
    cache.set(w, hit);
    return hit.image;
  }
  if (!now && budget <= 0) return null;
  budget--;
  const image = renderLetter(w, fit);
  cache.delete(w);
  cache.set(w, { key, image });
  while (cache.size > CACHE_SIZE) cache.delete(cache.keys().next().value!);
  return image;
}

/** A steady pose for a letter lower in the pile: a small turn and offset. */
export function pileTurn(w: Wish) {
  const r = rng(lookFor(w).seed * 97 + 5);
  return { a: (r() - 0.5) * 0.07, x: (r() - 0.5) * 10, y: (r() - 0.5) * 6 };
}

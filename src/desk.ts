/** Santa's Porta-Desk and the things on it, drawn as real things: varnished wood, brass, paper, glass and steel. */
import { rr, type Rect } from './beach';
import { grainTile } from './letter';

type Ctx = CanvasRenderingContext2D;

const cache = new Map<string, HTMLCanvasElement>();

/** Draws once into an offscreen canvas at device scale `px`, then reuses it until the size changes. */
function cached(key: string, w: number, h: number, px: number, draw: (g: Ctx) => void): HTMLCanvasElement {
  const k = `${key}|${w.toFixed(1)}|${h.toFixed(1)}|${px.toFixed(3)}`;
  let c = cache.get(k);
  if (!c) {
    if (cache.size > 60) cache.clear();
    c = document.createElement('canvas');
    c.width = Math.max(1, Math.ceil(w * px));
    c.height = Math.max(1, Math.ceil(h * px));
    const g = c.getContext('2d')!;
    g.scale(px, px);
    draw(g);
    cache.set(k, c);
  }
  return c;
}

function hash(x: number, y: number, seed: number) {
  let h = Math.imul(x, 374761393) + Math.imul(y, 668265263) + Math.imul(seed, 1442695041);
  h = Math.imul(h ^ (h >>> 13), 1274126177);
  return ((h ^ (h >>> 16)) >>> 0) / 4294967296;
}

function noise(x: number, y: number, seed: number) {
  const ix = Math.floor(x), iy = Math.floor(y), fx = x - ix, fy = y - iy;
  const sx = fx * fx * (3 - 2 * fx), sy = fy * fy * (3 - 2 * fy);
  const a = hash(ix, iy, seed), b = hash(ix + 1, iy, seed), c = hash(ix, iy + 1, seed), d = hash(ix + 1, iy + 1, seed);
  return a + (b - a) * sx + (c - a) * sy + (a - b - c + d) * sx * sy;
}

function fbm(x: number, y: number, seed: number, octaves = 4) {
  let v = 0, amp = 0.5, f = 1;
  for (let i = 0; i < octaves; i++, amp /= 2, f *= 2) v += amp * noise(x * f, y * f, seed + i);
  return v;
}

const mix = (a: number[], b: number[], t: number) => a.map((v, i) => v + (b[i] - v) * t);

/** Fills `r` with per-pixel color from `at(u, v)` (design units), at `px` pixels per unit. */
function paint(g: Ctx, r: Rect, px: number, at: (u: number, v: number) => number[]) {
  const w = Math.ceil(r.w * px), h = Math.ceil(r.h * px);
  const img = g.createImageData(w, h);
  for (let y = 0; y < h; y++) {
    for (let x = 0; x < w; x++) {
      const [cr, cg, cb, ca = 255] = at(x / px, y / px);
      const i = (y * w + x) * 4;
      img.data[i] = cr;
      img.data[i + 1] = cg;
      img.data[i + 2] = cb;
      img.data[i + 3] = ca;
    }
  }
  const c = document.createElement('canvas');
  c.width = w;
  c.height = h;
  c.getContext('2d')!.putImageData(img, 0, 0);
  g.drawImage(c, r.x, r.y, r.w, r.h);
}

const PLANK = 88;
const BOARD = 640;
const smooth = (a: number, b: number, x: number) => {
  const t = Math.max(0, Math.min(1, (x - a) / (b - a)));
  return t * t * (3 - 2 * t);
};

/**
 * Varnished planks, laid in staggered boards. Each board has its own tone, a heart line that wanders along it,
 * growth rings that open into cathedral arches, thin dark latewood lines, open pores along the grain, and now
 * and then a knot that the rings flow around. Seams and butt joints are dark, with a lit bevel.
 */
export function drawDeskTop(ctx: Ctx, w: number, h: number, px: number) {
  const img = cached('desk', w, h, px, (g) => {
    const light = [190, 130, 78], dark = [86, 48, 22];
    paint(g, { x: 0, y: 0, w, h }, px, (u, v) => {
      const row = Math.floor(v / PLANK);
      const pv = v - row * PLANK;
      const off = hash(row, 0, 9) * BOARD;
      const seg = Math.floor((u + off) / BOARD);
      const board = row * 97 + seg;
      const ul = u + off - seg * BOARD;
      const warp = (fbm(u * 0.004, pv * 0.04, board, 3) - 0.5) * 30;
      const heart = PLANK * (0.25 + 0.5 * hash(board, 2, 5)) + Math.sin(u * 0.005 + board) * 12;
      let d = Math.abs(pv - heart + warp * 0.5);
      let knot = 0;
      if (hash(board, 4, 4) < 0.4) {
        const kx = BOARD * (0.2 + 0.6 * hash(board, 5, 6)), kr = 4 + 5 * hash(board, 6, 7);
        const dk = Math.hypot((ul - kx) * 0.55, pv - heart);
        knot = 1 - smooth(kr * 0.6, kr, dk);
        d += 14 * Math.exp(-dk / (kr * 2.5)) * Math.cos(Math.atan2(pv - heart, ul - kx));
      }
      const arch = 1 + 0.7 * Math.sin(u * 0.007 + hash(board, 3, 1) * 6);
      const phase = (d * 0.75) / arch + fbm(u * 0.02, pv * 0.15, board + 7, 2) * 2.6;
      const late = Math.pow(0.5 + 0.5 * Math.sin(phase), 8);
      const pores = fbm(u * 0.04, pv * 2.5, board + 11, 2) - 0.5;
      let t = 0.62 + 0.25 * (fbm(u * 0.01, pv * 0.08, board + 3, 2) - 0.5) - 0.38 * late - 0.3 * pores;
      t = t * (0.8 + 0.35 * hash(board, 1, 3)) - 0.6 * knot;
      const c = mix(dark, light, Math.min(1, Math.max(0, t)));
      const edge = Math.min(pv, PLANK - pv, ul, BOARD - ul);
      const seam = edge < 1 ? 0.4 : edge < 2.2 ? 1.12 : 1;
      return c.map((x) => Math.min(255, x * seam));
    });
    const sheen = g.createLinearGradient(0, 0, w, h);
    sheen.addColorStop(0, 'rgba(255,240,220,0.16)');
    sheen.addColorStop(0.45, 'rgba(255,240,220,0)');
    sheen.addColorStop(1, 'rgba(0,0,0,0.1)');
    g.fillStyle = sheen;
    g.fillRect(0, 0, w, h);
    const vignette = g.createRadialGradient(w / 2, h / 2, Math.min(w, h) * 0.35, w / 2, h / 2, Math.max(w, h) * 0.75);
    vignette.addColorStop(0, 'rgba(0,0,0,0)');
    vignette.addColorStop(1, 'rgba(20,8,0,0.4)');
    g.fillStyle = vignette;
    g.fillRect(0, 0, w, h);
  });
  ctx.drawImage(img, 0, 0, w, h);
}

function shadowed(ctx: Ctx, blur: number, dy: number, draw: () => void) {
  ctx.save();
  ctx.shadowColor = 'rgba(25,10,0,0.45)';
  ctx.shadowBlur = blur;
  ctx.shadowOffsetY = dy;
  ctx.shadowOffsetX = dy * 0.3;
  draw();
  ctx.restore();
}

/** Off-white paper with fibers and a faint fall-off toward one corner. */
function paper(g: Ctx, r: Rect, px: number, tint = '#fcfaf2') {
  g.fillStyle = tint;
  g.fillRect(r.x, r.y, r.w, r.h);
  g.save();
  g.beginPath();
  g.rect(r.x, r.y, r.w, r.h);
  g.clip();
  g.scale(1 / px, 1 / px);
  g.fillStyle = g.createPattern(grainTile(px), 'repeat')!;
  g.fillRect(r.x * px, r.y * px, r.w * px, r.h * px);
  g.restore();
  const fall = g.createLinearGradient(r.x, r.y, r.x + r.w, r.y + r.h);
  fall.addColorStop(0, 'rgba(255,255,255,0.25)');
  fall.addColorStop(1, 'rgba(120,100,70,0.1)');
  g.fillStyle = fall;
  g.fillRect(r.x, r.y, r.w, r.h);
}

/** Where the clipboard's paper is, relative to the board's top-left corner. */
export function clipboardPaper(w: number, h: number): Rect {
  return { x: 10, y: 22, w: w - 20, h: h - 32 };
}

/**
 * A hardboard clipboard: fibrous brown board with beveled, rounded edges, a sheet of paper, and a steel clip with
 * a wire lever and rivets that casts a shadow on the paper. Text goes on top, inside `clipboardPaper`.
 */
export function drawClipboard(ctx: Ctx, r: Rect, px: number) {
  const img = cached('clipboard', r.w, r.h, px, (g) => {
    const { w, h } = r;
    const board = { x: 0, y: 0, w, h };
    g.save();
    rr(g, board, 12);
    g.clip();
    const base = [150, 98, 56], deep = [112, 68, 36];
    paint(g, board, px, (u, v) => {
      const fib = fbm(u * 0.25, v * 0.25, 7, 3);
      const speck = hash(Math.floor(u * px), Math.floor(v * px), 11) > 0.985 ? -0.25 : 0;
      return mix(deep, base, Math.min(1, Math.max(0, fib * 1.2 - 0.1 + speck)));
    });
    // Bevel: light on the top-left edge, dark on the bottom-right.
    g.lineWidth = 3;
    g.strokeStyle = 'rgba(255,230,200,0.35)';
    rr(g, { x: 1.5, y: 1.5, w: w - 3, h: h - 3 }, 11);
    g.stroke();
    g.strokeStyle = 'rgba(40,20,5,0.35)';
    g.lineWidth = 2;
    g.beginPath();
    g.moveTo(w - 1, 12);
    g.lineTo(w - 1, h - 12);
    g.quadraticCurveTo(w - 1, h - 1, w - 12, h - 1);
    g.lineTo(12, h - 1);
    g.stroke();
    g.restore();

    // The sheet, with a soft contact shadow on the board.
    const p = clipboardPaper(w, h);
    g.save();
    g.shadowColor = 'rgba(30,15,0,0.35)';
    g.shadowBlur = 3;
    g.shadowOffsetY = 1.5;
    g.fillStyle = '#fcfaf2';
    g.fillRect(p.x, p.y, p.w, p.h);
    g.restore();
    paper(g, p, px);

    // Steel clip: a base plate, a curved lever with a wire loop, and two rivets.
    const cw = Math.min(150, w * 0.55);
    const cx = w / 2;
    const steel = (y0: number, y1: number) => {
      const s = g.createLinearGradient(0, y0, 0, y1);
      s.addColorStop(0, '#f5f7f9');
      s.addColorStop(0.35, '#b9c0c8');
      s.addColorStop(0.55, '#e6eaee');
      s.addColorStop(1, '#6f7780');
      return s;
    };
    g.save();
    g.shadowColor = 'rgba(20,20,30,0.45)';
    g.shadowBlur = 5;
    g.shadowOffsetY = 3;
    g.fillStyle = steel(4, 34);
    g.beginPath();
    g.moveTo(cx - cw / 2, 8);
    g.lineTo(cx + cw / 2, 8);
    g.quadraticCurveTo(cx + cw / 2 + 4, 8, cx + cw / 2 + 2, 14);
    g.lineTo(cx + cw * 0.36, 34);
    g.quadraticCurveTo(cx, 40, cx - cw * 0.36, 34);
    g.lineTo(cx - cw / 2 - 2, 14);
    g.quadraticCurveTo(cx - cw / 2 - 4, 8, cx - cw / 2, 8);
    g.closePath();
    g.fill();
    g.restore();
    g.strokeStyle = 'rgba(60,66,74,0.6)';
    g.lineWidth = 1;
    g.stroke();
    // Lever: a pressed steel arch.
    g.fillStyle = steel(0, 18);
    rr(g, { x: cx - cw * 0.3, y: 1, w: cw * 0.6, h: 14 }, 7);
    g.fill();
    g.strokeStyle = 'rgba(60,66,74,0.6)';
    g.stroke();
    g.fillStyle = 'rgba(40,44,50,0.55)';
    rr(g, { x: cx - cw * 0.18, y: 5, w: cw * 0.36, h: 6 }, 3);
    g.fill();
    for (const dx of [-cw * 0.38, cw * 0.38]) {
      const rv = g.createRadialGradient(cx + dx - 1.5, 21, 0.5, cx + dx, 22, 5);
      rv.addColorStop(0, '#ffffff');
      rv.addColorStop(0.5, '#aab2bb');
      rv.addColorStop(1, '#5a626b');
      g.fillStyle = rv;
      g.beginPath();
      g.arc(cx + dx, 22, 4.5, 0, Math.PI * 2);
      g.fill();
    }
  });
  shadowed(ctx, 10, 5, () => ctx.drawImage(img, r.x, r.y, r.w, r.h));
}

/**
 * A sticky note: only the darker glue band at the top holds to the desk. Below it the paper lifts a little, so its
 * shadow grows toward the bottom edge and the lifted part catches more light.
 */
export function drawStickyNote(ctx: Ctx, r: Rect, px: number, turn: number) {
  const band = Math.min(r.h * 0.22, 24);
  const img = cached('sticky', r.w, r.h, px, (g) => {
    const { w, h } = r;
    paper(g, { x: 0, y: 0, w, h }, px, '#fbe96a');
    const glue = g.createLinearGradient(0, 0, 0, band);
    glue.addColorStop(0, 'rgba(170,140,20,0.2)');
    glue.addColorStop(1, 'rgba(170,140,20,0.08)');
    g.fillStyle = glue;
    g.fillRect(0, 0, w, band);
    const lift = g.createLinearGradient(0, band, 0, h);
    lift.addColorStop(0, 'rgba(150,110,0,0.12)');
    lift.addColorStop(0.12, 'rgba(150,110,0,0)');
    lift.addColorStop(1, 'rgba(255,255,230,0.18)');
    g.fillStyle = lift;
    g.fillRect(0, band, w, h - band);
  });
  ctx.save();
  ctx.translate(r.x + r.w / 2, r.y + r.h / 2);
  ctx.rotate(turn);
  const x0 = -r.w / 2, y0 = -r.h / 2;
  ctx.save();
  ctx.shadowColor = 'rgba(25,10,0,0.5)';
  ctx.shadowBlur = 10;
  ctx.fillStyle = 'rgba(25,10,0,0.35)';
  ctx.beginPath();
  ctx.moveTo(x0 + 1, y0 + band);
  ctx.lineTo(x0 + r.w - 1, y0 + band);
  ctx.lineTo(x0 + r.w + 3, y0 + r.h + 7);
  ctx.lineTo(x0 + 3, y0 + r.h + 7);
  ctx.closePath();
  ctx.fill();
  ctx.restore();
  shadowed(ctx, 2, 1, () => ctx.drawImage(img, x0, y0, r.w, r.h));
  ctx.restore();
}

/** A ruled index card (red top line, blue rules) pinned to the desk with a red push pin. */
export function drawPinnedCard(ctx: Ctx, r: Rect, px: number) {
  const img = cached('card', r.w, r.h, px, (g) => {
    paper(g, { x: 0, y: 0, w: r.w, h: r.h }, px, '#fbf7ea');
    g.fillStyle = 'rgba(200,40,50,0.45)';
    g.fillRect(0, Math.min(14, r.h * 0.3), r.w, 1);
    g.fillStyle = 'rgba(70,120,190,0.22)';
    for (let y = Math.min(14, r.h * 0.3) + 9; y < r.h - 3; y += 9) g.fillRect(0, y, r.w, 1);
  });
  shadowed(ctx, 5, 3, () => ctx.drawImage(img, r.x, r.y, r.w, r.h));
  pushPin(ctx, r.x + r.w / 2, r.y + 6);
}

function pushPin(ctx: Ctx, x: number, y: number) {
  shadowed(ctx, 3, 2, () => {
    const head = ctx.createRadialGradient(x - 1.5, y - 1.5, 0.5, x, y, 5);
    head.addColorStop(0, '#ff9b9b');
    head.addColorStop(0.5, '#d8262b');
    head.addColorStop(1, '#7c1014');
    ctx.fillStyle = head;
    ctx.beginPath();
    ctx.arc(x, y, 4.5, 0, Math.PI * 2);
    ctx.fill();
  });
}

/** A wooden rubber stamp seen from above: an end-grain block with a bevel and a paper label on top. */
export function drawStamp(ctx: Ctx, r: Rect, px: number, ebony: boolean) {
  const img = cached(ebony ? 'stamp-ebony' : 'stamp', r.w, r.h, px, (g) => {
    const { w, h } = r;
    const light = ebony ? [70, 62, 58] : [196, 146, 92], dark = ebony ? [34, 30, 28] : [146, 96, 52];
    g.save();
    rr(g, { x: 0, y: 0, w, h }, 8);
    g.clip();
    paint(g, { x: 0, y: 0, w, h }, px, (u, v) => {
      const t = 0.5 + 0.5 * Math.sin(v * 0.6 + fbm(u * 0.05, v * 0.05, ebony ? 31 : 21, 3) * 10);
      return mix(dark, light, 0.35 + 0.5 * t * fbm(u * 0.4, v * 0.04, 5, 2));
    });
    const bevel = g.createLinearGradient(0, 0, 0, h);
    bevel.addColorStop(0, 'rgba(255,240,220,0.35)');
    bevel.addColorStop(0.12, 'rgba(255,240,220,0)');
    bevel.addColorStop(0.88, 'rgba(0,0,0,0)');
    bevel.addColorStop(1, 'rgba(0,0,0,0.35)');
    g.fillStyle = bevel;
    g.fillRect(0, 0, w, h);
    g.restore();
    const label = { x: 6, y: 6, w: w - 12, h: h - 12 };
    g.save();
    g.shadowColor = 'rgba(0,0,0,0.3)';
    g.shadowBlur = 1.5;
    g.shadowOffsetY = 0.8;
    g.fillStyle = '#fbf7ea';
    g.fillRect(label.x, label.y, label.w, label.h);
    g.restore();
    paper(g, label, px, ebony ? '#e7e2d6' : '#fbf7ea');
  });
  shadowed(ctx, 6, 4, () => ctx.drawImage(img, r.x, r.y, r.w, r.h));
}

/** A faint ring of stamp ink where a stamp for a missing option would stand. */
export function drawInkRing(ctx: Ctx, r: Rect) {
  ctx.strokeStyle = 'rgba(30,15,5,0.22)';
  ctx.lineWidth = 2;
  ctx.setLineDash([4, 5]);
  rr(ctx, { x: r.x + 4, y: r.y + 4, w: r.w - 8, h: r.h - 8 }, 6);
  ctx.stroke();
  ctx.setLineDash([]);
}

/** A sheet of paper lying on the desk, with its shadow. `tint` sets the stock: white bond, manila, card. */
export function drawSheet(ctx: Ctx, r: Rect, px: number, tint = '#fcfaf2') {
  const img = cached(`sheet${tint}`, r.w, r.h, px, (g) => paper(g, { x: 0, y: 0, w: r.w, h: r.h }, px, tint));
  shadowed(ctx, 10, 5, () => ctx.drawImage(img, r.x, r.y, r.w, r.h));
}

/** A weathered plank sign, nailed at both ends, for buttons on the beach. */
export function drawWoodSign(ctx: Ctx, r: Rect, px: number) {
  const img = cached('sign', r.w, r.h, px, (g) => {
    const { w, h } = r;
    const light = [196, 158, 112], dark = [132, 92, 58];
    g.save();
    rr(g, { x: 0, y: 0, w, h }, 5);
    g.clip();
    paint(g, { x: 0, y: 0, w, h }, px, (u, v) => {
      const t = 0.5 + 0.5 * Math.sin(v * 0.8 + fbm(u * 0.012, v * 0.12, 41, 3) * 9);
      return mix(dark, light, 0.3 + 0.6 * t * (0.6 + 0.4 * fbm(u * 0.05, v * 0.6, 7, 2)));
    });
    const bevel = g.createLinearGradient(0, 0, 0, h);
    bevel.addColorStop(0, 'rgba(255,240,220,0.4)');
    bevel.addColorStop(0.15, 'rgba(255,240,220,0)');
    bevel.addColorStop(0.85, 'rgba(0,0,0,0)');
    bevel.addColorStop(1, 'rgba(40,20,5,0.45)');
    g.fillStyle = bevel;
    g.fillRect(0, 0, w, h);
    g.restore();
    for (const x of [9, w - 9]) {
      const head = g.createRadialGradient(x - 1, h / 2 - 1, 0.3, x, h / 2, 3);
      head.addColorStop(0, '#d8d4cc');
      head.addColorStop(1, '#4a4440');
      g.fillStyle = head;
      g.beginPath();
      g.arc(x, h / 2, 2.6, 0, Math.PI * 2);
      g.fill();
    }
  });
  shadowed(ctx, 8, 4, () => ctx.drawImage(img, r.x, r.y, r.w, r.h));
}

const brass = (g: Ctx, x0: number, y0: number, x1: number, y1: number) => {
  const b = g.createLinearGradient(x0, y0, x1, y1);
  b.addColorStop(0, '#fff1b8');
  b.addColorStop(0.3, '#d9a93c');
  b.addColorStop(0.6, '#a8741c');
  b.addColorStop(1, '#e6bf5c');
  return b;
};

function screw(ctx: Ctx, x: number, y: number, r: number, turn: number) {
  const s = ctx.createRadialGradient(x - r * 0.3, y - r * 0.3, 0, x, y, r);
  s.addColorStop(0, '#fff6d0');
  s.addColorStop(1, '#8a5d14');
  ctx.fillStyle = s;
  ctx.beginPath();
  ctx.arc(x, y, r, 0, Math.PI * 2);
  ctx.fill();
  ctx.strokeStyle = 'rgba(60,35,5,0.8)';
  ctx.lineWidth = Math.max(0.8, r * 0.3);
  ctx.beginPath();
  ctx.moveTo(x - Math.cos(turn) * r * 0.75, y - Math.sin(turn) * r * 0.75);
  ctx.lineTo(x + Math.cos(turn) * r * 0.75, y + Math.sin(turn) * r * 0.75);
  ctx.stroke();
}

/**
 * The Porta-Desk: the plank top inside a raised, rounded wooden rim, brass corner guards, and an engraved brass
 * nameplate on the top rim. Palm fronds above the beach cast a soft shadow that sways a little with time `t`.
 */
export function drawPortaDesk(ctx: Ctx, w: number, h: number, px: number, t: number) {
  drawDeskTop(ctx, w, h, Math.min(1.5, px));
  drawPalmShadow(ctx, w, h, t);
  const rim = 12;
  const frame = cached('rim', w, h, 1, (g) => {
    g.save();
    g.beginPath();
    g.rect(0, 0, w, h);
    g.roundRect(rim, rim, w - 2 * rim, h - 2 * rim, 6);
    g.clip('evenodd');
    const wood = [124, 74, 38], dark = [78, 44, 20];
    paint(g, { x: 0, y: 0, w, h }, 1, (u, v) => {
      // Side rails run up and down, the top and bottom rails across; their grain runs along each rail.
      const side = u < rim || u > w - rim;
      const along = side ? v : u, across = side ? u : v;
      const t2 = 0.5 + 0.5 * Math.sin(across * 0.9 + fbm(along * 0.01, across * 0.2, side ? 4 : 5, 3) * 7);
      return mix(dark, wood, 0.25 + 0.75 * t2);
    });
    g.restore();
    // The rim rises from the top: lit outside edge, a shadow where it meets the top.
    g.lineWidth = 2;
    g.strokeStyle = 'rgba(255,225,180,0.35)';
    g.strokeRect(1, 1, w - 2, h - 2);
    g.save();
    g.shadowColor = 'rgba(20,8,0,0.7)';
    g.shadowBlur = 8;
    g.strokeStyle = 'rgba(40,20,5,0.9)';
    g.lineWidth = 2;
    rr(g, { x: rim, y: rim, w: w - 2 * rim, h: h - 2 * rim }, 6);
    g.stroke();
    g.restore();
    for (const [cx, cy, sx, sy] of [[0, 0, 1, 1], [w, 0, -1, 1], [w, h, -1, -1], [0, h, 1, -1]]) {
      const s = 30;
      g.fillStyle = brass(g, cx, cy, cx + sx * s, cy + sy * s);
      g.beginPath();
      g.moveTo(cx, cy);
      g.lineTo(cx + sx * s, cy);
      g.quadraticCurveTo(cx + sx * s * 0.55, cy + sy * s * 0.3, cx + sx * s * 0.35, cy + sy * s * 0.35);
      g.quadraticCurveTo(cx + sx * s * 0.3, cy + sy * s * 0.55, cx, cy + sy * s);
      g.closePath();
      g.fill();
      g.strokeStyle = 'rgba(90,55,10,0.7)';
      g.lineWidth = 1;
      g.stroke();
      screw(g, cx + sx * 8, cy + sy * 8, 2.6, 0.6 + cx * 0.01);
    }
    const pw = 150, ph = 18;
    const p = { x: (w - pw) / 2, y: 0, w: pw, h: ph };
    g.save();
    g.shadowColor = 'rgba(20,8,0,0.6)';
    g.shadowBlur = 4;
    g.shadowOffsetY = 2;
    g.fillStyle = brass(g, p.x, p.y, p.x + pw * 0.3, p.y + ph * 2);
    rr(g, p, 4);
    g.fill();
    g.restore();
    screw(g, p.x + 7, p.y + ph / 2, 2.2, 0.3);
    screw(g, p.x + pw - 7, p.y + ph / 2, 2.2, 1.2);
    g.font = `bold 10px Georgia, 'Times New Roman', serif`;
    g.textAlign = 'center';
    g.textBaseline = 'middle';
    (g as Ctx & { letterSpacing: string }).letterSpacing = '2px';
    g.fillStyle = 'rgba(255,240,190,0.7)';
    g.fillText('PORTA-DESK', w / 2, ph / 2 + 1.6);
    g.fillStyle = 'rgba(70,40,5,0.85)';
    g.fillText('PORTA-DESK', w / 2, ph / 2 + 0.6);
  });
  ctx.drawImage(frame, 0, 0, w, h);
}

/** Palm fronds overhead, as a soft shadow from the top-right corner. Drawn small and stretched, so it blurs. */
function drawPalmShadow(ctx: Ctx, w: number, h: number, t: number) {
  const s = Math.max(w, h);
  const img = cached('palm', s, s, 0.12, (g) => {
    g.translate(s, 0);
    g.strokeStyle = 'rgba(10,30,40,1)';
    g.lineCap = 'round';
    for (let f = 0; f < 6; f++) {
      const a = Math.PI * (0.55 + f * 0.09);
      const len = s * (0.42 + 0.06 * Math.sin(f * 2.3));
      for (let i = 1; i <= 26; i++) {
        const k = i / 26;
        const bend = Math.sin(k * Math.PI) * 0.18 + k * 0.25;
        const x = Math.cos(a + bend) * len * k, y = Math.sin(a + bend) * len * k;
        const leaf = s * 0.09 * Math.sin(k * Math.PI);
        g.lineWidth = s * 0.012;
        for (const side of [-1, 1]) {
          const la = a + bend + side * 1.1;
          g.beginPath();
          g.moveTo(x, y);
          g.lineTo(x + Math.cos(la) * leaf, y + Math.sin(la) * leaf);
          g.stroke();
        }
      }
    }
  });
  ctx.save();
  ctx.globalAlpha = 0.16;
  ctx.translate(w, 0);
  ctx.rotate(Math.sin(t * 0.5) * 0.025 + Math.sin(t * 1.3) * 0.008);
  ctx.drawImage(img, -s, 0, s, s);
  ctx.restore();
}

/**
 * A sand timer between two wooden caps on three posts. `frac` of the sand has run into the lower bulb; a thin
 * stream falls while `running`. While `shaking`, Santa rattles it, as if that would bring the time back.
 */
export function drawSandTimer(ctx: Ctx, cx: number, cy: number, r: number, frac: number, running: boolean, shaking: boolean, t: number) {
  const H = r * 2.8, W = r * 1.7, cap = r * 0.28;
  const y0 = -H / 2 + cap, y1 = H / 2 - cap;
  const gw = W / 2 - r * 0.3, nw = r * 0.08;
  const f = Math.max(0, Math.min(1, frac));
  ctx.save();
  ctx.translate(cx, cy);
  if (shaking) ctx.rotate(Math.sin(t * 50) * 0.08);
  const wood = (y: number, h: number) => {
    const g = ctx.createLinearGradient(0, y, 0, y + h);
    g.addColorStop(0, '#c48a52');
    g.addColorStop(0.5, '#8a5428');
    g.addColorStop(1, '#5e3416');
    return g;
  };
  // Posts behind the glass; the middle one is in shade.
  for (const [x, shade] of [[0, 0.45], [-(W / 2 - r * 0.14), 0], [W / 2 - r * 0.14, 0]] as const) {
    ctx.fillStyle = wood(y0, y1 - y0);
    ctx.fillRect(x - r * 0.07, y0, r * 0.14, y1 - y0);
    if (shade) {
      ctx.fillStyle = `rgba(30,12,0,${shade})`;
      ctx.fillRect(x - r * 0.07, y0, r * 0.14, y1 - y0);
    }
  }
  const bulb = (top: boolean) => {
    const s = top ? -1 : 1;
    const end = top ? y0 : y1;
    ctx.beginPath();
    ctx.moveTo(-nw, 0);
    ctx.bezierCurveTo(-nw, s * r * 0.25, -gw, s * r * 0.35, -gw, end - s * r * 0.35);
    ctx.quadraticCurveTo(-gw, end, -gw + r * 0.2, end);
    ctx.lineTo(gw - r * 0.2, end);
    ctx.quadraticCurveTo(gw, end, gw, end - s * r * 0.35);
    ctx.bezierCurveTo(gw, s * r * 0.35, nw, s * r * 0.25, nw, 0);
    ctx.closePath();
  };
  const sand = ctx.createLinearGradient(-gw, 0, gw, 0);
  sand.addColorStop(0, '#d9a441');
  sand.addColorStop(0.5, '#f2cf7a');
  sand.addColorStop(1, '#c98f30');
  ctx.save();
  bulb(true);
  ctx.clip();
  ctx.fillStyle = sand;
  if (f < 1) {
    // The top sand sinks in the middle first, toward the neck.
    const level = -y1 * Math.pow(1 - f, 0.7);
    ctx.beginPath();
    ctx.moveTo(-gw, level);
    ctx.quadraticCurveTo(0, level + r * 0.25 * Math.min(1, f * 4), gw, level);
    ctx.lineTo(gw, 0);
    ctx.lineTo(-gw, 0);
    ctx.fill();
  }
  ctx.restore();
  ctx.save();
  bulb(false);
  ctx.clip();
  ctx.fillStyle = sand;
  const pile = y1 * Math.pow(f, 0.7);
  if (f > 0) {
    ctx.beginPath();
    ctx.moveTo(-gw, y1);
    ctx.lineTo(-gw, y1 - pile * 0.6);
    ctx.quadraticCurveTo(0, y1 - pile * 1.25, gw, y1 - pile * 0.6);
    ctx.lineTo(gw, y1);
    ctx.fill();
  }
  if (running && f < 1) ctx.fillRect(-0.8, 0, 1.6, y1 - pile * 0.95);
  ctx.restore();
  for (const top of [true, false]) {
    bulb(top);
    ctx.fillStyle = 'rgba(210,235,255,0.18)';
    ctx.fill();
    ctx.strokeStyle = 'rgba(255,255,255,0.75)';
    ctx.lineWidth = 1.2;
    ctx.stroke();
  }
  ctx.strokeStyle = 'rgba(255,255,255,0.6)';
  ctx.lineWidth = 1.5;
  ctx.beginPath();
  ctx.moveTo(-gw + r * 0.22, y0 + r * 0.25);
  ctx.quadraticCurveTo(-gw + r * 0.1, -r * 0.4, -nw - r * 0.1, -r * 0.15);
  ctx.moveTo(-gw + r * 0.22, y1 - r * 0.25);
  ctx.quadraticCurveTo(-gw + r * 0.1, r * 0.4, -nw - r * 0.1, r * 0.15);
  ctx.stroke();
  for (const [y, h] of [[-H / 2, cap], [y1, cap]]) {
    shadowed(ctx, 3, 2, () => {
      ctx.fillStyle = wood(y, h);
      rr(ctx, { x: -W / 2, y, w: W, h }, cap * 0.45);
      ctx.fill();
    });
    ctx.fillStyle = 'rgba(255,225,180,0.35)';
    ctx.fillRect(-W / 2 + 3, y + 1.5, W - 6, 1.2);
  }
  ctx.restore();
}

/** A tear-off desk calendar: a dark binding with two rings, a red month band, and the day in large print. */
export function drawDeskCalendar(ctx: Ctx, r: Rect, px: number, month: string, dayNumber: string) {
  for (let i = 3; i >= 1; i--) {
    ctx.fillStyle = i % 2 ? '#e8e0cc' : '#f4eedf';
    ctx.fillRect(r.x + i, r.y + 8 + i * 1.5, r.w, r.h - 8);
  }
  drawSheet(ctx, { x: r.x, y: r.y + 8, w: r.w, h: r.h - 8 }, px, '#fffdf6');
  ctx.fillStyle = '#c0392b';
  ctx.fillRect(r.x, r.y + 8, r.w, r.h * 0.26);
  ctx.fillStyle = '#2b2522';
  rr(ctx, { x: r.x - 2, y: r.y + 2, w: r.w + 4, h: 9 }, 3);
  ctx.fill();
  for (const fx of [0.3, 0.7]) {
    ctx.strokeStyle = '#c7ccd2';
    ctx.lineWidth = 2;
    ctx.beginPath();
    ctx.ellipse(r.x + r.w * fx, r.y + 7, 3, 6, 0, Math.PI, Math.PI * 2);
    ctx.stroke();
  }
  const label = (s: string, y: number, font: string, color: string) => {
    ctx.font = font;
    ctx.fillStyle = color;
    ctx.textAlign = 'center';
    ctx.textBaseline = 'middle';
    ctx.fillText(s, r.x + r.w / 2, y);
  };
  label(month.toUpperCase(), r.y + 8 + r.h * 0.13, `bold ${Math.round(r.h * 0.16)}px Georgia, serif`, '#fff');
  label(dayNumber, r.y + 8 + r.h * 0.26 + (r.h - 8 - r.h * 0.26) / 2, `bold ${Math.round(r.h * 0.42)}px Georgia, serif`, '#2b2522');
}

/** The font of a thermometer's label, so callers can measure labels and line up a set of thermometers. */
export const thermometerFont = (r: Rect) => `bold ${Math.round(Math.min(13, r.h * 0.5))}px Georgia, serif`;

/**
 * A glass thermometer on an enamel plate: the `label` printed on the left in a column `labelW` wide, a bulb, and
 * a tube filled to `frac`. There are tick marks but no numbers.
 */
export function drawThermometer(ctx: Ctx, r: Rect, label: string, labelW: number, frac: number, liquid: string, labelColor: string) {
  shadowed(ctx, 4, 2, () => {
    const plate = ctx.createLinearGradient(r.x, r.y, r.x, r.y + r.h);
    plate.addColorStop(0, '#fbf6e8');
    plate.addColorStop(1, '#e3d8bf');
    ctx.fillStyle = plate;
    rr(ctx, r, r.h / 2);
    ctx.fill();
  });
  ctx.strokeStyle = 'rgba(110,80,40,0.45)';
  ctx.lineWidth = 1;
  rr(ctx, r, r.h / 2);
  ctx.stroke();
  ctx.font = thermometerFont(r);
  ctx.fillStyle = labelColor;
  ctx.textAlign = 'left';
  ctx.textBaseline = 'middle';
  ctx.fillText(label, r.x + r.h * 0.5, r.y + r.h / 2 + 1);
  const br = r.h * 0.32;
  const bx = r.x + r.h * 0.5 + labelW + 6 + br;
  const cy = r.y + r.h / 2;
  const tube = { x: bx, y: cy - r.h * 0.14, w: r.x + r.w - r.h * 0.45 - bx, h: r.h * 0.28 };
  ctx.fillStyle = 'rgba(255,255,255,0.75)';
  rr(ctx, tube, tube.h / 2);
  ctx.fill();
  ctx.strokeStyle = 'rgba(90,100,110,0.55)';
  rr(ctx, tube, tube.h / 2);
  ctx.stroke();
  ctx.fillStyle = liquid;
  ctx.beginPath();
  ctx.arc(bx, cy, br, 0, Math.PI * 2);
  ctx.fill();
  const fill = Math.max(0, Math.min(1, frac));
  if (fill > 0) {
    rr(ctx, { x: tube.x, y: tube.y + tube.h * 0.2, w: Math.max(tube.h, tube.w * fill), h: tube.h * 0.6 }, tube.h * 0.3);
    ctx.fill();
  }
  ctx.strokeStyle = 'rgba(90,100,110,0.55)';
  ctx.beginPath();
  ctx.arc(bx, cy, br, 0, Math.PI * 2);
  ctx.stroke();
  ctx.fillStyle = 'rgba(255,255,255,0.6)';
  ctx.beginPath();
  ctx.arc(bx - br * 0.35, cy - br * 0.35, br * 0.28, 0, Math.PI * 2);
  ctx.fill();
  ctx.fillRect(tube.x + 4, tube.y + 1, tube.w - 8, 1);
  ctx.fillStyle = 'rgba(60,50,40,0.5)';
  for (let i = 1; i < 10; i++) {
    const x = tube.x + (tube.w * i) / 10;
    ctx.fillRect(x, tube.y - (i % 5 ? 3 : 5), 1, i % 5 ? 3 : 5);
  }
}

/** An embossed label-maker strip: raised white capitals on glossy tape. Returns its width. */
export function drawDymo(ctx: Ctx, x: number, y: number, s: string, h: number, tape = '#1d1f22') {
  const font = `bold ${Math.round(h * 0.6)}px ui-monospace, "Courier New", monospace`;
  ctx.font = font;
  const w = ctx.measureText(s.toUpperCase()).width + h * 1.1;
  const r = { x, y, w, h };
  shadowed(ctx, 3, 1.5, () => {
    ctx.fillStyle = tape;
    ctx.fillRect(r.x, r.y, r.w, r.h);
  });
  const gloss = ctx.createLinearGradient(0, r.y, 0, r.y + r.h);
  gloss.addColorStop(0, 'rgba(255,255,255,0.22)');
  gloss.addColorStop(0.45, 'rgba(255,255,255,0.04)');
  gloss.addColorStop(1, 'rgba(0,0,0,0.2)');
  ctx.fillStyle = gloss;
  ctx.fillRect(r.x, r.y, r.w, r.h);
  ctx.textAlign = 'left';
  ctx.textBaseline = 'middle';
  ctx.fillStyle = 'rgba(0,0,0,0.5)';
  ctx.fillText(s.toUpperCase(), x + h * 0.55 + 0.6, y + h / 2 + 1.6);
  ctx.fillStyle = '#f1f3f5';
  ctx.fillText(s.toUpperCase(), x + h * 0.55, y + h / 2 + 0.8);
  return w;
}

/** A wooden in-tray: a lighter floor inside raised sides, lit from the top left. */
export function drawTray(ctx: Ctx, r: Rect) {
  shadowed(ctx, 10, 5, () => {
    ctx.fillStyle = '#7b4a26';
    rr(ctx, r, 10);
    ctx.fill();
  });
  const floor = { x: r.x + 8, y: r.y + 8, w: r.w - 16, h: r.h - 16 };
  const g = ctx.createLinearGradient(floor.x, floor.y, floor.x, floor.y + floor.h);
  g.addColorStop(0, '#9a6439');
  g.addColorStop(1, '#b07848');
  ctx.fillStyle = g;
  rr(ctx, floor, 5);
  ctx.fill();
  ctx.save();
  ctx.beginPath();
  rr(ctx, floor, 5);
  ctx.clip();
  ctx.shadowColor = 'rgba(30,12,0,0.6)';
  ctx.shadowBlur = 8;
  ctx.shadowOffsetY = 3;
  ctx.strokeStyle = 'rgba(30,12,0,0.8)';
  ctx.lineWidth = 4;
  rr(ctx, { x: floor.x - 2, y: floor.y - 2, w: floor.w + 4, h: floor.h + 4 }, 6);
  ctx.stroke();
  ctx.restore();
  ctx.strokeStyle = 'rgba(255,220,170,0.35)';
  ctx.lineWidth = 1.5;
  rr(ctx, { x: r.x + 1, y: r.y + 1, w: r.w - 2, h: r.h - 2 }, 9);
  ctx.stroke();
}

/** A strip of masking tape with torn ends, turned by `turn`. */
export function drawTape(ctx: Ctx, r: Rect, turn: number) {
  ctx.save();
  ctx.translate(r.x + r.w / 2, r.y + r.h / 2);
  ctx.rotate(turn);
  const x0 = -r.w / 2, y0 = -r.h / 2;
  ctx.beginPath();
  ctx.moveTo(x0, y0);
  for (let i = 0; i <= 6; i++) ctx.lineTo(x0 + (i % 2 ? 2 : 0), y0 + (r.h * i) / 6);
  ctx.lineTo(-x0, -y0);
  for (let i = 6; i >= 0; i--) ctx.lineTo(-x0 - (i % 2 ? 2 : 0), y0 + (r.h * i) / 6);
  ctx.closePath();
  ctx.shadowColor = 'rgba(30,15,0,0.3)';
  ctx.shadowBlur = 2;
  ctx.shadowOffsetY = 1;
  ctx.fillStyle = 'rgba(236,222,180,0.92)';
  ctx.fill();
  ctx.restore();
}

/** A steel paperclip over a sheet's top edge at `x`, `y`. */
export function drawPaperclip(ctx: Ctx, x: number, y: number, len: number) {
  const w = len * 0.28;
  shadowed(ctx, 2, 1.5, () => {
    ctx.strokeStyle = '#9aa3ad';
    ctx.lineWidth = 2.2;
    ctx.lineCap = 'round';
    ctx.beginPath();
    ctx.moveTo(x + w * 0.25, y + len * 0.55);
    ctx.lineTo(x + w * 0.25, y - len * 0.2);
    ctx.arc(x + w * 0.5, y - len * 0.2, w * 0.25, Math.PI, 0);
    ctx.lineTo(x + w * 0.75, y + len * 0.68);
    ctx.arc(x + w * 0.4, y + len * 0.68, w * 0.35, 0, Math.PI);
    ctx.lineTo(x + w * 0.05, y - len * 0.3);
    ctx.arc(x + w * 0.5, y - len * 0.3, w * 0.45, Math.PI, 0);
    ctx.lineTo(x + w * 0.95, y + len * 0.3);
    ctx.stroke();
  });
}

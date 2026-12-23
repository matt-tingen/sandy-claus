export interface Rect { x: number; y: number; w: number; h: number }

export function rr(ctx: CanvasRenderingContext2D, r: Rect, radius: number) {
  ctx.beginPath();
  ctx.roundRect(r.x, r.y, r.w, r.h, radius);
}

export function circle(ctx: CanvasRenderingContext2D, x: number, y: number, r: number, fill: string) {
  ctx.beginPath();
  ctx.arc(x, y, r, 0, Math.PI * 2);
  ctx.fillStyle = fill;
  ctx.fill();
}

function ellipse(ctx: CanvasRenderingContext2D, x: number, y: number, rx: number, ry: number, rot: number, fill: string) {
  ctx.beginPath();
  ctx.ellipse(x, y, rx, ry, rot, 0, Math.PI * 2);
  ctx.fillStyle = fill;
  ctx.fill();
}

function line(ctx: CanvasRenderingContext2D, pts: number[], width: number, color: string) {
  ctx.strokeStyle = color;
  ctx.lineWidth = width;
  ctx.lineCap = 'round';
  ctx.lineJoin = 'round';
  ctx.beginPath();
  ctx.moveTo(pts[0], pts[1]);
  for (let i = 2; i < pts.length; i += 2) ctx.lineTo(pts[i], pts[i + 1]);
  ctx.stroke();
}

let clock = 0;

/** Props are drawn in a 1000×520 frame, scaled and anchored to the bottom center. Portrait crops the sides. */
const FRAME = { w: 1000, h: 520 };

/** The full title scene. Returns the props frame's top edge in design units, so text can sit above it. */
export function drawBeach(ctx: CanvasRenderingContext2D, dw: number, dh: number, t: number, portrait: boolean): number {
  clock = t;
  const k = portrait ? Math.min(dw / 460, (dh * 0.6) / FRAME.h) : Math.min(dw / FRAME.w, (dh * 0.6) / FRAME.h);
  const ox = dw / 2 - (portrait ? 520 : FRAME.w / 2) * k;
  const oy = dh - FRAME.h * k - 8 * k;
  const horizon = oy + 190 * k;
  drawSky(ctx, dw, horizon);
  drawSea(ctx, dw, horizon, k);
  drawSand(ctx, dw, dh, horizon + 120 * k, k);
  ctx.save();
  ctx.translate(ox, oy);
  ctx.scale(k, k);
  // Portrait crops the frame's sides, so the palm moves in to stay on screen.
  ctx.save();
  if (portrait) ctx.translate(210, 0);
  drawPalm(ctx);
  ctx.restore();
  drawUmbrella(ctx);
  drawCrab(ctx);
  drawSantaScene(ctx);
  drawSandcastle(ctx, 800, 470);
  drawSandman(ctx, 930, 470);
  drawBall(ctx, 735, 488);
  ctx.restore();
  return oy;
}

function drawSky(ctx: CanvasRenderingContext2D, dw: number, horizon: number) {
  const sky = ctx.createLinearGradient(0, 0, 0, horizon);
  sky.addColorStop(0, '#2f9fe0');
  sky.addColorStop(0.6, '#7fd0f5');
  sky.addColorStop(1, '#d8f4ff');
  ctx.fillStyle = sky;
  ctx.fillRect(0, 0, dw, horizon + 2);

  const sun = { x: dw * 0.82, y: horizon * 0.32, r: Math.min(60, dw * 0.06) };
  const glow = ctx.createRadialGradient(sun.x, sun.y, sun.r * 0.8, sun.x, sun.y, sun.r * 3.2);
  glow.addColorStop(0, 'rgba(255,236,140,0.85)');
  glow.addColorStop(1, 'rgba(255,236,140,0)');
  ctx.fillStyle = glow;
  ctx.fillRect(sun.x - sun.r * 4, sun.y - sun.r * 4, sun.r * 8, sun.r * 8);
  ctx.save();
  ctx.translate(sun.x, sun.y);
  ctx.rotate(clock * 0.08);
  ctx.fillStyle = 'rgba(255,224,102,0.35)';
  for (let i = 0; i < 12; i++) {
    ctx.rotate(Math.PI / 6);
    ctx.beginPath();
    ctx.moveTo(-sun.r * 0.18, sun.r * 1.15);
    ctx.lineTo(sun.r * 0.18, sun.r * 1.15);
    ctx.lineTo(0, sun.r * 1.75);
    ctx.fill();
  }
  ctx.restore();
  circle(ctx, sun.x, sun.y, sun.r, '#ffd84a');
  circle(ctx, sun.x - sun.r * 0.25, sun.y - sun.r * 0.25, sun.r * 0.6, '#ffe887');

  for (const [fx, fy, s, speed] of [[0.1, 0.22, 1, 6], [0.45, 0.12, 0.7, 4], [0.65, 0.5, 0.85, 5]] as const) {
    const span = dw + 300;
    const cx = ((fx * span + clock * speed) % span) - 150;
    const cy = fy * horizon;
    for (const [dx, dy, r] of [[0, 0, 24], [26, -12, 30], [58, -2, 26], [84, 6, 18], [30, 10, 22]] as const) {
      circle(ctx, cx + dx * s, cy + dy * s, r * s, 'rgba(255,255,255,0.95)');
    }
  }

  ctx.strokeStyle = '#33414f';
  ctx.lineWidth = 2.5;
  ctx.lineCap = 'round';
  for (const [fx, fy, ph] of [[0.3, 0.3, 0], [0.36, 0.24, 1.7], [0.6, 0.36, 3.1]] as const) {
    const x = (fx * dw + clock * 14) % (dw + 60) - 30;
    const y = fy * horizon + Math.sin(clock + ph) * 6;
    const flap = Math.sin(clock * 6 + ph) * 5;
    ctx.beginPath();
    ctx.moveTo(x - 12, y - flap);
    ctx.quadraticCurveTo(x - 6, y - 6, x, y);
    ctx.quadraticCurveTo(x + 6, y - 6, x + 12, y - flap);
    ctx.stroke();
  }
}

function drawSea(ctx: CanvasRenderingContext2D, dw: number, horizon: number, k: number) {
  const seaH = 130 * k;
  const sea = ctx.createLinearGradient(0, horizon, 0, horizon + seaH);
  sea.addColorStop(0, '#0f7fae');
  sea.addColorStop(1, '#3cc3d8');
  ctx.fillStyle = sea;
  ctx.fillRect(0, horizon, dw, seaH);

  // island with a tiny palm
  const ix = dw * 0.9;
  ellipse(ctx, ix, horizon + 2, 70 * k, 16 * k, 0, '#2f8f6a');
  line(ctx, [ix + 6 * k, horizon - 8 * k, ix + 12 * k, horizon - 36 * k], 3 * k, '#6b4a2b');
  for (const a of [-2.6, -1.9, -1.2, -0.5]) {
    line(ctx, [ix + 12 * k, horizon - 36 * k, ix + 12 * k + Math.cos(a) * 20 * k, horizon - 36 * k + Math.sin(a) * -8 * k + 6 * k], 3 * k, '#2b8a3e');
  }

  // sailboat
  const bx = (dw * 0.6 + clock * 6) % (dw + 100) - 50;
  const by = horizon + 18 * k + Math.sin(clock * 1.3) * 2 * k;
  ctx.fillStyle = '#fff';
  ctx.beginPath();
  ctx.moveTo(bx, by - 40 * k);
  ctx.lineTo(bx, by - 4 * k);
  ctx.lineTo(bx + 26 * k, by - 4 * k);
  ctx.fill();
  ctx.fillStyle = '#e03131';
  ctx.beginPath();
  ctx.moveTo(bx - 18 * k, by - 4 * k);
  ctx.lineTo(bx + 30 * k, by - 4 * k);
  ctx.lineTo(bx + 22 * k, by + 4 * k);
  ctx.lineTo(bx - 12 * k, by + 4 * k);
  ctx.fill();

  ctx.strokeStyle = 'rgba(255,255,255,0.5)';
  ctx.lineWidth = 2.5 * k;
  for (let i = 0; i < 5; i++) {
    const y = horizon + (30 + i * 20) * k;
    ctx.beginPath();
    for (let x = -20; x <= dw + 20; x += 12) {
      const yy = y + Math.sin(x / (30 + i * 6) + clock * 1.4 + i * 1.7) * 2.5 * k;
      if (x === -20) ctx.moveTo(x, yy);
      else ctx.lineTo(x, yy);
    }
    ctx.stroke();
  }
  for (let i = 0; i < 18; i++) {
    const x = (i * 173) % dw;
    const y = horizon + ((i * 37) % 100) * k + 10 * k;
    const a = 0.5 + 0.5 * Math.sin(clock * 3 + i * 2.1);
    ctx.fillStyle = `rgba(255,255,255,${a * 0.8})`;
    ctx.fillRect(x - 5 * k, y, 10 * k, 2 * k);
  }
}

function drawSand(ctx: CanvasRenderingContext2D, dw: number, dh: number, shore: number, k: number) {
  const wash = Math.sin(clock * 0.9) * 8 * k;
  ctx.fillStyle = '#e2c38a';
  ctx.beginPath();
  ctx.moveTo(0, shore - 14 * k + wash);
  for (let x = 0; x <= dw + 20; x += 20) ctx.lineTo(x, shore - 14 * k + wash + Math.sin(x / 70 + clock) * 4 * k);
  ctx.lineTo(dw, dh);
  ctx.lineTo(0, dh);
  ctx.fill();

  ctx.strokeStyle = 'rgba(255,255,255,0.85)';
  ctx.lineWidth = 4 * k;
  ctx.beginPath();
  for (let x = 0; x <= dw + 20; x += 20) {
    const y = shore - 14 * k + wash + Math.sin(x / 70 + clock) * 4 * k;
    if (x === 0) ctx.moveTo(x, y);
    else ctx.lineTo(x, y);
  }
  ctx.stroke();

  const sand = ctx.createLinearGradient(0, shore, 0, dh);
  sand.addColorStop(0, '#f2d698');
  sand.addColorStop(1, '#f7e2b0');
  ctx.fillStyle = sand;
  ctx.beginPath();
  ctx.moveTo(0, shore + 6 * k);
  for (let x = 0; x <= dw + 20; x += 30) ctx.lineTo(x, shore + 6 * k + Math.sin(x / 110) * 5 * k);
  ctx.lineTo(dw, dh);
  ctx.lineTo(0, dh);
  ctx.fill();

  for (let i = 0; i < 140; i++) {
    const x = (i * 97.3) % dw;
    const y = shore + 20 * k + ((i * 53.7) % Math.max(1, dh - shore - 20 * k));
    circle(ctx, x, y, 1.6 * k, i % 3 ? '#e3c486' : '#fff3d6');
  }
  drawShell(ctx, dw * 0.08, dh - 30 * k, k);
  drawStarfish(ctx, dw * 0.93, dh - 40 * k, k);
}

function drawShell(ctx: CanvasRenderingContext2D, x: number, y: number, k: number) {
  ctx.fillStyle = '#ffc9c9';
  ctx.beginPath();
  ctx.moveTo(x, y + 8 * k);
  ctx.arc(x, y + 8 * k, 14 * k, Math.PI, 0);
  ctx.fill();
  ctx.strokeStyle = '#f08c8c';
  ctx.lineWidth = 1.5 * k;
  for (let a = -2.8; a <= -0.3; a += 0.5) line(ctx, [x, y + 8 * k, x + Math.cos(a) * 13 * k, y + 8 * k + Math.sin(a) * 13 * k], 1.5 * k, '#f08c8c');
}

function drawStarfish(ctx: CanvasRenderingContext2D, x: number, y: number, k: number) {
  ctx.fillStyle = '#ff922b';
  ctx.beginPath();
  for (let i = 0; i < 10; i++) {
    const a = -Math.PI / 2 + (i * Math.PI) / 5;
    const r = (i % 2 ? 6 : 16) * k;
    ctx.lineTo(x + Math.cos(a) * r, y + Math.sin(a) * r);
  }
  ctx.fill();
}

function drawPalm(ctx: CanvasRenderingContext2D) {
  ellipse(ctx, 150, 505, 120, 14, 0, 'rgba(150,110,50,0.25)');
  const base = { x: 70, y: 505 };
  const top = { x: 170, y: 60 };
  const ctrl = { x: 60, y: 230 };
  const at = (t: number) => ({
    x: (1 - t) ** 2 * base.x + 2 * (1 - t) * t * ctrl.x + t * t * top.x,
    y: (1 - t) ** 2 * base.y + 2 * (1 - t) * t * ctrl.y + t * t * top.y,
  });
  ctx.strokeStyle = '#8a5a2b';
  ctx.lineCap = 'round';
  for (let i = 0; i < 16; i++) {
    const a = at(i / 16);
    const b = at((i + 1) / 16);
    ctx.lineWidth = 32 - (i / 16) * 14;
    ctx.beginPath();
    ctx.moveTo(a.x, a.y);
    ctx.lineTo(b.x, b.y);
    ctx.stroke();
  }
  for (let i = 1; i < 15; i++) {
    const t = i / 15;
    const p = at(t);
    const w = (32 - t * 14) / 2;
    ctx.beginPath();
    ctx.ellipse(p.x, p.y, w, 5, 0.2 - t * 0.5, 0, Math.PI);
    ctx.strokeStyle = '#6e4520';
    ctx.lineWidth = 2.5;
    ctx.stroke();
  }
  const sway = Math.sin(clock * 0.8) * 0.05;
  const fronds = [-3.0, -2.5, -2.0, -1.4, -0.9, -0.4, 0.15, 0.6];
  for (const [i, a] of fronds.entries()) {
    ctx.save();
    ctx.translate(top.x, top.y);
    ctx.rotate(a + sway * (i % 2 ? 1 : -1));
    const len = 150 + (i % 3) * 20;
    ctx.fillStyle = i % 2 ? '#2b9348' : '#40c057';
    ctx.beginPath();
    ctx.moveTo(0, 0);
    ctx.quadraticCurveTo(len * 0.5, -40, len, 26);
    ctx.quadraticCurveTo(len * 0.5, -6, 0, 0);
    ctx.fill();
    ctx.strokeStyle = ctx.fillStyle;
    ctx.lineWidth = 5;
    for (let s = 0.2; s < 0.95; s += 0.12) {
      const x = len * s;
      const y = -40 * 2 * s * (1 - s) + 26 * s * s - 6;
      line(ctx, [x, y, x + 14, y + 22], 5, i % 2 ? '#2b9348' : '#40c057');
    }
    ctx.restore();
  }
  circle(ctx, top.x - 10, top.y + 12, 13, '#5c3a1a');
  circle(ctx, top.x + 10, top.y + 16, 13, '#6b4420');
  circle(ctx, top.x, top.y + 26, 12, '#5c3a1a');
}

function drawUmbrella(ctx: CanvasRenderingContext2D) {
  ellipse(ctx, 560, 470, 230, 34, 0, 'rgba(150,110,50,0.22)');
  const base = { x: 610, y: 500 };
  const apex = { x: 582, y: 100 };
  line(ctx, [base.x, base.y, apex.x, apex.y], 9, '#c9b28a');
  ctx.save();
  ctx.translate(apex.x, apex.y);
  ctx.rotate(Math.atan2(apex.x - base.x, base.y - apex.y));
  // Rib tips sit on an ellipse seen slightly from below, so the front of the rim hangs lowest.
  const r = 215;
  const drop = 62;
  const depth = 16;
  const n = 8;
  const tips = Array.from({ length: n + 1 }, (_, i) => {
    const a = (i * Math.PI) / n;
    return { x: -Math.cos(a) * r, y: drop + Math.sin(a) * depth };
  });
  // Ribs bow outward from the apex, giving the canopy its dome.
  const rib = (p: { x: number; y: number }) => ctx.quadraticCurveTo(p.x * 0.78, p.y * 0.05 - 10, p.x, p.y);
  for (let i = 0; i < n; i++) {
    const a = tips[i];
    const b = tips[i + 1];
    const shade = (a.x + b.x) / 2 < -r * 0.45;
    ctx.fillStyle = i % 2 ? (shade ? '#e3e6ea' : '#fff') : shade ? '#c92a2a' : '#e03131';
    ctx.beginPath();
    ctx.moveTo(0, 0);
    rib(a);
    ctx.quadraticCurveTo((a.x + b.x) / 2, (a.y + b.y) / 2 - 12, b.x, b.y);
    ctx.quadraticCurveTo(b.x * 0.78, b.y * 0.05 - 10, 0, 0);
    ctx.fill();
  }
  ctx.strokeStyle = 'rgba(120,20,20,0.35)';
  ctx.lineWidth = 1.5;
  for (const p of tips) {
    ctx.beginPath();
    ctx.moveTo(0, 0);
    rib(p);
    ctx.stroke();
  }
  for (const p of tips) circle(ctx, p.x, p.y, 3, '#8a6d45');
  circle(ctx, 0, -4, 7, '#c9b28a');
  ctx.restore();
}

function drawCrab(ctx: CanvasRenderingContext2D) {
  const x = 230 + Math.sin(clock * 0.6) * 60;
  const y = 492;
  const step = Math.sin(clock * 10) * 3;
  for (const s of [-1, 1]) {
    for (let i = 0; i < 3; i++) line(ctx, [x + s * 10, y, x + s * (22 + i * 4), y + 8 + (i % 2 ? step : -step)], 3, '#c92a2a');
    line(ctx, [x + s * 12, y - 6, x + s * 24, y - 20], 4, '#c92a2a');
    circle(ctx, x + s * 26, y - 24, 7, '#e03131');
  }
  ellipse(ctx, x, y, 18, 11, 0, '#e03131');
  for (const s of [-1, 1]) {
    line(ctx, [x + s * 5, y - 8, x + s * 6, y - 18], 2, '#c92a2a');
    circle(ctx, x + s * 6, y - 20, 4, '#fff');
    circle(ctx, x + s * 6, y - 20, 2, '#222');
  }
}

function drawBall(ctx: CanvasRenderingContext2D, x: number, y: number) {
  ellipse(ctx, x + 6, y + 22, 26, 6, 0, 'rgba(150,110,50,0.25)');
  const colors = ['#e03131', '#fff', '#1c7ed6', '#fff', '#fcc419', '#fff'];
  for (const [i, c] of colors.entries()) {
    ctx.fillStyle = c;
    ctx.beginPath();
    ctx.moveTo(x, y);
    ctx.arc(x, y, 24, (i * Math.PI) / 3 + 0.3, ((i + 1) * Math.PI) / 3 + 0.3);
    ctx.fill();
  }
  circle(ctx, x, y, 5, '#fff');
  ellipse(ctx, x - 8, y - 9, 7, 4, -0.6, 'rgba(255,255,255,0.6)');
}

function drawSandcastle(ctx: CanvasRenderingContext2D, x: number, y: number) {
  ellipse(ctx, x, y + 18, 80, 10, 0, 'rgba(150,110,50,0.25)');
  ctx.fillStyle = '#e0b86a';
  ctx.fillRect(x - 60, y - 30, 120, 48);
  ctx.fillRect(x - 70, y - 70, 34, 88);
  ctx.fillRect(x + 36, y - 70, 34, 88);
  ctx.fillRect(x - 20, y - 90, 40, 60);
  ctx.fillStyle = '#d4a85a';
  for (const tx of [x - 70, x + 36, x - 20]) {
    const top = tx === x - 20 ? y - 90 : y - 70;
    const w = tx === x - 20 ? 40 : 34;
    for (let i = 0; i < 3; i++) ctx.fillRect(tx + i * (w / 3), top - 8, w / 3 - 4, 8);
  }
  ctx.fillStyle = '#a07838';
  ctx.beginPath();
  ctx.roundRect(x - 10, y - 4, 20, 22, [10, 10, 0, 0]);
  ctx.fill();
  // candy-cane flag pole
  for (let i = 0; i < 6; i++) line(ctx, [x, y - 98 - i * 7, x, y - 104 - i * 7], 4, i % 2 ? '#fff' : '#e03131');
  const wave = Math.sin(clock * 4) * 4;
  ctx.fillStyle = '#2b8a3e';
  ctx.beginPath();
  ctx.moveTo(x + 2, y - 140);
  ctx.quadraticCurveTo(x + 18, y - 136 + wave, x + 30, y - 132);
  ctx.lineTo(x + 2, y - 120);
  ctx.fill();
}

/** A snowman made of sand, with sunglasses. */
function drawSandman(ctx: CanvasRenderingContext2D, x: number, y: number) {
  ellipse(ctx, x, y + 18, 40, 8, 0, 'rgba(150,110,50,0.25)');
  circle(ctx, x, y - 6, 30, '#e6c27a');
  circle(ctx, x, y - 52, 22, '#e9c886');
  circle(ctx, x, y - 86, 16, '#ecce90');
  for (const dy of [-60, -46]) circle(ctx, x, y + dy, 2.5, '#6b4a2b');
  ctx.fillStyle = '#1b1b1b';
  rr(ctx, { x: x - 14, y: y - 92, w: 12, h: 7 }, 3);
  ctx.fill();
  rr(ctx, { x: x + 2, y: y - 92, w: 12, h: 7 }, 3);
  ctx.fill();
  ctx.fillStyle = '#f76707';
  ctx.beginPath();
  ctx.moveTo(x, y - 84);
  ctx.lineTo(x + 18, y - 80);
  ctx.lineTo(x, y - 78);
  ctx.fill();
  line(ctx, [x - 20, y - 54, x - 40, y - 70], 3, '#6b4a2b');
  line(ctx, [x + 20, y - 54, x + 38, y - 64], 3, '#6b4a2b');
  ctx.fillStyle = '#d6332f';
  ctx.beginPath();
  ctx.moveTo(x - 16, y - 98);
  ctx.quadraticCurveTo(x, y - 130, x + 20, y - 120);
  ctx.lineTo(x + 16, y - 98);
  ctx.fill();
  circle(ctx, x + 20, y - 120, 5, '#fafafa');
  ctx.fillStyle = '#fafafa';
  rr(ctx, { x: x - 18, y: y - 102, w: 36, h: 7 }, 3);
  ctx.fill();
}

/** Santa on a deck chair, holding the Porta-Desk over his belly. Drawn in its own frame, offset into the props frame. */
function drawSantaScene(ctx: CanvasRenderingContext2D) {
  ctx.save();
  ctx.translate(300, -180);

  // side table with a coconut drink
  ellipse(ctx, 20, 696, 40, 7, 0, 'rgba(150,110,50,0.25)');
  line(ctx, [20, 690, 20, 640], 6, '#8b5a2b');
  ellipse(ctx, 20, 636, 38, 9, 0, '#a0682e');
  ellipse(ctx, 20, 612, 22, 19, 0, '#7a4a22');
  ellipse(ctx, 20, 598, 18, 5, 0, '#f4ecd8');
  line(ctx, [24, 598, 38, 562], 3, '#ff6b9d');
  ctx.fillStyle = '#ffd43b';
  ctx.beginPath();
  ctx.moveTo(2, 574);
  ctx.quadraticCurveTo(18, 548, 36, 568);
  ctx.closePath();
  ctx.fill();
  line(ctx, [19, 566, 16, 590], 2, '#8b5a2b');

  // deck chair
  ellipse(ctx, 240, 702, 190, 12, 0, 'rgba(150,110,50,0.25)');
  for (const pts of [[100, 700, 170, 600], [360, 700, 320, 620], [160, 700, 120, 560]]) line(ctx, pts, 8, '#8b5a2b');
  const backrest = [[70, 430], [104, 418], [178, 600], [142, 612]];
  const seat = [[142, 612], [178, 600], [400, 610], [400, 636]];
  for (const quad of [backrest, seat]) {
    ctx.save();
    ctx.beginPath();
    quad.forEach(([x, y], i) => (i ? ctx.lineTo(x, y) : ctx.moveTo(x, y)));
    ctx.closePath();
    ctx.fillStyle = '#1c7ed6';
    ctx.fill();
    ctx.clip();
    ctx.strokeStyle = '#fff';
    ctx.lineWidth = 10;
    for (let i = -20; i < 40; i++) line(ctx, [i * 24, 400, i * 24 + 300, 700], 10, '#fff');
    ctx.restore();
  }

  const breathe = Math.sin(clock * 1.6) * 2;

  // legs and feet with flip-flops
  line(ctx, [250, 600, 392, 612], 34, '#f0b089');
  ellipse(ctx, 412, 600, 12, 22, 0.2, '#f0b089');
  ellipse(ctx, 418, 606, 7, 26, 0.2, '#e03131');
  line(ctx, [404, 596, 414, 604, 422, 594], 3, '#fff');

  // belly and trunks
  ctx.save();
  ctx.beginPath();
  ctx.ellipse(215, 560, 84, 66 + breathe, -0.25, 0, Math.PI * 2);
  ctx.fillStyle = '#f2b48c';
  ctx.fill();
  ctx.clip();
  ctx.fillStyle = '#d6332f';
  ctx.beginPath();
  ctx.moveTo(100, 625);
  ctx.lineTo(320, 580);
  ctx.lineTo(320, 700);
  ctx.lineTo(100, 700);
  ctx.fill();
  line(ctx, [100, 625, 320, 580], 9, '#fff');
  for (const [px, py] of [[180, 640], [230, 625], [270, 640]]) circle(ctx, px, py, 5, '#ffd43b');
  ellipse(ctx, 196, 520, 30, 14, -0.4, 'rgba(255,255,255,0.25)');
  ctx.restore();
  circle(ctx, 222, 556, 3, '#c98a66');

  // head
  circle(ctx, 128, 468, 36, '#f5c6a0');
  for (const [x, y, r] of [[100, 492, 22], [124, 512, 26], [150, 502, 22], [162, 484, 16], [94, 470, 14], [138, 524, 18], [112, 528, 14]] as const) circle(ctx, x, y, r, '#fafafa');
  circle(ctx, 140, 492, 10, '#fafafa');
  circle(ctx, 158, 490, 10, '#fafafa');
  circle(ctx, 162, 472, 8, '#e8837a');
  circle(ctx, 150, 480, 6, 'rgba(240,120,110,0.35)');
  ctx.fillStyle = '#1b1b1b';
  rr(ctx, { x: 126, y: 452, w: 22, h: 14 }, 5);
  ctx.fill();
  rr(ctx, { x: 150, y: 452, w: 18, h: 14 }, 5);
  ctx.fill();
  ctx.fillRect(120, 456, 50, 3);
  ctx.fillStyle = 'rgba(255,255,255,0.55)';
  ctx.fillRect(130, 455, 6, 3);
  ctx.fillRect(153, 455, 5, 3);

  // hat
  ctx.fillStyle = '#d6332f';
  ctx.beginPath();
  ctx.moveTo(94, 446);
  ctx.quadraticCurveTo(104, 396, 62, 392);
  ctx.quadraticCurveTo(112, 372, 166, 440);
  ctx.closePath();
  ctx.fill();
  circle(ctx, 58, 394, 12, '#fafafa');
  ctx.fillStyle = '#fafafa';
  rr(ctx, { x: 88, y: 432, w: 84, h: 18 }, 9);
  ctx.fill();

  // The Porta-Desk held up, top toward Santa; we see its underside, and a letter sticks out over the edge.
  line(ctx, [166, 534, 204, 502], 18, '#e9a37c');
  line(ctx, [214, 566, 262, 540, 270, 484], 18, '#e9a37c');
  ctx.save();
  ctx.translate(238, 486);
  ctx.rotate(-0.35);
  ctx.fillStyle = '#fffaf0';
  ctx.save();
  ctx.rotate(0.12);
  ctx.fillRect(-26, -46, 40, 30);
  ctx.fillStyle = 'rgba(60,80,140,0.5)';
  for (let i = 0; i < 3; i++) ctx.fillRect(-21, -41 + i * 6, 28 - i * 6, 1.5);
  ctx.restore();
  ctx.fillStyle = '#7b4a26';
  rr(ctx, { x: -44, y: -32, w: 86, h: 64 }, 6);
  ctx.fill();
  ctx.fillStyle = '#a86e3e';
  rr(ctx, { x: -40, y: -29, w: 78, h: 58 }, 4);
  ctx.fill();
  for (const y of [-18, -6, 7, 19]) line(ctx, [-36, y, 34, y + 2], 1.5, 'rgba(90,50,20,0.45)');
  ctx.fillStyle = '#d9a93c';
  for (const [x, y] of [[-44, -32], [34, -32], [34, 24], [-44, 24]]) {
    rr(ctx, { x, y, w: 8, h: 8 }, 2);
    ctx.fill();
  }
  ctx.restore();
  circle(ctx, 204, 500, 11, '#f0b089');
  circle(ctx, 272, 476, 11, '#f0b089');
  ctx.restore();
}

/* Shubho Bibaho invitation renderer.
   Every frame is drawn from scratch on a 1080 x 1920 canvas: renderFrame(ctx, t, state, scale).
   Nothing here depends on the page UI, so the same code drives preview, export and offline rendering. */
(function () {
'use strict';
const W = 1080, H = 1920, XF = 0.6; // crossfade seconds
let X = null; // current 2D context

// ---------- maths ----------
const clamp = (v, a = 0, b = 1) => Math.min(b, Math.max(a, v));
const ease = t => 1 - Math.pow(1 - clamp(t), 3);
const eio = t => { t = clamp(t); return t < .5 ? 4 * t * t * t : 1 - Math.pow(-2 * t + 2, 3) / 2; };
const lerp = (a, b, t) => a + (b - a) * t;
const back = t => { t = clamp(t); const c = 1.7; return 1 + (c + 1) * Math.pow(t - 1, 3) + c * Math.pow(t - 1, 2); };
function rng(seed) { return () => { seed |= 0; seed = seed + 0x6D2B79F5 | 0; let t = Math.imul(seed ^ seed >>> 15, 1 | seed); t = t + Math.imul(t ^ t >>> 7, 61 | t) ^ t; return ((t ^ t >>> 14) >>> 0) / 4294967296; }; }
const PI = Math.PI, TAU = PI * 2;

// ---------- primitives ----------
function lg(x0, y0, x1, y1, stops) { const g = X.createLinearGradient(x0, y0, x1, y1); stops.forEach((c, i) => g.addColorStop(i / (stops.length - 1), c)); return g; }
function rg(x, y, r0, r1, stops) { const g = X.createRadialGradient(x, y, r0, x, y, r1); stops.forEach((c, i) => g.addColorStop(i / (stops.length - 1), c)); return g; }
function circ(x, y, r, f) { X.beginPath(); X.arc(x, y, Math.max(r, 0.01), 0, TAU); X.fillStyle = f; X.fill(); }
function ell(x, y, rx, ry, f, rot = 0) { X.beginPath(); X.ellipse(x, y, Math.max(rx, .01), Math.max(ry, .01), rot, 0, TAU); X.fillStyle = f; X.fill(); }
function rect(x, y, w, h, f) { X.fillStyle = f; X.fillRect(x, y, w, h); }
function rrect(x, y, w, h, r, f) { X.beginPath(); X.roundRect(x, y, w, h, r); X.fillStyle = f; X.fill(); }
function line(x0, y0, x1, y1, c, w) { X.beginPath(); X.moveTo(x0, y0); X.lineTo(x1, y1); X.strokeStyle = c; X.lineWidth = w; X.lineCap = 'round'; X.stroke(); }
function poly(pts, f, s, w) { X.beginPath(); pts.forEach((p, i) => i ? X.lineTo(p[0], p[1]) : X.moveTo(p[0], p[1])); X.closePath(); if (f) { X.fillStyle = f; X.fill(); } if (s) { X.strokeStyle = s; X.lineWidth = w || 2; X.stroke(); } }
function alpha(a, fn) { X.save(); X.globalAlpha *= a; fn(); X.restore(); }

// ---------- text ----------
function font(o, s) { return `${o.style || 'normal'} ${o.weight || 400} ${s}px ${o.font || 'Poppins'}, sans-serif`; }
function text(str, x, y, o) {
  if (!str) return;
  X.save(); X.globalAlpha *= (o.a ?? 1);
  let s = o.size; X.font = font(o, s);
  if (o.max) { const w = X.measureText(str).width; if (w > o.max) { s *= o.max / w; X.font = font(o, s); } }
  X.textAlign = o.align || 'center'; X.textBaseline = 'middle';
  if (o.scale && o.scale !== 1) { X.translate(x, y); X.scale(o.scale, o.scale); x = 0; y = 0; }
  if (o.glow) { X.shadowColor = o.glow; X.shadowBlur = o.blur || 18; }
  if (o.stroke) { X.lineJoin = 'round'; X.lineWidth = o.sw || 8; X.strokeStyle = o.stroke; X.strokeText(str, x, y); }
  X.fillStyle = o.color || '#222'; X.fillText(str, x, y);
  X.restore();
}
function wrap(str, o, max) {
  X.save(); X.font = font(o, o.size);
  const out = [];
  String(str || '').split('\n').forEach(par => {
    let cur = '';
    par.split(/\s+/).filter(Boolean).forEach(w => {
      const t = cur ? cur + ' ' + w : w;
      if (X.measureText(t).width > max && cur) { out.push(cur); cur = w; } else cur = t;
    });
    out.push(cur);
  });
  X.restore();
  return out.filter((l, i, a) => l || a.length === 1);
}
const rev = (lt, d, dur = .7) => ease((lt - d) / dur);
function fitIn(str, y, o, lt, d) { textIn(str, 540, y, { ...o, max: Math.min(o.max || 9e9, fitW(y, o.size)) }, lt, d); }
function textIn(str, x, y, o, lt, d) { const a = rev(lt, d); if (a <= 0) return; text(str, x, y + (1 - a) * 26, { ...o, a: (o.a ?? 1) * a }); }
function titleIn(str, x, y, o, lt, d) {
  const a = rev(lt, d, .9); if (a <= 0) return;
  text(str, x, y, { ...o, a, scale: lerp(.78, 1, back((lt - d) / .9)) });
  // sparkle sweep across the title once it lands
  const p = (lt - d - .7) / 1.1;
  if (p > 0 && p < 1) { const sx = x - 260 + p * 520; star(sx, y - 30 + Math.sin(p * 9) * 16, 22 * (1 - Math.abs(p - .5) * 2), '#fff8d0'); }
}

// ---------- ornaments ----------
function star(x, y, r, c) {
  if (r <= 0) return;
  X.save(); X.translate(x, y); X.beginPath();
  for (let i = 0; i < 8; i++) { const rr = i % 2 ? r * .22 : r; const a = i * PI / 4; X.lineTo(Math.cos(a) * rr, Math.sin(a) * rr); }
  X.closePath(); X.fillStyle = c; X.shadowColor = c; X.shadowBlur = r; X.fill(); X.restore();
}
function sparkles(t, n, seed, box, c = '#fff6c8', size = 10) {
  const r = rng(seed);
  for (let i = 0; i < n; i++) {
    const x = box[0] + r() * (box[2] - box[0]), y = box[1] + r() * (box[3] - box[1]);
    const ph = r() * TAU, sp = 1.5 + r() * 2.5;
    const k = Math.pow(Math.max(0, Math.sin(t * sp + ph)), 6);
    if (k > .02) star(x, y, size * (.4 + r() * .8) * k, c);
  }
}
function marigold(x, y, r, c1 = '#f59e0b', c2 = '#fbbf24') {
  circ(x, y, r, c1);
  circ(x - r * .2, y - r * .25, r * .62, c2);
  circ(x - r * .3, y - r * .35, r * .22, 'rgba(255,255,255,.35)');
}
function rose(x, y, r, c = '#f28ca5') {
  circ(x, y, r, c);
  X.save(); X.strokeStyle = 'rgba(120,20,50,.35)'; X.lineWidth = Math.max(1, r * .12);
  for (let k = 0; k < 3; k++) { X.beginPath(); X.arc(x + k * r * .06, y - k * r * .05, r * (.75 - k * .22), k, k + 4.2); X.stroke(); }
  X.restore();
  circ(x - r * .3, y - r * .35, r * .2, 'rgba(255,255,255,.35)');
}
function leaf(x, y, l, w, rot, c = '#3f8a3a') {
  X.save(); X.translate(x, y); X.rotate(rot);
  X.beginPath(); X.moveTo(0, 0); X.quadraticCurveTo(l * .5, -w, l, 0); X.quadraticCurveTo(l * .5, w, 0, 0);
  X.fillStyle = c; X.fill();
  X.strokeStyle = 'rgba(255,255,255,.25)'; X.lineWidth = 1.5; X.beginPath(); X.moveTo(0, 0); X.lineTo(l * .9, 0); X.stroke();
  X.restore();
}
function bouquet(x, y, s, t, seed = 1, pal = ['#f28ca5', '#fff2f5', '#f59e0b', '#e8577a']) {
  const r = rng(seed);
  X.save(); X.translate(x, y); X.scale(s, s);
  for (let i = 0; i < 9; i++) leaf((r() - .5) * 120, (r() - .3) * 50, 70 + r() * 40, 18, -PI / 2 + (r() - .5) * 2.6 + Math.sin(t * 1.2 + i) * .03, i % 2 ? '#3f8a3a' : '#2f6e2e');
  for (let i = 0; i < 14; i++) {
    const a = r() * TAU, d = r() * 70, px = Math.cos(a) * d * 1.3, py = Math.sin(a) * d * .7 - 10, rr = 16 + r() * 14, c = pal[(r() * pal.length) | 0];
    if (c === '#f59e0b') marigold(px, py, rr); else rose(px, py, rr, c);
  }
  X.restore();
}
function strand(x, y0, y1, t, ph = 0, r = 13) {
  for (let y = y0, i = 0; y < y1; y += r * 1.55, i++) {
    const sw = Math.sin(t * 1.3 + ph + y * .004) * (y - y0) * .012;
    marigold(x + sw, y, r, i % 2 ? '#f59e0b' : '#f97316', i % 2 ? '#fbbf24' : '#fb923c');
  }
}
function swag(x0, x1, y, sag, t, r = 12, ph = 0) {
  const n = Math.max(6, Math.round((x1 - x0) / (r * 1.6)));
  for (let i = 0; i <= n; i++) {
    const u = i / n, x = lerp(x0, x1, u), yy = y + Math.sin(u * PI) * sag * (1 + Math.sin(t * 1.4 + ph) * .03);
    marigold(x, yy, r, i % 2 ? '#f59e0b' : '#f97316', i % 2 ? '#fbbf24' : '#fb923c');
  }
}
function lantern(x, y0, len, s, t, ph = 0) {
  X.save(); X.translate(x, y0); X.rotate(Math.sin(t * 1.6 + ph) * .07);
  line(0, 0, 0, len, '#8a6a2a', 3 * s);
  X.translate(0, len);
  const g = rg(0, 50 * s, 4, 150 * s, ['rgba(255,214,120,.55)', 'rgba(255,190,90,0)']);
  circ(0, 50 * s, 150 * s, g);
  poly([[-26 * s, 0], [26 * s, 0], [40 * s, 22 * s], [-40 * s, 22 * s]], '#c9962b');
  rrect(-34 * s, 22 * s, 68 * s, 64 * s, 10 * s, rg(0, 54 * s, 4, 50 * s, ['#fff3c4', '#ffb84d', '#d9822b']));
  for (let k = -1; k <= 1; k++) line(k * 16 * s, 24 * s, k * 16 * s, 84 * s, 'rgba(140,90,20,.6)', 2.5 * s);
  poly([[-40 * s, 86 * s], [40 * s, 86 * s], [24 * s, 104 * s], [-24 * s, 104 * s]], '#c9962b');
  line(0, 104 * s, 0, 126 * s, '#c9962b', 4 * s); circ(0, 130 * s, 6 * s, '#e0b049');
  X.restore();
}
function bell(x, y, s, t, ph) {
  X.save(); X.translate(x, y); X.rotate(Math.sin(t * 2.2 + ph) * .12);
  line(0, 0, 0, 30 * s, '#8a6a2a', 2 * s);
  X.beginPath(); X.moveTo(-16 * s, 62 * s); X.quadraticCurveTo(-16 * s, 30 * s, 0, 30 * s); X.quadraticCurveTo(16 * s, 30 * s, 16 * s, 62 * s); X.closePath();
  X.fillStyle = lg(-16 * s, 0, 16 * s, 0, ['#a87a22', '#f3d27a', '#a87a22']); X.fill();
  circ(0, 64 * s, 5 * s, '#a87a22');
  X.restore();
}
function petals(t, n, seed, cols = ['#f28ca5', '#e8577a', '#f59e0b', '#fff2f5']) {
  const r = rng(seed);
  for (let i = 0; i < n; i++) {
    const sp = 70 + r() * 90, x0 = r() * W, ph = r() * TAU, off = r() * (H + 200);
    const y = (off + t * sp) % (H + 200) - 100;
    const x = x0 + Math.sin(t * .9 + ph) * 60;
    ell(x, y, 13, 7, cols[i % cols.length], t * 2 + ph);
  }
}
function clouds(t, seed, n, y0, y1, a = .85, c = '#fff') {
  const r = rng(seed);
  for (let i = 0; i < n; i++) {
    const s = .6 + r() * .9, y = y0 + r() * (y1 - y0), x = ((r() * 1400 + t * (8 + r() * 10)) % 1500) - 200;
    alpha(a, () => { for (let k = 0; k < 5; k++) circ(x + (k - 2) * 46 * s, y - Math.sin(k / 4 * PI) * 30 * s, (36 + Math.sin(k * 2.1) * 10) * s, c); });
  }
}

// ---------- arch frame (Mughal cusped arch, ivory with gold) ----------
const A = { x0: 110, ys: 700, yt: 130 };
// half-width of the arch opening at height y, used to keep every line inside it
function archHalf(y) { if (y >= A.ys) return 540 - A.x0; const th = Math.asin(clamp((A.ys - y) / (A.ys - A.yt))); return (540 - A.x0) * Math.cos(th); }
function fitW(y, size) {
  const top = y - size * .45, bot = y + size * .45;
  let h = Math.min(archHalf(top), archHalf(bot)) - 44;
  if (bot > 590 && top < 800) h = Math.min(h, 540 - 205); // clear the flower bunches at the springline
  return Math.max(240, 2 * h);
}
function archPath(p, inset = 0) {
  const x0 = A.x0 - inset, x1 = W - A.x0 + inset, ys = A.ys, yt = A.yt - inset, cx = 540, n = 8;
  const L = [];
  for (let i = 0; i <= n; i++) { const th = i / n * PI / 2; L.push([x0 + (cx - x0) * (1 - Math.cos(th)), ys - (ys - yt) * Math.sin(th)]); }
  const Rr = L.slice().reverse().map(([x, y]) => [2 * cx - x, y]);
  const pts = L.concat(Rr.slice(1));
  p.moveTo(x0, H + 20); p.lineTo(x0, ys);
  for (let i = 0; i < pts.length - 1; i++) {
    const [ax, ay] = pts[i], [bx, by] = pts[i + 1];
    const mx = (ax + bx) / 2, my = (ay + by) / 2; let nx = mx - cx, ny = my - ys; const d = Math.hypot(nx, ny) || 1;
    p.quadraticCurveTo(mx + nx / d * 30, my + ny / d * 30, bx, by);
  }
  p.lineTo(x1, H + 20);
}
function arch(t, opts = {}) {
  const wall = new Path2D(); wall.rect(0, 0, W, H); archPath(wall); wall.closePath();
  X.fillStyle = lg(0, 0, W, 0, ['#e9d8b8', '#fbf3e2', '#f7ecd6', '#fbf3e2', '#e9d8b8']); X.fill(wall, 'evenodd');
  // carved filigree in the spandrels
  X.save(); X.clip(wall, 'evenodd');
  X.strokeStyle = 'rgba(176,128,42,.75)'; X.lineWidth = 4;
  for (const sx of [1, -1]) {
    for (let k = 0; k < 7; k++) {
      const cx = 540 + sx * (150 + k * 52), cy = 60 + Math.abs(k - 3) * 22 + (k > 4 ? (k - 4) * 70 : 0);
      X.beginPath(); X.arc(cx, cy, 20 + (k % 3) * 6, 0, TAU * .8); X.stroke();
      X.beginPath(); X.arc(cx + sx * 18, cy + 22, 10, PI, TAU * 1.2); X.stroke();
    }
  }
  // fluted columns
  for (const cx of [52, 1028]) {
    rect(cx - 40, 700, 80, H - 700, lg(cx - 40, 0, cx + 40, 0, ['#e2cda5', '#fff8ea', '#e2cda5']));
    for (let k = -1; k <= 1; k++) line(cx + k * 18, 740, cx + k * 18, H, 'rgba(176,128,42,.35)', 3);
    rect(cx - 52, 680, 104, 28, lg(0, 680, 0, 708, ['#f3d27a', '#b8862b']));
  }
  X.restore();
  // gold trims along the opening
  const o1 = new Path2D(); archPath(o1);
  const o2 = new Path2D(); archPath(o2, 22);
  X.lineJoin = 'round';
  X.strokeStyle = lg(0, 160, 0, 900, ['#f6dc8c', '#b8862b', '#f3d27a']); X.lineWidth = 12; X.stroke(o1);
  X.strokeStyle = 'rgba(184,134,43,.8)'; X.lineWidth = 4; X.stroke(o2);
  // finial at the apex
  circ(540, 98, 15, '#e0b049'); poly([[540, 56], [551, 88], [529, 88]], '#e0b049');
  if (opts.garlands !== false) {
    strand(110, 690, 1500, t, 0, 14); strand(970, 690, 1500, t, 1.7, 14);
    bouquet(108, 668, .62, t, 3); bouquet(972, 668, .62, t, 4);
    bouquet(100, 1580, 1.05, t, 5); bouquet(980, 1580, 1.05, t, 6);
  }
}
function skyIn(top, bot) { rect(0, 0, W, H, lg(0, 0, 0, 1300, [top, bot])); }

// ---------- characters ----------
const SKIN = '#f1c09a', SKIN_D = '#d99a72', HAIR = '#2b1a14';
function ik(sx, sy, hx, hy, l1, l2, out) {
  let dx = hx - sx, dy = hy - sy; let d = Math.hypot(dx, dy); const dd = clamp(d, 1, l1 + l2 - .5);
  const a = Math.atan2(dy, dx), c = clamp((l1 * l1 + dd * dd - l2 * l2) / (2 * l1 * dd), -1, 1), b = Math.acos(c);
  const e1 = [sx + Math.cos(a + b) * l1, sy + Math.sin(a + b) * l1], e2 = [sx + Math.cos(a - b) * l1, sy + Math.sin(a - b) * l1];
  const e = (e1[0] * out > e2[0] * out) ? e1 : e2;
  return [e, [sx + Math.cos(a) * dd, sy + Math.sin(a) * dd]];
}
function blinkAt(t, seed) { const p = (t + seed * 1.37) % 3.4; return p < .12; }

/* p: {kind:'groom'|'bride', x, y, s, t, wear, trim, lower, blouse, bridal, veil, garland, seated, hands:[[lx,ly],[rx,ry]], tilt, mouth, look, seed, flip, bob, twirl, leaves, sleeveless} */
function person(p) {
  const g = p.kind === 'groom';
  ell(p.x, p.y - 4 * p.s, (p.seated ? 175 : 120) * p.s, 20 * p.s, 'rgba(70,35,20,.18)');
  X.save(); X.translate(p.x, p.y - (p.bob || 0)); X.scale(p.s, p.s); if (p.tilt) X.rotate(p.tilt);
  const hipY = p.seated ? -120 : -270, shY = hipY - 200, hy = shY - 92, hr = 74;
  const wear = p.wear, trim = p.trim || '#d4a017';
  const t = p.t;
  // ----- hair / veil behind
  if (!g && p.veil) {
    X.beginPath(); X.moveTo(-96, shY + 70); X.quadraticCurveTo(-120, hy - 120, 0, hy - 112); X.quadraticCurveTo(120, hy - 120, 96, shY + 70); X.closePath();
    X.fillStyle = p.veil; X.fill(); X.strokeStyle = trim; X.lineWidth = 8; X.stroke();
  } else if (!g) {
    X.beginPath(); X.moveTo(-70, hy); X.quadraticCurveTo(-92, shY + 90, -60, shY + 150); X.lineTo(60, shY + 150); X.quadraticCurveTo(92, shY + 90, 70, hy); X.closePath();
    X.fillStyle = HAIR; X.fill();
  }
  // ----- pallu falling behind the left shoulder
  if (!g) {
    const sw = Math.sin(t * 1.8 + (p.seed || 0)) * 14 + (p.twirl || 0) * 60;
    X.beginPath(); X.moveTo(-58, shY + 6); X.bezierCurveTo(-120 - sw, shY + 90, -130 - sw, hipY + 60, -112 - sw, (p.seated ? -20 : hipY + 170));
    X.lineTo(-70 - sw * .5, (p.seated ? -30 : hipY + 160)); X.quadraticCurveTo(-80, shY + 120, -40, shY + 20); X.closePath();
    X.fillStyle = wear; X.fill(); X.strokeStyle = trim; X.lineWidth = 7; X.stroke();
  }
  // ----- lower body
  if (p.seated) {
    const lc = g ? (p.lower || '#fbf8ef') : wear;
    ell(0, -56, 132, 52, lc);
    X.strokeStyle = g ? 'rgba(0,0,0,.08)' : trim; X.lineWidth = g ? 3 : 9;
    X.beginPath(); X.ellipse(0, -56, 132, 52, 0, .15, PI - .15); X.stroke();
    ell(-60, -14, 26, 12, g ? SKIN : '#e04a3a'); ell(60, -14, 26, 12, g ? SKIN : '#e04a3a');
  } else if (g) {
    if (p.lower === 'pants' || p.pants) {
      const pc = p.pantsColor || '#f6f1e4';
      rrect(-50, hipY, 46, -hipY - 14, 18, pc); rrect(4, hipY, 46, -hipY - 14, 18, pc);
    } else {
      X.beginPath(); X.moveTo(-62, hipY); X.quadraticCurveTo(-80, -120, -82, -16); X.lineTo(82, -16); X.quadraticCurveTo(80, -120, 62, hipY); X.closePath();
      X.fillStyle = p.lower || '#fbf8ef'; X.fill();
      X.strokeStyle = 'rgba(150,130,100,.35)'; X.lineWidth = 3;
      for (let k = -2; k <= 2; k++) { X.beginPath(); X.moveTo(k * 8, hipY + 20); X.lineTo(k * 14, -20); X.stroke(); }
    }
    ell(-32, -8, 36, 14, '#6b3d22'); ell(32, -8, 36, 14, '#6b3d22');
  } else {
    const fl = (p.twirl || 0) * 50;
    ell(-30, -8, 24, 10, '#e04a3a'); ell(30, -8, 24, 10, '#e04a3a');
    X.beginPath(); X.moveTo(-54, hipY); X.quadraticCurveTo(-92 - fl, -110, -104 - fl, -14); X.quadraticCurveTo(0, 4, 104 + fl, -14); X.quadraticCurveTo(92 + fl, -110, 54, hipY); X.closePath();
    X.fillStyle = wear; X.fill();
    // border band
    X.save(); X.clip();
    X.beginPath(); X.moveTo(-120 - fl, -44); X.quadraticCurveTo(0, -26, 120 + fl, -44); X.lineTo(120 + fl, 10); X.lineTo(-120 - fl, 10); X.closePath(); X.fillStyle = trim; X.fill();
    for (let k = -4; k <= 4; k++) circ(k * 22, -30, 4, 'rgba(255,255,255,.55)');
    // butis
    const r = rng(9); for (let k = 0; k < 16; k++) circ(-90 + r() * 180, hipY + 30 + r() * (-hipY - 90), 4, 'rgba(255,225,140,.7)');
    X.strokeStyle = 'rgba(0,0,0,.12)'; X.lineWidth = 3;
    for (let k = 0; k < 5; k++) { X.beginPath(); X.moveTo(8 + k * 9, hipY + 40); X.lineTo(10 + k * 16, -40); X.stroke(); }
    X.restore();
  }
  // ----- torso
  if (g) {
    const hem = p.seated ? hipY + 20 : hipY + (p.long ? 150 : 70);
    X.beginPath(); X.moveTo(-70, shY); X.quadraticCurveTo(-78, shY + 100, -80, hem); X.lineTo(80, hem); X.quadraticCurveTo(78, shY + 100, 70, shY); X.quadraticCurveTo(0, shY - 22, -70, shY); X.closePath();
    X.fillStyle = wear; X.fill();
    if (p.long || p.trimmed) { X.strokeStyle = trim; X.lineWidth = 8; X.stroke(); line(0, shY + 4, 0, hem, trim, 6); }
    else line(0, shY + 4, 0, shY + 110, 'rgba(0,0,0,.12)', 3);
    for (let k = 0; k < 4; k++) circ(6, shY + 22 + k * 24, 4.5, trim);
    if (p.stole) { X.beginPath(); X.moveTo(-60, shY + 2); X.quadraticCurveTo(-20, shY + 120, 40, hipY + 40); X.lineTo(64, hipY + 30); X.quadraticCurveTo(10, shY + 100, -36, shY - 4); X.closePath(); X.fillStyle = p.stole; X.fill(); }
  } else {
    X.beginPath(); X.moveTo(-60, shY); X.quadraticCurveTo(-64, shY + 110, -50, hipY + 4); X.lineTo(50, hipY + 4); X.quadraticCurveTo(64, shY + 110, 60, shY); X.quadraticCurveTo(0, shY - 18, -60, shY); X.closePath();
    X.fillStyle = p.blouse || wear; X.fill();
    // pallu across the chest
    X.beginPath(); X.moveTo(-62, shY - 2); X.lineTo(-16, shY - 10); X.quadraticCurveTo(30, shY + 110, 58, hipY + 30); X.lineTo(10, hipY + 34); X.quadraticCurveTo(-20, shY + 110, -62, shY + 40); X.closePath();
    X.fillStyle = wear; X.fill(); X.strokeStyle = trim; X.lineWidth = 7; X.stroke();
  }
  // ----- neck + garland
  rrect(-17, shY - 30, 34, 36, 10, SKIN_D);
  if (!g && !p.garland) { X.beginPath(); X.arc(0, shY - 6, 30, .2, PI - .2); X.strokeStyle = '#e0b049'; X.lineWidth = 6; X.stroke(); circ(0, shY + 26, 7, '#c8102e'); }
  // ----- arms (behind head drawing but in front of body)
  const hands = p.hands || [[-84, hipY + 40], [84, hipY + 40]];
  [[-1, hands[0]], [1, hands[1]]].forEach(([sd, h]) => {
    const sx = sd * 62, sy = shY + 22;
    const [e, hnd] = ik(sx, sy, h[0], h[1], 112, 108, sd);
    const sleeve = g ? wear : (p.blouse || wear);
    line(sx, sy, e[0], e[1], sleeve, 34);
    line(e[0], e[1], hnd[0], hnd[1], g ? sleeve : SKIN, g ? 30 : 24);
    if (!g) { // shakha-pola bangles
      const bx = lerp(e[0], hnd[0], .78), by = lerp(e[1], hnd[1], .78);
      circ(bx, by, 15, '#fffdf5'); circ(lerp(e[0], hnd[0], .68), lerp(e[1], hnd[1], .68), 14, '#c8102e');
    }
    circ(hnd[0], hnd[1], 17, SKIN);
    if (p.hennaHands) circ(hnd[0], hnd[1], 9, '#a5452a');
  });
  if (p.garland) {
    for (let k = 0; k <= 16; k++) { const a = PI * (k / 16); const gx = -Math.cos(a) * 58, gy = shY - 8 + Math.sin(a) * 175; circ(gx, gy, 11, k % 2 ? '#fffdf5' : (p.garland === true ? '#e8577a' : p.garland)); }
  }
  // ----- head
  const lk = (p.look || 0) * 10;
  circ(-hr + 4, hy + 8, 15, SKIN_D); circ(hr - 4, hy + 8, 15, SKIN_D);
  ell(0, hy, hr, hr + 4, SKIN);
  // hair
  X.beginPath();
  if (g) {
    X.moveTo(-hr - 4, hy + 8); X.bezierCurveTo(-hr - 14, hy - 104, hr + 14, hy - 104, hr + 4, hy + 8);
    X.quadraticCurveTo(hr - 2, hy - 34, 34, hy - 44); X.quadraticCurveTo(0, hy - 30, -22, hy - 52); X.quadraticCurveTo(-hr + 2, hy - 34, -hr - 4, hy + 8);
  } else {
    X.moveTo(-hr - 4, hy + 16); X.bezierCurveTo(-hr - 14, hy - 104, hr + 14, hy - 104, hr + 4, hy + 16);
    X.quadraticCurveTo(hr - 6, hy - 40, 4, hy - 56); X.lineTo(-4, hy - 56); X.quadraticCurveTo(-hr + 6, hy - 40, -hr - 4, hy + 16);
  }
  X.fillStyle = HAIR; X.fill();
  if (!g && p.sindoor) line(0, hy - 78, 0, hy - 56, '#d0102a', 5);
  // face
  const blink = blinkAt(t, p.seed || 0) || p.eyesClosed;
  for (const sd of [-1, 1]) {
    const ex = sd * 27 + lk, ey = hy + 8;
    if (blink) { X.beginPath(); X.arc(ex, ey - 2, 10, .2, PI - .2); X.strokeStyle = '#2b1a14'; X.lineWidth = 4; X.stroke(); }
    else { ell(ex, ey, 10, 13, '#2b1a14'); circ(ex + 3, ey - 5, 3.6, '#fff'); if (!g) { line(ex + sd * 8, ey - 10, ex + sd * 15, ey - 16, '#2b1a14', 2.5); } }
    X.beginPath(); X.moveTo(ex - 13, hy - 18); X.quadraticCurveTo(ex, hy - 26 - (p.brow || 0), ex + 13, hy - 18); X.strokeStyle = '#3a2418'; X.lineWidth = 4; X.stroke();
    alpha(.35, () => ell(sd * 46 + lk * .5, hy + 34, 14, 9, '#ff7f8a'));
  }
  X.beginPath(); X.arc(lk * .7, hy + 26, 6, .3, PI - .3); X.strokeStyle = SKIN_D; X.lineWidth = 3; X.stroke();
  if (p.mouth === 'open') { X.beginPath(); X.ellipse(lk * .6, hy + 46, 16, 12, 0, 0, PI); X.fillStyle = '#9a2a2a'; X.fill(); ell(lk * .6, hy + 52, 8, 4, '#e06a6a'); }
  else { X.beginPath(); X.arc(lk * .6, hy + 36, 16, .35, PI - .35); X.strokeStyle = '#a0403a'; X.lineWidth = 4.5; X.stroke(); }
  // bride details
  if (!g) {
    circ(lk * .3, hy - 34, 6.5, '#d0102a');
    X.beginPath(); X.arc(16 + lk * .7, hy + 28, 8, -.5, PI * 1.6); X.strokeStyle = '#e0b049'; X.lineWidth = 2.5; X.stroke();
    for (const sd of [-1, 1]) { circ(sd * (hr - 2), hy + 30, 7, '#e0b049'); poly([[sd * (hr - 2) - 8, hy + 36], [sd * (hr - 2) + 8, hy + 36], [sd * (hr - 2), hy + 56]], '#e0b049'); }
    if (!p.veil && !p.bridal) { circ(hr - 6, hy - 40, 18, '#fffdf5'); circ(hr + 6, hy - 30, 12, '#fffdf5'); }
  }
  if (p.bridal) {
    // chandan dots above the brows
    for (const sd of [-1, 1]) for (let k = 0; k < 6; k++) { const a = PI + .25 + k * .5; circ(sd * 27 + Math.cos(a) * 22 * sd + lk, hy - 22 + Math.sin(a) * 10 - 8, 3, '#fff'); }
    if (g) {
      // topor
      X.beginPath(); X.moveTo(-58, hy - 56); X.quadraticCurveTo(-46, hy - 190, 0, hy - 290); X.quadraticCurveTo(46, hy - 190, 58, hy - 56); X.closePath();
      X.fillStyle = lg(-58, 0, 58, 0, ['#e9e4d6', '#fffef8', '#e9e4d6']); X.fill();
      for (let k = 0; k < 7; k++) circ(-48 + k * 16, hy - 60, 8, '#fffef8');
      for (let k = 1; k < 6; k++) { const yy = hy - 60 - k * 40, ww = 50 * (1 - k / 7); line(-ww, yy, ww, yy, 'rgba(201,150,43,.8)', 3); circ(0, yy - 18, 5, '#e0b049'); }
      circ(0, hy - 292, 9, '#e0b049');
    } else {
      // mukut
      X.beginPath(); X.moveTo(-70, hy - 50);
      for (let k = 0; k <= 8; k++) { const a = PI + k / 8 * PI; X.lineTo(Math.cos(a) * 80, hy - 40 + Math.sin(a) * (k % 2 ? 110 : 80)); }
      X.closePath(); X.fillStyle = '#fffef8'; X.fill(); X.strokeStyle = '#e0b049'; X.lineWidth = 4; X.stroke();
      for (let k = 0; k < 5; k++) circ(-40 + k * 20, hy - 70, 6, '#e0b049');
      circ(0, hy - 120, 10, '#c8102e');
    }
  }
  // betel leaves held over the face (shubho drishti)
  if (p.leaves) {
    const k = p.leaves; // 0 = down, 1 = covering
    const ly = lerp(hy + 150, hy + 8, k);
    for (const sd of [-1, 1]) {
      X.save(); X.translate(sd * lerp(46, 28, k), ly); X.rotate(sd * lerp(.6, .12, k));
      X.beginPath(); X.moveTo(0, 60); X.bezierCurveTo(-70, 10, -54, -62, 0, -38); X.bezierCurveTo(54, -62, 70, 10, 0, 60);
      X.fillStyle = '#3f9a3a'; X.fill(); X.strokeStyle = '#2f7a2e'; X.lineWidth = 3; X.stroke(); line(0, -36, 0, 56, 'rgba(255,255,255,.35)', 2.5);
      X.restore();
    }
  }
  X.restore();
}

// ---------- props ----------
function flame(x, y, s, t, seed = 0) {
  const f = 1 + Math.sin(t * 17 + seed) * .08 + Math.sin(t * 29 + seed) * .05;
  X.save(); X.translate(x, y); X.scale(s, s * f);
  circ(0, -20, 60, rg(0, -20, 2, 60, ['rgba(255,200,90,.55)', 'rgba(255,160,60,0)']));
  X.beginPath(); X.moveTo(0, -56); X.bezierCurveTo(22, -20, 18, 6, 0, 8); X.bezierCurveTo(-18, 6, -22, -20, 0, -56); X.fillStyle = '#ff9d1c'; X.fill();
  X.beginPath(); X.moveTo(0, -34); X.bezierCurveTo(10, -14, 9, 4, 0, 6); X.bezierCurveTo(-9, 4, -10, -14, 0, -34); X.fillStyle = '#fff1a8'; X.fill();
  X.restore();
}
function diya(x, y, s, t, seed) {
  X.save(); X.translate(x, y); X.scale(s, s);
  X.beginPath(); X.moveTo(-40, 0); X.quadraticCurveTo(0, 44, 40, 0); X.quadraticCurveTo(10, -8, -40, 0); X.fillStyle = lg(-40, 0, 40, 0, ['#9c5a1c', '#e0a24a', '#9c5a1c']); X.fill();
  X.restore(); flame(x + 26 * s, y - 4 * s, .5 * s, t, seed);
}
function brassPot(x, y, s, t) {
  X.save(); X.translate(x, y); X.scale(s, s);
  ell(0, -40, 46, 44, lg(-46, 0, 46, 0, ['#9c6a14', '#f3d27a', '#b8862b']));
  rect(-20, -96, 40, 20, '#c9962b'); ell(0, -96, 28, 8, '#e0b049');
  for (let k = -2; k <= 2; k++) leaf(0, -100, 64, 12, -PI / 2 + k * .38, k % 2 ? '#2f6e2e' : '#3f8a3a');
  ell(0, -118, 26, 30, '#7a4a22'); ell(0, -136, 12, 10, '#9c6a34');
  X.restore();
}
function palm(x, y, s, t, ph = 0) {
  X.save(); X.translate(x, y); X.scale(s, s);
  X.beginPath(); X.moveTo(-14, 0); X.quadraticCurveTo(10, -200, 30, -400); X.lineTo(44, -400); X.quadraticCurveTo(26, -200, 14, 0); X.fillStyle = '#8a5a34'; X.fill();
  for (let k = 0; k < 8; k++) leaf(36, -400, 220, 30, -PI / 2 + (k - 3.5) * .42 + Math.sin(t * 1.2 + ph + k) * .04, k % 2 ? '#2f7a3a' : '#3f9a4a');
  X.restore();
}
function banana(x, y, s, t) {
  X.save(); X.translate(x, y); X.scale(s, s);
  rect(-12, -330, 24, 330, '#6f9a3a');
  for (let k = 0; k < 6; k++) leaf(0, -330 + k * 18, 230, 46, -PI / 2 + (k - 2.5) * .5 + Math.sin(t + k) * .03, k % 2 ? '#3f8a3a' : '#5aa84a');
  X.restore();
}
function note(x, y, s, c, a) { alpha(a, () => { X.save(); X.translate(x, y); X.scale(s, s); circ(0, 0, 14, c); circ(40, -10, 14, c); line(12, 0, 12, -70, c, 6); line(52, -10, 52, -80, c, 6); line(12, -70, 52, -80, c, 10); X.restore(); }); }

// ---------- scenes ----------
function couplePos(p) { return Object.assign({ s: 1.3, seed: 1 }, p); }

const ART = {
  title(lt, d, S, sc) {
    skyIn('#7db7ef', '#fde6c8');
    circ(540, 980, 520, rg(540, 980, 10, 520, ['rgba(255,240,200,.9)', 'rgba(255,240,200,0)']));
    clouds(lt, 11, 6, 250, 760, .8);
    // distant palace
    X.fillStyle = '#f4eadb';
    for (const [cx, r] of [[540, 120], [380, 70], [700, 70], [260, 46], [820, 46]]) { X.beginPath(); X.arc(cx, 1020, r, PI, TAU); X.fill(); rect(cx - r, 1020, r * 2, 120, '#efe2cf'); poly([[cx - 6, 1020 - r - 50], [cx + 6, 1020 - r - 50], [cx, 1020 - r - 80]], '#e0b049'); }
    rect(200, 1080, 680, 80, '#efe2cf');
    // garden
    rect(0, 1130, W, H, lg(0, 1130, 0, H, ['#6fae5a', '#3f7d3a']));
    for (let k = 0; k < 12; k++) ell(k * 100 - 20, 1150, 80, 50, k % 2 ? '#3f8a3a' : '#2f6e2e');
    // path
    poly([[470, 1150], [610, 1150], [1000, H], [80, H]], lg(0, 1150, 0, H, ['#e9cfa8', '#c9a27a']));
    alpha(.85, () => { for (let r = 0; r < 9; r++) { const yy = 1220 + r * r * 9 + r * 40, ww = 90 + r * 60; for (let k = -3; k <= 3; k++) circ(540 + k * ww / 3, yy, 4 + r * .8, '#fff'); } });
    for (let k = 0; k < 8; k++) { bouquet(40 + k * 18, 1300 + k * 90, .55 + k * .1, lt, 20 + k); bouquet(1040 - k * 18, 1300 + k * 90, .55 + k * .1, lt, 40 + k); }
    // couple walking in from the sides, then greeting
    const wp = eio(lt / 3.6), walking = lt < 3.6, ph = lt * 6;
    const nm = ease((lt - 3.8) / .6);
    const gx = lerp(1250, 640, wp), bx = lerp(-170, 430, wp);
    const handsWalk = (sd) => [[-86 + Math.sin(ph) * 26 * sd, -230], [86 - Math.sin(ph) * 26 * sd, -230]];
    const namaste = [[-8, -385], [8, -385]];
    const mix = (a, b, k) => a.map((p, i) => [lerp(p[0], b[i][0], k), lerp(p[1], b[i][1], k)]);
    person(couplePos({ kind: 'bride', x: bx, y: 1800, s: 1.15, t: lt, wear: '#c8102e', trim: '#e0b049', blouse: '#a50d26', bridal: true, veil: '#d4142f', garland: true, bob: walking ? Math.abs(Math.sin(ph)) * 10 : 0, hands: mix(handsWalk(1), namaste, nm), seed: 2 }));
    person(couplePos({ kind: 'groom', x: gx, y: 1800, s: 1.15, t: lt, wear: '#f4ead2', trim: '#e0b049', bridal: true, garland: true, bob: walking ? Math.abs(Math.sin(ph + 1)) * 10 : 0, hands: mix(handsWalk(-1), namaste, nm), seed: 5 }));
    // drapes
    for (const sd of [-1, 1]) {
      X.save(); if (sd > 0) { X.translate(W, 0); X.scale(-1, 1); }
      X.beginPath(); X.moveTo(0, 0); X.lineTo(250, 0); X.quadraticCurveTo(150 + Math.sin(lt) * 6, 600, 120, 900); X.quadraticCurveTo(160, 1300, 230, H); X.lineTo(0, H); X.closePath();
      X.fillStyle = lg(0, 0, 250, 0, ['#efe6d6', '#fffaf0', '#e6dac4', '#fffaf0']); X.fill();
      X.strokeStyle = 'rgba(160,140,110,.25)'; X.lineWidth = 4; for (let k = 1; k < 5; k++) { X.beginPath(); X.moveTo(k * 48, 0); X.quadraticCurveTo(k * 30, 600, 100 + k * 8, 900); X.stroke(); }
      rrect(96, 880, 60, 40, 16, '#e0b049');
      X.restore();
    }
    swag(0, 360, 40, 150, lt, 14, 0); swag(360, 720, 40, 150, lt, 14, 1); swag(720, W, 40, 150, lt, 14, 2);
    lantern(210, 0, 260, 1.1, lt, 0); lantern(870, 0, 260, 1.1, lt, 1.3);
    for (const bx2 of [360, 720]) bell(bx2, 40, 1.3, lt, bx2);
    petals(lt, 22, 77);
    // titles
    titleIn(S.titleBn, 540, 470, { font: 'Galada', size: 220, color: '#c8102e', stroke: '#fff8ee', sw: 16, glow: 'rgba(224,176,73,.9)', blur: 24, max: 660 }, lt, .4);
    textIn(S.titleEn, 540, 650, { font: "'Playfair Display'", style: 'italic', weight: 600, size: 62, color: '#7a0c1c', stroke: 'rgba(255,250,241,.95)', sw: 10, max: 600 }, lt, 1.4);
    textIn(`${S.groom}  &  ${S.bride}`, 540, 760, { font: "'Playfair Display'", style: 'italic', weight: 700, size: 84, color: '#8a0f1d', stroke: 'rgba(255,250,241,.95)', sw: 12, max: 640 }, lt, 4.4);
  },

  scroll(lt, d, S, sc) {
    skyIn('#a9c8ec', '#fbe3c0');
    circ(540, 1100, 700, rg(540, 1100, 10, 700, ['rgba(255,236,190,.95)', 'rgba(255,236,190,0)']));
    clouds(lt, 31, 9, 900, 1500, .9, '#fff7ea');
    sparkles(lt, 40, 5, [150, 150, 930, 1700], '#fff6c8', 9);
    // floor
    rect(0, 1600, W, H, lg(0, 1600, 0, H, ['#fbf4e8', '#e9dcc6']));
    arch(lt);
    brassPot(110, 1720, 1.3, lt); brassPot(970, 1720, 1.3, lt);
    // scroll unroll
    const u = eio((lt - .35) / 2.2), top = 320, bot = lerp(top + 70, 1520, u);
    const x0 = 210, x1 = 870;
    X.save(); X.shadowColor = 'rgba(80,50,10,.25)'; X.shadowBlur = 30; X.shadowOffsetY = 12;
    rect(x0, top + 20, x1 - x0, bot - top - 20, lg(x0, 0, x1, 0, ['#e8cfa0', '#fbf0d8', '#f6e6c4', '#fbf0d8', '#e8cfa0']));
    X.restore();
    alpha(.25, () => { X.strokeStyle = '#b8862b'; X.lineWidth = 3; X.strokeRect(x0 + 24, top + 50, x1 - x0 - 48, Math.max(0, bot - top - 80)); });
    // text, revealed by the rod as it passes
    const lines = [];
    const add = (str, o, gap) => wrap(str, o, 560).forEach((l, i) => lines.push({ l, o, gap: i ? o.size * .3 : gap }));
    add(S.shloka, { font: 'Tiro Devanagari Sanskrit', size: 42, color: '#6e1414' }, 0);
    add(S.invite, { font: 'Poppins', weight: 600, size: 38, color: '#8a0f1d' }, 48);
    add(S.groomFull || S.groom, { font: "'Playfair Display'", weight: 700, size: 76, color: '#5e0a16' }, 52);
    if (S.groomOf) add(S.groomOf, { font: 'Poppins', weight: 500, size: 32, color: '#4a2a2e' }, 14);
    add(S.joiner, { font: "'Playfair Display'", style: 'italic', weight: 600, size: 54, color: '#9a1024' }, 40);
    add(S.brideFull || S.bride, { font: "'Playfair Display'", weight: 700, size: 76, color: '#5e0a16' }, 40);
    if (S.brideOf) add(S.brideOf, { font: 'Poppins', weight: 500, size: 32, color: '#4a2a2e' }, 14);
    let hTot = 0; lines.forEach(L => hTot += L.gap + L.o.size * 1.25);
    let y = top + 60 + Math.max(40, (1440 - top - 60 - hTot) / 2);
    lines.forEach((L, i) => {
      y += L.gap; const yy = y + L.o.size * .62; y += L.o.size * 1.25;
      const a = clamp((bot - yy - 40) / 70) * rev(lt, 1 + i * .18, .5);
      if (a > 0) text(L.l, 540, yy + (1 - a) * 12, { ...L.o, a, max: 580 });
    });
    // rods
    const rod = (yy) => {
      rect(x0 - 26, yy - 26, x1 - x0 + 52, 52, lg(0, yy - 26, 0, yy + 26, ['#d8bf90', '#fff6e0', '#e2cba0', '#b8955a']));
      for (const sx of [x0 - 34, x1 + 34]) { rrect(sx - 14, yy - 32, 28, 64, 8, lg(0, yy - 32, 0, yy + 32, ['#f3d27a', '#9c6a14'])); circ(sx + (sx < 540 ? -20 : 20), yy, 16, '#c9962b'); }
    };
    rod(top); rod(bot);
    const seal = (yy, sw) => {
      X.save(); X.translate(540, yy); X.rotate(Math.sin(lt * 2 + sw) * .06);
      for (let k = 0; k < 12; k++) circ(Math.cos(k * TAU / 12) * 30, Math.sin(k * TAU / 12) * 30, 12, '#c9962b');
      circ(0, 0, 32, lg(-30, -30, 30, 30, ['#f3d27a', '#9c6a14'])); circ(0, 0, 18, '#b8862b'); circ(0, 0, 9, '#f3d27a');
      for (const sx of [-12, 12]) { line(sx, 30, sx, 80, '#b8862b', 5); poly([[sx - 9, 80], [sx + 9, 80], [sx + 6, 120], [sx - 6, 120]], '#c9962b'); }
      X.restore();
    };
    seal(top + 4, 0); if (u > .02) seal(bot + 4, 1);
  },

  aiburobhat(lt, d, S, sc) {
    skyIn('#9fcdf5', '#fde7c6');
    clouds(lt, 41, 4, 260, 620);
    // decorated wall and cloth backdrop
    rect(100, 860, 880, 700, lg(0, 860, 0, 1560, ['#f7e0b4', '#efc48a']));
    rect(250, 900, 580, 520, '#c8102e');
    rect(270, 920, 540, 480, '#fbf4e4');
    X.save(); X.translate(540, 1150); X.rotate(lt * .08);
    for (let r = 0; r < 4; r++) for (let k = 0; k < 16; k++) { const a = k / 16 * TAU; ell(Math.cos(a) * (60 + r * 50), Math.sin(a) * (60 + r * 50), 18 - r * 2, 8, r % 2 ? '#c8102e' : '#e8a020', a); }
    circ(0, 0, 40, '#c8102e'); circ(0, 0, 22, '#fbf4e4');
    X.restore();
    swag(250, 830, 900, 70, lt, 12, 0);
    banana(200, 1560, 1.1, lt); banana(880, 1560, 1.1, lt);
    // red floor with alpona
    rect(0, 1500, W, H, lg(0, 1500, 0, H, ['#a8382a', '#7a2218']));
    alpha(.95, () => { for (let r = 0; r < 3; r++) { X.beginPath(); X.ellipse(540, 1760, 360 + r * 60, 110 + r * 22, 0, 0, TAU); X.setLineDash([6, 14]); X.strokeStyle = '#fff'; X.lineWidth = 6; X.stroke(); } X.setLineDash([]); });
    // the bride alone at her Aiburobhat
    const brHands = lt > 4.2 ? [[-8, -235], [8, -235]] : lt > 1.4 ? [[-70, -140], [lerp(70, 120, (Math.sin(lt * 2.4) + 1) / 2), lerp(-140, -100, (Math.sin(lt * 2.4) + 1) / 2)]] : [[-70, -140], [70, -140]];
    person(couplePos({ kind: 'bride', x: 540, y: 1650, s: 1.32, t: lt, seated: true, wear: '#fbf7ee', trim: '#c8102e', blouse: '#c8102e', hands: brHands, seed: 7, mouth: lt > 2 ? 'open' : '' }));
    // banana-leaf thalis
    for (const cx of [540]) {
      X.save(); X.translate(cx, 1800); X.scale(1.25, 1.25); X.rotate(-.08);
      X.beginPath(); X.ellipse(0, 0, 200, 64, 0, 0, TAU); X.fillStyle = '#3f9a3a'; X.fill(); line(-190, 0, 190, 0, '#2f7a2e', 4);
      X.restore();
      ell(cx - 60, 1786, 84, 38, '#fffdf5'); ell(cx - 70, 1772, 48, 20, '#ffffff');
      for (const [bx, c] of [[cx + 80, '#f2b705'], [cx + 160, '#e86a2a'], [cx - 190, '#f6eedd'], [cx + 30, '#7a9a3a']]) { ell(bx, 1800, 30, 14, '#c9962b'); ell(bx, 1794, 24, 9, c); }
      for (let k = 0; k < 3; k++) { const sx = cx - 80 + k * 26, a = .35 * (1 - ((lt * .6 + k * .3) % 1)); alpha(a, () => { X.beginPath(); for (let j = 0; j < 30; j++) { const yy = 1740 - j * 6 - ((lt * 40) % 40); X.lineTo(sx + Math.sin(j * .4 + lt * 3 + k) * 8, yy); } X.strokeStyle = '#fff'; X.lineWidth = 4; X.stroke(); }); }
    }
    diya(250, 1880, 1.2, lt, 1); diya(830, 1880, 1.2, lt, 2);
  },

  sangeet(lt, d, S, sc) {
    skyIn('#bcd6fb', '#f6d6ea');
    clouds(lt, 51, 4, 260, 620, .7);
    // stage backdrop with lights
    rect(100, 860, 880, 760, lg(0, 860, 0, 1620, ['#4a2a6a', '#8a3a7a']));
    for (let k = 0; k < 4; k++) {
      const y = 900 + k * 60;
      for (let j = 0; j <= 22; j++) { const x = 170 + j * 34, yy = y + Math.sin(j / 22 * PI) * 50; const on = Math.sin(lt * 4 + j + k * 2) > 0; circ(x, yy, on ? 9 : 6, on ? '#ffe28a' : '#c8a0d0'); if (on) circ(x, yy, 22, 'rgba(255,226,138,.2)'); }
    }
    // spotlights
    X.save(); X.globalCompositeOperation = 'lighter';
    for (const [sx, c, ph] of [[260, 'rgba(255,120,200,.22)', 0], [820, 'rgba(120,180,255,.22)', 1.4], [540, 'rgba(255,230,140,.18)', 2.6]]) {
      const ang = Math.sin(lt * .9 + ph) * .35; X.save(); X.translate(sx, 860); X.rotate(ang);
      X.beginPath(); X.moveTo(-20, 0); X.lineTo(20, 0); X.lineTo(220, 900); X.lineTo(-220, 900); X.closePath(); X.fillStyle = c; X.fill(); X.restore();
    }
    X.restore();
    // stage floor
    rect(0, 1560, W, H, lg(0, 1560, 0, H, ['#f2d7c8', '#d8a890']));
    alpha(.6, () => { X.beginPath(); X.ellipse(540, 1720, 380, 110, 0, 0, TAU); X.strokeStyle = '#fff'; X.lineWidth = 6; X.setLineDash([12, 12]); X.stroke(); X.setLineDash([]); });
    // dancing couple
    const b = (Math.sin(lt * 3.2) + 1) / 2, tw = Math.max(0, Math.sin(lt * 1.6)) ** 3;
    const gA = [[-150, -600], [110, -280]], gB = [[-110, -280], [150, -600]];
    const bA = [[-150, -560], [100, -300]], bB = [[-100, -300], [150, -560]];
    const mix = (A, B, k) => A.map((p, i) => [lerp(p[0], B[i][0], k), lerp(p[1], B[i][1], k)]);
    person(couplePos({ kind: 'groom', x: 380 + Math.sin(lt * 1.6) * 30, y: 1720, t: lt, wear: '#6b4fa0', trim: '#e0b049', pants: true, pantsColor: '#f6f1e4', long: true, hands: mix(gA, gB, b), tilt: (b - .5) * .1, bob: Math.abs(Math.sin(lt * 6.4)) * 12, seed: 3, mouth: 'open', stole: '#e0b049' }));
    person(couplePos({ kind: 'bride', x: 700 - Math.sin(lt * 1.6) * 30, y: 1720, t: lt, wear: '#e8789a', trim: '#e0b049', blouse: '#c84a72', hands: mix(bB, bA, b), tilt: (.5 - b) * .1, bob: Math.abs(Math.sin(lt * 6.4 + 1)) * 12, twirl: tw, seed: 8, mouth: 'open' }));
    // notes and confetti
    const r = rng(9);
    for (let k = 0; k < 10; k++) { const ph = r(), x = 200 + r() * 680, p = (lt * .35 + ph) % 1; note(x + Math.sin(lt * 2 + k) * 30, 1500 - p * 700, .8 + r() * .4, ['#ffe28a', '#ff9ad0', '#9ad0ff'][k % 3], Math.sin(p * PI)); }
    sparkles(lt, 30, 12, [160, 860, 920, 1600], '#fff3b0', 12);
  },

  haldi(lt, d, S, sc) {
    skyIn('#8cc4f2', '#fff0c8');
    clouds(lt, 61, 5, 240, 640);
    // marigold canopy
    rect(180, 880, 720, 640, lg(0, 880, 0, 1520, ['#fff2b0', '#ffd46a']));
    for (let k = 0; k < 13; k++) strand(200 + k * 56, 880, 1400 - (k % 3) * 60, lt, k, 11);
    swag(180, 900, 870, 60, lt, 14);
    palm(200, 1600, 1.1, lt, 0); palm(880, 1600, 1.1, lt, 1);
    rect(0, 1540, W, H, lg(0, 1540, 0, H, ['#f8e3a8', '#e8c070']));
    // the bride alone, laughing as she dabs haldi on her own cheek
    const dab = lt > 1.2 ? (Math.sin((lt - 1.2) * 3.4) + 1) / 2 : 0, laugh = lt > 1.6;
    const bs = 1.36, bx = 540, by = 1740;
    const cheekR = lt > 1.2 ? [lerp(78, 64, dab), lerp(-510, -528, dab)] : [84, -230];
    person(couplePos({ kind: 'bride', x: bx, y: by, s: bs, t: lt, wear: '#f4c430', trim: '#2e8b57', blouse: '#e8a317', hands: [[-118, -300], cheekR], seed: 9, mouth: laugh ? 'open' : '', eyesClosed: laugh && Math.sin(lt * 5) > .6, tilt: laugh ? Math.sin(lt * 6) * .025 : 0, bob: laugh ? Math.abs(Math.sin(lt * 6)) * 4 : 0 }));
    // small brass bowl of haldi in her left hand
    ell(bx - 118 * bs, by - 286 * bs, 46, 20, lg(bx - 170, 0, bx - 110, 0, ['#9c6a14', '#f3d27a', '#9c6a14'])); ell(bx - 118 * bs, by - 294 * bs, 38, 10, '#f2b705');
    if (lt > 1.8) alpha(ease(lt - 1.8), () => { ell(bx + 46 * bs, by - 528 * bs, 18, 12, '#f2b705'); ell(bx - 46 * bs, by - 528 * bs, 15, 10, 'rgba(242,183,5,.85)'); });
    // brass urli with haldi
    ell(540, 1840, 190, 54, lg(350, 0, 730, 0, ['#9c6a14', '#f3d27a', '#9c6a14'])); ell(540, 1826, 160, 36, '#f2b705');
    for (let k = 0; k < 10; k++) marigold(420 + k * 26, 1822 + Math.sin(k) * 8, 9);
    petals(lt, 18, 61, ['#f59e0b', '#fbbf24', '#f97316', '#fff1a8']);
  },

  wedding(lt, d, S, sc) {
    skyIn('#f6c890', '#ffe9c8');
    circ(540, 1000, 600, rg(540, 1000, 10, 600, ['rgba(255,226,170,.9)', 'rgba(255,226,170,0)']));
    clouds(lt, 71, 4, 260, 640, .7, '#fff3e0');
    // mandap
    rect(0, 1520, W, H, lg(0, 1520, 0, H, ['#fbf1e0', '#e8d2b0']));
    banana(220, 1560, 1.25, lt); banana(860, 1560, 1.25, lt);
    for (const cx of [270, 810]) rect(cx - 16, 900, 32, 680, lg(cx - 16, 0, cx + 16, 0, ['#c9962b', '#f6dc8c', '#c9962b']));
    poly([[220, 920], [860, 920], [760, 830], [320, 830]], '#c8102e');
    X.beginPath(); X.ellipse(540, 830, 230, 120, 0, PI, TAU); X.fillStyle = lg(0, 700, 0, 830, ['#fff8ea', '#f0dcb8']); X.fill();
    circ(540, 706, 18, '#e0b049');
    for (let k = 0; k < 6; k++) { X.beginPath(); X.moveTo(240 + k * 120, 920); X.quadraticCurveTo(300 + k * 120, 1000, 360 + k * 120, 920); X.strokeStyle = k % 2 ? '#c8102e' : '#fff'; X.lineWidth = 14; X.stroke(); }
    swag(230, 850, 925, 50, lt, 12);
    // alpona on floor
    alpha(.9, () => { X.save(); X.translate(540, 1800); X.scale(1, .3); for (let k = 0; k < 24; k++) { const a = k / 24 * TAU; ell(Math.cos(a) * 260, Math.sin(a) * 260, 30, 12, '#fff', a); } X.restore(); });
    // shubho drishti: leaves lower to reveal her face
    const lv = 1 - eio((lt - 2.4) / .9);
    person(couplePos({ kind: 'groom', x: 390, y: 1740, s: 1.1, t: lt, wear: '#f4ead2', trim: '#e0b049', bridal: true, garland: true, hands: lt > 3.6 ? [[-8, -385], [8, -385]] : [[-84, -230], [84, -230]], seed: 2, look: .4 }));
    const leafHands = [[-30, -570 + (1 - lv) * 140], [30, -570 + (1 - lv) * 140]];
    person(couplePos({ kind: 'bride', x: 690, y: 1740, s: 1.1, t: lt, wear: '#c8102e', trim: '#e0b049', blouse: '#a50d26', bridal: true, veil: '#d4142f', garland: true, hands: lt > 3.6 ? [[-8, -385], [8, -385]] : leafHands, leaves: lt > 3.6 ? 0 : lv, seed: 5, look: -.4, eyesClosed: lv > .5 }));
    if (lt > 3.1 && lt < 5.5) { const k = (lt - 3.1) / 2.4; for (let j = 0; j < 6; j++) { const a = j / 6 * TAU + k * 2; alpha(Math.sin(k * PI), () => heart(540 + Math.cos(a) * 120 * k, 1060 - k * 160 + Math.sin(a) * 50, 18)); } }
    // sacred fire
    rect(460, 1780, 160, 70, lg(0, 1780, 0, 1850, ['#c8743a', '#8a4a22'])); for (let k = 0; k < 4; k++) line(460, 1795 + k * 16, 620, 1795 + k * 16, 'rgba(255,255,255,.25)', 2);
    flame(540, 1780, 1.6, lt, 1); flame(510, 1786, 1.1, lt, 2.3); flame(572, 1786, 1.1, lt, 4.1);
    diya(180, 1860, 1.1, lt, 3); diya(900, 1860, 1.1, lt, 5);
    sparkles(lt, 22, 17, [160, 900, 920, 1600], '#fff3b0', 10);
  },

  stay(lt, d, S, sc) {
    skyIn('#7fc0f2', '#e6f4ff');
    circ(840, 520, 70, '#fff3c4'); circ(840, 520, 140, 'rgba(255,243,196,.35)');
    clouds(lt, 81, 5, 240, 640);
    // resort
    rect(0, 1240, W, H, lg(0, 1240, 0, H, ['#7cc06a', '#4a8f43']));
    for (const [cx, cw] of [[330, 220], [600, 300], [830, 200]]) {
      rect(cx - cw / 2, 1060, cw, 200, '#fffaf0');
      poly([[cx - cw / 2 - 30, 1070], [cx, 960], [cx + cw / 2 + 30, 1070]], '#c2562e');
      for (let k = 0; k < 3; k++) rrect(cx - cw / 2 + 24 + k * (cw - 48) / 3, 1110, (cw - 48) / 3 - 16, 70, 8, '#8fc8ea');
    }
    rrect(470, 1180, 140, 80, 6, '#8a5a34');
    rrect(310, 1330, 460, 110, 50, '#5ab0e6');
    alpha(.6, () => { for (let k = 0; k < 4; k++) { X.beginPath(); X.ellipse(540 + Math.sin(lt * 1.5 + k) * 40, 1385, 60 + k * 30, 10, 0, 0, TAU); X.strokeStyle = '#fff'; X.lineWidth = 3; X.stroke(); } });
    palm(220, 1300, .95, lt, 0); palm(900, 1320, 1.05, lt, 2);
    // sign board
    // (venue is shown in the text panel)
    // couple with luggage, waving
    const wv = Math.sin(lt * 8) * 18;
    person(couplePos({ kind: 'groom', x: 400, y: 1760, t: lt, wear: '#2f8a8a', trim: '#e0b049', pants: true, pantsColor: '#f6f1e4', hands: [[-130 - wv, -620], [84, -230]], seed: 3, mouth: 'open' }));
    // suitcase
    rrect(800, 1500, 120, 170, 16, '#c8102e'); X.strokeStyle = '#7a0f1d'; X.lineWidth = 8; X.strokeRect(836, 1474, 48, 28);
    line(820, 1540, 900, 1540, 'rgba(255,255,255,.5)', 4); circ(820, 1676, 10, '#333'); circ(900, 1676, 10, '#333');
    person(couplePos({ kind: 'bride', x: 690, y: 1760, t: lt, wear: '#f6a98a', trim: '#c9962b', blouse: '#e8806a', hands: [[-84, -230], [126, -250]], seed: 8, mouth: 'open' }));
    sparkles(lt, 10, 21, [160, 880, 920, 1300], '#fff', 8);
  },

  regards(lt, d, S, sc) {
    skyIn('#86b6ea', '#ffc9a0');
    rect(0, 700, W, 600, lg(0, 700, 0, 1300, ['rgba(255,190,150,0)', '#ffb38a']));
    clouds(lt, 91, 5, 260, 700, .7, '#fff1e6');
    // white domed memorial by the lake
    const base = 1290;
    X.fillStyle = '#fbf3ea';
    X.beginPath(); X.ellipse(540, base - 260, 140, 170, 0, PI, TAU); X.fill();
    rect(420, base - 260, 240, 140, '#f4e8da'); rect(240, base - 140, 600, 140, '#f7ede0');
    for (const cx of [300, 780]) { X.beginPath(); X.ellipse(cx, base - 160, 60, 70, 0, PI, TAU); X.fill(); rect(cx - 60, base - 160, 120, 40, '#f4e8da'); }
    for (let k = 0; k < 11; k++) rect(260 + k * 54, base - 120, 16, 110, '#e6d6c2');
    circ(540, base - 440, 14, '#e0b049'); poly([[532, base - 430], [548, base - 430], [540, base - 480]], '#e0b049');
    for (const cx of [170, 910]) { rect(cx - 20, base - 300, 40, 300, '#f4e8da'); X.beginPath(); X.ellipse(cx, base - 300, 30, 46, 0, PI, TAU); X.fill(); }
    // lake + reflection
    rect(0, base, W, 260, lg(0, base, 0, base + 260, ['#e9a58a', '#7a8fc8']));
    alpha(.25, () => { X.save(); X.translate(0, base * 2); X.scale(1, -1); X.beginPath(); X.ellipse(540, base - 260, 140, 170, 0, PI, TAU); X.fillStyle = '#fff'; X.fill(); X.restore(); });
    for (let k = 0; k < 14; k++) { const y = base + 20 + k * 17, w = 60 + (k * 37) % 120; line(200 + ((k * 131 + lt * 30) % 680), y, 200 + ((k * 131 + lt * 30) % 680) + w, y, 'rgba(255,255,255,.35)', 3); }
    for (let k = 0; k < 6; k++) diya(150 + k * 150 + Math.sin(lt + k) * 10, base + 60 + (k % 2) * 90, .7, lt, k);
    // terrace
    rect(0, base + 260, W, H, lg(0, base + 260, 0, H, ['#c25a3a', '#8a3222']));
    for (let k = 0; k < 5; k++) line(0, base + 300 + k * 70, W, base + 300 + k * 70, 'rgba(255,255,255,.08)', 4);
    person(couplePos({ kind: 'bride', x: 440, y: 1780, t: lt, wear: '#f3b6c2', trim: '#d4a017', blouse: '#e88aa0', hands: [[-84, -230], [118, -250]], seed: 4, look: .3, sindoor: true }));
    person(couplePos({ kind: 'groom', x: 680, y: 1780, t: lt, wear: '#bcd8d0', trim: '#d4a017', pants: true, pantsColor: '#f6f1e4', long: true, hands: [[-118, -250], [84, -230]], seed: 1, look: -.3 }));
    arch(lt, { garlands: true });
    lantern(240, 760, 120, 1, lt, 0); lantern(840, 760, 120, 1, lt, 1.1);
    petals(lt, 30, 99);
  }
};
function heart(x, y, s) { X.save(); X.translate(x, y); X.scale(s / 20, s / 20); X.beginPath(); X.moveTo(0, 6); X.bezierCurveTo(-26, -14, -12, -30, 0, -14); X.bezierCurveTo(12, -30, 26, -14, 0, 6); X.fillStyle = '#e8577a'; X.fill(); X.restore(); }

// ---------- text blocks ----------
const INK = '#1c1416', INK2 = '#3b2b2e';
const DATE_O = { font: 'Poppins', weight: 700, size: 56, color: INK };
const TIME_O = { font: 'Poppins', weight: 500, size: 42, color: INK2 };
const LAB_O = { font: 'Poppins', weight: 600, size: 31, color: '#9a1024' };
const VEN_O = { font: 'Poppins', weight: 600, size: 40, color: INK };
function titleO(c, size = 96) { return { font: "'Playfair Display'", style: 'italic', weight: 700, size, color: c || '#8a0f1d' }; }
function veil(lt, bottom = 760) {
  const a = ease(lt / .5); if (a <= 0) return;
  const p = new Path2D(); archPath(p); p.closePath();
  X.save(); X.clip(p); X.globalAlpha *= a;
  rect(0, 0, W, bottom + 80, lg(0, 120, 0, bottom + 80, ['rgba(255,250,241,.92)', 'rgba(255,250,241,.9)', 'rgba(255,250,241,.84)', 'rgba(255,250,241,0)']));
  X.restore();
}
function divider(y, lt, d, c = '#b8862b') {
  const a = rev(lt, d); if (a <= 0) return;
  alpha(a, () => { line(540 - 130 * a, y, 540 - 20, y, c, 3); line(540 + 20, y, 540 + 130 * a, y, c, 3); X.save(); X.translate(540, y); X.rotate(PI / 4); rect(-8, -8, 16, 16, c); X.restore(); circ(540 - 136 * a, y, 4, c); circ(540 + 136 * a, y, 4, c); });
}
function wrapFit(str, y, o, step, maxLines) {
  const ls = wrap(str, o, fitW(y + step, o.size)).slice(0, maxLines);
  return ls;
}
function eventText(sc, S, lt) {
  veil(lt);
  titleIn(sc.title, 540, 318, { ...titleO(sc.color), max: fitW(318, 96) }, lt, .3);
  divider(394, lt, .6);
  fitIn(sc.date, 462, DATE_O, lt, .8);
  fitIn(sc.time, 528, TIME_O, lt, 1.05);
  fitIn(S.venueLabel, 596, LAB_O, lt, 1.3);
  wrapFit(sc.venue || S.venue, 646, VEN_O, 50, 2).forEach((l, i) => fitIn(l, 646 + i * 50, VEN_O, lt, 1.55 + i * .15));
}
function stayText(sc, S, lt) {
  veil(lt, 800);
  titleIn(sc.title, 540, 312, { ...titleO(sc.color, 90), max: fitW(312, 90) }, lt, .3);
  divider(382, lt, .6);
  fitIn(sc.inLabel, 434, LAB_O, lt, .8);
  fitIn(`${sc.inDate}  ·  ${sc.inTime}`, 478, { ...DATE_O, size: 42 }, lt, .95);
  fitIn(sc.outLabel, 536, LAB_O, lt, 1.2);
  fitIn(`${sc.outDate}  ·  ${sc.outTime}`, 580, { ...DATE_O, size: 42 }, lt, 1.35);
  fitIn(sc.venue || S.venue, 640, { ...VEN_O, size: 36 }, lt, 1.6);
  if (S.rsvp) { fitIn(S.rsvpLabel, 698, LAB_O, lt, 1.85); fitIn(S.rsvp, 744, { ...DATE_O, size: 40, color: '#5e0a16' }, lt, 2); }
}
function regardsText(sc, S, lt) {
  veil(lt, 820);
  titleIn(sc.title, 540, 312, { ...titleO(sc.color, 90), max: fitW(312, 90) }, lt, .3);
  divider(382, lt, .8);
  const o = { font: 'Poppins', weight: 500, size: 34, color: INK2 };
  let y = 440;
  wrap(sc.text, o, fitW(470, 34)).slice(0, 5).forEach((l, i) => { fitIn(l, y, o, lt, 1.1 + i * .15); y += 48; });
  fitIn(sc.sign, y + 26, { font: "'Playfair Display'", style: 'italic', weight: 700, size: 52, color: '#8a0f1d' }, lt, 2.2);
  if (S.rsvp) fitIn(`RSVP  ·  ${S.rsvp}`, y + 96, { font: 'Poppins', weight: 600, size: 30, color: '#5e0a16' }, lt, 2.5);
}

function drawScene(sc, lt, S) {
  const d = sc.dur;
  const art = ART[sc.art] || ART[sc.kind] || ART.haldi;
  X.save(); art(lt, d, S, sc); X.restore();
  if (sc.kind === 'event') { X.save(); if (!['regards', 'scroll', 'title'].includes(sc.art)) arch(lt); eventText(sc, S, lt); X.restore(); }
  else if (sc.kind === 'stay') { X.save(); arch(lt); stayText(sc, S, lt); X.restore(); }
  else if (sc.kind === 'regards') { X.save(); regardsText(sc, S, lt); X.restore(); }
}

// ---------- timeline ----------
function timeline(S) {
  let t = 0; const out = [];
  S.scenes.filter(s => s.on !== false).forEach(s => { out.push({ sc: s, start: t, end: t + s.dur }); t += s.dur; });
  return { list: out, total: t };
}
const offs = new Map();
function off(w, h) { const k = w + 'x' + h; if (!offs.has(k)) { const c = typeof OffscreenCanvas !== 'undefined' ? new OffscreenCanvas(w, h) : Object.assign(document.createElement('canvas'), { width: w, height: h }); offs.set(k, c); } return offs.get(k); }

function renderFrame(ctx, t, S, scale) {
  const tl = timeline(S);
  const prev = X; X = ctx;
  ctx.setTransform(scale, 0, 0, scale, 0, 0);
  ctx.globalAlpha = 1; ctx.globalCompositeOperation = 'source-over';
  rect(0, 0, W, H, '#000');
  if (!tl.list.length) { X = prev; return tl; }
  t = clamp(t, 0, tl.total - 1e-4);
  let i = tl.list.findIndex(e => t < e.end); if (i < 0) i = tl.list.length - 1;
  const cur = tl.list[i], lt = t - cur.start;
  if (i > 0 && lt < XF) {
    const p = tl.list[i - 1];
    drawScene(p.sc, p.sc.dur + lt, S);
    const o = off(ctx.canvas.width, ctx.canvas.height), oc = o.getContext('2d');
    X = oc; oc.setTransform(scale, 0, 0, scale, 0, 0); oc.clearRect(0, 0, W, H);
    drawScene(cur.sc, lt, S);
    X = ctx; const k = eio(lt / XF), z = lerp(1.035, 1, k), cw = ctx.canvas.width, ch = ctx.canvas.height;
    ctx.setTransform(1, 0, 0, 1, 0, 0); ctx.globalAlpha = k; ctx.drawImage(o, cw * (1 - z) / 2, ch * (1 - z) / 2, cw * z, ch * z); ctx.globalAlpha = 1; ctx.setTransform(scale, 0, 0, scale, 0, 0);
  } else drawScene(cur.sc, lt, S);
  rect(0, 0, W, H, rg(540, 900, 620, 1250, ['rgba(40,10,10,0)', 'rgba(40,10,10,.2)']));
  // fade in from black at the very start, fade out at the very end
  const fin = 1 - clamp(t / .5), fout = clamp((t - (tl.total - .8)) / .8);
  if (fin > 0 || fout > 0) rect(0, 0, W, H, `rgba(0,0,0,${Math.max(fin, fout)})`);
  X = prev;
  return tl;
}

window.Invite = { W, H, renderFrame, timeline, ARTS: Object.keys(ART) };
})();

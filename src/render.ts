// Draws the sunset cloud garden, the wyrmlet and the starfruit on a 2D canvas.
import type { Pt, Wyrm } from './engine';

interface Particle { x: number; y: number; vx: number; vy: number; life: number; max: number; c: string; r: number; }
interface Puff { x: number; y: number; s: number; v: number; }

export class Renderer {
  ctx: CanvasRenderingContext2D;
  w = 0; h = 0; dpr = 1;
  cell = 20; ox = 0; oy = 0;
  parts: Particle[] = [];
  puffs: Puff[] = [];
  shake = 0;
  private prev: Pt[] = [];

  constructor(public canvas: HTMLCanvasElement) {
    this.ctx = canvas.getContext('2d')!;
    for (let i = 0; i < 9; i++) this.puffs.push({ x: Math.random(), y: 0.08 + Math.random() * 0.8, s: 0.5 + Math.random(), v: 0.004 + Math.random() * 0.01 });
  }

  /** Fit the board into the space between the top HUD and the bottom controls. */
  resize(w: number, h: number, top: number, bottom: number, gw: number, gh: number) {
    this.dpr = Math.min(2, window.devicePixelRatio || 1);
    this.w = w; this.h = h;
    this.canvas.width = Math.round(w * this.dpr); this.canvas.height = Math.round(h * this.dpr);
    this.canvas.style.width = `${w}px`; this.canvas.style.height = `${h}px`;
    const availH = h - top - bottom - 16, availW = w - 20;
    this.cell = Math.max(10, Math.floor(Math.min(availW / gw, availH / gh)));
    this.ox = Math.round((w - this.cell * gw) / 2);
    this.oy = Math.round(top + 8 + (availH - this.cell * gh) / 2);
  }

  /** Remember the body before a tick so movement can be smoothed between ticks. */
  snapshot(g: Wyrm) { this.prev = g.body.map(p => ({ ...p })); }

  burst(p: Pt, color: string, n = 14) {
    const cx = this.ox + (p.x + 0.5) * this.cell, cy = this.oy + (p.y + 0.5) * this.cell;
    for (let i = 0; i < n; i++) {
      const a = Math.random() * Math.PI * 2, sp = (40 + Math.random() * 120) * (this.cell / 24);
      this.parts.push({ x: cx, y: cy, vx: Math.cos(a) * sp, vy: Math.sin(a) * sp, life: 0, max: 0.5 + Math.random() * 0.4, c: color, r: 1.5 + Math.random() * 2.5 });
    }
  }

  draw(g: Wyrm, frac: number, t: number, dt: number) {
    const c = this.ctx, { w, h } = this;
    c.setTransform(this.dpr, 0, 0, this.dpr, 0, 0);
    // sky
    const sky = c.createLinearGradient(0, 0, 0, h);
    sky.addColorStop(0, '#3b2a6b'); sky.addColorStop(0.45, '#a8508f'); sky.addColorStop(0.8, '#f08a6e'); sky.addColorStop(1, '#ffc68a');
    c.fillStyle = sky; c.fillRect(0, 0, w, h);
    const sun = c.createRadialGradient(w * 0.5, h * 0.95, 0, w * 0.5, h * 0.95, Math.max(w, h) * 0.5);
    sun.addColorStop(0, 'rgba(255,230,160,0.7)'); sun.addColorStop(1, 'rgba(255,200,140,0)');
    c.fillStyle = sun; c.fillRect(0, 0, w, h);
    for (const p of this.puffs) {
      p.x += p.v * dt; if (p.x > 1.2) p.x = -0.2;
      this.puff(p.x * w, p.y * h, 40 * p.s, 'rgba(255,220,235,0.16)');
    }
    let sx = 0, sy = 0;
    if (this.shake > 0) { this.shake -= dt; sx = (Math.random() - 0.5) * 8 * this.shake; sy = (Math.random() - 0.5) * 8 * this.shake; }
    c.save(); c.translate(sx, sy);
    const { cell: s, ox, oy } = this; const G = g.G;
    // garden bed
    c.fillStyle = 'rgba(255,255,255,0.10)';
    c.beginPath(); c.roundRect(ox - 6, oy - 6, G.w * s + 12, G.h * s + 12, 16); c.fill();
    c.strokeStyle = G.wrap ? 'rgba(255,255,255,0.35)' : 'rgba(255,255,255,0.18)'; c.lineWidth = 2;
    if (G.wrap) c.setLineDash([6, 6]);
    c.stroke(); c.setLineDash([]);
    c.fillStyle = 'rgba(255,255,255,0.05)';
    for (let y = 0; y < G.h; y++) for (let x = (y % 2); x < G.w; x += 2) c.fillRect(ox + x * s, oy + y * s, s, s);
    // cloud walls
    for (const p of G.walls) this.puff(ox + (p.x + 0.5) * s, oy + (p.y + 0.5) * s, s * 0.62, '#fff4fb', '#d9c3ef');
    // drifting storm puffs (show their lane faintly)
    for (const m of G.movers) for (const p of m.path) { c.fillStyle = 'rgba(80,60,140,0.12)'; c.fillRect(ox + p.x * s + 2, oy + p.y * s + 2, s - 4, s - 4); }
    for (const p of g.moverCells()) {
      const cx = ox + (p.x + 0.5) * s, cy = oy + (p.y + 0.5) * s;
      this.puff(cx, cy, s * 0.7, '#9e8fc9', '#6f5fa3');
      c.fillStyle = '#2a1f4a';
      c.beginPath(); c.arc(cx - s * 0.14, cy, s * 0.07, 0, 7); c.fill(); c.beginPath(); c.arc(cx + s * 0.14, cy, s * 0.07, 0, 7); c.fill();
    }
    // fruit
    if (g.fruit) this.star(ox + (g.fruit.x + 0.5) * s, oy + (g.fruit.y + 0.5) * s + Math.sin(t * 4) * s * 0.06, s * 0.5, '#ffb03a', '#ff7a2a', t);
    if (g.gold && (g.goldLeft > g.speed * 1.5 || Math.floor(t * 8) % 2 === 0)) {
      const gx = ox + (g.gold.x + 0.5) * s, gy = oy + (g.gold.y + 0.5) * s;
      c.strokeStyle = 'rgba(255,240,150,0.7)'; c.lineWidth = 2;
      c.beginPath(); c.arc(gx, gy, s * (0.55 + 0.1 * Math.sin(t * 6)), 0, 7); c.stroke();
      this.star(gx, gy, s * 0.5, '#fff27a', '#ffc21a', t * 2);
    }
    this.wyrm(g, frac, t);
    // particles
    for (const p of this.parts) {
      p.life += dt; p.x += p.vx * dt; p.y += p.vy * dt; p.vx *= 0.94; p.vy *= 0.94;
      c.globalAlpha = Math.max(0, 1 - p.life / p.max); c.fillStyle = p.c;
      c.beginPath(); c.arc(p.x, p.y, p.r, 0, 7); c.fill();
    }
    c.globalAlpha = 1;
    this.parts = this.parts.filter(p => p.life < p.max);
    c.restore();
  }

  private puff(x: number, y: number, r: number, fill: string, shade?: string) {
    const c = this.ctx;
    const circ = (cx: number, cy: number, rr: number) => { c.moveTo(cx + rr, cy); c.arc(cx, cy, rr, 0, Math.PI * 2); };
    if (shade) { c.fillStyle = shade; c.beginPath(); circ(x - r * 0.35, y + r * 0.25, r * 0.6); circ(x + r * 0.35, y + r * 0.25, r * 0.6); c.fill(); }
    c.fillStyle = fill;
    c.beginPath(); circ(x - r * 0.38, y + r * 0.08, r * 0.55); circ(x + r * 0.38, y + r * 0.08, r * 0.55); circ(x, y - r * 0.18, r * 0.62); c.fill();
  }

  private star(x: number, y: number, r: number, a: string, b: string, t: number) {
    const c = this.ctx;
    const glow = c.createRadialGradient(x, y, 0, x, y, r * 2);
    glow.addColorStop(0, 'rgba(255,220,120,0.55)'); glow.addColorStop(1, 'rgba(255,200,100,0)');
    c.fillStyle = glow; c.fillRect(x - r * 2, y - r * 2, r * 4, r * 4);
    const gr = c.createLinearGradient(x, y - r, x, y + r); gr.addColorStop(0, a); gr.addColorStop(1, b);
    c.fillStyle = gr; c.beginPath();
    const rot = Math.sin(t * 1.5) * 0.2;
    for (let i = 0; i < 10; i++) {
      const ang = rot - Math.PI / 2 + (i * Math.PI) / 5, rr = i % 2 ? r * 0.5 : r;
      c.lineTo(x + Math.cos(ang) * rr, y + Math.sin(ang) * rr);
    }
    c.closePath(); c.fill();
    c.fillStyle = '#3b7a3a'; c.beginPath(); c.ellipse(x + r * 0.1, y - r * 0.95, r * 0.22, r * 0.1, -0.5, 0, 7); c.fill();
  }

  private wyrm(g: Wyrm, frac: number, t: number) {
    const c = this.ctx, { cell: s, ox, oy } = this;
    const n = g.body.length;
    const pts = g.body.map((p, i) => {
      // body cell i moved from prev[i] (head) / prev[i] (others) to p this tick
      const q = this.prev[i] ?? this.prev[this.prev.length - 1] ?? p;
      const far = Math.abs(q.x - p.x) + Math.abs(q.y - p.y) > 1;
      const f = !g.alive || g.won || far ? 1 : frac;
      return { x: ox + (q.x + (p.x - q.x) * f + 0.5) * s, y: oy + (q.y + (p.y - q.y) * f + 0.5) * s };
    });
    // wings on the second segment
    if (n > 2) {
      const p = pts[1], flap = Math.sin(t * 10) * 0.35;
      for (const side of [-1, 1]) {
        c.save(); c.translate(p.x, p.y); c.rotate(side * (0.9 + flap));
        const wg = c.createLinearGradient(0, 0, 0, -s * 0.9); wg.addColorStop(0, 'rgba(255,190,230,0.9)'); wg.addColorStop(1, 'rgba(180,140,255,0.5)');
        c.fillStyle = wg; c.beginPath(); c.moveTo(0, 0); c.quadraticCurveTo(side * s * 0.5, -s * 0.5, 0, -s * 0.95); c.quadraticCurveTo(-side * s * 0.15, -s * 0.4, 0, 0); c.fill();
        c.restore();
      }
    }
    // connect neighbouring segments so the body reads as one creature (skip wrap jumps)
    c.lineCap = 'round';
    for (let i = n - 1; i > 0; i--) {
      const a = pts[i], b2 = pts[i - 1];
      if (Math.abs(a.x - b2.x) + Math.abs(a.y - b2.y) > s * 1.5) continue;
      const k = i / Math.max(1, n - 1);
      c.strokeStyle = `hsl(${(170 + k * 140 + t * 10) % 360} 70% ${g.alive ? 62 : 45}%)`;
      c.lineWidth = s * (0.8 - k * 0.3);
      c.beginPath(); c.moveTo(a.x, a.y); c.lineTo(b2.x, b2.y); c.stroke();
    }
    for (let i = n - 1; i >= 0; i--) {
      const p = pts[i];
      const k = i / Math.max(1, n - 1);
      const hue = (170 + k * 140 + t * 10) % 360;
      const r = s * (i === 0 ? 0.5 : 0.44 - k * 0.14);
      c.fillStyle = `hsl(${hue} 70% ${g.alive ? 62 : 45}%)`;
      c.beginPath(); c.arc(p.x, p.y, r, 0, 7); c.fill();
      c.fillStyle = `hsla(${hue} 90% 85% / 0.55)`;
      c.beginPath(); c.arc(p.x - r * 0.25, p.y - r * 0.3, r * 0.35, 0, 7); c.fill();
    }
    // head details
    const hp = pts[0]; const d = { up: [0, -1], down: [0, 1], left: [-1, 0], right: [1, 0] }[g.dir];
    const px = -d[1], py = d[0];
    c.fillStyle = '#ffe9a8';
    for (const side of [-1, 1]) {
      c.beginPath();
      c.moveTo(hp.x + px * side * s * 0.25 - d[0] * s * 0.1, hp.y + py * side * s * 0.25 - d[1] * s * 0.1);
      c.lineTo(hp.x + px * side * s * 0.38 - d[0] * s * 0.45, hp.y + py * side * s * 0.38 - d[1] * s * 0.45);
      c.lineTo(hp.x + px * side * s * 0.1 - d[0] * s * 0.2, hp.y + py * side * s * 0.1 - d[1] * s * 0.2);
      c.fill();
    }
    for (const side of [-1, 1]) {
      const ex = hp.x + d[0] * s * 0.15 + px * side * s * 0.2, ey = hp.y + d[1] * s * 0.15 + py * side * s * 0.2;
      c.fillStyle = '#fff'; c.beginPath(); c.arc(ex, ey, s * 0.13, 0, 7); c.fill();
      c.fillStyle = '#1d1238'; c.beginPath();
      if (g.alive) c.arc(ex + d[0] * s * 0.04, ey + d[1] * s * 0.04, s * 0.07, 0, 7);
      else { c.lineWidth = 2; c.strokeStyle = '#1d1238'; c.moveTo(ex - s * 0.07, ey - s * 0.07); c.lineTo(ex + s * 0.07, ey + s * 0.07); c.moveTo(ex + s * 0.07, ey - s * 0.07); c.lineTo(ex - s * 0.07, ey + s * 0.07); c.stroke(); }
      c.fill();
    }
    c.fillStyle = 'rgba(255,120,150,0.6)';
    for (const side of [-1, 1]) { c.beginPath(); c.arc(hp.x + px * side * s * 0.32 - d[0] * s * 0.05, hp.y + py * side * s * 0.32 - d[1] * s * 0.05, s * 0.07, 0, 7); c.fill(); }
  }
}

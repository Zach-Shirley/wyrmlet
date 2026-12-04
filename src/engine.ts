// Wyrmlet rules, kept apart from drawing so they can be tested.
export type Dir = 'up' | 'down' | 'left' | 'right';
export interface Pt { x: number; y: number; }
export const DV: Record<Dir, Pt> = { up: { x: 0, y: -1 }, down: { x: 0, y: 1 }, left: { x: -1, y: 0 }, right: { x: 1, y: 0 } };
const OPP: Record<Dir, Dir> = { up: 'down', down: 'up', left: 'right', right: 'left' };

/** A drifting cloud: one cell that walks back and forth along a path, one step every `every` ticks. */
export interface Mover { path: Pt[]; every: number; }

export interface Garden {
  name: string;
  brief: string;
  w: number; h: number;
  walls: Pt[];
  movers: Mover[];
  start: Pt; dir: Dir;
  goal: number;      // fruit to eat (0 = endless)
  par: number;       // seconds for 3 stars
  wrap: boolean;     // edges wrap around instead of being walls
}

export type Event = 'eat' | 'gold' | 'turn' | 'crash' | 'win' | 'goldGone';

export class Wyrm {
  body: Pt[];
  dir: Dir;
  queue: Dir[] = [];
  grow = 2;
  fruit: Pt | null = null;
  gold: Pt | null = null;
  goldLeft = 0;
  eaten = 0;
  golds = 0;
  score = 0;
  ticks = 0;
  alive = true;
  won = false;
  events: Event[] = [];
  private wallSet = new Set<number>();
  private rnd: () => number;

  constructor(public G: Garden, seed = Date.now()) {
    let s = seed >>> 0 || 1;
    this.rnd = () => { s ^= s << 13; s >>>= 0; s ^= s >> 17; s ^= s << 5; s >>>= 0; return s / 4294967296; };
    for (const p of G.walls) this.wallSet.add(this.key(p));
    const d = DV[G.dir];
    const at = (k: number) => ({ x: (G.start.x - k * d.x + G.w) % G.w, y: (G.start.y - k * d.y + G.h) % G.h });
    this.body = [at(0), at(1), at(2)];
    this.dir = G.dir;
    this.placeFruit();
  }

  key(p: Pt) { return p.y * this.G.w + p.x; }
  isWall(p: Pt) { return this.wallSet.has(this.key(p)); }
  get head() { return this.body[0]; }
  get length() { return this.body.length; }

  /** Where each drifting cloud is at a tick. */
  moverAt(m: Mover, tick = this.ticks): Pt {
    const n = m.path.length;
    if (n === 1) return m.path[0];
    const cyc = 2 * (n - 1);
    const i = Math.floor(tick / m.every) % cyc;
    return m.path[i < n ? i : cyc - i];
  }
  moverCells(tick = this.ticks) { return this.G.movers.map(m => this.moverAt(m, tick)); }
  /** Every cell any drifting cloud ever visits (fruit never spawns there). */
  private moverLanes() { const s = new Set<number>(); for (const m of this.G.movers) for (const p of m.path) s.add(this.key(p)); return s; }

  turn(d: Dir) {
    const last = this.queue.length ? this.queue[this.queue.length - 1] : this.dir;
    if (d === last || d === OPP[last] || this.queue.length >= 2) return;
    this.queue.push(d);
  }

  freeCells(extraBlocked?: Set<number>) {
    const used = new Set(this.body.map(p => this.key(p)));
    const lanes = this.moverLanes();
    const out: Pt[] = [];
    for (let y = 0; y < this.G.h; y++) for (let x = 0; x < this.G.w; x++) {
      const k = y * this.G.w + x;
      if (!this.wallSet.has(k) && !used.has(k) && !lanes.has(k) && !extraBlocked?.has(k)) out.push({ x, y });
    }
    return out;
  }
  placeFruit() {
    const block = new Set<number>();
    if (this.gold) block.add(this.key(this.gold));
    const free = this.freeCells(block);
    this.fruit = free.length ? free[Math.floor(this.rnd() * free.length)] : null;
  }
  private maybeGold() {
    if (this.gold || this.eaten % 5 !== 0 || this.eaten === 0) return;
    const block = new Set<number>(); if (this.fruit) block.add(this.key(this.fruit));
    const free = this.freeCells(block);
    if (!free.length) return;
    this.gold = free[Math.floor(this.rnd() * free.length)];
    this.goldLeft = Math.round(this.speed * 6); // about 6 seconds at any speed
  }

  /** Ticks per second for the current length: speeds up as the wyrm grows. */
  get speed() { return Math.min(13, 6.5 + (this.length - 3) * 0.12); }

  step() {
    if (!this.alive || this.won) return;
    if (this.queue.length) { const d = this.queue.shift()!; this.events.push('turn'); this.dir = d; }
    const v = DV[this.dir];
    let nx = this.head.x + v.x, ny = this.head.y + v.y;
    if (this.G.wrap) { nx = (nx + this.G.w) % this.G.w; ny = (ny + this.G.h) % this.G.h; }
    const next = { x: nx, y: ny };
    this.ticks++;
    const out = nx < 0 || ny < 0 || nx >= this.G.w || ny >= this.G.h;
    // the tail cell frees up this tick unless we're growing
    const bodyToCheck = this.grow > 0 ? this.body : this.body.slice(0, -1);
    const hitSelf = bodyToCheck.some(p => p.x === nx && p.y === ny);
    const hitCloud = this.moverCells().some(p => p.x === nx && p.y === ny);
    if (out || this.isWall(next) || hitSelf || hitCloud) { this.alive = false; this.events.push('crash'); return; }
    this.body.unshift(next);
    if (this.grow > 0) this.grow--; else this.body.pop();
    if (this.fruit && nx === this.fruit.x && ny === this.fruit.y) {
      this.eaten++; this.grow += 1; this.score += 10; this.events.push('eat');
      if (this.G.goal && this.eaten >= this.G.goal) { this.won = true; this.events.push('win'); return; }
      this.placeFruit();
      this.maybeGold();
    }
    if (this.gold && nx === this.gold.x && ny === this.gold.y) {
      this.golds++; this.grow += 2; this.score += 50; this.gold = null; this.events.push('gold');
    }
    if (this.gold && --this.goldLeft <= 0) { this.gold = null; this.events.push('goldGone'); }
  }

  drain() { const e = this.events; this.events = []; return e; }
}

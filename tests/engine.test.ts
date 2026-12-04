import { describe, expect, it } from 'vitest';
import { DV, Wyrm, type Garden, type Pt } from '../src/engine';
import { ENDLESS, GARDENS } from '../src/gardens';

const open = (o: Partial<Garden> = {}): Garden => ({ name: 't', brief: '', w: 10, h: 10, walls: [], movers: [], start: { x: 4, y: 5 }, dir: 'right', goal: 0, par: 0, wrap: false, ...o });

describe('wyrm rules', () => {
  it('moves forward and starts 3 long, then grows to 5', () => {
    const g = new Wyrm(open(), 1);
    g.fruit = { x: 0, y: 0 };
    expect(g.length).toBe(3);
    g.step(); g.step(); g.step();
    expect(g.head).toEqual({ x: 7, y: 5 });
    expect(g.length).toBe(5);
    g.step();
    expect(g.length).toBe(5);
  });
  it('ignores reversing and queues at most two turns', () => {
    const g = new Wyrm(open(), 1);
    g.turn('left');
    expect(g.queue).toEqual([]);
    g.turn('up'); g.turn('left'); g.turn('down');
    expect(g.queue).toEqual(['up', 'left']);
  });
  it('eating grows the wyrm, scores and places a new fruit off the body', () => {
    const g = new Wyrm(open(), 2);
    g.grow = 0; g.fruit = { x: 5, y: 5 };
    g.step();
    expect(g.eaten).toBe(1); expect(g.score).toBe(10);
    g.step();
    expect(g.length).toBe(4);
    expect(g.body.some(p => p.x === g.fruit!.x && p.y === g.fruit!.y)).toBe(false);
  });
  it('crashes into walls and edges, wraps when the garden wraps', () => {
    const a = new Wyrm(open({ start: { x: 9, y: 5 } }), 1); a.fruit = null; a.step();
    expect(a.alive).toBe(false);
    const b = new Wyrm(open({ start: { x: 9, y: 5 }, wrap: true }), 1); b.fruit = null; b.step();
    expect(b.alive).toBe(true); expect(b.head).toEqual({ x: 0, y: 5 });
    const c = new Wyrm(open({ walls: [{ x: 5, y: 5 }] }), 1); c.fruit = null; c.step();
    expect(c.alive).toBe(false);
  });
  it('crashes into its own body but may follow its own tail', () => {
    const g = new Wyrm(open(), 1); g.fruit = null; g.grow = 0;
    // a 4-cell square loop: head moves into the cell the tail is leaving
    g.body = [{ x: 4, y: 4 }, { x: 4, y: 5 }, { x: 5, y: 5 }, { x: 5, y: 4 }]; g.dir = 'up';
    g.turn('right'); g.step();
    expect(g.alive).toBe(true);
    const h = new Wyrm(open(), 1); h.fruit = null; h.grow = 1;
    h.body = [{ x: 4, y: 4 }, { x: 4, y: 5 }, { x: 5, y: 5 }, { x: 5, y: 4 }]; h.dir = 'up';
    h.turn('right'); h.step();
    expect(h.alive).toBe(false);
  });
  it('drifting clouds hit the head and patrol back and forth', () => {
    const m = { path: [{ x: 6, y: 5 }, { x: 6, y: 4 }, { x: 6, y: 3 }], every: 1 };
    const g = new Wyrm(open({ movers: [m] }), 1); g.fruit = null;
    expect(g.moverAt(m, 0)).toEqual({ x: 6, y: 5 });
    expect(g.moverAt(m, 2)).toEqual({ x: 6, y: 3 });
    expect(g.moverAt(m, 3)).toEqual({ x: 6, y: 4 });
    expect(g.moverAt(m, 4)).toEqual({ x: 6, y: 5 });
    g.step(); // head 5,5; cloud at 6,4
    g.step(); // head 6,5; cloud at 6,3
    expect(g.alive).toBe(true);
    const h = new Wyrm(open({ movers: [{ path: [{ x: 6, y: 5 }], every: 1 }] }), 1); h.fruit = null;
    h.step(); h.step();
    expect(h.alive).toBe(false);
  });
  it('wins when the garden goal is reached', () => {
    const g = new Wyrm(open({ goal: 1 }), 1);
    g.fruit = { x: 5, y: 5 }; g.step();
    expect(g.won).toBe(true);
  });
  it('a golden fruit appears every 5 fruit and fades away', () => {
    const g = new Wyrm(open({ w: 20, h: 20, wrap: true }), 3);
    for (let i = 0; i < 5; i++) { const n = { x: (g.head.x + 1) % 20, y: g.head.y }; g.fruit = n; g.step(); }
    expect(g.gold).not.toBeNull();
    g.fruit = null; g.gold = { ...g.gold!, y: (g.head.y + 10) % 20 };
    for (let i = 0; i < 100; i++) g.step();
    expect(g.gold).toBeNull();
  });
});

function flood(g: Garden, from: Pt) {
  const wall = new Set(g.walls.map(p => p.y * g.w + p.x));
  const seen = new Set([from.y * g.w + from.x]); const q = [from];
  while (q.length) {
    const p = q.shift()!;
    for (const d of Object.values(DV)) {
      let x = p.x + d.x, y = p.y + d.y;
      if (g.wrap) { x = (x + g.w) % g.w; y = (y + g.h) % g.h; }
      if (x < 0 || y < 0 || x >= g.w || y >= g.h) continue;
      const k = y * g.w + x;
      if (wall.has(k) || seen.has(k)) continue;
      seen.add(k); q.push({ x, y });
    }
  }
  return seen.size;
}

describe('gardens', () => {
  for (const G of [ENDLESS, ...GARDENS]) {
    it(`${G.name}: safe start, open cells all connected, room for the goal`, () => {
      const wy = new Wyrm(G, 1);
      const wall = new Set(G.walls.map(p => p.y * G.w + p.x));
      for (const p of wy.body) {
        expect(wall.has(p.y * G.w + p.x), `${G.name} body on wall`).toBe(false);
        expect(p.x >= 0 && p.y >= 0 && p.x < G.w && p.y < G.h, `${G.name} body off the board`).toBe(true);
      }
      // three clear cells straight ahead
      const d = DV[G.dir];
      for (let i = 1; i <= 3; i++) {
        let x = G.start.x + d.x * i, y = G.start.y + d.y * i;
        if (G.wrap) { x = (x + G.w) % G.w; y = (y + G.h) % G.h; }
        expect(wall.has(y * G.w + x), `${G.name} wall ${i} ahead`).toBe(false);
        for (const m of G.movers) expect(m.path.some(p => p.x === x && p.y === y), `${G.name} cloud lane ${i} ahead`).toBe(false);
      }
      const open = G.w * G.h - G.walls.length;
      expect(flood(G, G.start)).toBe(open);
      expect(wy.freeCells().length).toBeGreaterThan(G.goal * 3);
      // play a few hundred random-but-legal ticks to make sure fruit always lands somewhere legal
      for (let i = 0; i < 50; i++) { wy.placeFruit(); const f = wy.fruit!; expect(wall.has(f.y * G.w + f.x)).toBe(false); }
    });
  }
});

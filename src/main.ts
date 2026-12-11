import './style.css';
import { Wyrm, type Dir, type Garden } from './engine';
import { ENDLESS, GARDENS } from './gardens';
import { Renderer } from './render';
import { getPrefs, resetCombo, setMusic, setSfx, sfx, unlock } from './audio';

const $ = <T extends HTMLElement = HTMLElement>(id: string) => document.getElementById(id) as T;
type Mode = { kind: 'endless' } | { kind: 'garden'; index: number };

const store = {
  get best() { return Number(localStorage.getItem('wyrmlet.best') || 0); },
  set best(v: number) { localStorage.setItem('wyrmlet.best', String(v)); },
  get stars(): number[] { try { return JSON.parse(localStorage.getItem('wyrmlet.stars') || '[]'); } catch { return []; } },
  set stars(v: number[]) { localStorage.setItem('wyrmlet.stars', JSON.stringify(v)); },
};

const canvas = $<HTMLCanvasElement>('scene');
const view = new Renderer(canvas);
const touch = matchMedia('(pointer: coarse)').matches;
let mode: Mode = { kind: 'endless' };
let game = new Wyrm(ENDLESS, 7);
let running = false, paused = false, over = false;
let acc = 0, time = 0, startedBest = 0, countdown = 0;

function resize() {
  const w = window.innerWidth, h = window.innerHeight;
  const landscape = w > h;
  const bottom = touch && running && !landscape ? 166 : 0;
  view.resize(w, h, 56, bottom, game.G.w, game.G.h);
}
window.addEventListener('resize', resize);
resize();

/** Endless Sky fills the screen: on a tall phone it's a tall garden with bigger squares. */
function endlessGarden(): Garden {
  const w = window.innerWidth, h = window.innerHeight;
  if (h < w * 1.2) return ENDLESS;
  const cols = 14, cell = (w - 20) / cols;
  const rows = Math.max(16, Math.min(24, Math.floor((h - 56 - (touch ? 166 : 0) - 16) / cell)));
  return { ...ENDLESS, w: cols, h: rows, start: { x: 4, y: rows >> 1 } };
}
function garden(): Garden { return mode.kind === 'endless' ? endlessGarden() : GARDENS[mode.index]; }

function start(m: Mode) {
  mode = m;
  game = new Wyrm(garden(), (Math.random() * 1e9) | 0);
  view.snapshot(game);
  running = true; paused = false; over = false; acc = 0; time = 0; countdown = 0.9;
  startedBest = store.best;
  resetCombo();
  hideAll();
  $('hud').hidden = false;
  $('pad').hidden = !touch;
  $('gname').textContent = m.kind === 'endless' ? 'Endless Sky' : `${m.index + 1}. ${garden().name}`;
  $('goal-pill').hidden = false;
  resize();
  banner(m.kind === 'endless' ? 'Endless Sky' : garden().name);
  sfx('go');
  hud();
}
function banner(text: string) { const b = $('banner'); b.textContent = text; b.classList.remove('show'); void b.offsetWidth; b.classList.add('show'); }

function hud() {
  $('score').textContent = String(game.score);
  if (mode.kind === 'endless') {
    $('goal').textContent = `Length ${game.length}`;
    $('best').textContent = `Best ${Math.max(store.best, game.score)}`;
  } else {
    $('goal').textContent = `🍊 ${game.eaten}/${game.G.goal}`;
    const t = Math.floor(time);
    $('best').textContent = `${Math.floor(t / 60)}:${String(t % 60).padStart(2, '0')}`;
  }
}

function finish() {
  over = true; running = false;
  $('pad').hidden = true;
  const fmt = (v: number) => `${Math.floor(v / 60)}:${String(Math.floor(v % 60)).padStart(2, '0')}`;
  if (mode.kind === 'endless') {
    const best = Math.max(store.best, game.score);
    const isBest = game.score > startedBest && game.score > 0;
    store.best = best;
    $('end-title').textContent = isBest ? 'New best!' : 'Bonk!';
    $('end-stars').innerHTML = '';
    $('end-text').innerHTML = `Score <b>${game.score}</b> · length ${game.length} · ${game.eaten} starfruit${game.golds ? ` · ${game.golds} golden` : ''}<br>Best ${best}`;
    $('end-primary').textContent = 'Fly again'; endPrimary = () => start({ kind: 'endless' });
    $('end-secondary').textContent = 'Menu'; endSecondary = openMenu;
  } else {
    const idx = mode.index, G = garden();
    if (game.won) {
      const s = time <= G.par ? 3 : time <= G.par * 1.5 ? 2 : 1;
      const all = store.stars; const prev = all[idx] || 0; all[idx] = Math.max(prev, s); store.stars = all;
      $('end-title').textContent = 'Garden cleared!';
      $('end-stars').innerHTML = '★'.repeat(s) + '<i>' + '★'.repeat(3 - s) + '</i>';
      $('end-text').innerHTML = `Time ${fmt(time)}. ★★★ under ${fmt(G.par)}, ★★ under ${fmt(G.par * 1.5)}.` + (prev > s ? `<br>Your best is still ${'★'.repeat(prev)}.` : prev && s > prev ? '<br>New best!' : '');
      const next = idx + 1 < GARDENS.length;
      $('end-primary').textContent = next ? 'Next garden' : 'Back to gardens';
      endPrimary = () => next ? start({ kind: 'garden', index: idx + 1 }) : openGardens();
      $('end-secondary').textContent = 'Gardens'; endSecondary = openGardens;
    } else {
      $('end-title').textContent = 'Bonk!';
      $('end-stars').innerHTML = '';
      $('end-text').textContent = `${G.name}: ${game.eaten} of ${G.goal} starfruit.`;
      $('end-primary').textContent = 'Try again'; endPrimary = () => start({ kind: 'garden', index: idx });
      $('end-secondary').textContent = 'Gardens'; endSecondary = openGardens;
    }
  }
  setTimeout(() => show('end'), game.won ? 700 : 900);
}

// ---------- overlays ----------
const OVERLAYS = ['menu', 'gardens', 'how', 'paused', 'end'];
const anyOpen = () => OVERLAYS.some(o => !$(o).hidden);
function show(id: string) {
  for (const o of OVERLAYS) $(o).hidden = o !== id;
  $('pad').hidden = true;
  if (id === 'end' || id === 'paused') (document.activeElement as HTMLElement | null)?.blur();
  else ($(id).querySelector('button') as HTMLElement | null)?.focus({ preventScroll: true });
  ($(id).querySelector('.panel') as HTMLElement).scrollTop = 0;
}
function hideAll() { for (const o of OVERLAYS) $(o).hidden = true; if (running) $('pad').hidden = !touch; }
let endPrimary = () => {}, endSecondary = () => {};

function syncToggles() {
  const p = getPrefs();
  $('music-btn').setAttribute('aria-pressed', String(p.music)); $('music-btn').textContent = `♪ Music: ${p.music ? 'On' : 'Off'}`;
  $('sfx-btn').setAttribute('aria-pressed', String(p.sfx)); $('sfx-btn').textContent = `🔊 Sound: ${p.sfx ? 'On' : 'Off'}`;
}
function openMenu() {
  running = false; paused = false;
  $('hud').hidden = true;
  const st = store.stars;
  $('stars-total').textContent = `★ ${st.reduce((a, x) => a + (x || 0), 0)}/${GARDENS.length * 3}`;
  $('records').textContent = store.best ? `Endless best ${store.best}` : '';
  syncToggles();
  show('menu');
}
function openGardens() {
  running = false; $('hud').hidden = true;
  const grid = $('level-grid'); grid.innerHTML = '';
  const st = store.stars;
  GARDENS.forEach((G, i) => {
    const b = document.createElement('button');
    b.className = 'level'; b.type = 'button';
    b.disabled = i > 0 && !st[i - 1] && !st[i];
    const s = st[i] || 0;
    const stars = b.disabled ? `<span class="lock">🔒 Clear garden ${i}</span>` : `<span class="st">${'★'.repeat(s)}<i>${'★'.repeat(3 - s)}</i></span>`;
    b.innerHTML = `<b>${i + 1}</b><span>${G.name}</span><em>${G.brief}</em>${stars}`;
    if (b.disabled) b.setAttribute('aria-label', `${G.name}, locked`);
    b.addEventListener('click', () => { unlock(); sfx('click'); start({ kind: 'garden', index: i }); });
    grid.appendChild(b);
  });
  show('gardens');
}
function pause(on: boolean) {
  if (over || (!running && on)) return;
  paused = on;
  if (on) show('paused'); else { hideAll(); last = performance.now(); }
}

const click = (id: string, fn: () => void) => $(id).addEventListener('click', () => { unlock(); sfx('click'); fn(); });
click('play-endless', () => start({ kind: 'endless' }));
click('play-gardens', openGardens);
click('gardens-back', openMenu);
click('how-btn', () => show('how'));
click('how-close', () => { localStorage.setItem('wyrmlet.seenHow', '1'); openMenu(); });
click('resume', () => pause(false));
click('restart', () => start(mode));
click('quit', openMenu);
click('pause', () => pause(true));
click('end-primary', () => endPrimary());
click('end-secondary', () => endSecondary());
$('music-btn').addEventListener('click', () => { unlock(); setMusic(!getPrefs().music); syncToggles(); });
$('sfx-btn').addEventListener('click', () => { unlock(); setSfx(!getPrefs().sfx); syncToggles(); sfx('click'); });

// ---------- input ----------
const KEYS: Record<string, Dir> = { arrowup: 'up', w: 'up', arrowdown: 'down', s: 'down', arrowleft: 'left', a: 'left', arrowright: 'right', d: 'right' };
function steer(d: Dir) { if (running && !paused && !over) game.turn(d); }
window.addEventListener('keydown', e => {
  unlock();
  const k = e.key.toLowerCase();
  if (k === 'escape' || k === 'p') {
    if (!$('how').hidden) { localStorage.setItem('wyrmlet.seenHow', '1'); return openMenu(); }
    if (!$('gardens').hidden) return openMenu();
    if (running || paused) pause(!paused);
    return;
  }
  if (anyOpen()) {
    if (k === 'enter' && document.activeElement === document.body) {
      if (!$('end').hidden) { e.preventDefault(); $('end-primary').click(); }
      else if (!$('paused').hidden) { e.preventDefault(); pause(false); }
    }
    return;
  }
  const d = KEYS[k];
  if (d) { e.preventDefault(); steer(d); }
});
window.addEventListener('blur', () => { if (running && !paused) pause(true); });
document.addEventListener('visibilitychange', () => { if (document.hidden && running && !paused) pause(true); });

// swipe anywhere on the canvas; turns as soon as the finger has moved far enough
let sw: { x: number; y: number; id: number } | null = null;
canvas.addEventListener('pointerdown', e => { unlock(); sw = { x: e.clientX, y: e.clientY, id: e.pointerId }; });
canvas.addEventListener('pointermove', e => {
  if (!sw || e.pointerId !== sw.id) return;
  const dx = e.clientX - sw.x, dy = e.clientY - sw.y;
  if (Math.hypot(dx, dy) < 24) return;
  steer(Math.abs(dx) > Math.abs(dy) ? (dx > 0 ? 'right' : 'left') : (dy > 0 ? 'down' : 'up'));
  sw = { x: e.clientX, y: e.clientY, id: e.pointerId };
});
const endSwipe = () => { sw = null; };
canvas.addEventListener('pointerup', endSwipe); canvas.addEventListener('pointercancel', endSwipe);
document.querySelectorAll<HTMLButtonElement>('.pad button').forEach(b => {
  b.addEventListener('pointerdown', e => { e.preventDefault(); unlock(); b.classList.add('on'); steer(b.dataset.dir as Dir); });
  const up = () => b.classList.remove('on');
  b.addEventListener('pointerup', up); b.addEventListener('pointercancel', up); b.addEventListener('pointerleave', up);
});

// ---------- loop ----------
let last = performance.now();
function frame(now: number) {
  const dt = Math.min(0.05, (now - last) / 1000); last = now;
  const t = now / 1000;
  let frac = 1;
  if (running && !paused && !over) {
    if (countdown > 0) countdown -= dt;
    else {
      time += dt;
      acc += dt;
      const tick = 1 / game.speed;
      while (acc >= tick && running) {
        acc -= tick;
        view.snapshot(game);
        game.step();
        for (const ev of game.drain()) {
          if (ev === 'eat') { sfx('eat'); view.burst(game.head, '#ffc23a', 14); }
          else if (ev === 'gold') { sfx('gold'); view.burst(game.head, '#fff27a', 26); banner('+50'); }
          else if (ev === 'turn') sfx('turn');
          else if (ev === 'goldGone') sfx('goldGone');
          else if (ev === 'crash') { sfx('crash'); view.shake = 0.4; view.burst(game.head, '#ffffff', 20); finish(); }
          else if (ev === 'win') { sfx('win'); view.burst(game.head, '#ff8ac6', 40); finish(); }
        }
        if (mode.kind === 'endless' && game.score > store.best) store.best = game.score;
      }
      frac = Math.min(1, acc * game.speed);
    }
    hud();
  }
  view.draw(game, frac, t, dt);
  requestAnimationFrame(frame);
}
requestAnimationFrame(frame);
if (!localStorage.getItem('wyrmlet.seenHow')) show('how'); else openMenu();

if ('serviceWorker' in navigator && import.meta.env.PROD) {
  window.addEventListener('load', () => navigator.serviceWorker.register(`${import.meta.env.BASE_URL}sw.js`).catch(() => {}));
}

(window as unknown as Record<string, unknown>).__wyrm = {
  get game() { return game; },
  get running() { return running; },
  start: (i?: number) => start(i === undefined ? { kind: 'endless' } : { kind: 'garden', index: i }),
};

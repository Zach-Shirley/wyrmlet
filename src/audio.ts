// All sound is synthesised with Web Audio: no audio files.
// Music: an original, bouncy pentatonic marimba groove over a warm pad.

let ctx: AudioContext | null = null;
let master: GainNode, sfxBus: GainNode, musicBus: GainNode, verb: ConvolverNode;
const KEY = 'wyrmlet';
const prefs = { music: localStorage.getItem(`${KEY}.music`) !== '0', sfx: localStorage.getItem(`${KEY}.sfx`) !== '0' };
const MUSIC_VOL = 0.32;

function ensure() {
  if (ctx) return ctx;
  const AC = window.AudioContext || (window as unknown as { webkitAudioContext: typeof AudioContext }).webkitAudioContext;
  if (!AC) return null;
  ctx = new AC();
  master = ctx.createGain(); master.gain.value = 0.85; master.connect(ctx.destination);
  verb = ctx.createConvolver();
  const len = ctx.sampleRate * 2.5, buf = ctx.createBuffer(2, len, ctx.sampleRate);
  for (let ch = 0; ch < 2; ch++) { const d = buf.getChannelData(ch); for (let i = 0; i < len; i++) d[i] = (Math.random() * 2 - 1) * Math.pow(1 - i / len, 2.5); }
  verb.buffer = buf;
  const wet = ctx.createGain(); wet.gain.value = 0.4; verb.connect(wet).connect(master);
  sfxBus = ctx.createGain(); sfxBus.gain.value = prefs.sfx ? 0.8 : 0; sfxBus.connect(master);
  musicBus = ctx.createGain(); musicBus.gain.value = prefs.music ? MUSIC_VOL : 0; musicBus.connect(master); musicBus.connect(verb);
  return ctx;
}
export function unlock() {
  const c = ensure();
  if (c && c.state === 'suspended') c.resume();
  if (c && !timer) startMusic();
}
export const getPrefs = () => ({ ...prefs });
export function setMusic(on: boolean) {
  prefs.music = on; localStorage.setItem(`${KEY}.music`, on ? '1' : '0');
  if (ctx) musicBus.gain.setTargetAtTime(on ? MUSIC_VOL : 0, ctx.currentTime, 0.1);
}
export function setSfx(on: boolean) {
  prefs.sfx = on; localStorage.setItem(`${KEY}.sfx`, on ? '1' : '0');
  if (ctx) sfxBus.gain.setTargetAtTime(on ? 0.8 : 0, ctx.currentTime, 0.05);
}

const mtof = (m: number) => 440 * 2 ** ((m - 69) / 12);
function tone(bus: AudioNode, t: number, f: number, vol: number, dur: number, type: OscillatorType = 'sine', f2?: number) {
  const c = ctx!;
  const o = c.createOscillator(); o.type = type; o.frequency.setValueAtTime(f, t);
  if (f2) o.frequency.exponentialRampToValueAtTime(f2, t + dur);
  const g = c.createGain(); g.gain.setValueAtTime(0.0001, t); g.gain.exponentialRampToValueAtTime(vol, t + 0.005); g.gain.exponentialRampToValueAtTime(0.0001, t + dur);
  o.connect(g).connect(bus); o.start(t); o.stop(t + dur + 0.05);
}
// music-box tine: sine plus a bright, fast-decaying overtone
function tine(bus: AudioNode, t: number, f: number, vol: number) {
  tone(bus, t, f, vol, 1.4, 'sine');
  tone(bus, t, f * 4.02, vol * 0.25, 0.25, 'sine');
}
function noiseHit(t: number, vol: number, dur: number, freq: number) {
  const c = ctx!;
  const b = c.createBuffer(1, c.sampleRate * dur, c.sampleRate);
  const d = b.getChannelData(0); for (let i = 0; i < d.length; i++) d[i] = Math.random() * 2 - 1;
  const n = c.createBufferSource(); n.buffer = b;
  const f = c.createBiquadFilter(); f.type = 'bandpass'; f.frequency.value = freq;
  const g = c.createGain(); g.gain.setValueAtTime(vol, t); g.gain.exponentialRampToValueAtTime(0.0001, t + dur);
  n.connect(f).connect(g).connect(sfxBus); n.start(t);
}

export type Sfx = 'eat' | 'gold' | 'turn' | 'crash' | 'win' | 'goldGone' | 'click' | 'go';
let eatStep = 0;
export function resetCombo() { eatStep = 0; }
export function sfx(kind: Sfx) {
  const c = ensure(); if (!c || !prefs.sfx) return;
  const t = c.currentTime + 0.005;
  switch (kind) {
    case 'eat': { const sc = [74, 76, 78, 81, 83, 86, 88, 90, 93, 95]; const m = sc[Math.min(eatStep++, sc.length - 1)]; tine(sfxBus, t, mtof(m), 0.09); tone(sfxBus, t, mtof(m - 12), 0.08, 0.12, 'triangle'); break; }
    case 'gold': [81, 85, 88, 93, 97].forEach((m, i) => tine(sfxBus, t + i * 0.05, mtof(m), 0.08)); break;
    case 'turn': tone(sfxBus, t, 900, 0.02, 0.03, 'sine'); break;
    case 'goldGone': tone(sfxBus, t, 700, 0.05, 0.25, 'sine', 300); break;
    case 'crash': noiseHit(t, 0.3, 0.45, 500); tone(sfxBus, t, 300, 0.14, 0.5, 'triangle', 70); break;
    case 'win': [74, 78, 81, 86, 90, 93, 98].forEach((m, i) => tine(sfxBus, t + i * 0.08, mtof(m), 0.1)); break;
    case 'go': [74, 81].forEach((m, i) => tine(sfxBus, t + i * 0.1, mtof(m), 0.08)); break;
    case 'click': tine(sfxBus, t, mtof(86), 0.05); break;
  }
}

// ---- music: 4/4 at 112 BPM, sixteenth-note grid, D major pentatonic ----
let timer = 0, step = 0, next = 0;
const S16 = 60 / 112 / 4;
// D – Bm – G – A
const CHORDS = [[50, 54, 57], [47, 50, 54], [43, 47, 50], [45, 49, 52]];
const MEL = [
  [74, -1, 76, -1, 78, -1, 81, -1, 78, -1, 76, -1, 74, -1, -1, -1],
  [71, -1, 74, -1, 76, -1, 74, 71, -1, -1, 69, -1, 71, -1, -1, -1],
  [67, -1, 71, -1, 74, -1, 76, -1, 78, -1, 76, 74, -1, -1, 71, -1],
  [69, -1, 73, -1, 76, -1, 81, -1, 78, -1, 76, -1, 73, -1, -1, -1],
];
function marimba(t: number, f: number, vol: number) {
  tone(musicBus, t, f, vol, 0.35, 'sine');
  tone(musicBus, t, f * 3.98, vol * 0.18, 0.06, 'sine');
}
function scheduleStep(t: number, s: number) {
  const bar = Math.floor(s / 16) % 4, pos = s % 16, cycle = Math.floor(s / 64);
  const ch = CHORDS[bar];
  if (pos === 0 || pos === 10) tone(musicBus, t, mtof(ch[0] - 12), 0.13, S16 * 5, 'sine');
  if (pos % 4 === 2) { marimba(t, mtof(ch[1] + 12), 0.03); marimba(t, mtof(ch[2] + 12), 0.03); }
  if (pos === 4 || pos === 12) noiseHit2(t);
  if (pos === 0) {
    const c = ctx!;
    for (const m of ch) {
      const o = c.createOscillator(); o.type = 'triangle'; o.frequency.value = mtof(m);
      const g = c.createGain(); g.gain.setValueAtTime(0.0001, t); g.gain.linearRampToValueAtTime(0.014, t + 0.3); g.gain.linearRampToValueAtTime(0.0001, t + S16 * 16);
      o.connect(g).connect(musicBus); o.start(t); o.stop(t + S16 * 16 + 0.05);
    }
  }
  const n = MEL[bar][pos];
  if (cycle % 4 !== 3 && n > 0) marimba(t, mtof(n + (cycle % 4 === 2 ? 12 : 0)), 0.07);
}
function noiseHit2(t: number) {
  const c = ctx!;
  const b = c.createBuffer(1, c.sampleRate * 0.05, c.sampleRate);
  const d = b.getChannelData(0); for (let i = 0; i < d.length; i++) d[i] = Math.random() * 2 - 1;
  const n = c.createBufferSource(); n.buffer = b;
  const f = c.createBiquadFilter(); f.type = 'highpass'; f.frequency.value = 6000;
  const g = c.createGain(); g.gain.setValueAtTime(0.05, t); g.gain.exponentialRampToValueAtTime(0.0001, t + 0.05);
  n.connect(f).connect(g).connect(musicBus); n.start(t);
}
function startMusic() {
  const c = ctx!;
  next = c.currentTime + 0.1;
  timer = window.setInterval(() => {
    if (c.state !== 'running') return;
    while (next < c.currentTime + 0.25) { scheduleStep(next, step++); next += S16; }
  }, 40);
}
document.addEventListener('visibilitychange', () => {
  if (!ctx) return;
  if (document.hidden) ctx.suspend(); else { ctx.resume(); next = ctx.currentTime + 0.1; }
});

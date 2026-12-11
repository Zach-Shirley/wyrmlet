# Wyrmlet

**Status: Finished (v1.0, December 2026).** Playable on desktop and phones, installable, plays offline.

Wyrmlet is a baby sky dragon in a sunset cloud garden. Eat glowing starfruit to grow longer, grab the golden stars before they fade, and don't bump the cloud walls or your own tail. Endless Sky goes as long as you can last. Eight handmade Gardens add walls, wrap-around edges and drifting storm puffs.

**Play:** https://wyrmlet.vercel.app · also in the [Foundry Arcade](https://foundry-arcade.vercel.app)

![Wyrmlet: a long wyrm in Endless Sky](docs/screenshot.png)

## How to play

- Keyboard: arrow keys or W A S D to steer, P or Esc to pause, Enter to continue on the end screen.
- Touch: swipe anywhere, or use the arrow pad.
- Starfruit are worth 10 points and add a scale. Every 5th fruit, a golden star appears for a few seconds: it's worth 50 and adds two scales.
- You speed up as you grow. Dashed garden edges wrap around.
- **Endless Sky**: a high score, saved on your device.
- **Gardens**: eat the number of starfruit each garden asks for. Three stars for finishing under the par time, two for under 1.5× par. Each garden unlocks when you clear the one before.

## Run it locally

```
npm install
npm run dev        # http://127.0.0.1:5411
npm test
npm run build      # base "/"
BASE_PATH=/play/wyrmlet/ npm run build   # or: npx vite build --base=/play/wyrmlet/
```

On Git Bash for Windows, set `MSYS_NO_PATHCONV=1` before passing `BASE_PATH`.

## How it works

Vite and TypeScript, drawn on a 2D canvas, with no runtime dependencies. `src/engine.ts` holds the rules apart from drawing: a two-turn input queue that ignores reversing, growth, tail-following, wrap-around, golden stars that fade, and storm puffs that patrol a lane. `src/gardens.ts` draws each garden as a 20×20 text map. Endless Sky is a taller 14-wide garden on upright phones so the squares stay big. `src/render.ts` smooths the wyrm between grid steps and paints the sunset sky, cloud walls and starfruit. All music and sound effects are synthesised in code with Web Audio (`src/audio.ts`): an original pentatonic marimba groove, plus a bite sound that climbs as you chain fruit. `build/pwa-plugin.ts` writes a service worker that precaches the build relative to its own scope.

## Verification

- `npm test` (17 tests): movement and growth, the turn queue, eating and fruit placement, walls, edges and wrap-around, self-collision including safely following your own tail, storm-puff patrols and head hits, winning a garden, and golden stars appearing and fading. Each garden also gets a check that it starts safely with three clear cells ahead, that every open cell connects to every other, and that fruit never lands on a wall.
- Headless Chromium (Playwright): how-to, menu, a bot playing Endless Sky to 13 starfruit, a crash and the end screen (Space can't press a button by accident, Enter restarts), the best score being saved, pause, every garden's opening view, the 390×844 and 812×375 touch layouts with the arrow pad, and an offline reload under `/play/wyrmlet/` served by the service worker. No console errors.
- A separate AI agent play-tested the live site in a browser.
- Not tested: real phones and how the music sounds on phone speakers.

## Known limitations

- Scores are stored per device (localStorage). There's no online leaderboard.

## Story

Part of Foundry's Arcade Classics set: quick, original takes on well-known genres for the Foundry Arcade, a hub of browser games aimed at roughly 11 to 13 year olds. Steering a growing line around a grid is a familiar idea. Wyrmlet's own pieces are the sky dragon, the sunset cloud gardens, golden stars, storm puffs and all eight garden layouts.

## AI assistance and Zach's role

Claude Code (Anthropic) wrote the code, gardens, synthesised audio and tests. Zach Shirley chose to build a quick set of original genre games for his arcade, set the rules for originality and publication, and owns the project.

## Attribution

- No third-party assets. Fonts come from the visitor's own system.

## License

All rights reserved; source is public to read.

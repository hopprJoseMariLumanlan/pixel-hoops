# Pixel Hoops — 8-bit Basketball Arcade

A NES-style basketball game, split into real ES modules with a Vite
build and a Node test suite.

## Run it

```sh
npm install
npm run dev        # http://localhost:5173
```

Production build:

```sh
npm run build      # → dist/ (static files, deploy anywhere / CDN)
npm run preview    # serve the build locally
```

> The game used to be a single HTML file that could be opened from
> disk. ES modules require an HTTP server, so use `npm run dev`
> (or `python3 -m http.server` from this directory).

## Deploy

Static hosting: `npm run build` produces a self-contained `dist/`
(static files only, no server code). Upload `dist/` to any CDN or
static host (Cloudflare Pages, Netlify, S3 + CloudFront, GitHub
Pages, etc.) and serve it as-is.

Docker:

```sh
docker build -t pixel-hoops .
docker run -p 4173:4173 pixel-hoops   # http://localhost:4173
```

The image builds the game and serves the production build with
`npm run preview` on port 4173.

## Test it

```sh
npm test           # 23 tests: config, entities, physics, particles, game
```

Physics is pure and event-based, so it runs in Node with no DOM.
The same `physics.js` can be imported by a future authoritative
server — clients send inputs, the server runs the simulation.

## Structure

```
index.html        shell + CSS only
src/
  config.js       CONFIG + LEVELS (all tuning, data-driven levels)
  content.js      MODES + SKINS (select via ?mode= / ?skin= URL params)
  palette.js      NES colour palette
  audio.js        WebAudio chiptune sfx (AudioEngine)
  sprites.js      pixel maps + offscreen-canvas pre-rendering
  entities.js     createPlayer/Defender/Ball, hoopGeometry
  particles.js    pooled particles
  input.js        keyboard/touch → normalized state + semantic actions
  physics.js      stepPlayer/stepDefender/computeShot/stepBall (pure)
  render.js       all drawing from a game-state object
  game.js         Game: state, update(), event handling, actions
  main.js         wiring + fixed 60 Hz timestep loop
tests/            node:test suites per module (47 tests)
server/           authoritative multiplayer server (Room + ws entry)
SCALABILITY.md    roadmap: modules → content → 2P → online → infra
```

## Controls

| Key | Action |
|---|---|
| ◀ ▶ / A D | Move |
| ▲ / W / Space | Jump |
| X / Z / K | Shoot |
| Enter | Start / resume |
| P / M | Pause / mute |

**Local 2P:** P1 uses arrows + X, P2 uses WASD + K (ball ownership is sticky; first to the mode's winScore or highest score when the clock expires wins).

**Modes:** `?mode=shootout` (default) · `first-to-10` · `sudden-death` · `endless` — and `?skin=emerald|sunset|royal` for jersey skins.

Touch buttons are included for mobile.

# Pixel Hoops — Scaling Roadmap

> Goal: go from a 27 KB single-file prototype to a game that can grow in
> **content** (levels/modes/skins), **code** (multiple devs), **players**
> (local 2P → online), and **traffic** (real users) without rewriting it.

## Principles

1. **Data, not code, for content** — levels, palettes, modes are config/JSON.
2. **One source of truth for tuning** — `CONFIG` / `LEVELS`, never scattered literals.
3. **Fixed-timestep simulation, decoupled from rendering** — the game already
   steps at 60 Hz regardless of display refresh. Keep it that way; it's the
   prerequisite for network sync and deterministic replays.
4. **No per-frame allocation in hot paths** — pools for particles; pre-render
   immutable sprites. (Both done in Phase 1.)
5. **Server is authoritative online** — clients send *inputs*, never scores.
   Prevents cheating and makes scaling a matter of server capacity, not trust.

---

## Phase 1 — In-file refactor ✅ (done)

| Change | Why it scales |
|---|---|
| `CONFIG` object + `LEVELS[]` data table | Add level 6 = one line; rebalance without touching physics |
| `createPlayer/Defender/Ball()` factories | 2P mode = `createPlayer(2)`, not copied literals |
| Sprites pre-rendered to offscreen canvases | 1 `drawImage` vs ~240 `fillRect`s per sprite/frame |
| Particle pool | No GC churn when effects grow |

All existing gameplay tests pass after this refactor.

## Phase 2 — Split into ES modules ✅ (done)

Implemented as described below: `src/config|palette|audio|sprites|entities|particles|input|physics|render|game|main.js`,
Vite for dev/build, and 23 `node --test` suites. Physics is pure and
event-based (`stepPlayer`/`stepDefender`/`computeShot`/`stepBall` return
events; `Game` interprets them), so the server in Phase 5 can import the
exact same simulation.

```
src/
  config.js       CONFIG + LEVELS (later: levels/*.json, fetched at boot)
  palette.js      PAL
  audio.js        ensureAudio/beep/sfx
  sprites.js      sprite maps, palettes, makeSpriteCanvas
  entities.js     factories + hoopGeometry
  input.js        keyboard/touch → normalized input state
  physics.js      player/defender/ball step functions (pure, testable)
  render.js       drawText/drawScene/drawTitle/drawGameOver
  game.js         state machine, update(), startGame/resetGame
  main.js         loop, DOM wiring
index.html        entry only
```

Then: **Vite** for dev/build, **Vitest** for the headless tests (already
written — just import the modules instead of stubbing the DOM), **ESLint +
Prettier**, **GitHub Actions** CI (lint → test → build → deploy).

## Phase 3 — Content scaling ✅ (done)

Implemented in `src/content.js`: 4 modes (`shootout`, `first-to-10`, `sudden-death`, `endless`), 4 skins, levels expanded 5 → 7. Select via `?mode=` / `?skin=` URL params.

- Level JSON: rim height, defender AI profile, court/sky theme, shot clock, win target.
- Skin packs: jersey palettes are already data (`PLAYER_PAL`) — unlockable skins
  are a palette table + a save-file field.
- Modes: 1-minute shootout (current), "first to 10", sudden-death, endless.
  Each mode = a small config object, shared simulation.

## Phase 4 — Local 2P ✅ (done)

Implemented: per-scheme `Input` instances (P1 arrows+X, P2 WASD+K), `game.players[]` / `scores[]` / `owner`, defender disabled in 2P, winner on clock/winScore.

- `input.js` maps two schemes: P1 arrows/X, P2 WASD/K. `createPlayer(2)`.
- World holds `players[]` instead of a single `player`; ball possession becomes
  `ball.owner` (player index or `null`). Defender becomes optional in 2P.
- Same fixed-step sim → works identically on any refresh rate.

## Phase 5 — Online multiplayer ✅ (server skeleton done)

Implemented in `server/`: pure `Room` class reusing `src/physics.js` authoritatively, 30 Hz snapshot broadcast via `ws`, wire protocol documented in `server/README.md`. Client-side online play (prediction/interpolation) is the remaining piece.

```
Browser (client) ──inputs──▶  Authoritative server (Node/ws or Go)
   ▲  ◀── state snapshots @ 20–30 Hz ──┘
   └── client prediction + interpolation for smoothness
```

- Server owns score/hoop/level; clients send `{frame, move, jump, shoot}`.
- Rooms by code, max 4 players; snapshot + delta compression if it grows.
- Latency handling: predict locally, reconcile on server snapshots; don't
  try to make the client authoritative — it will be cheated and desync.
- Scaling: server is **stateless** (room state in Redis via pub/sub), so add
  instances behind a load balancer as player count grows. Leaderboards in
  Postgres (write on game-over only, not per shot).

## Phase 6 — Distribution & operations ✅ (CI/Docker done)

CI and Docker are done: GitHub Actions (`.github/workflows/ci.yml`)
installs with `npm ci` on Node 22 and runs `npm run lint`
(`scripts/check-syntax.js`, `node --check` over `src/*.js` +
`vite.config.js`), `npm test`, and `npm run build` on every push and
pull request. A `Dockerfile` (node:22-alpine) builds the static
`dist/` and serves it with `npm run preview` on port 4173.

Still to do:

- Static client on a **CDN** (Cloudflare Pages / S3+CloudFront) — near-zero
  cost, scales infinitely for single-player traffic. The `dist/` build
  from CI/Docker is ready to publish; no host is wired up yet.
- Server: Docker → one VM → Kubernetes when room count justifies it.
  (The client Dockerfile above is done; there is no server yet.)
- Telemetry from day one: shots/makes, level reached, sessions, latency —
  otherwise you can't tell what to tune. Privacy: aggregate, no PII.
- Load test the room server (k6 / autocannon) before announcing it.

## What *not* to do

- Don't split into many files *before* fixing gameplay (Phase 1 first — done).
- Don't add a framework (React/etc.) to the game loop — Canvas + plain JS is
  faster and simpler here. A framework is fine for menus/leaderboards only.
- Don't let clients compute scores online — server authority (Phase 5).

## Suggested order

Phase 2 (modules + tests) → Phase 3 (a few data-driven levels/modes) →
Phase 4 (2P) → Phase 5 (online) → Phase 6 (infra). Each phase is shippable
on its own and keeps the current single-file build as the fallback.

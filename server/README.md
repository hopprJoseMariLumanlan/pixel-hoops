# Pixel Hoops — Authoritative Server

A thin WebSocket host around the pure simulation in `../src/`
(`physics.js`, `entities.js`, `config.js`). The server runs the
simulation; clients only send inputs and render snapshots.

## Run

```sh
cd server && npm install && npm start   # PORT env var, default 3000
```

`room.js` has no dependencies and can be unit-tested directly
(`node --test ../tests/server-room.test.js`). `ws` is imported only
by `index.js`.

## Design rule: clients never send scores

Scores, positions, and ball state exist only in the server's `Room`.
A client that sends `score`, `x`, or any other state field is
ignored — `index.js` only ever reads `left` / `right` / `jump` /
`shoot` from `input` messages. The server is authoritative because
every client renders the same server-computed snapshot, so a lying
client gains nothing.

## Wire protocol

All messages are JSON over a WebSocket. Ticks run at 30 Hz.

### Client → server

```json
{ "type": "join", "room": "CODE" }
```

Join (or create) the room named `CODE` (a non-empty string, e.g. a
4-letter code). A connection that joins a second room leaves the
first. Rooms are deleted when their last player leaves, and a full
room (4 players by default) replies `{ "type": "error", "message": "room full" }`.

```json
{ "type": "input", "left": true, "right": false, "jump": false, "shoot": false }
```

One input per tick is ideal, but the server keeps the **last** input
per connection and reuses it until a new one arrives. Send inputs as
often as you like; missing inputs are treated as idle
(`left`/`right`/`jump`/`shoot` all false). `jump` is a level, not an
edge — `Room` steps it as `jumpJustPressed` each tick, and a jump
only fires while the player is on the ground, so holding it re-jumps
on landing. `shoot` only launches the ball when the sender currently
owns it.

### Server → client

```json
{ "type": "joined", "room": "CODE", "playerId": "p1", "state": { "...snapshot..." } }
```

Sent once, immediately on join. `playerId` is the sender's id for
this room (`p1`, `p2`, … in join order). Use it to tell "me" from
other players in snapshots.

```json
{ "type": "snapshot", "state": { "...snapshot..." } }
```

Broadcast to every client in the room after each 30 Hz tick.

```json
{ "type": "error", "message": "room full" }
```

### Snapshot shape

```json
{
  "tick": 42,
  "room": "CODE",
  "players": [{ "id": "p1", "x": 52, "y": 192, "onGround": true, "facing": 1 }],
  "ball": { "x": 64, "y": 199, "vx": 0, "vy": 0, "hasBall": true, "owner": 0 },
  "scores": [0],
  "level": 1
}
```

- `players` is in join order; `scores[i]` belongs to `players[i]`.
- `ball.owner` is an **index into `players`** (`-1` when the room is
  empty), or the holder while `hasBall` is true.
- `level` is always `1` in this skeleton.

## Room API (`room.js`)

```js
import { Room } from './room.js';

const room = new Room('CODE');            // (id, maxPlayers = 4)
const id = room.addPlayer();              // 'p1', 'p2', … or null if full
room.removePlayer(id);                    // -> boolean

room.step(new Map([[id, { left, right, jumpPressed, shoot }]]));
                                          // plain objects keyed by id also work;
                                          // missing ids are idle. Returns snapshot()
room.snapshot();                          // JSON-safe object above
```

`step()` steps each player with `stepPlayer`, attaches the held ball
to the owner, launches it via `computeShot` only on the owner's
`shoot`, steps a loose ball with `stepBall` (defender parked at
x=200, never stepped), credits `score` events to `scores[owner]`
(3 for a three, 2 otherwise), and re-attaches the ball on
`retrieve`.

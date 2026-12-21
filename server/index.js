import { createServer } from 'node:http';
import { WebSocketServer, WebSocket } from 'ws';
import { Room } from './room.js';

// Authoritative multiplayer entry point: the only file that knows
// about WebSockets, timers, or I/O. It owns a map of Room objects,
// buffers each connection's latest input, ticks every room at 30 Hz
// with those inputs (missing input = idle), and broadcasts snapshots.
// Clients never send positions or scores — scores exist only in Room.

const PORT = process.env.PORT || 3000;
const TICK_MS = 1000 / 30;

const rooms = new Map(); // room code -> Room

const httpServer = createServer((_req, res) => {
  res.writeHead(200, { 'Content-Type': 'text/plain' });
  res.end('Pixel Hoops server — connect over WebSocket and send {type:"join", room:"CODE"}\n');
});

const wss = new WebSocketServer({ server: httpServer });

function send(ws, message) {
  if (ws.readyState === WebSocket.OPEN) ws.send(JSON.stringify(message));
}

function leaveRoom(ws) {
  if (!ws.roomCode) return;
  const room = rooms.get(ws.roomCode);
  if (room) {
    room.removePlayer(ws.playerId);
    if (room.players.length === 0) rooms.delete(ws.roomCode);
  }
  ws.roomCode = null;
  ws.playerId = null;
  ws.input = null;
}

wss.on('connection', (ws) => {
  ws.roomCode = null;
  ws.playerId = null;
  ws.input = null; // last {left, right, jumpPressed, shoot} seen

  ws.on('message', (data) => {
    let message;
    try { message = JSON.parse(data.toString()); } catch { return; }

    if (message.type === 'join') {
      if (typeof message.room !== 'string' || !message.room) return;
      leaveRoom(ws);
      let room = rooms.get(message.room);
      if (!room) {
        room = new Room(message.room);
        rooms.set(message.room, room);
      }
      const playerId = room.addPlayer();
      if (!playerId) {
        send(ws, { type: 'error', message: 'room full' });
        return;
      }
      ws.roomCode = message.room;
      ws.playerId = playerId;
      send(ws, { type: 'joined', room: message.room, playerId, state: room.snapshot() });
    } else if (message.type === 'input' && ws.playerId) {
      // Normalize the wire shape ({jump}) to Room's shape; ignore any
      // other fields a client might send — scores are server-only.
      ws.input = {
        left: !!message.left,
        right: !!message.right,
        jumpPressed: !!message.jump,
        shoot: !!message.shoot,
      };
    }
  });

  ws.on('close', () => leaveRoom(ws));
  ws.on('error', () => leaveRoom(ws));
});

setInterval(() => {
  for (const room of rooms.values()) {
    const inputs = new Map();
    for (const client of wss.clients) {
      if (client.roomCode === room.id && client.playerId) {
        inputs.set(client.playerId, client.input ?? { left: false, right: false, jumpPressed: false, shoot: false });
      }
    }
    room.step(inputs);
    const message = { type: 'snapshot', state: room.snapshot() };
    for (const client of wss.clients) {
      if (client.roomCode === room.id) send(client, message);
    }
  }
}, TICK_MS);

httpServer.listen(PORT, () => console.log(`Pixel Hoops server on :${PORT}`));

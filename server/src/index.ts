import { WebSocketServer } from 'ws';
import type { WSMessage } from './types.js';
import { routeMessage } from './router.js';
import { handleDisconnect } from './handlers/gameplay.js';

const PORT = process.env.PORT ? parseInt(process.env.PORT) : 3000;

const wss = new WebSocketServer({ port: PORT });

console.log(`WebSocket server started on ws://localhost:${PORT}`);

wss.on('connection', (ws) => {
  ws.on('message', (raw) => {
    try {
      const message: WSMessage = JSON.parse(raw.toString());
      routeMessage(ws, message);
    } catch {
      ws.send(
        JSON.stringify({
          type: 'error',
          data: { message: 'Invalid JSON' },
          id: 0,
        }),
      );
    }
  });

  ws.on('close', () => {
    handleDisconnect(ws);
  });
});
import { randomUUID } from 'node:crypto';
import type { WebSocket } from 'ws';
import type { Game } from './types.js';
import { db } from './storage.js';

const CODE_CHARS = 'ABCDEFGHIJKLMNOPQRSTUVWXYZ0123456789';
const CODE_LENGTH = 6;

export function generateId(): string {
  return randomUUID();
}

export function generateCode(): string {
  let code = '';
  for (let i = 0; i < CODE_LENGTH; i++) {
    code += CODE_CHARS[Math.floor(Math.random() * CODE_CHARS.length)];
  }
  return code;
}

export function sendMessage(ws: WebSocket, type: string, data: unknown): void {
  if (ws.readyState === ws.OPEN) {
    ws.send(JSON.stringify({ type, data, id: 0 }));
  }
}

export function broadcastToGame(game: Game, type: string, data: unknown): void {
  const hostUser = db.users.get(game.hostId);
  if (hostUser?.ws) {
    sendMessage(hostUser.ws, type, data);
  }

  for (const player of game.players) {
    if (player.ws) {
      sendMessage(player.ws, type, data);
    }
  }
}

export function findUserByWs(ws: WebSocket): string | undefined {
  for (const [name, user] of db.users) {
    if (user.ws === ws) return name;
  }
  return undefined;
}

export function broadcastPlayersUpdate(game: Game): void {
  broadcastToGame(
    game,
    'update_players',
    game.players.map((p) => ({ name: p.name, index: p.index, score: p.score })),
  );
}

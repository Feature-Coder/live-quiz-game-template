import type { WebSocket } from 'ws';
import type { WSMessage } from './types.js';
import { handleReg } from './handlers/auth.js';
import { handleCreateGame, handleJoinGame, handleStartGame } from './handlers/game.js';
import { handleAnswer } from './handlers/gameplay.js';
import { sendMessage } from './utils.js';

export function routeMessage(ws: WebSocket, message: WSMessage): void {
  const { type, data } = message;

  switch (type) {
    case 'reg':
      handleReg(ws, data);
      break;
    case 'create_game':
      handleCreateGame(ws, data);
      break;
    case 'join_game':
      handleJoinGame(ws, data);
      break;
    case 'start_game':
      handleStartGame(ws, data);
      break;
    case 'answer':
      handleAnswer(ws, data);
      break;
    default:
      sendMessage(ws, 'error', { message: `Unknown command: ${type}` });
  }
}

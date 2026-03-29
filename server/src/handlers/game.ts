import type { WebSocket } from 'ws';
import type { CreateGameData, JoinGameData, StartGameData, Game } from '../types.js';
import { db } from '../storage.js';
import {
  generateId,
  generateCode,
  sendMessage,
  broadcastToGame,
  findUserByWs,
  broadcastPlayersUpdate,
} from '../utils.js';
import { sendQuestion } from './gameplay.js';
import { isValidQuestion } from '../validators.js';

export function handleCreateGame(ws: WebSocket, data: CreateGameData): void {
  const userName = findUserByWs(ws);
  if (!userName) {
    sendMessage(ws, 'error', { message: 'Not authenticated' });
    return;
  }

  const { questions } = data;
  if (!questions || !Array.isArray(questions) || questions.length === 0) {
    sendMessage(ws, 'error', { message: 'At least one question is required' });
    return;
  }

  for (const q of questions) {
    if (!isValidQuestion(q)) {
      sendMessage(ws, 'error', { message: 'Invalid question format' });
      return;
    }
  }

  const gameId = generateId();
  const code = generateCode();

  const game: Game = {
    id: gameId,
    code,
    hostId: userName,
    questions,
    players: [],
    currentQuestion: -1,
    status: 'waiting',
    playerAnswers: new Map(),
  };

  db.games.set(gameId, game);

  sendMessage(ws, 'game_created', { gameId, code });
}

export function handleJoinGame(ws: WebSocket, data: JoinGameData): void {
  const userName = findUserByWs(ws);
  if (!userName) {
    sendMessage(ws, 'error', { message: 'Not authenticated' });
    return;
  }

  const { code } = data;
  if (!code) {
    sendMessage(ws, 'error', { message: 'Room code is required' });
    return;
  }

  let targetGame: Game | undefined;
  for (const game of db.games.values()) {
    if (game.code === code.toUpperCase()) {
      targetGame = game;
      break;
    }
  }

  if (!targetGame) {
    sendMessage(ws, 'error', { message: 'Game not found' });
    return;
  }

  if (targetGame.status !== 'waiting') {
    sendMessage(ws, 'error', { message: 'Game already started' });
    return;
  }

  if (targetGame.players.some((p) => p.name === userName)) {
    sendMessage(ws, 'error', { message: 'Already in this game' });
    return;
  }

  const user = db.users.get(userName);
  targetGame.players.push({
    name: userName,
    index: user?.index ?? generateId(),
    score: 0,
    ws,
  });

  sendMessage(ws, 'game_joined', { gameId: targetGame.id });

  broadcastToGame(targetGame, 'player_joined', {
    playerName: userName,
    playerCount: targetGame.players.length,
  });

  broadcastPlayersUpdate(targetGame);
}

export function handleStartGame(ws: WebSocket, data: StartGameData): void {
  const userName = findUserByWs(ws);
  if (!userName) {
    sendMessage(ws, 'error', { message: 'Not authenticated' });
    return;
  }

  const { gameId } = data;
  const game = db.games.get(gameId);

  if (!game) {
    sendMessage(ws, 'error', { message: 'Game not found' });
    return;
  }

  if (game.hostId !== userName) {
    sendMessage(ws, 'error', { message: 'Only the host can start the game' });
    return;
  }

  if (game.status !== 'waiting') {
    sendMessage(ws, 'error', { message: 'Game already started' });
    return;
  }

  game.status = 'in_progress';
  game.currentQuestion = 0;

  sendQuestion(game);
}

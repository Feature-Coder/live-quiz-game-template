import type { WebSocket } from 'ws';
import type { AnswerData, Game } from '../types.js';
import { db } from '../storage.js';
import { sendMessage, broadcastToGame, findUserByWs, broadcastPlayersUpdate } from '../utils.js';

const BASE_POINTS = 1000;
const NEXT_QUESTION_DELAY_MS = 3000;

export function sendQuestion(game: Game): void {
  const question = game.questions[game.currentQuestion];
  game.questionStartTime = Date.now();
  game.playerAnswers = new Map();

  for (const player of game.players) {
    player.hasAnswered = false;
    player.answeredCorrectly = false;
    player.answerTime = undefined;
  }

  broadcastToGame(game, 'question', {
    questionNumber: game.currentQuestion + 1,
    totalQuestions: game.questions.length,
    text: question.text,
    options: question.options,
    timeLimitSec: question.timeLimitSec,
  });

  game.questionTimer = setTimeout(() => {
    endQuestion(game);
  }, question.timeLimitSec * 1000);
}

export function handleAnswer(ws: WebSocket, data: AnswerData): void {
  const userName = findUserByWs(ws);
  if (!userName) {
    sendMessage(ws, 'error', { message: 'Not authenticated' });
    return;
  }

  const { gameId, questionIndex, answerIndex } = data;
  const game = db.games.get(gameId);

  if (!game) {
    sendMessage(ws, 'error', { message: 'Game not found' });
    return;
  }

  if (game.status !== 'in_progress') {
    sendMessage(ws, 'error', { message: 'Game is not in progress' });
    return;
  }

  if (game.currentQuestion !== questionIndex) {
    sendMessage(ws, 'error', { message: 'Wrong question index' });
    return;
  }

  const player = game.players.find((p) => p.name === userName);
  if (!player) {
    sendMessage(ws, 'error', { message: 'Not a player in this game' });
    return;
  }

  if (player.hasAnswered) {
    sendMessage(ws, 'error', { message: 'Already answered' });
    return;
  }

  player.hasAnswered = true;
  player.answerTime = Date.now();

  const question = game.questions[game.currentQuestion];
  player.answeredCorrectly = answerIndex === question.correctIndex;

  game.playerAnswers.set(userName, {
    answerIndex,
    timestamp: player.answerTime,
  });

  sendMessage(ws, 'answer_accepted', { questionIndex });

  const allAnswered = game.players.every((p) => p.hasAnswered);
  if (allAnswered) {
    if (game.questionTimer) {
      clearTimeout(game.questionTimer);
      game.questionTimer = undefined;
    }
    endQuestion(game);
  }
}

function endQuestion(game: Game): void {
  game.questionTimer = undefined;

  const question = game.questions[game.currentQuestion];
  const questionStartTime = game.questionStartTime ?? Date.now();

  const playerResults = game.players.map((player) => {
    let pointsEarned = 0;

    if (player.hasAnswered && player.answeredCorrectly && player.answerTime) {
      const timeSpentSec = (player.answerTime - questionStartTime) / 1000;
      const timeRemainingSec = question.timeLimitSec - timeSpentSec;
      if (timeRemainingSec > 0) {
        pointsEarned = Math.round(
          BASE_POINTS * (timeRemainingSec / question.timeLimitSec),
        );
      }
    }

    player.score += pointsEarned;

    return {
      name: player.name,
      answered: player.hasAnswered ?? false,
      correct: player.answeredCorrectly ?? false,
      pointsEarned,
      totalScore: player.score,
    };
  });

  broadcastToGame(game, 'question_result', {
    questionIndex: game.currentQuestion,
    correctIndex: question.correctIndex,
    playerResults,
  });

  const isLastQuestion =
    game.currentQuestion >= game.questions.length - 1;

  if (isLastQuestion) {
    setTimeout(() => {
      finishGame(game);
    }, NEXT_QUESTION_DELAY_MS);
  } else {
    setTimeout(() => {
      game.currentQuestion++;
      sendQuestion(game);
    }, NEXT_QUESTION_DELAY_MS);
  }
}

function finishGame(game: Game): void {
  game.status = 'finished';

  const sorted = [...game.players].sort((a, b) => b.score - a.score);

  const scoreboard = sorted.map((player, idx) => ({
    name: player.name,
    score: player.score,
    rank: idx + 1,
  }));

  broadcastToGame(game, 'game_finished', { scoreboard });
}

export function handleDisconnect(ws: WebSocket): void {
  for (const [name, user] of db.users) {
    if (user.ws === ws) {
      user.ws = undefined;

      for (const game of db.games.values()) {
        const playerIndex = game.players.findIndex((p) => p.name === name);
        if (playerIndex !== -1) {
          game.players.splice(playerIndex, 1);

          if (game.status === 'waiting' || game.status === 'in_progress') {
            broadcastPlayersUpdate(game);
          }

          if (game.status === 'in_progress' && game.players.length > 0) {
            const allAnswered = game.players.every((p) => p.hasAnswered);
            if (allAnswered) {
              if (game.questionTimer) {
                clearTimeout(game.questionTimer);
                game.questionTimer = undefined;
              }
              endQuestion(game);
            }
          }
        }
      }

      break;
    }
  }
}

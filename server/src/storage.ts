import type { User, Game } from './types.js';

const users = new Map<string, User>();
const games = new Map<string, Game>();

export const db = { users, games };

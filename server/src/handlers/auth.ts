import type { WebSocket } from 'ws';
import type { RegData } from '../types.js';
import { db } from '../storage.js';
import { generateId, sendMessage } from '../utils.js';

export function handleReg(ws: WebSocket, data: RegData): void {
  const { name, password } = data;

  if (!name || !password) {
    sendMessage(ws, 'reg', {
      name: name || '',
      index: '',
      error: true,
      errorText: 'Name and password are required',
    });
    return;
  }

  const existingUser = db.users.get(name);

  if (existingUser) {
    if (existingUser.password !== password) {
      sendMessage(ws, 'reg', {
        name,
        index: existingUser.index,
        error: true,
        errorText: 'Incorrect password',
      });
      return;
    }

    existingUser.ws = ws;
    sendMessage(ws, 'reg', {
      name,
      index: existingUser.index,
      error: false,
      errorText: '',
    });
    return;
  }

  const index = generateId();
  db.users.set(name, { name, password, index, ws });

  sendMessage(ws, 'reg', {
    name,
    index,
    error: false,
    errorText: '',
  });
}

import type { Question } from './types.js';

export function isValidQuestion(q: unknown): q is Question {
  if (typeof q !== 'object' || q === null) return false;
  const candidate = q as Record<string, unknown>;

  return (
    typeof candidate.text === 'string' &&
    candidate.text.length > 0 &&
    Array.isArray(candidate.options) &&
    candidate.options.length === 4 &&
    typeof candidate.correctIndex === 'number' &&
    candidate.correctIndex >= 0 &&
    candidate.correctIndex <= 3 &&
    typeof candidate.timeLimitSec === 'number' &&
    candidate.timeLimitSec > 0
  );
}

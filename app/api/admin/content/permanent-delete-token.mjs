import { createHash, randomBytes } from 'node:crypto';

export const DELETE_CONFIRMATION_TTL_MS = 2 * 60 * 1000;
const TOKEN_PATTERN = /^[A-Za-z0-9_-]{43}$/;

export function createDeleteConfirmation(now = Date.now()) {
  const token = randomBytes(32).toString('base64url');
  return {
    token,
    tokenHash: hashDeleteConfirmation(token),
    expiresAt: new Date(now + DELETE_CONFIRMATION_TTL_MS).toISOString(),
  };
}

export function hashDeleteConfirmation(token) {
  if (typeof token !== 'string' || !TOKEN_PATTERN.test(token)) return null;
  return createHash('sha256').update(token, 'utf8').digest('hex');
}

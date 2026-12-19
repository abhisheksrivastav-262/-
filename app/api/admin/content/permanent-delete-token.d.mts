export const DELETE_CONFIRMATION_TTL_MS: number;
export function createDeleteConfirmation(now?: number): { token: string; tokenHash: string; expiresAt: string };
export function hashDeleteConfirmation(token: unknown): string | null;

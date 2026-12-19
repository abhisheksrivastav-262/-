export const SECURE_PERMANENT_DELETE_ENABLED: boolean;
export const SECURE_ADMIN_DELETIONS_ENABLED: boolean;
export const permanentDeleteDisabledMessage: string;
export const adminDeletionDisabledMessage: string;
export function isActiveSuperAdmin(auth: { user?: unknown; active?: boolean; role?: string | null } | null | undefined): boolean;

type PermanentDeleteTarget = { table: string; pageSlug?: string; titleColumn: string };
export const permanentDeleteTargets: Readonly<Record<string, PermanentDeleteTarget>>;
export function describeContentDeleteTarget(type: string): PermanentDeleteTarget | null;

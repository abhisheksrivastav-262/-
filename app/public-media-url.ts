/** Turn a stored public-media object key into its public Supabase URL.
 * Absolute URLs and app-local paths are passed through unchanged.
 */
export function publicMediaUrl(value?: string | null): string | undefined {
  const raw = value?.trim();
  if (!raw) return undefined;
  if (/^(https?:|data:|blob:)/i.test(raw) || raw.startsWith('/')) return raw;
  const base = process.env.NEXT_PUBLIC_SUPABASE_URL?.replace(/\/+$/, '');
  if (!base) return raw;
  const key = raw.replace(/^public-media\//, '').split('/').map(encodeURIComponent).join('/');
  return `${base}/storage/v1/object/public/public-media/${key}`;
}

import 'server-only';

const PRIVATE_APPLICATION_PHOTO = /^applications\/[0-9a-f]{8}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{12}\.(?:jpg|png)$/i;
const SAFE_PUBLIC_MEDIA_PATH = /^[a-z0-9_-][a-z0-9._/-]{0,480}\.(?:jpe?g|png|webp)$/i;
const STORAGE_BUCKETS = new Set(['membership-application-photos', 'public-media']);

function isSafePublicMediaPath(path: string) {
  return SAFE_PUBLIC_MEDIA_PATH.test(path)
    && !path.includes('\\')
    && !path.includes('//')
    && path.split('/').every((part) => part !== '.' && part !== '..');
}

function imageMimeType(path: string) {
  const extension = path.split('.').pop()?.toLowerCase();
  if (extension === 'jpg' || extension === 'jpeg') return 'image/jpeg';
  if (extension === 'png') return 'image/png';
  if (extension === 'webp') return 'image/webp';
  return null;
}

function normalizePhotoReference(reference: string) {
  if (!reference || reference.startsWith('/') || reference.includes('..')) return null;

  // New records store the object key. Older approved member rows may store a
  // complete Supabase public/signed URL; accept it only from our configured
  // Supabase origin and only for the two known image buckets.
  let path = reference;
  if (/^https?:\/\//i.test(reference)) {
    try {
      const url = new URL(reference);
      const configuredUrl = process.env.NEXT_PUBLIC_SUPABASE_URL;
      if (!configuredUrl || url.origin !== new URL(configuredUrl).origin) return null;
      const match = url.pathname.match(/^\/storage\/v1\/object\/(?:sign|public|authenticated)\/([^/]+)\/(.+)$/);
      if (!match) return null;
      const bucket = decodeURIComponent(match[1]);
      if (!STORAGE_BUCKETS.has(bucket)) return null;
      path = decodeURIComponent(match[2]);
      if (bucket === 'membership-application-photos') {
        if (!PRIVATE_APPLICATION_PHOTO.test(path)) return null;
      } else if (!isSafePublicMediaPath(path)) return null;
      return { bucket, path };
    } catch {
      return null;
    }
  }

  if (PRIVATE_APPLICATION_PHOTO.test(path)) return { bucket: 'membership-application-photos', path };
  if (isSafePublicMediaPath(path)) return { bucket: 'public-media', path };
  return null;
}

/** Download member photos from the private application bucket or legacy public-media bucket. */
export async function downloadMemberPhoto(db: any, path: string | null) {
  if (!path) return null;
  const resolved = normalizePhotoReference(path);
  if (!resolved) return null;
  const mimeType = imageMimeType(resolved.path);
  if (!mimeType) return null;

  const { data, error } = await db.storage.from(resolved.bucket).download(resolved.path);
  if (error || !data) return null;
  return { data, mimeType };
}

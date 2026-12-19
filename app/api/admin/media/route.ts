import { NextResponse } from 'next/server';
import { createClient } from '@supabase/supabase-js';
import { getVerifiedRole } from '../../../auth/server';
import { adminDeletionDisabledMessage, SECURE_ADMIN_DELETIONS_ENABLED } from '../content/permanent-delete-config.mjs';

export const runtime = 'nodejs';

const imageReferences: Array<[string, string]> = [
  ['site_image_slots', 'image_path'],
  ['site_page_sections', 'image_path'], ['projects', 'image_path'], ['news', 'image_path'],
  ['events', 'image_path'], ['photo_albums', 'cover_path'], ['gallery_images', 'file_path'],
  ['project_reports', 'file_path'], ['members', 'photo_path'],
  ['videos', 'thumbnail_url'], ['awards', 'file_path'], ['annual_audit_reports', 'file_path'],
  ['awards', 'preview_image_path'], ['annual_audit_reports', 'preview_image_path'],
  ['homepage_slides', 'image_url'], ['management_team', 'photo_path'],
];

function adminClient() {
  const url = process.env.NEXT_PUBLIC_SUPABASE_URL;
  const key = process.env.SUPABASE_SERVICE_ROLE_KEY;
  return url && key ? createClient(url, key, { auth: { persistSession: false, autoRefreshToken: false } }) : null;
}

async function authorized() {
  const auth = await getVerifiedRole();
  return auth.user && auth.active && auth.role === 'super_admin' ? auth : null;
}

export async function POST(request: Request) {
  if (!await authorized()) return NextResponse.json({ error: 'सक्रिय Super Admin लॉगिन आवश्यक है।' }, { status: 403 });
  const db = adminClient();
  if (!db) return NextResponse.json({ error: 'सर्वर मीडिया स्टोरेज कॉन्फ़िगरेशन उपलब्ध नहीं है।' }, { status: 503 });

  let form: FormData;
  try { form = await request.formData(); } catch { return NextResponse.json({ error: 'तस्वीर अपलोड अनुरोध पढ़ा नहीं जा सका।' }, { status: 400 }); }
  const file = form.get('file');
  if (!(file instanceof File)) return NextResponse.json({ error: 'तस्वीर चुनें।' }, { status: 400 });
  if (file.size < 1 || file.size > 8 * 1024 * 1024) return NextResponse.json({ error: 'तस्वीर 8 MB से छोटी होनी चाहिए।' }, { status: 400 });

  const bytes = new Uint8Array(await file.arrayBuffer());
  const jpg = bytes[0] === 0xff && bytes[1] === 0xd8 && bytes[2] === 0xff;
  const png = bytes[0] === 0x89 && bytes[1] === 0x50 && bytes[2] === 0x4e && bytes[3] === 0x47;
  const webp = String.fromCharCode(...bytes.slice(0, 4)) === 'RIFF' && String.fromCharCode(...bytes.slice(8, 12)) === 'WEBP';
  const mime = jpg ? 'image/jpeg' : png ? 'image/png' : webp ? 'image/webp' : null;
  if (!mime) return NextResponse.json({ error: 'केवल वास्तविक JPEG, PNG या WebP तस्वीर स्वीकार है।' }, { status: 400 });

  const ext = mime === 'image/jpeg' ? 'jpg' : mime.split('/')[1];
  const folder = String(form.get('folder') || 'gallery').replace(/[^a-z0-9-]/gi, '').slice(0, 30) || 'gallery';
  const path = `${folder}/${crypto.randomUUID()}.${ext}`;
  const { error } = await db.storage.from('public-media').upload(path, bytes, { contentType: mime, upsert: false, cacheControl: '31536000' });
  if (error) {
    console.error('[admin-media] upload failed', { code: error.name || 'STORAGE_ERROR' });
    return NextResponse.json({ error: 'तस्वीर स्टोरेज में अपलोड नहीं हुई। Super Admin media bucket और storage permissions जाँचें।' }, { status: 503 });
  }
  const { data } = db.storage.from('public-media').getPublicUrl(path);
  return NextResponse.json({ path, url: data.publicUrl }, { status: 201 });
}

/** Cleanup is limited to a newly generated media key and refuses referenced objects. */
export async function DELETE(request: Request) {
  if (!await authorized()) return NextResponse.json({ error: 'सक्रिय Super Admin लॉगिन आवश्यक है।' }, { status: 403 });
  if (!SECURE_ADMIN_DELETIONS_ENABLED) return NextResponse.json({ error: adminDeletionDisabledMessage }, { status: 410 });
  const db = adminClient();
  if (!db) return NextResponse.json({ error: 'सर्वर मीडिया स्टोरेज कॉन्फ़िगरेशन उपलब्ध नहीं है।' }, { status: 503 });
  const path = new URL(request.url).searchParams.get('path') || '';
  if (!/^[a-z0-9-]{1,30}\/[0-9a-f-]{36}\.(jpg|png|webp)$/i.test(path)) return NextResponse.json({ error: 'केवल इस अनुरोध में बनी media file हटाई जा सकती है।' }, { status: 400 });

  for (const [table, column] of imageReferences) {
    const { data, error } = await db.from(table).select('id').eq(column, path).limit(1);
    if (error) {
      console.error('[admin-media] reference check failed', { table, code: error.code || 'DB_ERROR' });
      return NextResponse.json({ error: 'तस्वीर का उपयोग कहाँ हो रहा है, यह सुरक्षित रूप से जाँचा नहीं जा सका; file सुरक्षित रखी गई।' }, { status: 503 });
    }
    if (data?.length) return NextResponse.json({ error: 'यह तस्वीर किसी content record में उपयोग हो रही है; इसे नहीं हटाया गया।' }, { status: 409 });
  }

  const { error } = await db.storage.from('public-media').remove([path]);
  if (error) {
    console.error('[admin-media] cleanup failed', { code: error.name || 'STORAGE_ERROR' });
    return NextResponse.json({ error: 'अप्रयुक्त तस्वीर साफ नहीं हो सकी।' }, { status: 503 });
  }
  return NextResponse.json({ ok: true });
}

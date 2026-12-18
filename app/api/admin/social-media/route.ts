import { NextResponse } from 'next/server';
import { createClient as createSupabaseClient } from '@supabase/supabase-js';
import { getVerifiedRole } from '../../../auth/server';
import { defaultSocialLinks, type SocialLinks } from '../../../social-links';

const SETTINGS_KEY = 'website_social_links';

function serviceClient() {
  const url = process.env.NEXT_PUBLIC_SUPABASE_URL;
  const key = process.env.SUPABASE_SERVICE_ROLE_KEY;
  return url && key ? createSupabaseClient(url, key, { auth: { persistSession: false, autoRefreshToken: false } }) : null;
}

async function authorize() {
  const auth = await getVerifiedRole();
  return auth.user && auth.active && auth.role === 'super_admin' ? auth : null;
}

function validSocialUrl(value: unknown, service: keyof SocialLinks): value is string {
  if (typeof value !== 'string' || value.length > 500) return false;
  try {
    const url = new URL(value);
    if (url.protocol !== 'https:' || url.username || url.password) return false;
    const host = url.hostname.toLowerCase();
    if (service === 'facebook') return host === 'facebook.com' || host.endsWith('.facebook.com');
    if (service === 'instagram') return host === 'instagram.com' || host.endsWith('.instagram.com');
    return host === 'youtube.com' || host.endsWith('.youtube.com') || host === 'youtu.be';
  } catch {
    return false;
  }
}

export async function GET() {
  if (!await authorize()) return NextResponse.json({ error: 'सुपर एडमिन लॉगिन आवश्यक है।' }, { status: 403 });
  const db = serviceClient();
  if (!db) return NextResponse.json({ error: 'सर्वर एडमिन कॉन्फ़िगरेशन उपलब्ध नहीं है।' }, { status: 503 });
  const { data, error } = await db.from('system_settings').select('value').eq('key', SETTINGS_KEY).maybeSingle();
  if (error) return NextResponse.json({ error: 'सोशल मीडिया लिंक लोड नहीं हो सके।' }, { status: 500 });
  const value = data?.value && typeof data.value === 'object' && !Array.isArray(data.value) ? data.value as Partial<SocialLinks> : {};
  return NextResponse.json({ links: {
    facebook: typeof value.facebook === 'string' ? value.facebook : defaultSocialLinks.facebook,
    instagram: typeof value.instagram === 'string' ? value.instagram : defaultSocialLinks.instagram,
    youtube: typeof value.youtube === 'string' ? value.youtube : defaultSocialLinks.youtube,
  } }, { headers: { 'Cache-Control': 'no-store' } });
}

export async function PUT(request: Request) {
  const auth = await authorize();
  if (!auth) return NextResponse.json({ error: 'सुपर एडमिन लॉगिन आवश्यक है।' }, { status: 403 });
  const db = serviceClient();
  if (!db) return NextResponse.json({ error: 'सर्वर एडमिन कॉन्फ़िगरेशन उपलब्ध नहीं है।' }, { status: 503 });

  let body: { links?: Partial<SocialLinks> };
  try { body = await request.json(); } catch { return NextResponse.json({ error: 'अमान्य अनुरोध।' }, { status: 400 }); }
  const links = body.links;
  if (!links || !(['facebook', 'instagram', 'youtube'] as const).every((key) => validSocialUrl(links[key], key))) {
    return NextResponse.json({ error: 'Facebook, Instagram और YouTube के सही HTTPS लिंक दें।' }, { status: 400 });
  }

  const normalized: SocialLinks = { facebook: links.facebook!, instagram: links.instagram!, youtube: links.youtube! };
  const { error } = await db.from('system_settings').upsert({ key: SETTINGS_KEY, value: normalized, updated_at: new Date().toISOString() }, { onConflict: 'key' });
  if (error) return NextResponse.json({ error: 'सोशल मीडिया लिंक सुरक्षित नहीं हो सके।' }, { status: 500 });
  await db.from('activity_logs').insert({ actor_id: auth.user!.id, action: 'website.social_media.update', entity_type: 'system_settings' });
  return NextResponse.json({ ok: true, links: normalized });
}

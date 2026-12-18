import 'server-only';

import { createClient } from '@supabase/supabase-js';
import { unstable_noStore as noStore } from 'next/cache';
import { defaultSocialLinks, type SocialLinks } from './social-links';

const SETTINGS_KEY = 'website_social_links';

export async function getWebsiteSocialLinks(): Promise<SocialLinks> {
  noStore();
  const url = process.env.NEXT_PUBLIC_SUPABASE_URL;
  const secret = process.env.SUPABASE_SERVICE_ROLE_KEY;
  if (!url || !secret) return defaultSocialLinks;

  try {
    const db = createClient(url, secret, { auth: { persistSession: false, autoRefreshToken: false } });
    const { data, error } = await db.from('system_settings').select('value').eq('key', SETTINGS_KEY).maybeSingle();
    if (error || !data?.value || typeof data.value !== 'object' || Array.isArray(data.value)) return defaultSocialLinks;
    const value = data.value as Partial<SocialLinks>;
    return {
      facebook: typeof value.facebook === 'string' ? value.facebook : defaultSocialLinks.facebook,
      instagram: typeof value.instagram === 'string' ? value.instagram : defaultSocialLinks.instagram,
      youtube: typeof value.youtube === 'string' ? value.youtube : defaultSocialLinks.youtube,
    };
  } catch {
    return defaultSocialLinks;
  }
}

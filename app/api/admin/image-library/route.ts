import { NextResponse } from 'next/server';
import { createClient as createSupabaseClient } from '@supabase/supabase-js';
import { getVerifiedRole } from '../../../auth/server';
import { isActiveSuperAdmin } from '../content/permanent-delete-config.mjs';

const SOURCES = [
  ['site_image_slots', ['image_path'], 'Managed page image'],
  ['homepage_slides', ['image_url'], 'Homepage hero / slide'],
  ['site_page_sections', ['image_path'], 'Page section'],
  ['projects', ['image_path'], 'Project'], ['news', ['image_path'], 'News'], ['events', ['image_path'], 'Event'],
  ['photo_albums', ['cover_path'], 'Gallery album'], ['gallery_images', ['file_path'], 'Gallery photo'],
  ['videos', ['thumbnail_url'], 'Video thumbnail'], ['management_team', ['photo_path'], 'Management team'],
  ['awards', ['file_path', 'preview_image_path'], 'Award preview'], ['annual_audit_reports', ['file_path', 'preview_image_path'], 'Report preview'],
] as const;
const serviceClient = () => {
  const url = process.env.NEXT_PUBLIC_SUPABASE_URL, key = process.env.SUPABASE_SERVICE_ROLE_KEY;
  return url && key ? createSupabaseClient(url, key, { auth: { persistSession: false, autoRefreshToken: false } }) : null;
};

export async function GET() {
  const actor = await getVerifiedRole();
  if (!isActiveSuperAdmin(actor)) return NextResponse.json({ error: 'केवल सक्रिय Super Admin image library देख सकता है।' }, { status: 403 });
  const db = serviceClient();
  if (!db) return NextResponse.json({ error: 'सर्वर Admin configuration उपलब्ध नहीं है।' }, { status: 503 });
  const results = await Promise.all(SOURCES.map(async ([table, pathColumns, label]) => {
    const records: Record<string, any>[] = [];
    for (let offset = 0; offset < 50000; offset += 500) {
      const { data, error } = await db.from(table).select('*').range(offset, offset + 499);
      if (error) return { table, label, rows: [], warning: `public.${table}: ${error.code || 'read unavailable'}` };
      records.push(...(data || []));
      if ((data || []).length < 500) break;
    }
    const rows = records.flatMap((row: Record<string, any>) => pathColumns.flatMap((column) => {
      const path = row[column];
      if (typeof path !== 'string' || !path.trim()) return [];
      if (column === 'file_path' && !/\.(jpe?g|png|webp)(?:[?#].*)?$/i.test(path)) return [];
      return [{
        key: `${table}:${row.id || row.slot_key}:${column}`, table, recordId: row.id || row.slot_key,
        page: row.page_slug || (table === 'homepage_slides' ? 'home' : table === 'management_team' ? 'leadership' : table === 'gallery_images' || table === 'photo_albums' ? 'gallery' : table),
        section: row.section_key || label, title: row.title || row.name || row.caption || label,
        alt: column === 'image_path' || column === 'image_url' || column === 'cover_path' || column === 'file_path' || column === 'thumbnail_url' || column === 'photo_path'
          ? (row.image_alt || row.alt_text || row.caption || row.title || row.name || '') : (row.preview_image_alt || row.title || ''),
        altEn: row.image_alt_en || row.alt_text_en || row.preview_image_alt_en || '', path,
        published: row.published !== false, archived: row.archived === true, column,
      }];
    }));
    return { table, label, rows };
  }));
  const items: Array<Record<string, any>> = results.flatMap((result) => result.rows);
  const warnings = results.flatMap((result) => 'warning' in result ? [result.warning] : []);
  // Member photos are private by default. Include only active, approved photos
  // with both public-list and photo consent; return the public proxy URL rather
  // than the private Storage object path or any contact information.
  const today = new Date().toISOString().slice(0, 10);
  const { data: memberPhotos, error: memberPhotoError } = await db.from('members')
    .select('id,full_name,user_id,photo_path')
    .eq('status', 'approved').eq('public_directory', true).eq('public_directory_consent', true)
    .eq('public_photo', true).eq('public_photo_consent', true).not('photo_path', 'is', null)
    .or(`valid_until.is.null,valid_until.gte.${today}`);
  if (memberPhotoError) warnings.push(`सहमति वाले सदस्य photos उपलब्ध नहीं: ${memberPhotoError.code || 'read unavailable'}`);
  else {
    const memberRows = memberPhotos || [];
    const userIds = memberRows.map((member: any) => member.user_id).filter(Boolean);
    let activeUserIds = new Set<string>();
    if (userIds.length) {
      const { data: profiles, error } = await db.from('profiles').select('id,is_active,account_status').in('id', userIds);
      if (error) warnings.push(`सदस्य account status सत्यापित नहीं हुआ: ${error.code || 'read unavailable'}`);
      else activeUserIds = new Set((profiles || []).filter((profile: any) => profile.is_active === true && profile.account_status === 'active').map((profile: any) => profile.id));
    }
    for (const member of memberRows as any[]) {
      if (member.user_id && !activeUserIds.has(member.user_id)) continue;
      items.push({ key: `members:${member.id}:public-photo`, table: 'members', recordId: member.id, page: 'members', section: 'consented member photo', title: member.full_name, alt: `${member.full_name} की सार्वजनिक सहमति वाली फोटो`, altEn: '', path: `/api/public/members/${member.id}/photo`, published: true, archived: false, column: 'photo_path' });
    }
  }
  const grouped = new Map<string, any>();
  for (const item of items) {
    const entry = grouped.get(item.path) || { path: item.path, title: item.title, alt: item.alt, altEn: item.altEn, reusable: true, references: [] };
    entry.references.push({ key: item.key, page: item.page, section: item.section, table: item.table, recordId: item.recordId, column: item.column, published: item.published, archived: item.archived });
    if (item.table === 'members') entry.reusable = false;
    grouped.set(item.path, entry);
  }
  return NextResponse.json({ items: [...grouped.values()], warnings }, { headers: { 'Cache-Control': 'no-store' } });
}

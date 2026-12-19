import { NextResponse } from 'next/server';
import { createClient } from '@supabase/supabase-js';
import { getVerifiedRole } from '../../../../auth/server';
import { isActiveSuperAdmin } from '../permanent-delete-config.mjs';

export const runtime = 'nodejs';

const targets: Record<string, { table: string; column: string; pageSlug?: string; archive: boolean }> = {
  home_sections: { table: 'site_page_sections', column: 'image_path', pageSlug: 'home', archive: false },
  about_sections: { table: 'site_page_sections', column: 'image_path', pageSlug: 'about', archive: false },
  page_mission_vision_sections: { table: 'site_page_sections', column: 'image_path', pageSlug: 'mission-vision', archive: false },
  page_objectives_sections: { table: 'site_page_sections', column: 'image_path', pageSlug: 'objectives', archive: false },
  page_structure_sections: { table: 'site_page_sections', column: 'image_path', pageSlug: 'structure', archive: false },
  page_welfare_sections: { table: 'site_page_sections', column: 'image_path', pageSlug: 'welfare', archive: false },
  page_timely_justice_sections: { table: 'site_page_sections', column: 'image_path', pageSlug: 'timely-justice', archive: false },
  page_membership_sections: { table: 'site_page_sections', column: 'image_path', pageSlug: 'membership', archive: false },
  page_join_sections: { table: 'site_page_sections', column: 'image_path', pageSlug: 'join', archive: false },
  page_activities_sections: { table: 'site_page_sections', column: 'image_path', pageSlug: 'activities', archive: false },
  page_donate_sections: { table: 'site_page_sections', column: 'image_path', pageSlug: 'donate', archive: false },
  page_contact_sections: { table: 'site_page_sections', column: 'image_path', pageSlug: 'contact', archive: false },
  projects: { table: 'projects', column: 'image_path', archive: false },
  news: { table: 'news', column: 'image_path', archive: false },
  events: { table: 'events', column: 'image_path', archive: false },
  photo_albums: { table: 'photo_albums', column: 'cover_path', archive: false },
  gallery_images: { table: 'gallery_images', column: 'file_path', archive: true },
  videos: { table: 'videos', column: 'thumbnail_url', archive: false },
  awards: { table: 'awards', column: 'preview_image_path', archive: false },
  annual_audit_reports: { table: 'annual_audit_reports', column: 'preview_image_path', archive: false },
  homepage_slides: { table: 'homepage_slides', column: 'image_url', archive: false },
  management_team: { table: 'management_team', column: 'photo_path', archive: false },
  site_image_slots: { table: 'site_image_slots', column: 'image_path', archive: true },
};

const references: Array<[string, string]> = [
  ['site_image_slots', 'image_path'], ['site_page_sections', 'image_path'], ['projects', 'image_path'],
  ['news', 'image_path'], ['events', 'image_path'], ['photo_albums', 'cover_path'],
  ['gallery_images', 'file_path'], ['project_reports', 'file_path'], ['members', 'photo_path'],
  ['videos', 'thumbnail_url'], ['awards', 'file_path'],
  ['annual_audit_reports', 'file_path'], ['awards', 'preview_image_path'],
  ['annual_audit_reports', 'preview_image_path'], ['homepage_slides', 'image_url'],
  ['management_team', 'photo_path'],
];

function dbClient() {
  const url = process.env.NEXT_PUBLIC_SUPABASE_URL;
  const key = process.env.SUPABASE_SERVICE_ROLE_KEY;
  return url && key ? createClient(url, key, { auth: { persistSession: false, autoRefreshToken: false } }) : null;
}

function sameOrigin(request: Request) {
  const origin = request.headers.get('origin');
  try { return Boolean(origin) && new URL(origin!).origin === new URL(request.url).origin; } catch { return false; }
}

export async function POST(request: Request) {
  const actor = await getVerifiedRole();
  if (!isActiveSuperAdmin(actor)) return NextResponse.json({ error: 'केवल सक्रिय Super Admin तस्वीर स्थायी रूप से हटा सकता है।' }, { status: 403 });
  if (!sameOrigin(request)) return NextResponse.json({ error: 'सुरक्षा जाँच विफल हुई; उसी वेबसाइट से अनुरोध करें।' }, { status: 403 });

  let body: any;
  try { body = await request.json(); } catch { return NextResponse.json({ error: 'अमान्य अनुरोध।' }, { status: 400 }); }
  const type = String(body.type || ''), id = String(body.id || ''), path = String(body.path || '');
  const target = targets[type];
  if (!target || !/^[0-9a-f-]{36}$/i.test(id) || !/^[a-z0-9-]{1,30}\/[0-9a-f-]{36}\.(jpg|png|webp)$/i.test(path)) {
    return NextResponse.json({ error: 'केवल admin द्वारा upload की गई मान्य image हटाई जा सकती है।' }, { status: 400 });
  }

  const db = dbClient();
  if (!db) return NextResponse.json({ error: 'Server image storage configuration उपलब्ध नहीं है।' }, { status: 503 });
  const stateColumns = type === 'gallery_images' ? 'archived' : 'archived,published';
  let recordQuery: any = db.from(target.table).select(`id,${target.column},${stateColumns}`).eq('id', id);
  if (target.pageSlug) recordQuery = recordQuery.eq('page_slug', target.pageSlug);
  const { data: recordValue, error: recordError } = await recordQuery.maybeSingle();
  const record = recordValue as Record<string, any> | null;
  if (recordError) return NextResponse.json({ error: 'चुना record verify नहीं हो सका; image सुरक्षित रखी गई।' }, { status: 503 });
  if (!record || record[target.column] !== path) return NextResponse.json({ error: 'Record में यही image अब नहीं है; कोई file नहीं हटाई गई।' }, { status: 409 });

  for (const [table, column] of references) {
    let query = db.from(table).select('id').eq(column, path).limit(1);
    if (table === target.table && column === target.column) query = query.neq('id', id);
    const { data, error } = await query;
    if (error) {
      console.error('[admin-image-delete] reference check failed', { table, code: error.code || 'DB_ERROR' });
      return NextResponse.json({ error: 'Image के सभी page references जाँचे नहीं जा सके; file सुरक्षित रखी गई।' }, { status: 503 });
    }
    if (data?.length) return NextResponse.json({ error: 'यह image दूसरी सामग्री में भी उपयोग हो रही है। सभी references बदलने के बाद ही इसे हटाएँ।' }, { status: 409 });
  }

  const logDetails = { path, column: target.column, status: 'requested' };
  const { data: audit, error: auditError } = await db.from('activity_logs').insert({
    actor_id: actor.user!.id,
    action: 'media.image_delete_requested',
    entity_type: target.table,
    entity_id: id,
    details: logDetails,
  }).select('id').single();
  if (auditError || !audit) {
    console.error('[admin-image-delete] audit insert failed', { code: auditError?.code || 'AUDIT_ERROR' });
    return NextResponse.json({ error: 'Audit log सुरक्षित नहीं हुआ; image या record में कोई बदलाव नहीं किया।' }, { status: 503 });
  }

  const previousArchived = record.archived;
  const previousPublished = record.published;
  const patch: Record<string, unknown> = { [target.column]: null };
  if (target.archive) {
    patch.archived = true;
    if (typeof previousPublished === 'boolean') patch.published = false;
  }
  const { data: detached, error: updateError } = await db.from(target.table).update(patch).eq('id', id).eq(target.column, path).select('id').maybeSingle();
  if (updateError || !detached) {
    await db.from('activity_logs').update({ details: { ...logDetails, status: 'not_detached' } }).eq('id', audit.id);
    return NextResponse.json({ error: 'Image record से सुरक्षित रूप से नहीं हट सकी; storage file सुरक्षित है।' }, { status: 409 });
  }

  // Recheck after detaching to catch a concurrent reference before touching Storage.
  for (const [table, column] of references) {
    const { data, error } = await db.from(table).select('id').eq(column, path).limit(1);
    if (error || data?.length) {
      const restore: Record<string, unknown> = { [target.column]: path, archived: previousArchived };
      if (typeof previousPublished === 'boolean') restore.published = previousPublished;
      const { error: restoreError } = await db.from(target.table).update(restore).eq('id', id).is(target.column, null);
      await db.from('activity_logs').update({ details: { ...logDetails, status: restoreError ? 'reference_check_failed_restore_failed' : 'reference_check_failed_restored' } }).eq('id', audit.id);
      return NextResponse.json({ error: restoreError ? 'Reference check असफल हुई और record restore नहीं हो सका; कृपया admin सहायता लें।' : 'दूसरा reference मिला या जाँच विफल हुई; image file सुरक्षित रखी गई और record restore किया गया।' }, { status: error ? 503 : 409 });
    }
  }

  const { error: storageError } = await db.storage.from('public-media').remove([path]);
  if (storageError) {
    const restore: Record<string, unknown> = { [target.column]: path, archived: previousArchived };
    if (typeof previousPublished === 'boolean') restore.published = previousPublished;
    const { error: restoreError } = await db.from(target.table).update(restore).eq('id', id).is(target.column, null);
    await db.from('activity_logs').update({ details: { ...logDetails, status: restoreError ? 'storage_failed_restore_failed' : 'storage_failed_restored' } }).eq('id', audit.id);
    console.error('[admin-image-delete] storage remove failed', { code: storageError.name || 'STORAGE_ERROR' });
    return NextResponse.json({ error: restoreError ? 'Storage deletion विफल हुई और record restore नहीं हो सका; कृपया admin सहायता लें।' : 'Storage से image नहीं हट सकी। Record restore कर दिया गया; बाद में दोबारा प्रयास करें।' }, { status: 503 });
  }

  const { error: completionAuditError } = await db.from('activity_logs').update({ details: { ...logDetails, status: 'deleted' } }).eq('id', audit.id);
  if (completionAuditError) console.error('[admin-image-delete] completion audit update failed', { code: completionAuditError.code || 'AUDIT_ERROR' });
  return NextResponse.json({ ok: true, auditWarning: Boolean(completionAuditError) }, { headers: { 'Cache-Control': 'no-store, private' } });
}

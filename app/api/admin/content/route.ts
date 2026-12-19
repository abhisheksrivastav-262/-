import { NextResponse } from 'next/server';
import { createClient as createSupabaseClient } from '@supabase/supabase-js';
import { getVerifiedRole } from '../../../auth/server';
import { describeContentDatabaseError } from './diagnostics.mjs';
import { legacyImageColumnWarning, retryWithoutMissingImageAlt } from './legacy-image-columns.mjs';
import { normalizeContentValues } from './content-normalize.mjs';
import { isActiveSuperAdmin, permanentDeleteDisabledMessage } from './permanent-delete-config.mjs';

const pageSectionFields = ['title', 'title_en', 'body', 'body_en', 'image_path', 'image_alt', 'image_alt_en', 'sort_order', 'published'];
const fields: Record<string, string[]> = {
  home_sections: ['title', 'title_en', 'body', 'body_en', 'image_path', 'image_alt', 'image_alt_en', 'sort_order', 'published'],
  about_sections: ['title', 'title_en', 'body', 'body_en', 'image_path', 'image_alt', 'image_alt_en', 'sort_order', 'published'],
  projects: ['title', 'title_en', 'description', 'description_en', 'category', 'category_en', 'location', 'location_en', 'budget_paise', 'target_paise', 'status', 'starts_on', 'completed_on', 'image_path', 'image_alt', 'image_alt_en', 'published'],
  news: ['slug', 'title', 'title_en', 'body', 'body_en', 'image_path', 'image_alt', 'image_alt_en', 'published', 'published_at'],
  events: ['title', 'title_en', 'description', 'description_en', 'location', 'location_en', 'starts_at', 'ends_at', 'image_path', 'image_alt', 'image_alt_en', 'published'],
  photo_albums: ['title', 'title_en', 'description', 'description_en', 'event_id', 'cover_path', 'image_alt', 'image_alt_en', 'published'],
  gallery_images: ['album_id', 'file_path', 'image_alt', 'image_alt_en', 'caption', 'caption_en', 'sort_order'],
  videos: ['title', 'title_en', 'description', 'description_en', 'youtube_url', 'thumbnail_url', 'image_alt', 'image_alt_en', 'category', 'category_en', 'event_id', 'published'],
  awards: ['title', 'title_en', 'issuer', 'issuer_en', 'received_on', 'description', 'description_en', 'file_path', 'preview_image_path', 'image_alt', 'image_alt_en', 'preview_image_alt', 'preview_image_alt_en', 'published'],
  annual_audit_reports: ['fiscal_year', 'title', 'title_en', 'file_path', 'preview_image_path', 'image_alt', 'image_alt_en', 'preview_image_alt', 'preview_image_alt_en', 'published'],
  homepage_slides: ['title', 'title_en', 'subtitle', 'subtitle_en', 'image_url', 'image_alt', 'image_alt_en', 'published', 'sort_order'],
  management_team: ['name', 'designation', 'designation_en', 'photo_path', 'image_alt', 'image_alt_en', 'biography', 'biography_en', 'sort_order', 'published'],
  site_image_slots: ['slot_key', 'page_slug', 'section_key', 'title', 'title_en', 'alt_text', 'alt_text_en', 'caption', 'caption_en', 'image_path', 'credit_text', 'credit_url', 'license_text', 'license_url', 'sort_order', 'published'],
  page_mission_vision_sections: pageSectionFields, page_objectives_sections: pageSectionFields, page_structure_sections: pageSectionFields,
  page_welfare_sections: pageSectionFields, page_timely_justice_sections: pageSectionFields, page_membership_sections: pageSectionFields,
  page_join_sections: pageSectionFields, page_activities_sections: pageSectionFields, page_donate_sections: pageSectionFields, page_contact_sections: pageSectionFields,
};

const pageForModule: Record<string, string> = {
  home_sections: 'home', about_sections: 'about', page_mission_vision_sections: 'mission-vision', page_objectives_sections: 'objectives',
  page_structure_sections: 'structure', page_welfare_sections: 'welfare', page_timely_justice_sections: 'timely-justice',
  page_membership_sections: 'membership', page_join_sections: 'join', page_activities_sections: 'activities',
  page_donate_sections: 'donate', page_contact_sections: 'contact',
};
const tableForModule = (module: string) => pageForModule[module] ? 'site_page_sections' : module;
const serviceClient = () => {
  const url = process.env.NEXT_PUBLIC_SUPABASE_URL;
  const key = process.env.SUPABASE_SERVICE_ROLE_KEY;
  return url && key ? createSupabaseClient(url, key, { auth: { persistSession: false, autoRefreshToken: false } }) : null;
};

async function authorize() {
  const auth = await getVerifiedRole();
  return isActiveSuperAdmin(auth) ? auth : null;
}

function validYouTubeUrl(value: unknown): value is string {
  if (typeof value !== 'string' || value.length > 2000) return false;
  try {
    const url = new URL(value);
    return url.protocol === 'https:' && !url.username && !url.password
      && ['youtube.com', 'www.youtube.com', 'm.youtube.com', 'youtu.be', 'www.youtu.be'].includes(url.hostname.toLowerCase());
  } catch { return false; }
}

function validImagePath(value: unknown): value is string {
  return typeof value === 'string' && value.length <= 2000
    && (/^https:\/\/[^\s"<>]+$/i.test(value) || /^\/[A-Za-z0-9_./-]+$/.test(value) || /^[A-Za-z0-9_-]+\/[A-Za-z0-9_./-]+$/.test(value));
}
function validOptionalHttps(value: unknown): boolean {
  return value === undefined || value === null || value === '' || (typeof value === 'string' && /^https:\/\/[^\s"<>]+$/i.test(value));
}

function validRequest(type: string, id: string) {
  return Boolean(fields[type]) && (!id || /^[0-9a-f-]{36}$/i.test(id));
}

export async function GET(request: Request) {
  const auth = await authorize();
  if (!auth) return NextResponse.json({ error: 'एडमिन लॉगिन आवश्यक है।' }, { status: 403 });
  const type = new URL(request.url).searchParams.get('type') || '';
  if (!validRequest(type, '')) return NextResponse.json({ error: 'अमान्य कंटेंट मॉड्यूल।' }, { status: 400 });
  const db = serviceClient();
  if (!db) return NextResponse.json({ error: 'सर्वर एडमिन कॉन्फ़िगरेशन उपलब्ध नहीं है।' }, { status: 503 });
  const view = new URL(request.url).searchParams.get('view') || 'active';
  if (!['active', 'archived', 'all'].includes(view)) return NextResponse.json({ error: 'अमान्य सूची विकल्प।' }, { status: 400 });
  let query = db.from(tableForModule(type)).select('*');
  if (view === 'active') query = query.eq('archived', false);
  if (view === 'archived') query = query.eq('archived', true);
  if (pageForModule[type]) query = query.eq('page_slug', pageForModule[type]);
  const orderedByPosition = Boolean(pageForModule[type]) || type === 'gallery_images';
  const { data, error } = await query.order(orderedByPosition ? 'sort_order' : 'created_at', { ascending: orderedByPosition }).limit(300);
  if (error) {
    const diagnostic = describeContentDatabaseError(error);
    console.error('[admin-content] read failed', { type, code: diagnostic.code });
    return NextResponse.json({ error: `कंटेंट लोड नहीं हुआ: ${diagnostic.reason}`, code: diagnostic.code }, { status: 500 });
  }
  return NextResponse.json({ items: data || [] }, { headers: { 'Cache-Control': 'no-store' } });
}

export async function POST(request: Request) {
  const auth = await authorize();
  if (!auth) return NextResponse.json({ error: 'एडमिन लॉगिन आवश्यक है।' }, { status: 403 });
  const db = serviceClient();
  if (!db) return NextResponse.json({ error: 'सर्वर एडमिन कॉन्फ़िगरेशन उपलब्ध नहीं है।' }, { status: 503 });
  let body: any;
  try { body = await request.json(); } catch { return NextResponse.json({ error: 'अमान्य अनुरोध।' }, { status: 400 }); }
  const type = String(body.type || '');
  if (!validRequest(type, '')) return NextResponse.json({ error: 'अमान्य कंटेंट मॉड्यूल।' }, { status: 400 });
  const values: Record<string, unknown> = normalizeContentValues(type, body.values || {}, fields[type]);
  if (pageForModule[type]) values.page_slug = pageForModule[type];
  // New content starts private. Publishing is an explicit follow-up action.
  if (fields[type].includes('published') && values.published === undefined) values.published = false;
  if (type === 'news' && !values.slug) {
    const base = String(values.title || '').toLowerCase().replace(/[^a-z0-9]+/g, '-').replace(/^-|-$/g, '').slice(0, 70) || 'samachar';
    values.slug = `${base}-${crypto.randomUUID().slice(0, 8)}`;
  }
  const required: Record<string, string[]> = {
    home_sections: ['title'], about_sections: ['title'], projects: ['title'], news: ['title', 'slug'], events: ['title'],
    photo_albums: ['title'], gallery_images: ['album_id', 'file_path'], videos: ['title', 'youtube_url'], awards: ['title'],
    annual_audit_reports: ['fiscal_year', 'title', 'file_path'], homepage_slides: ['title'], management_team: ['name', 'designation'],
    site_image_slots: ['slot_key', 'page_slug', 'section_key', 'title', 'image_path'],
  };
  const requiredFields = required[type] || (pageForModule[type] ? ['title'] : []);
  if (requiredFields.some((key) => !values[key])) return NextResponse.json({ error: 'शीर्षक और आवश्यक विवरण भरें।' }, { status: 400 });
  if (type === 'videos' && !validYouTubeUrl(values.youtube_url)) return NextResponse.json({ error: 'मान्य YouTube HTTPS लिंक दें।' }, { status: 400 });
  if (type === 'site_image_slots' && (!/^[a-z0-9][a-z0-9_-]{1,80}$/.test(String(values.slot_key || '')) || !/^(shared|home|about|mission-vision|objectives|structure|welfare|timely-justice|activities|membership|join|leadership|projects|news|videos|notices|events|gallery|reports|awards|donate|contact|members|verify)$/.test(String(values.page_slug || '')))) return NextResponse.json({ error: 'मान्य image slot key और website page चुनें।' }, { status: 400 });
  if (type === 'site_image_slots' && (!validImagePath(values.image_path) || !validOptionalHttps(values.credit_url) || !validOptionalHttps(values.license_url))) return NextResponse.json({ error: 'Image path और credit/license केवल सुरक्षित public HTTPS या स्थानीय media path होने चाहिए।' }, { status: 400 });
  const table = tableForModule(type);
  const { data, error, skippedColumns } = await retryWithoutMissingImageAlt(
    (compatibleValues) => db.from(table).insert({ ...compatibleValues, archived: false }).select('id').single(),
    table,
    values,
  );
  if (error) {
    const diagnostic = describeContentDatabaseError(error);
    console.error('[admin-content] create failed', { type, code: diagnostic.code });
    return NextResponse.json({ error: `कंटेंट सहेजा नहीं गया: ${diagnostic.reason}`, code: diagnostic.code }, { status: 400 });
  }
  await db.from('activity_logs').insert({ actor_id: auth.user!.id, action: `content.create.${type}`, entity_type: tableForModule(type), entity_id: data.id });
  return NextResponse.json({ id: data.id, warning: legacyImageColumnWarning(skippedColumns) }, { status: 201 });
}

export async function PATCH(request: Request) {
  const auth = await authorize();
  if (!auth) return NextResponse.json({ error: 'एडमिन लॉगिन आवश्यक है।' }, { status: 403 });
  const db = serviceClient();
  if (!db) return NextResponse.json({ error: 'सर्वर एडमिन कॉन्फ़िगरेशन उपलब्ध नहीं है।' }, { status: 503 });
  let body: any;
  try { body = await request.json(); } catch { return NextResponse.json({ error: 'अमान्य अनुरोध।' }, { status: 400 }); }
  const type = String(body.type || ''), id = String(body.id || '');
  if (!validRequest(type, id) || !id) return NextResponse.json({ error: 'अमान्य रिकॉर्ड।' }, { status: 400 });
  if (body.action === 'publish' || body.action === 'unpublish' || body.action === 'restore') {
    if (body.action !== 'restore' && !fields[type].includes('published')) return NextResponse.json({ error: 'इस मॉड्यूल में अलग publish state उपलब्ध नहीं है।' }, { status: 400 });
    const changes = body.action === 'restore'
      ? (fields[type].includes('published') ? { archived: false, published: false } : { archived: false })
      : { published: body.action === 'publish' };
    let actionQuery = db.from(tableForModule(type)).update(changes).eq('id', id);
    if (pageForModule[type]) actionQuery = actionQuery.eq('page_slug', pageForModule[type]);
    const { data: actionData, error: actionError } = await actionQuery.select('id').maybeSingle();
    if (actionError || !actionData) {
      const diagnostic = describeContentDatabaseError(actionError);
      console.error('[admin-content] status change failed', { type, action: body.action, code: diagnostic.code });
      return NextResponse.json({ error: `स्थिति नहीं बदली: ${diagnostic.reason}`, code: diagnostic.code }, { status: actionError ? 400 : 404 });
    }
    await db.from('activity_logs').insert({ actor_id: auth.user!.id, action: `content.${body.action}.${type}`, entity_type: tableForModule(type), entity_id: id });
    return NextResponse.json({ ok: true });
  }
  const values: Record<string, unknown> = normalizeContentValues(type, body.values || {}, fields[type]);
  if (pageForModule[type]) values.page_slug = pageForModule[type];
  if (!Object.keys(values).length) return NextResponse.json({ error: 'अपडेट के लिए फ़ील्ड नहीं दिए गए।' }, { status: 400 });
  if (type === 'videos' && values.youtube_url !== undefined && !validYouTubeUrl(values.youtube_url)) return NextResponse.json({ error: 'मान्य YouTube HTTPS लिंक दें।' }, { status: 400 });
  if (type === 'site_image_slots' && values.page_slug !== undefined && !/^(shared|home|about|mission-vision|objectives|structure|welfare|timely-justice|activities|membership|join|leadership|projects|news|videos|notices|events|gallery|reports|awards|donate|contact|members|verify)$/.test(String(values.page_slug))) return NextResponse.json({ error: 'मान्य website page चुनें।' }, { status: 400 });
  if (type === 'site_image_slots' && ((values.image_path !== undefined && !validImagePath(values.image_path)) || !validOptionalHttps(values.credit_url) || !validOptionalHttps(values.license_url))) return NextResponse.json({ error: 'Image path और credit/license केवल सुरक्षित public HTTPS या स्थानीय media path होने चाहिए।' }, { status: 400 });
  const table = tableForModule(type);
  const { data, error, skippedColumns } = await retryWithoutMissingImageAlt(
    (compatibleValues) => {
      let compatibleQuery = db.from(table).update(compatibleValues).eq('id', id);
      if (pageForModule[type]) compatibleQuery = compatibleQuery.eq('page_slug', pageForModule[type]);
      return compatibleQuery.select('id').maybeSingle();
    },
    table,
    values,
  );
  if (error || !data) {
    const diagnostic = describeContentDatabaseError(error);
    console.error('[admin-content] update failed', { type, code: diagnostic.code });
    return NextResponse.json({ error: `कंटेंट अपडेट नहीं हुआ: ${diagnostic.reason}`, code: diagnostic.code }, { status: error ? 400 : 404 });
  }
  await db.from('activity_logs').insert({ actor_id: auth.user!.id, action: `content.update.${type}`, entity_type: tableForModule(type), entity_id: id });
  return NextResponse.json({ ok: true, warning: legacyImageColumnWarning(skippedColumns) });
}

export async function DELETE(request: Request) {
  const auth = await authorize();
  if (!auth) return NextResponse.json({ error: 'एडमिन लॉगिन आवश्यक है।' }, { status: 403 });
  const params = new URL(request.url).searchParams;
  const type = params.get('type') || '', id = params.get('id') || '';
  if (!validRequest(type, id) || !id) return NextResponse.json({ error: 'अमान्य रिकॉर्ड।' }, { status: 400 });
  if (params.get('mode') === 'permanent') {
    return NextResponse.json({ error: permanentDeleteDisabledMessage }, { status: 410 });
  }
  const db = serviceClient();
  if (!db) return NextResponse.json({ error: 'सर्वर एडमिन कॉन्फ़िगरेशन उपलब्ध नहीं है।' }, { status: 503 });
  const archived = type === 'gallery_images' ? { archived: true } : { archived: true, published: false };
  let query = db.from(tableForModule(type)).update(archived).eq('id', id);
  if (pageForModule[type]) query = query.eq('page_slug', pageForModule[type]);
  const { data, error } = await query.select('id').maybeSingle();
  if (error || !data) {
    const diagnostic = describeContentDatabaseError(error);
    console.error('[admin-content] archive failed', { type, code: diagnostic.code });
    return NextResponse.json({ error: `कंटेंट आर्काइव नहीं हुआ: ${diagnostic.reason}`, code: diagnostic.code }, { status: error ? 400 : 404 });
  }
  await db.from('activity_logs').insert({ actor_id: auth.user!.id, action: `content.archive.${type}`, entity_type: tableForModule(type), entity_id: id });
  return NextResponse.json({ ok: true });
}

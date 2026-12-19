import test from 'node:test';
import assert from 'node:assert/strict';
import { readFile } from 'node:fs/promises';

const read = (path) => readFile(new URL(`../${path}`, import.meta.url), 'utf8');

test('image slot migration is additive, preserves seeded assets and never grants hard delete', async () => {
  const sql = await read('supabase/migrations/202612180017_complete_public_image_management.sql');
  assert.match(sql, /CREATE TABLE public\.site_image_slots/);
  assert.match(sql, /ON CONFLICT \(slot_key\) DO NOTHING/);
  assert.doesNotMatch(sql, /public\.members|membership_no/);
  assert.doesNotMatch(sql, /DELETE FROM|storage\.objects|storage\.buckets/);
  assert.doesNotMatch(sql, /GRANT\s+[^;]*\bDELETE\b/i);
  assert.match(sql, /GRANT INSERT, UPDATE ON TABLE public\.site_image_slots TO authenticated/);
  assert.match(sql, /site_image_slots_super_admin_update/);
  assert.match(sql, /public\.is_active_super_admin\(\)/);
  assert.match(sql, /An unexpected role inherits EXECUTE on public\.is_active_super_admin\(\)/);
  assert.match(sql, /Unexpected direct grants exist on public\.site_image_slots/);
  assert.match(sql, /An unexpected role has effective table access to public\.site_image_slots/);
  assert.match(sql, /p\.is_active IS TRUE/);
  assert.match(sql, /p\.account_status\s*=\s*'active'/);
  assert.match(sql, /p\.id\s*=\s*auth\.uid\(\)/);
  assert.match(sql, /r\.role\s*=\s*'super_admin'::public\.app_role/);
  assert.match(sql, /USING \(published AND NOT archived\)/);
});

test('corrective migration gates all image metadata and page-section writes on active Super Admin and disables client hard delete', async () => {
  const sql = await read('supabase/migrations/20261218001650_active_image_manager_security.sql');
  assert.match(sql, /CREATE FUNCTION public\.is_active_super_admin\(\)/);
  assert.match(sql, /site_image_slots already exists[\s\S]*before Migration 017/);
  assert.match(sql, /An unexpected role inherits EXECUTE on public\.is_active_super_admin\(\)/);
  assert.match(sql, /Unexpected direct CMS table grants require review/);
  assert.match(sql, /A custom role inherits effective CMS table privileges/);
  assert.match(sql, /acl.is_grantable/);
  assert.match(sql, /has_table_privilege\(r\.oid,c\.oid,'SELECT'\)/);
  assert.match(sql, /acl.privilege_type='DELETE'/);
  assert.match(sql, /p\.is_active IS TRUE/);
  assert.match(sql, /p\.account_status\s*=\s*'active'/);
  assert.match(sql, /r\.role\s*=\s*'super_admin'::public\.app_role/);
  assert.match(sql, /DROP POLICY site_page_sections_super_admin_manage/);
  assert.match(sql, /REVOKE DELETE ON TABLE public\.site_page_sections FROM PUBLIC, anon, authenticated/);
  assert.match(sql, /CREATE POLICY site_page_sections_super_admin_insert[\s\S]*?WITH CHECK \(public\.is_active_super_admin\(\)\)/);
  assert.match(sql, /CREATE POLICY %I ON public\.%I FOR UPDATE TO authenticated USING \(public\.is_active_super_admin\(\)\)/);
  assert.match(sql, /DROP POLICY super_admin_public_media_delete ON storage\.objects/);
  assert.match(sql, /DROP POLICY super_admin_public_media_upload ON storage\.objects/);
  assert.match(sql, /DROP POLICY super_admin_public_media_update ON storage\.objects/);
  assert.match(sql, /CREATE POLICY super_admin_public_media_upload_active ON storage\.objects[\s\S]*?public\.is_active_super_admin\(\)/);
  assert.match(sql, /CREATE POLICY super_admin_public_media_update_active ON storage\.objects[\s\S]*?public\.is_active_super_admin\(\)/);
  assert.doesNotMatch(sql, /CREATE POLICY [^;]+ ON storage\.objects\s+FOR DELETE/i);
  assert.doesNotMatch(sql, /storage\.objects[\s\S]{0,180}(DELETE FROM|\.remove\()/i);
  assert.match(sql, /public_media_read/);
  assert.match(sql, /public-media.*public/i);
  assert.match(sql, /Storage policies differ from the reviewed Migration 008 public-media baseline/);
  assert.match(sql, /super_admin_public_media_upload/);
  assert.match(sql, /public_gallery_images_read/);
  assert.match(sql, /DROP POLICY site_page_sections_super_admin_manage/);
  assert.match(sql, /DROP POLICY super_admin_public_media_upload/);
  assert.match(sql, /public\.site_image_slots/);
  assert.doesNotMatch(sql, /INSERT INTO public\.site_image_slots|CREATE TABLE public\.site_image_slots/);
  assert.doesNotMatch(sql, /DELETE FROM|UPDATE public\.|storage\.objects[\s\S]{0,180}\.remove\(/i);
  for (const table of ['projects','news','events','photo_albums','gallery_images','videos','awards','annual_audit_reports','management_team','homepage_slides']) {
    assert.ok(sql.includes(`('${table}'`), `expected active-account policy hardening for ${table}`);
  }
});

test('Migration 017 requires Migration 01650 first and never recreates its active-admin helper', async () => {
  const sql = await read('supabase/migrations/202612180017_complete_public_image_management.sql');
  assert.match(sql, /Apply and verify Migration 01650 active_image_manager_security before Migration 017/);
  assert.doesNotMatch(sql, /CREATE\s+(?:OR\s+REPLACE\s+)?FUNCTION\s+public\.is_active_super_admin/i);
  assert.match(sql, /CREATE TABLE public\.site_image_slots/);
  assert.match(sql, /Unexpected direct grants exist on public\.site_image_slots/);
  assert.match(sql, /ALTER TABLE public\.site_image_slots ENABLE ROW LEVEL SECURITY/);
  assert.match(sql, /ON CONFLICT \(slot_key\) DO NOTHING/);
});

test('Migration 01650 preflight is read-only and covers helper, policy, ACL, storage, and Migration 017 state', async () => {
  const sql = await read('supabase/preflight/01650_active_image_manager_security.sql');
  assert.equal((sql.match(/^-- Result set \d+:/gm) ?? []).length, 7);
  assert.doesNotMatch(sql, /^\s*(?:CREATE|ALTER|DROP|INSERT|UPDATE|DELETE|GRANT|REVOKE)\b/im);
  assert.doesNotMatch(sql, /vault\.decrypted_secrets|decrypted_secret|secret_value|service_role_key/i);
  assert.match(sql, /public\.is_active_super_admin\(\)/);
  assert.match(sql, /aclexplode/);
  assert.match(sql, /has_function_privilege/);
  assert.match(sql, /storage\.buckets/);
  assert.match(sql, /site_image_slots/);
  assert.match(sql, /Migration 017 adds this column/);
});

test('central image library is active-Super-Admin-only and returns only consented member photos through public proxy', async () => {
  const route = await read('app/api/admin/image-library/route.ts');
  assert.match(route, /getVerifiedRole/);
  assert.match(route, /isActiveSuperAdmin\(actor\)/);
  assert.match(route, /site_image_slots/);
  assert.doesNotMatch(route, /membership_applications|membership-application-photos|photo_path\s*:\s*member\.photo_path/);
  for (const consent of [".eq('public_directory_consent', true)", ".eq('public_directory', true)", ".eq('public_photo_consent', true)", ".eq('public_photo', true)", ".eq('status', 'approved')"]) assert.ok(route.includes(consent));
  assert.match(route, /api\/public\/members\/\$\{member\.id\}\/photo/);
  assert.match(route, /Cache-Control/);
});

test('content API manages image slots through allowlisted Super Admin content operations', async () => {
  const route = await read('app/api/admin/content/route.ts');
  assert.match(route, /site_image_slots: \['slot_key', 'page_slug'/);
  assert.match(route, /function authorize\(\)/);
  assert.match(route, /isActiveSuperAdmin\(auth\)/);
  assert.match(route, /archived: true/);
  assert.match(route, /params\.get\('mode'\) === 'permanent'/);
});

test('published image slots render on home and static pages; draft and archived slots are filtered in the public reader', async () => {
  const helper = await read('app/site-image-slots.ts');
  const home = await read('app/(website)/page.tsx');
  const page = await read('app/(website)/[slug]/page.tsx');
  const layout = await read('app/(website)/layout.tsx');
  assert.match(helper, /eq\('published', true\)/);
  assert.match(helper, /eq\('archived', false\)/);
  assert.match(home, /readSiteImageSlots\('home'\)/);
  assert.match(page, /readSiteImageSlots\(slug\)/);
  assert.match(layout, /header_logo/);
  assert.match(layout, /footer_logo/);
});

test('new image slots keep the selected page, accept multiple content images, and render album covers with their album title', async () => {
  const manager = await read('app/dashboard/[role]/content-manager.tsx');
  const route = await read('app/api/admin/content/route.ts');
  const helper = await read('app/site-image-slots.ts');
  const grid = await read('app/site-image-slot-grid.tsx');
  const gallery = await read('app/gallery-albums.tsx');
  assert.match(manager, /page_slug: value, section_key: section, slot_key: slotKey/);
  assert.match(manager, /img_\$\{normalizedPage\}_\$\{crypto\.randomUUID/);
  assert.match(manager, /multiple=\{\(kind === 'gallery_images' \|\| \(kind === 'site_image_slots' && !current && values\.section_key === 'content'\)\)\}/);
  assert.match(manager, /slot_key: imageSlotKey\(String\(values\.page_slug\), 'content'\)/);
  assert.match(route, /site_image_slots: \['slot_key', 'page_slug'/);
  assert.match(helper, /query = query\.eq\('page_slug', pageSlug\)/);
  assert.match(helper, /\.range\(offset, offset \+ pageSize - 1\)/);
  assert.match(grid, /item\.page_slug === page && item\.section_key === 'content'/);
  assert.match(gallery, /album\.cover_path \? \[\{ id: `\$\{album\.id\}-cover`/);
  assert.match(gallery, /hi=\{photos\[active\]\.caption \|\| photos\[active\]\.albumTitle\}/);
});

test('admin content dashboard has narrow-screen layout rules for navigation, forms, lists, and image library', async () => {
  const css = await read('app/globals.css');
  assert.match(css, /@media\(max-width:760px\)/);
  assert.match(css, /\.dashboard-shell\{grid-template-columns:minmax\(0,1fr\);gap:8px\}/);
  assert.match(css, /\.sidebar-links\{padding-right:84px/);
  assert.match(css, /\.contentfields\{grid-template-columns:minmax\(0,1fr\);min-width:0\}/);
  assert.match(css, /\.cmsitem-actions\{grid-column:1\/-1/);
  assert.match(css, /\.image-library-controls\{grid-template-columns:minmax\(0,1fr\)\}/);
});

test('all rendered public page imagery comes from managed records or published image slots, with stable seeded slots for each static page banner', async () => {
  const sql = await read('supabase/migrations/202612180017_complete_public_image_management.sql');
  const publicFiles = [
    'app/(website)/page.tsx','app/(website)/[slug]/page.tsx',
    'app/(website)/members/page.tsx','app/(website)/verify/[token]/page.tsx',
    'app/ui.tsx','app/representative-photo-strip.tsx','app/site-page-sections.tsx',
  ];
  const layout = await read('app/(website)/layout.tsx');
  assert.match(layout, /'\/images\/abvds-logo\.png'/);
  const home = await read('app/(website)/page.tsx');
  assert.match(home, /publicMediaUrl\(managedHero\?\.image_path\) \|\| '\/images\/timely-justice-banner\.jpg'/);
  for (const file of publicFiles) {
    const source = await read(file);
    assert.doesNotMatch(source, /\/images\/(?:abvds-logo|brihadisvara-temple|community-service-illustrative|kumbh-seva-illustrative|ramappa-temple)\./, `${file} must not hardcode an unmanaged public image fallback`);
  }
  for (const key of [
    'favicon','header_logo','footer_logo','verification_logo','home_hero',
    'banner_leadership','banner_awards','banner_reports','banner_donate','banner_contact','banner_members',
    'banner_about','banner_mission_vision','banner_objectives','banner_structure','banner_welfare',
    'banner_timely_justice','banner_activities','banner_membership','banner_join','banner_projects',
    'banner_news','banner_videos','banner_notices','banner_events','banner_gallery',
    'home_strip_temple','home_strip_volunteers','home_strip_ramappa',
    'workarea_kumbh','workarea_volunteers','workarea_temple',
  ]) assert.ok(sql.includes(`('${key}'`), `expected stable public image slot ${key}`);
  assert.match(sql, /ON CONFLICT \(slot_key\) DO NOTHING/);
  assert.match(await read('app/site-favicon.tsx'), /link\[rel~="icon"\]/);
  assert.match(await read('app/(website)/layout.tsx'), /readSiteImageSlot\('favicon'\)/);
  assert.match(await read('app/(website)/verify/[token]/page.tsx'), /member\.photo_url/);
});

test('media replacement and removal do not permanently delete storage while global deletion switch is off', async () => {
  const manager = await read('app/dashboard/[role]/content-manager.tsx');
  const media = await read('app/api/admin/media/route.ts');
  const config = await read('app/api/admin/content/permanent-delete-config.mjs');
  assert.match(manager, /Media library से existing image चुनें/);
  assert.match(manager, /पुरानी storage file नहीं मिटती/);
  assert.match(manager, /SECURE_PERMANENT_DELETE_ENABLED = false|SECURE_PERMANENT_DELETE_ENABLED/);
  assert.match(media, /if \(!SECURE_ADMIN_DELETIONS_ENABLED\)/);
  assert.match(config, /SECURE_ADMIN_DELETIONS_ENABLED = false/);
  assert.match(manager, /multiple=\{\(kind === 'gallery_images' \|\| \(kind === 'site_image_slots' && !current && values\.section_key === 'content'\)\)\}/);
  assert.match(manager, /तस्वीरें अपलोड और सहेजी जा रही हैं/);
  assert.match(manager, /तस्वीरें सहेजी गईं; अगली तस्वीर database में नहीं जुड़ी/);
});

test('public media remains public while authenticated storage writes require active Super Admin and direct deletes stay disabled', async () => {
  const hardening = await read('supabase/migrations/20261218001650_active_image_manager_security.sql');
  const media = await read('app/api/admin/media/route.ts');
  const migration = await read('supabase/migrations/202611030003_public_cms_media.sql');
  assert.match(migration, /create policy public_media_read on storage\.objects for select to anon,authenticated using\(bucket_id='public-media'\)/);
  assert.match(hardening, /DROP POLICY super_admin_public_media_upload/);
  assert.match(hardening, /DROP POLICY super_admin_public_media_update/);
  assert.match(hardening, /DROP POLICY super_admin_public_media_delete/);
  assert.match(hardening, /super_admin_public_media_upload_active/);
  assert.match(hardening, /super_admin_public_media_update_active/);
  assert.match(media, /auth\.active && auth\.role === 'super_admin'/);
  assert.match(media, /SECURE_ADMIN_DELETIONS_ENABLED/);
  assert.match(media, /upload\(path, bytes, \{ contentType: mime, upsert: false/);
  assert.doesNotMatch(hardening, /storage\.from\([^)]*\)\.(?:remove|upload|update)/);
});

test('shared images are retained when references are archived or replaced', async () => {
  const manager = await read('app/dashboard/[role]/content-manager.tsx');
  const media = await read('app/api/admin/media/route.ts');
  const library = await read('app/api/admin/image-library/route.ts');
  assert.match(manager, /पुरानी storage file नहीं मिटती/);
  assert.match(media, /if \(!SECURE_ADMIN_DELETIONS_ENABLED\)/);
  assert.match(media, /if \(data\?\.length\) return NextResponse\.json/);
  assert.match(library, /entry\.references\.push/);
  assert.match(library, /reusable: true/);
});

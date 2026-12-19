import test from 'node:test';
import assert from 'node:assert/strict';
import { readFile } from 'node:fs/promises';
import { createDeleteConfirmation, hashDeleteConfirmation, DELETE_CONFIRMATION_TTL_MS } from '../app/api/admin/content/permanent-delete-token.mjs';
import { SECURE_ADMIN_DELETIONS_ENABLED, SECURE_PERMANENT_DELETE_ENABLED, permanentDeleteDisabledMessage, isActiveSuperAdmin } from '../app/api/admin/content/permanent-delete-config.mjs';
import { describeContentDeleteTarget } from '../app/api/admin/content/permanent-delete-targets.mjs';

const read = (path) => readFile(new URL(path, import.meta.url), 'utf8');

test('permanent deletion stays globally disabled until migration and integration validation', async () => {
  assert.equal(SECURE_ADMIN_DELETIONS_ENABLED, false);
  assert.equal(SECURE_PERMANENT_DELETE_ENABLED, false);
  assert.match(permanentDeleteDisabledMessage, /Archive/);
  const route = await read('../app/api/admin/content/route.ts');
  assert.match(route, /params\.get\('mode'\) === 'permanent'[\s\S]*?status:\s*410/);
  assert.ok(route.indexOf("mode') === 'permanent'") < route.indexOf('const db = serviceClient()', route.indexOf('export async function DELETE')));
  assert.match(route, /permanentDeleteDisabledMessage/);
});

test('every admin hard-delete surface is denied server-side while the shared flag is false', async () => {
  const media = await read('../app/api/admin/media/route.ts');
  const application = await read('../app/api/admin/applications/[applicationId]/route.ts');
  const applicationManager = await read('../app/dashboard/[role]/application-manager.tsx');
  const websiteMembers = await read('../app/dashboard/[role]/website-members-manager.tsx');
  for (const source of [media, application]) {
    assert.match(source, /SECURE_ADMIN_DELETIONS_ENABLED/);
    assert.match(source, /status:\s*410/);
    assert.ok(source.indexOf('if (!SECURE_ADMIN_DELETIONS_ENABLED)') < source.indexOf('.remove(') || !source.includes('.remove('));
  }
  assert.match(application, /getAdminActor\(\)/);
  assert.match(application, /canReviewStage\(db, actor, application\)/);
  assert.match(applicationManager, /disabled=\{!SECURE_ADMIN_DELETIONS_ENABLED/);
  assert.match(websiteMembers, /disabled=\{!SECURE_ADMIN_DELETIONS_ENABLED/);
});

test('media reference-check errors fail closed and storage cleanup remains unreachable under the shared flag', async () => {
  const media = await read('../app/api/admin/media/route.ts');
  const photo = await read('../app/api/admin/applications/[applicationId]/photo/route.ts');
  assert.match(media, /if \(!await authorized\(\)\)[\s\S]*?status:\s*403/);
  assert.match(media, /if \(!SECURE_ADMIN_DELETIONS_ENABLED\)[\s\S]*?status:\s*410[\s\S]*?const db = adminClient\(\)/);
  assert.match(media, /if \(error\)[\s\S]*?status:\s*503[\s\S]*?if \(data\?\.length\)[\s\S]*?status:\s*409[\s\S]*?storage\.from\('public-media'\)\.remove/);
  assert.match(photo, /if \(application\.photo_path && SECURE_ADMIN_DELETIONS_ENABLED\)[\s\S]*?storage\.from\(PRIVATE_PHOTO_BUCKET\)\.remove\(\[application\.photo_path\]\)/);
  assert.match(photo, /if \(updateError \|\| updated\?\.length !== 1\)[\s\S]*?storage\.from\(PRIVATE_PHOTO_BUCKET\)\.remove\(\[path\]\)/);
});

test('pending application hard-delete is off until authorization, audit, and FK behavior can be transactional', async () => {
  const route = await read('../app/api/admin/applications/[applicationId]/route.ts');
  const manager = await read('../app/dashboard/[role]/application-manager.tsx');
  const publicMembers = await read('../app/dashboard/[role]/website-members-manager.tsx');
  assert.match(route, /getAdminActor\(\)/);
  assert.match(route, /if \(!SECURE_ADMIN_DELETIONS_ENABLED\)[\s\S]*?status:\s*410[\s\S]*?const \{ applicationId \}/);
  assert.match(route, /application\.status !== 'pending'/);
  assert.match(route, /canReviewStage\(db, actor, application\)/);
  assert.match(manager, /disabled=\{!SECURE_ADMIN_DELETIONS_ENABLED \|\| busy === application\.id\}/);
  assert.match(publicMembers, /disabled=\{!SECURE_ADMIN_DELETIONS_ENABLED \|\| busyId === applicant\.id\}/);
});

test('only an authenticated active Super Admin qualifies for the future confirmation endpoints', () => {
  assert.equal(isActiveSuperAdmin({ user: { id: 'actor' }, active: true, role: 'super_admin' }), true);
  assert.equal(isActiveSuperAdmin({ user: { id: 'actor' }, active: false, role: 'super_admin' }), false);
  assert.equal(isActiveSuperAdmin({ user: { id: 'actor' }, active: true, role: 'admin' }), false);
  assert.equal(isActiveSuperAdmin({ user: null, active: true, role: 'super_admin' }), false);
});

test('confirmation token is random, short-lived, hashed before persistence, and malformed input is rejected', () => {
  const first = createDeleteConfirmation(1000);
  const second = createDeleteConfirmation(1000);
  assert.equal(first.token.length, 43);
  assert.notEqual(first.token, second.token);
  assert.equal(first.tokenHash, hashDeleteConfirmation(first.token));
  assert.doesNotMatch(first.tokenHash, new RegExp(first.token));
  assert.equal(Date.parse(first.expiresAt), 1000 + DELETE_CONFIRMATION_TTL_MS);
  assert.equal(hashDeleteConfirmation('invalid'), null);
});

test('permanent delete targets use an explicit table/column allowlist', () => {
  assert.equal(describeContentDeleteTarget('photo_albums').table, 'photo_albums');
  assert.deepEqual(describeContentDeleteTarget('page_contact_sections'), { table: 'site_page_sections', pageSlug: 'contact', titleColumn: 'title' });
  assert.equal(describeContentDeleteTarget('profiles'), null);
});

test('confirmation and execution routes reverify active Admin, bind server session actor, and remain disabled', async () => {
  const confirm = await read('../app/api/admin/content/permanent-delete/confirm/route.ts');
  const execute = await read('../app/api/admin/content/permanent-delete/execute/route.ts');
  for (const route of [confirm, execute]) {
    assert.match(route, /await getVerifiedRole\(\)/);
    assert.match(route, /isActiveSuperAdmin\(auth\)/);
    assert.match(route, /if \(!SECURE_PERMANENT_DELETE_ENABLED\)/);
    assert.match(route, /Cache-Control/);
  }
  assert.match(confirm, /actor_id:\s*auth\.user!\.id/);
  assert.match(execute, /p_actor_id:\s*auth\.user!\.id/);
  assert.doesNotMatch(execute, /body\.actor|body\.userId|body\.role/);
});

test('future RPC makes token expiry, single use, actor/type/record/action binding and audit atomicity explicit', async () => {
  const sql = await read('../supabase/migrations/202612180016_secure_cms_permanent_delete.sql');
  assert.match(sql, /c\.actor_id\s*=\s*p_actor_id/);
  assert.match(sql, /c\.content_type\s*=\s*p_content_type/);
  assert.match(sql, /c\.record_id\s*=\s*p_record_id/);
  assert.match(sql, /c\.action\s*=\s*'permanent_delete'/);
  assert.match(sql, /c\.expires_at\s*>\s*clock_timestamp\(\)/);
  assert.match(sql, /DELETE FROM public\.admin_content_delete_confirmations[\s\S]*?RETURNING c\.actor_id INTO v_confirmation_actor/);
  assert.match(sql, /INSERT INTO public\.activity_logs[\s\S]*?RETURNING id INTO v_log_id/);
  assert.match(sql, /IF v_log_id IS NULL THEN\s+RAISE EXCEPTION/);
  assert.match(sql, /auth\.role\(\) IS DISTINCT FROM 'service_role'/);
  assert.match(sql, /SECURITY DEFINER[\s\S]*?SET search_path = pg_catalog, public, auth/);
  assert.match(sql, /REVOKE ALL ON FUNCTION public\.admin_permanently_delete_content[\s\S]*?FROM PUBLIC, anon, authenticated/);
  assert.match(sql, /GRANT EXECUTE ON FUNCTION public\.admin_permanently_delete_content[\s\S]*?TO service_role/);
  assert.doesNotMatch(sql, /storage\.from|storage\.objects|\.remove\(/i);
});

test('CMS target deletion fails closed on unknown, missing, or changed FK definitions and delete actions', async () => {
  const sql = await read('../supabase/migrations/202612180016_secure_cms_permanent_delete.sql');
  assert.match(sql, /FROM pg_constraint c[\s\S]*?c\.contype = 'f' AND c\.confrelid = v_target_oid/);
  assert.match(sql, /Unexpected or unreviewed foreign key references CMS target/);
  assert.match(sql, /A reviewed foreign-key dependency for CMS target public\.% is missing or has changed/);
  assert.match(sql, /Deletion rejected: target public\.% has an unknown or changed foreign-key dependency/);
  assert.match(sql, /Deletion rejected: a reviewed foreign-key dependency for public\.% is missing or changed/);
  assert.match(sql, /c\.confupdtype = 'a' AND c\.confdeltype = 'a' AND c\.confmatchtype = 's'/);
  assert.match(sql, /c\.convalidated AND NOT c\.condeferrable AND NOT c\.condeferred/);
  assert.match(sql, /FOR UPDATE[\s\S]*?Audit every FK targeting this table/);
  assert.match(sql, /project_reports_project_id_fkey/);
  assert.match(sql, /photo_albums_event_id_fkey/);
  assert.match(sql, /videos_event_id_fkey/);
  assert.match(sql, /gallery_images_album_id_fkey/);
});

test('all reachable admin delete RPC calls use the disabled execution route; RPC ACL is service_role-only', async () => {
  const execute = await read('../app/api/admin/content/permanent-delete/execute/route.ts');
  const confirm = await read('../app/api/admin/content/permanent-delete/confirm/route.ts');
  const sql = await read('../supabase/migrations/202612180016_secure_cms_permanent_delete.sql');
  assert.match(execute, /if \(!SECURE_PERMANENT_DELETE_ENABLED\)[\s\S]*?status:\s*410[\s\S]*?db\.rpc\('admin_permanently_delete_content'/);
  assert.doesNotMatch(confirm, /rpc\('admin_permanently_delete_content'/);
  assert.match(sql, /auth\.role\(\) IS DISTINCT FROM 'service_role'/);
  assert.match(sql, /REVOKE ALL ON FUNCTION public\.admin_permanently_delete_content[\s\S]*?FROM PUBLIC, anon, authenticated/);
  assert.match(sql, /GRANT EXECUTE ON FUNCTION public\.admin_permanently_delete_content[\s\S]*?TO service_role/);
});

test('audit insert failure is not swallowed after target deletion inside the SECURITY DEFINER RPC', async () => {
  const sql = await read('../supabase/migrations/202612180016_secure_cms_permanent_delete.sql');
  const deleteAt = sql.indexOf("EXECUTE format('DELETE FROM public.%I WHERE id = $1 RETURNING id'");
  const auditAt = sql.indexOf('INSERT INTO public.activity_logs');
  assert.ok(deleteAt >= 0 && auditAt > deleteAt);
  assert.match(sql.slice(auditAt), /RETURNING id INTO v_log_id;\s*IF v_log_id IS NULL THEN\s*RAISE EXCEPTION/);
  assert.doesNotMatch(sql.slice(auditAt, sql.indexOf('REVOKE ALL ON FUNCTION')), /EXCEPTION\s+WHEN/i);
});

test('confirmation data and RPC are not granted to clients; archive/restore stay separate', async () => {
  const sql = await read('../supabase/migrations/202612180016_secure_cms_permanent_delete.sql');
  const ui = await read('../app/dashboard/[role]/content-manager.tsx');
  assert.match(sql, /ALTER TABLE public\.admin_content_delete_confirmations ENABLE ROW LEVEL SECURITY/);
  assert.match(sql, /REVOKE ALL ON TABLE public\.admin_content_delete_confirmations FROM PUBLIC, anon, authenticated/);
  assert.match(sql, /GRANT SELECT, INSERT, DELETE ON TABLE public\.admin_content_delete_confirmations TO service_role/);
  assert.match(sql, /REVOKE ALL ON FUNCTION public\.admin_permanently_delete_content[\s\S]*?FROM PUBLIC, anon, authenticated/);
  assert.match(sql, /GRANT EXECUTE ON FUNCTION public\.admin_permanently_delete_content[\s\S]*?TO service_role/);
  assert.match(ui, /disabled=\{!SECURE_PERMANENT_DELETE_ENABLED/);
  assert.match(ui, /async function archive\(/);
  assert.match(ui, /async function restore\(/);
  assert.match(ui, /window\.confirm\(/);
  assert.match(ui, /const response = await fetch\(path, init\)/);
});

test('permanent deletion has typed record confirmation; archive does not remove storage objects', async () => {
  const ui = await read('../app/dashboard/[role]/content-manager.tsx');
  const media = await read('../app/api/admin/media/route.ts');
  assert.match(ui, /recordTitle/);
  assert.match(ui, /typedDeleteTitle !== confirmation\.title/);
  assert.match(ui, /setDeleteBusy\(true\)/);
  assert.match(media, /db\.storage\.from\('public-media'\)\.remove\(\[path\]\)/);
  assert.match(media, /if \(data\?\.length\) return NextResponse\.json\(\{ error: 'यह तस्वीर किसी content record में उपयोग हो रही है/);
});

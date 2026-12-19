import test from 'node:test';
import assert from 'node:assert/strict';
import { readFile } from 'node:fs/promises';

const read = (path) => readFile(new URL(`../${path}`, import.meta.url), 'utf8');

test('image-file deletion requires an active Super Admin, exact uploaded path, successful reference checks, and an audit entry', async () => {
  const route = await read('app/api/admin/content/image-delete/route.ts');
  assert.match(route, /isActiveSuperAdmin\(actor\)/);
  assert.match(route, /sameOrigin\(request\)/);
  assert.match(route, /file|jpg\|png\|webp/);
  assert.match(route, /reference check failed/);
  assert.match(route, /\['project_reports', 'file_path'\]/);
  assert.match(route, /\['members', 'photo_path'\]/);
  assert.match(route, /if \(data\?\.length\) return NextResponse\.json\(\{ error: 'यह image दूसरी सामग्री में भी उपयोग हो रही है/);
  assert.ok(route.indexOf("action: 'media.image_delete_requested'") < route.indexOf("storage.from('public-media').remove"));
  assert.ok(route.indexOf("if (error) {") < route.indexOf("storage.from('public-media').remove"));
  assert.match(route, /if \(auditError \|\| !audit\)[\s\S]*?return NextResponse\.json/);
  assert.doesNotMatch(route, /admin_permanently_delete_content|SECURE_PERMANENT_DELETE_ENABLED/);
});

test('CMS image delete UI is explicit and the generic content hard-delete feature remains separately gated', async () => {
  const manager = await read('app/dashboard/[role]/content-manager.tsx');
  const config = await read('app/api/admin/content/permanent-delete-config.mjs');
  assert.match(manager, /तस्वीर और storage file delete करें/);
  assert.match(manager, /\/api\/admin\/content\/image-delete/);
  assert.match(manager, /if \(!window\.confirm\(/);
  assert.match(manager, /केवल इस record से तस्वीर हटाएँ/);
  assert.match(config, /SECURE_ADMIN_DELETIONS_ENABLED = false/);
});

test('image-removal migration changes only required nullability and restricts blank image rows to archived state', async () => {
  const sql = await read('supabase/migrations/202612190019_allow_safe_image_file_removal.sql');
  assert.match(sql, /ALTER COLUMN image_path DROP NOT NULL/);
  assert.match(sql, /ALTER COLUMN file_path DROP NOT NULL/);
  assert.match(sql, /image_path IS NOT NULL OR \(archived IS TRUE AND published IS FALSE\)/);
  assert.match(sql, /file_path IS NOT NULL OR archived IS TRUE/);
  assert.doesNotMatch(sql, /INSERT\s+INTO|UPDATE\s+public\.|DELETE\s+FROM|storage\.objects|\.remove\(/i);
  assert.match(sql, /COMMIT;/);
});

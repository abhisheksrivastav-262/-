import test from 'node:test';
import assert from 'node:assert/strict';
import { normalizeContentValues } from '../app/api/admin/content/content-normalize.mjs';
import { describeContentDatabaseError } from '../app/api/admin/content/diagnostics.mjs';
import { missingOptionalImageColumn, retryWithoutMissingImageAlt } from '../app/api/admin/content/legacy-image-columns.mjs';

test('optional blank HTML date fields become SQL NULL instead of invalid empty timestamps', () => {
  const values = normalizeContentValues('events', { title: 'सभा', starts_at: '', ends_at: '' }, ['title', 'starts_at', 'ends_at']);
  assert.deepEqual(values, { title: 'सभा', starts_at: null, ends_at: null });
});

test('blank ordering is zero, while blank optional money fields stay nullable', () => {
  const values = normalizeContentValues('projects', { sort_order: '', budget_paise: '' }, ['sort_order', 'budget_paise']);
  assert.deepEqual(values, { sort_order: 0, budget_paise: null });
});

test('untrusted columns are omitted and publish state accepts only booleans', () => {
  const values = normalizeContentValues('projects', { id: 'attacker-controlled', archived: true, published: 'true', title: ' नया ' }, ['title', 'published']);
  assert.deepEqual(values, { title: 'नया' });
});

test('news slug is normalized to the existing schema-safe format', () => {
  const values = normalizeContentValues('news', { slug: '  Official News !! ' }, ['slug']);
  assert.equal(values.slug, 'official-news');
});

test('database diagnostics return SQLSTATE and safe reason without echoing submitted values', () => {
  const diagnostic = describeContentDatabaseError({ code: '23505', message: 'duplicate key for secret@example.test' });
  assert.equal(diagnostic.code, '23505');
  assert.match(diagnostic.reason, /unique/i);
  assert.doesNotMatch(JSON.stringify(diagnostic), /secret@example\.test/);
});

test('invalid date/time database errors point to the corrected optional-date handling', () => {
  const diagnostic = describeContentDatabaseError({ code: '22007', message: 'invalid input syntax for timestamptz' });
  assert.equal(diagnostic.code, '22007');
  assert.match(diagnostic.reason, /तारीख या समय/);
});

test('PostgREST missing-column errors are classified without exposing raw messages', () => {
  const diagnostic = describeContentDatabaseError({ code: 'PGRST204', message: 'column private-value missing' });
  assert.equal(diagnostic.code, 'PGRST204');
  assert.match(diagnostic.reason, /schema cache/i);
  assert.doesNotMatch(JSON.stringify(diagnostic), /private-value/);
});

test('legacy schema retries album image save without only the reported optional alt column', async () => {
  const submitted = [];
  const result = await retryWithoutMissingImageAlt(async (values) => {
    submitted.push({ ...values });
    if (values.image_alt !== undefined) return { data: null, error: { code: 'PGRST204', message: "Could not find the 'image_alt' column of 'photo_albums' in the schema cache" } };
    return { data: { id: 'saved-album' }, error: null };
  }, 'photo_albums', { title: 'सेवा कार्यक्रम', cover_path: 'gallery/cover.jpg', image_alt: 'कार्यक्रम का चित्र' });

  assert.equal(result.data.id, 'saved-album');
  assert.equal(result.error, null);
  assert.deepEqual(result.skippedColumns, ['image_alt']);
  assert.equal(submitted.length, 2);
  assert.equal(submitted[1].title, 'सेवा कार्यक्रम');
  assert.equal(submitted[1].cover_path, 'gallery/cover.jpg');
  assert.equal('image_alt' in submitted[1], false);
});

test('legacy schema retry removes multiple known image-alt fields but never hides unrelated missing columns', async () => {
  const submitted = [];
  const result = await retryWithoutMissingImageAlt(async (values) => {
    submitted.push({ ...values });
    const missing = values.image_alt !== undefined ? 'image_alt' : 'image_alt_en';
    if (values[missing] !== undefined) return { data: null, error: { code: 'PGRST204', message: `Could not find the '${missing}' column of 'photo_albums' in the schema cache` } };
    return { data: { id: 'updated-album' }, error: null };
  }, 'photo_albums', { title: 'कार्यक्रम', cover_path: 'gallery/cover.jpg', image_alt: 'चित्र', image_alt_en: 'Photo' });
  assert.equal(result.data.id, 'updated-album');
  assert.deepEqual(result.skippedColumns, ['image_alt', 'image_alt_en']);
  assert.equal(submitted[2].cover_path, 'gallery/cover.jpg');

  const unrelated = { code: 'PGRST204', message: "Could not find the 'cover_path' column of 'photo_albums' in the schema cache" };
  assert.equal(missingOptionalImageColumn(unrelated, 'photo_albums'), null);
  let attempts = 0;
  const failed = await retryWithoutMissingImageAlt(async () => { attempts += 1; return { data: null, error: unrelated }; }, 'photo_albums', { cover_path: 'gallery/cover.jpg' });
  assert.equal(attempts, 1);
  assert.equal(failed.error, unrelated);
});

test('legacy album schema retries missing bilingual columns while preserving album title and cover image', async () => {
  const result = await retryWithoutMissingImageAlt(async (values) => {
    if (values.title_en !== undefined) return { data: null, error: { code: 'PGRST204', message: "Could not find the 'title_en' column of 'photo_albums' in the schema cache" } };
    if (values.description_en !== undefined) return { data: null, error: { code: 'PGRST204', message: "Could not find the 'description_en' column of 'photo_albums' in the schema cache" } };
    return { data: { id: 'saved-album' }, error: null };
  }, 'photo_albums', { title: 'सेवा कार्यक्रम', title_en: 'Service event', description_en: 'Event details', cover_path: 'gallery/cover.jpg' });

  assert.equal(result.data.id, 'saved-album');
  assert.deepEqual(result.skippedColumns, ['title_en', 'description_en']);
});

test('admin content create and update expose a safe warning when legacy schema omits optional image alt text', async () => {
  const route = await (await import('node:fs/promises')).readFile(new URL('../app/api/admin/content/route.ts', import.meta.url), 'utf8');
  const ui = await (await import('node:fs/promises')).readFile(new URL('../app/dashboard/[role]/content-manager.tsx', import.meta.url), 'utf8');
  assert.equal((route.match(/retryWithoutMissingImageAlt\(/g) || []).length, 2);
  assert.match(route, /legacyImageColumnWarning\(skippedColumns\)/);
  assert.match(ui, /result\.warning/);
});

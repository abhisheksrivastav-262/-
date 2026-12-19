import test from 'node:test';
import assert from 'node:assert/strict';
import { normalizeContentValues } from '../app/api/admin/content/content-normalize.mjs';
import { describeContentDatabaseError } from '../app/api/admin/content/diagnostics.mjs';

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

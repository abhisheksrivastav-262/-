const longTextFields = ['body', 'body_en', 'description', 'description_en', 'biography', 'biography_en'];
const dateFields = ['starts_at', 'ends_at', 'starts_on', 'completed_on', 'received_on', 'published_at'];

export function normalizeContentValues(type, input, allowedFields) {
  const output = {};
  for (const key of allowedFields) {
    if (input[key] === undefined) continue;
    const value = input[key];
    if (key === 'published') {
      if (typeof value === 'boolean') output[key] = value;
      continue;
    }
    if (['budget_paise', 'target_paise', 'sort_order'].includes(key)) {
      if (value === '') { output[key] = key === 'sort_order' ? 0 : null; continue; }
      const number = Number(value);
      if (Number.isFinite(number) && number >= 0) output[key] = Math.floor(number);
      continue;
    }
    // Optional HTML date/datetime controls submit an empty string. PostgreSQL
    // rejects '' for date/timestamptz, so store NULL for those fields.
    if (dateFields.includes(key) && value === '') { output[key] = null; continue; }
    if (value === null) { output[key] = null; continue; }
    if (typeof value === 'string') output[key] = value.trim().slice(0, longTextFields.includes(key) ? 20000 : 2000);
  }
  if (type === 'news' && typeof output.slug === 'string') {
    output.slug = output.slug.toLowerCase().replace(/[^a-z0-9-]/g, '-').replace(/-+/g, '-').replace(/^-|-$/g, '').slice(0, 100);
  }
  return output;
}

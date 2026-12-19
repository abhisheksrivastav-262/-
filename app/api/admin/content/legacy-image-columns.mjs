const optionalImageColumnsByTable = {
  projects: ['title_en', 'description_en', 'category_en', 'location_en', 'image_alt', 'image_alt_en'],
  news: ['title_en', 'body_en', 'image_alt', 'image_alt_en'],
  events: ['title_en', 'description_en', 'location_en', 'image_alt', 'image_alt_en'],
  photo_albums: ['title_en', 'description_en', 'image_alt', 'image_alt_en'],
  gallery_images: ['caption_en', 'image_alt', 'image_alt_en'],
  videos: ['title_en', 'description_en', 'category_en', 'image_alt', 'image_alt_en'],
  awards: ['title_en', 'issuer_en', 'description_en', 'image_alt', 'image_alt_en', 'preview_image_alt', 'preview_image_alt_en'],
  annual_audit_reports: ['title_en', 'image_alt', 'image_alt_en', 'preview_image_alt', 'preview_image_alt_en'],
  homepage_slides: ['title_en', 'subtitle_en', 'image_alt', 'image_alt_en'],
  management_team: ['designation_en', 'biography_en', 'image_alt', 'image_alt_en'],
  site_page_sections: ['image_alt', 'image_alt_en'],
};

/** Retry only for optional bilingual or Migration 017 image-alt columns known from migrations. */
export function missingOptionalImageColumn(error, expectedTable) {
  if (error?.code !== 'PGRST204' || !optionalImageColumnsByTable[expectedTable]) return null;
  const match = String(error.message || '').match(/Could not find the ['"]([^'"]+)['"] column of ['"]([^'"]+)['"] in the schema cache/i);
  if (!match || match[2] !== expectedTable) return null;
  return optionalImageColumnsByTable[expectedTable].includes(match[1]) ? match[1] : null;
}

/** Retries a failed write only after stripping the exact known optional column named by PGRST204. */
export async function retryWithoutMissingImageAlt(operation, table, inputValues) {
  const values = { ...inputValues };
  const skippedColumns = [];
  const maxAttempts = (optionalImageColumnsByTable[table]?.length || 0) + 1;
  let lastResult;
  for (let attempt = 0; attempt < maxAttempts; attempt += 1) {
    const result = await operation(values);
    lastResult = result;
    if (!result.error) return { ...result, skippedColumns };
    const missingColumn = missingOptionalImageColumn(result.error, table);
    if (!missingColumn || !Object.hasOwn(values, missingColumn)) return { ...result, skippedColumns };
    delete values[missingColumn];
    skippedColumns.push(missingColumn);
  }
  return { ...lastResult, skippedColumns };
}

export function legacyImageColumnWarning(skippedColumns) {
  if (!skippedColumns?.length) return null;
  const columns = [...new Set(skippedColumns)].join(', ');
  return `सामग्री और तस्वीर सुरक्षित हैं। Database schema cache में ${columns} उपलब्ध नहीं थे, इसलिए संबंधित वैकल्पिक bilingual/alt विवरण नहीं सहेजे गए। लागू migrations और schema cache refresh की जाँच करें।`;
}

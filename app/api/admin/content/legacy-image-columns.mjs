const optionalImageColumnsByTable = {
  projects: ['image_alt', 'image_alt_en'],
  news: ['image_alt', 'image_alt_en'],
  events: ['image_alt', 'image_alt_en'],
  photo_albums: ['image_alt', 'image_alt_en'],
  gallery_images: ['image_alt', 'image_alt_en'],
  videos: ['image_alt', 'image_alt_en'],
  awards: ['image_alt', 'image_alt_en', 'preview_image_alt', 'preview_image_alt_en'],
  annual_audit_reports: ['image_alt', 'image_alt_en', 'preview_image_alt', 'preview_image_alt_en'],
  homepage_slides: ['image_alt', 'image_alt_en'],
  management_team: ['image_alt', 'image_alt_en'],
  site_page_sections: ['image_alt', 'image_alt_en'],
};

/** Only retry when PostgREST identifies a known optional Migration 017 image-alt field. */
export function missingOptionalImageColumn(error, expectedTable) {
  if (error?.code !== 'PGRST204' || !optionalImageColumnsByTable[expectedTable]) return null;
  const match = String(error.message || '').match(/Could not find the ['"]([^'"]+)['"] column of ['"]([^'"]+)['"] in the schema cache/i);
  if (!match || match[2] !== expectedTable) return null;
  return optionalImageColumnsByTable[expectedTable].includes(match[1]) ? match[1] : null;
}

/** Retries a failed write only after stripping the exact optional alt column named by PGRST204. */
export async function retryWithoutMissingImageAlt(operation, table, inputValues) {
  const values = { ...inputValues };
  const skippedColumns = [];
  let lastResult;
  for (let attempt = 0; attempt < 5; attempt += 1) {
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
  return `सामग्री और तस्वीर सुरक्षित हैं। Database schema cache में ${columns} उपलब्ध नहीं था, इसलिए Alt text अभी सहेजा नहीं गया। Migration 017 लागू होने के बाद Alt text फिर से सहेजें।`;
}

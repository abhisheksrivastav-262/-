const reasons = {
  '22007': 'तारीख या समय का format अमान्य है; खाली optional date अब NULL के रूप में सहेजी जाती है।',
  '23502': 'डेटाबेस में एक आवश्यक फ़ील्ड खाली है।',
  '23503': 'चुना गया संबंधित रिकॉर्ड मौजूद नहीं है।',
  '23505': 'इसी unique पहचान वाला रिकॉर्ड पहले से मौजूद है।',
  '23514': 'एक फ़ील्ड डेटाबेस की validation शर्त पूरी नहीं करता।',
  '42501': 'डेटाबेस ने इस operation की अनुमति नहीं दी।',
  '42P01': 'आवश्यक database table मौजूद नहीं है।',
  '42703': 'डेटाबेस में अपेक्षित column मौजूद नहीं है।',
  PGRST204: 'Database schema cache में अपेक्षित column नहीं मिला।',
  PGRST205: 'Database schema cache में अपेक्षित table नहीं मिला।',
};

/** Returns only safe SQLSTATE diagnostics; never echoes submitted values or raw DB messages. */
export function describeContentDatabaseError(error) {
  const code = typeof error?.code === 'string' && (/^[A-Z0-9]{5}$/.test(error.code) || /^PGRST\d{3}$/.test(error.code))
    ? error.code
    : 'UNKNOWN';
  if (code === '23514' && String(error?.message || '').includes('site_page_sections_page_slug_allowed_check')) {
    return { code, reason: 'Static page sections के लिए Migration 015 अभी database में लागू नहीं है।' };
  }
  return {
    code,
    reason: reasons[code] || 'डेटाबेस ने बदलाव स्वीकार नहीं किया। SQLSTATE code से कारण पहचानें।',
  };
}

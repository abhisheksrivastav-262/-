import { createClient } from './supabase';

export type SiteImageSlot = {
  slot_key: string; page_slug: string; section_key: string; title: string;
  title_en?: string | null; alt_text?: string | null; alt_text_en?: string | null;
  caption?: string | null; caption_en?: string | null; image_path: string;
  credit_text?: string | null; credit_url?: string | null; license_text?: string | null;
  license_url?: string | null; sort_order: number; published: boolean; archived: boolean;
};

export async function readSiteImageSlots(pageSlug?: string, sectionKey?: string): Promise<SiteImageSlot[]> {
  const db = createClient();
  if (!db) return [];
  try {
    const pageSize = 500;
    const rows: SiteImageSlot[] = [];
    for (let offset = 0; ; offset += pageSize) {
      let query = db.from('site_image_slots').select('*').eq('published', true).eq('archived', false);
      if (pageSlug) query = query.eq('page_slug', pageSlug);
      if (sectionKey) query = query.eq('section_key', sectionKey);
      const { data, error } = await query
        .order('sort_order', { ascending: true })
        .order('created_at', { ascending: true })
        .order('slot_key', { ascending: true })
        .range(offset, offset + pageSize - 1);
      if (error) return [];
      const batch = (data || []) as SiteImageSlot[];
      rows.push(...batch);
      if (batch.length < pageSize) return rows;
    }
  } catch { return []; }
}

export async function readSiteImageSlot(slotKey: string): Promise<SiteImageSlot | null> {
  const db = createClient();
  if (!db) return null;
  try {
    const { data, error } = await db.from('site_image_slots').select('*').eq('slot_key', slotKey).eq('published', true).eq('archived', false).maybeSingle();
    return error ? null : data as SiteImageSlot | null;
  } catch { return null; }
}

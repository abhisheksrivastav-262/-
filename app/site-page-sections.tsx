import { BilingualText } from './language';
import { publicMediaUrl } from './public-media-url';
import { createClient } from './supabase';

export type SitePageSectionRecord = {
  id: string;
  title: string;
  title_en?: string | null;
  body?: string | null;
  body_en?: string | null;
  image_path?: string | null;
  image_alt?: string | null;
};

export type SitePageSlug = 'home' | 'about' | 'mission-vision' | 'objectives' | 'structure' | 'welfare' | 'timely-justice' | 'membership' | 'join' | 'activities' | 'donate' | 'contact';
export const cmsPageSectionSlugs: SitePageSlug[] = ['home', 'about', 'mission-vision', 'objectives', 'structure', 'welfare', 'timely-justice', 'membership', 'join', 'activities', 'donate', 'contact'];

export async function readSitePageSections(pageSlug: SitePageSlug): Promise<SitePageSectionRecord[]> {
  const db = createClient();
  if (!db) return [];
  try {
    const { data, error } = await db.from('site_page_sections')
      .select('*')
      .eq('page_slug', pageSlug)
      .eq('published', true)
      .eq('archived', false)
      .order('sort_order', { ascending: true })
      .order('created_at', { ascending: false })
      .limit(50);
    return error ? [] : (data || []) as SitePageSectionRecord[];
  } catch { return []; }
}

export function SitePageSections({ sections, page }: { sections: SitePageSectionRecord[]; page: SitePageSlug }) {
  if (!sections.length) return null;
  const isHome = page === 'home';
  return <section className={`site-page-sections site-page-sections-${page}`}>
    <div className={isHome || page !== 'about' ? 'wrap' : 'site-page-sections-inner'}>
      {isHome && <div className="page-lead"><BilingualText as="h2" hi="समिति की नई जानकारी" en="Latest from the Samiti"/><BilingualText as="p" hi="समिति द्वारा प्रकाशित जानकारी और चित्र।" en="Updates and images published by the Samiti."/></div>}
      <div className="site-page-sections-grid">{sections.map((section) => <article className="site-page-section-card" key={section.id}>
        {section.image_path && <img src={publicMediaUrl(section.image_path)} alt={section.image_alt || section.title} loading="lazy"/>}
        <div><BilingualText as="h3" hi={section.title} en={section.title_en || section.title}/>{(section.body || section.body_en) && <BilingualText as="p" hi={section.body || ''} en={section.body_en || section.body || ''}/>}</div>
      </article>)}</div>
    </div>
  </section>;
}

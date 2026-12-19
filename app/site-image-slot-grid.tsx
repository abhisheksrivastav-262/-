import { BilingualText } from './language';
import { publicMediaUrl } from './public-media-url';
import type { SiteImageSlot } from './site-image-slots';

export function SiteImageSlotGrid({ slots, page }: { slots: SiteImageSlot[]; page: string }) {
  const content = slots.filter((item) => item.page_slug === page && item.section_key === 'content');
  if (!content.length) return null;
  return <section className={`site-managed-images site-managed-images-${page}`} aria-label="समिति द्वारा प्रकाशित चित्र">
    <div className="site-managed-images-grid">{content.map((item) => <figure key={item.slot_key}>
      <img src={publicMediaUrl(item.image_path) || ''} alt={item.alt_text || item.title} loading="lazy"/>
      <figcaption><strong><BilingualText hi={item.title} en={item.title_en || item.title}/></strong>{(item.caption || item.caption_en) && <BilingualText as="span" hi={item.caption || ''} en={item.caption_en || item.caption || ''}/>}</figcaption>
    </figure>)}</div>
  </section>;
}

import { readSiteImageSlots } from './site-image-slots';
import { publicMediaUrl } from './public-media-url';

export async function RepresentativePhotoStrip({ pageSlug = 'home' }: { pageSlug?: string }) {
  const managed = await readSiteImageSlots(pageSlug, 'representative');
  if (!managed.length) return null;
  return <div className="representative-strip">{managed.map((item) => <figure className="representative-card" key={item.slot_key}>
    <div className="representative-card-image"><img src={publicMediaUrl(item.image_path) || ''} alt={item.alt_text || item.title} loading="lazy"/></div>
    <figcaption><b>{item.title}</b>{item.caption && <small>{item.caption}</small>}{item.credit_url && <span><a href={item.credit_url} target="_blank" rel="noreferrer">{item.credit_text || 'Image credit'}</a>{item.license_url && <> · <a href={item.license_url} target="_blank" rel="noreferrer">{item.license_text || 'License'}</a></>}</span>}</figcaption>
  </figure>)}</div>;
}

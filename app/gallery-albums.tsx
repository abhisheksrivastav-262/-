'use client';

import { useEffect, useMemo, useState } from 'react';
import { BilingualText } from './language';
import { publicMediaUrl } from './public-media-url';

type Photo = { id: string; file_path: string; caption?: string | null; caption_en?: string | null; image_alt?: string | null; albumTitle: string; albumTitleEn?: string | null };
type Album = { id: string; title: string; title_en?: string | null; description?: string | null; description_en?: string | null; cover_path?: string | null; image_alt?: string | null; gallery_images?: { id: string; file_path: string; caption?: string | null; caption_en?: string | null; image_alt?: string | null; sort_order?: number }[] };

export function GalleryAlbums({ albums }: { albums: Album[] }) {
  const photos = useMemo(() => albums.flatMap(album => [...(album.cover_path ? [{ id: `${album.id}-cover`, file_path: album.cover_path, caption: album.title, caption_en: album.title_en || album.title, sort_order: -1 }] : []), ...(album.gallery_images || [])].sort((a,b)=>(a.sort_order || 0)-(b.sort_order || 0)).map(photo => ({ ...photo, albumTitle: album.title, albumTitleEn: album.title_en || album.title }))), [albums]);
  const [active, setActive] = useState<number | null>(null);
  useEffect(() => {
    if (active === null) return;
    const closeOnEscape = (event: KeyboardEvent) => { if(event.key === 'Escape') setActive(null); if(event.key === 'ArrowRight') setActive(index => index === null ? null : (index + 1) % photos.length); if(event.key === 'ArrowLeft') setActive(index => index === null ? null : (index - 1 + photos.length) % photos.length); };
    window.addEventListener('keydown', closeOnEscape); document.body.style.overflow='hidden';
    return () => { window.removeEventListener('keydown', closeOnEscape); document.body.style.overflow=''; };
  }, [active, photos.length]);
  return <>
    {albums.map(album => {
      const albumPhotos = [...(album.cover_path ? [{ id: `${album.id}-cover`, file_path: album.cover_path, caption: album.title, caption_en: album.title_en || album.title, image_alt: album.image_alt, isCover: true }] : []), ...(album.gallery_images || []).slice().sort((a,b)=>(a.sort_order||0)-(b.sort_order||0)).map(photo => ({ ...photo, isCover: false }))];
      return <section className="album-block" key={album.id}><div className="album-heading"><div><BilingualText as="h2" hi={album.title} en={album.title_en || album.title}/>{album.description && <BilingualText as="p" hi={album.description} en={album.description_en || album.description}/>}</div><span>{albumPhotos.length} तस्वीरें</span></div><div className="album-grid">{albumPhotos.map(photo => { const index=photos.findIndex(item=>item.id===photo.id); const caption=photo.caption || album.title; return <button className="album-photo" key={photo.id} onClick={()=>setActive(index)} aria-label={`${caption} — बड़ा देखें`}><img src={publicMediaUrl(photo.file_path)} alt={photo.image_alt || caption} loading="lazy"/><BilingualText hi={caption} en={photo.caption_en || album.title_en || caption}/></button>; })}</div></section>;
    })}
    {active !== null && photos[active] && <div className="lightbox" role="dialog" aria-modal="true" aria-label="फोटो गैलरी" onClick={()=>setActive(null)}><button className="lightbox-close" onClick={()=>setActive(null)} aria-label="बंद करें">×</button><button className="lightbox-prev" aria-label="पिछली तस्वीर" onClick={event=>{event.stopPropagation();setActive((active-1+photos.length)%photos.length)}}>‹</button><figure onClick={event=>event.stopPropagation()}><img src={publicMediaUrl(photos[active].file_path)} alt={photos[active].image_alt || photos[active].caption || photos[active].albumTitle}/><figcaption><BilingualText hi={photos[active].caption || photos[active].albumTitle} en={photos[active].caption_en || photos[active].albumTitleEn || photos[active].caption || photos[active].albumTitle}/></figcaption></figure><button className="lightbox-next" aria-label="अगली तस्वीर" onClick={event=>{event.stopPropagation();setActive((active+1)%photos.length)}}>›</button></div>}
  </>;
}

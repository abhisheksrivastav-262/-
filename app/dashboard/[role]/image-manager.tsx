'use client';

import Link from 'next/link';
import { useEffect, useMemo, useState } from 'react';
import { publicMediaUrl } from '../../public-media-url';

type Reference = { key: string; page: string; section: string; table: string; recordId: string; column: string; published: boolean; archived: boolean };
type ImageItem = { path: string; title: string; alt: string; altEn: string; references: Reference[] };
const moduleForTable: Record<string, string> = { site_image_slots: 'site_image_slots', site_page_sections: 'home_sections', homepage_slides: 'homepage_slides', projects: 'projects', news: 'news', events: 'events', photo_albums: 'photo_albums', gallery_images: 'gallery_images', videos: 'videos', management_team: 'management_team', awards: 'awards', annual_audit_reports: 'annual_audit_reports' };
const pageLabels: Record<string, string> = { home: 'मुखपृष्ठ', about: 'हमारे बारे में', 'mission-vision': 'मिशन एवं विजन', objectives: 'उद्देश्य', structure: 'संगठन संरचना', welfare: 'समाज सेवा', 'timely-justice': 'समयबद्ध न्याय', activities: 'गतिविधियाँ', membership: 'सदस्यता', join: 'आवेदन', leadership: 'प्रबंधन टीम', projects: 'परियोजनाएँ', news: 'समाचार', videos: 'वीडियो', notices: 'सूचनाएँ', events: 'कार्यक्रम', gallery: 'फोटो गैलरी', reports: 'रिपोर्ट', awards: 'सम्मान', donate: 'सहयोग', contact: 'संपर्क', shared: 'साझा' };

export function ImageManager() {
  const [items, setItems] = useState<ImageItem[]>([]);
  const [warnings, setWarnings] = useState<string[]>([]);
  const [page, setPage] = useState('all');
  const [category, setCategory] = useState('all');
  const [query, setQuery] = useState('');
  const [loading, setLoading] = useState(true);
  const [error, setError] = useState('');
  async function load() {
    setLoading(true); setError('');
    try {
      const response = await fetch('/api/admin/image-library', { cache: 'no-store' });
      const result = await response.json();
      if (!response.ok) throw new Error(result.error || 'Image library लोड नहीं हुई।');
      setItems(result.items || []); setWarnings(result.warnings || []);
    } catch (reason) { setError(reason instanceof Error ? reason.message : 'Image library लोड नहीं हुई।'); }
    finally { setLoading(false); }
  }
  useEffect(() => { void load(); }, []);
  const pages = useMemo(() => [...new Set(items.flatMap((item) => item.references.map((ref) => ref.page)))].sort(), [items]);
  const categories = useMemo(() => [...new Set(items.flatMap((item) => item.references.map((ref) => ref.table)))].sort(), [items]);
  const filtered = useMemo(() => items.filter((item) => (page === 'all' || item.references.some((ref) => ref.page === page)) && (category === 'all' || item.references.some((ref) => ref.table === category)) && `${item.title} ${item.path} ${item.alt} ${item.references.map((ref) => `${ref.page} ${ref.section}`).join(' ')}`.toLowerCase().includes(query.toLowerCase())), [items, page, category, query]);
  function editHref(ref: Reference) {
    if (ref.table === 'members') return '/dashboard/super_admin/website-members';
    const sectionModule = ref.table === 'site_page_sections'
      ? ({ home: 'home_sections', about: 'about_sections', 'mission-vision': 'page_mission_vision_sections', objectives: 'page_objectives_sections', structure: 'page_structure_sections', welfare: 'page_welfare_sections', 'timely-justice': 'page_timely_justice_sections', membership: 'page_membership_sections', join: 'page_join_sections', activities: 'page_activities_sections', donate: 'page_donate_sections', contact: 'page_contact_sections' } as Record<string, string>)[ref.page]
      : undefined;
    const module = sectionModule || moduleForTable[ref.table] || 'site_image_slots';
    return `/dashboard/super_admin/website-content?module=${encodeURIComponent(module)}&record=${encodeURIComponent(ref.recordId)}&view=${ref.archived ? 'archived' : 'active'}`;
  }
  return <section className="abvds-image-manager">
    <header className="dashboard-top"><div><span className="eyebrow dark">सभी सार्वजनिक पेजों की media library</span><h1>Website Image Manager</h1><p>एक ही image कई sections में इस्तेमाल हो सकती है। Remove/Archive केवल उस database record या page association को छिपाता है; storage file सुरक्षित रहती है। Shared image बदलने से उसके सभी references प्रभावित हो सकते हैं।</p></div><Link className="button gold" href="/dashboard/super_admin/website-content?module=site_image_slots">पेज पर नई image जोड़ें ↗</Link></header>
    <div className="image-library-controls"><label>पेज<select value={page} onChange={(event) => setPage(event.target.value)}><option value="all">सभी पेज</option>{pages.map((item) => <option key={item} value={item}>{pageLabels[item] || item}</option>)}</select></label><label>Category<select value={category} onChange={(event) => setCategory(event.target.value)}><option value="all">सभी categories</option>{categories.map((item) => <option key={item} value={item}>{item}</option>)}</select></label><label>चित्र खोजें<input value={query} onChange={(event) => setQuery(event.target.value)} placeholder="शीर्षक, पेज या file path"/></label><button type="button" className="textbutton" onClick={() => void load()} disabled={loading}>{loading ? 'लोड हो रहा है…' : '↻ Refresh'}</button></div>
    {error && <p className="status error" role="alert">{error}</p>}{warnings.map((warning) => <p key={warning} className="cms-image-warning" role="status">Schema/source उपलब्ध नहीं: {warning}</p>)}
    {loading ? <p>मौजूदा images और उनके references लोड हो रहे हैं…</p> : filtered.length ? <div className="image-library-grid">{filtered.map((item) => <article className="image-library-card" key={item.path}>
      <a href={publicMediaUrl(item.path)} target="_blank" rel="noreferrer" className="image-library-preview"><img src={publicMediaUrl(item.path)} alt={item.alt || item.title}/><span>Full-size देखें ↗</span></a>
      <div className="image-library-copy"><h2>{item.title}</h2><code>{item.path}</code><p><b>Alt:</b> {item.alt || 'अभी नहीं दिया'}{item.altEn && <><br/><b>English:</b> {item.altEn}</>}</p><p><b>{item.references.length}</b> page reference{item.references.length === 1 ? '' : 's'}</p>
        <ul>{item.references.map((ref) => <li key={ref.key}><span>{pageLabels[ref.page] || ref.page} · {ref.section} · {ref.archived ? 'Archived' : ref.published ? 'Published' : 'Draft'}</span><Link href={editHref(ref)}>Edit / replace ↗</Link></li>)}</ul>
        {item.references.length > 1 && <small className="shared-image-warning">यह shared image है। Source बदलने पर {item.references.length} references का चित्र बदल सकता है।</small>}
      </div>
    </article>)}</div> : <p className="emptycms">इस filter में कोई image reference नहीं मिला। Migration 017 लागू होने के बाद static page image slots भी यहाँ दर्ज होंगे।</p>}
  </section>;
}

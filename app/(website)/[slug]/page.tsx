import type { Metadata } from 'next';
import Link from 'next/link';
import { notFound } from 'next/navigation';
import { PublicForm } from '../../public-form';
import { GalleryAlbums } from '../../gallery-albums';
import { RepresentativePhotoStrip } from '../../representative-photo-strip';
import { createClient } from '../../supabase';
import { TimelyJusticeArticle } from '../../timely-justice-content';
import { BilingualText } from '../../language';
import { publicMediaUrl } from '../../public-media-url';
import { loadPublicOrganizationStructure, OrganizationStructure } from '../../organization-structure';
import { cmsPageSectionSlugs, readSitePageSections, SitePageSections, type SitePageSectionRecord, type SitePageSlug } from '../../site-page-sections';
import { readSiteImageSlots } from '../../site-image-slots';
import { SiteImageSlotGrid } from '../../site-image-slot-grid';

export const dynamic = 'force-dynamic';

type PageInfo = { eyebrow: string; title: string; intro: string; kind?: string };
const pages: Record<string, PageInfo> = {
  about: { eyebrow: 'समिति का परिचय', title: 'हमारे बारे में', intro: 'अखिल भारतीय वैदिक धर्म संरक्षक समिति वेद एवं भारतीय संस्कृति के संरक्षण, सामाजिक जागरूकता और जनकल्याण के उद्देश्यों के साथ कार्य करती है।' },
  'mission-vision': { eyebrow: 'दृष्टि और ध्येय', title: 'मिशन एवं विजन', intro: 'समिति के प्रकाशित उद्देश्यों में वेद एवं भारतीय संस्कृति का संरक्षण, सामाजिक जागरूकता, जनकल्याण, नागरिक सहायता और सामाजिक सद्भाव को प्रोत्साहित करना शामिल है।' },
  objectives: { eyebrow: 'हमारी दिशा', title: 'समिति के उद्देश्य', intro: 'समिति के उपलब्ध परिचय और वेबसाइट सामग्री में दिए गए उद्देश्यों का संकलन।' },
  structure: { eyebrow: 'संगठन', title: 'संगठनात्मक संरचना', intro: 'ग्यारह स्तरों की सक्रिय संगठन इकाइयाँ और सार्वजनिक रूप से प्रकाशित सदस्य इस पृष्ठ पर अपने स्तर के अनुसार दिखाई देंगे।' },
  welfare: { eyebrow: 'जनकल्याण', title: 'समाज सेवा और कल्याण', intro: 'सामाजिक जागरूकता, नागरिक सहायता और जनकल्याण समिति के घोषित कार्यक्षेत्र हैं। विशिष्ट गतिविधियों की जानकारी Admin CMS में प्रकाशित होने पर दिखाई जाएगी।' },
  'timely-justice': { eyebrow: 'राष्ट्रीय संदेश · नागरिक जागरूकता', title: 'समयबद्ध न्याय', intro: 'सशक्त राष्ट्र, सुरक्षित समाज और जागरूक नागरिक की पहचान। न्यायपालिका, शासन और जनता के सामूहिक सहयोग से समयबद्ध न्याय की दिशा में राष्ट्रीय संकल्प।' },
  activities: { eyebrow: 'मैदान से जुड़ाव', title: 'समिति की गतिविधियाँ', intro: 'प्रकाशित परियोजनाओं, कार्यक्रमों और समाचारों के माध्यम से समिति की उपलब्ध गतिविधियाँ देखें।' },
  membership: { eyebrow: 'सहभागिता', title: 'सदस्यता की जानकारी', intro: 'इच्छुक व्यक्ति आवेदन जमा कर सकते हैं। आवेदन समिति द्वारा समीक्षा के लिए भेजा जाता है; स्वीकृति से पहले कोई सदस्यता संख्या या खाता नहीं बनता।', kind: 'join' },
  join: { eyebrow: 'सहभागिता', title: 'सदस्यता के लिए आवेदन', intro: 'अपनी जानकारी और पासपोर्ट आकार की फोटो के साथ आवेदन जमा करें। समिति की समीक्षा और स्वीकृति से पहले कोई सदस्यता संख्या या खाता नहीं बनता।', kind: 'join' },
  leadership: { eyebrow: 'संगठन', title: 'प्रबंधन टीम', intro: 'केवल Admin CMS में प्रकाशित अधिकृत पदाधिकारी यहाँ दिखेंगे।' },
  projects: { eyebrow: 'जनकल्याण', title: 'परियोजनाएँ', intro: 'समिति की प्रकाशित परियोजनाएँ और उनके सत्यापित विवरण।', kind: 'projects' },
  news: { eyebrow: 'समाचार एवं घोषणाएँ', title: 'समाचार और कार्यक्रम', intro: 'समिति द्वारा प्रकाशित समाचार, घोषणाएँ और आगामी कार्यक्रम। कार्यक्रमों का विवरण उपलब्ध होने पर नीचे प्रदर्शित होगा।', kind: 'news' },
  videos: { eyebrow: 'वीडियो', title: 'YouTube वीडियो', intro: 'समिति द्वारा प्रकाशित वीडियो देखें। वीडियो Admin CMS से सत्यापित YouTube लिंक के साथ जोड़े जाते हैं।', kind: 'videos' },
  notices: { eyebrow: 'सूचनाएँ', title: 'सूचनाएँ और घोषणाएँ', intro: 'समिति द्वारा प्रकाशित आधिकारिक सूचनाएँ और घोषणाएँ।', kind: 'news' },
  events: { eyebrow: 'कार्यक्रम', title: 'कार्यक्रम और आयोजन', intro: 'समिति द्वारा प्रकाशित कार्यक्रम। तारीख और स्थान तभी दिखेंगे जब वे CMS में दिए गए हों।', kind: 'events' },
  gallery: { eyebrow: 'गतिविधियों की झलक', title: 'फोटो गैलरी', intro: 'समिति द्वारा प्रकाशित फोटो एल्बम और गतिविधियों की तस्वीरें देखें।' },
  reports: { eyebrow: 'पारदर्शिता', title: 'वार्षिक रिपोर्ट एवं लेखा-परीक्षण', intro: 'अधिकृत प्रशासक द्वारा प्रकाशित रिपोर्ट और दस्तावेज़।' },
  awards: { eyebrow: 'अभिलेख', title: 'सम्मान एवं उपलब्धियाँ', intro: 'केवल CMS में प्रकाशित और सत्यापित अभिलेख प्रदर्शित किए जाते हैं।' },
  donate: { eyebrow: 'समर्थन', title: 'सहयोग के बारे में पूछें', intro: 'ऑनलाइन भुगतान सुविधा सक्रिय नहीं है। सत्यापित भुगतान और अनुपालन व्यवस्था उपलब्ध होने तक इस वेबसाइट पर दान स्वीकार नहीं किया जाता।' },
  contact: { eyebrow: 'संपर्क', title: 'समिति से संपर्क करें', intro: 'संदेश भेजें; वह समिति के संपर्क प्रबंधन प्रणाली में दर्ज होगा।' },
};
const objectives = ['वेद एवं भारतीय संस्कृति का संरक्षण और अध्ययन','धर्म एवं सामाजिक जागरूकता को प्रोत्साहित करना','जनकल्याण, नागरिक सहायता और सामाजिक सेवा कार्यक्रमों का आयोजन','शिक्षा, सामाजिक सुरक्षा और जनहित के विषयों पर जागरूकता','सामाजिक सद्भाव, शांति और विश्वास को बढ़ावा देना','स्थानीय स्तर पर सेवा कार्यों का समन्वय'];
export function generateStaticParams() { return Object.keys(pages).map(slug => ({ slug })); }
export async function generateMetadata({ params }: { params: Promise<{ slug: string }> }): Promise<Metadata> {
  const { slug } = await params; const page = pages[slug];
  return page ? { title: `${page.title} | अखिल भारतीय वैदिक धर्म संरक्षक समिति`, description: page.intro } : {};
}
async function readPublished(type: string, order = 'created_at') {
  const db = createClient(); if (!db) return [];
  try { const { data, error } = await db.from(type).select('*').eq('published', true).eq('archived', false).order(order, { ascending: false }).limit(60); return error ? [] : data || []; }
  catch { return []; }
}
async function readUpcomingEvents() {
  const db=createClient(); if(!db) return [];
  try { const {data,error}=await db.from('events').select('*').eq('published',true).eq('archived',false).gte('starts_at',new Date().toISOString()).order('starts_at',{ascending:true}).limit(12); return error?[]:data||[]; }
  catch { return []; }
}
function Empty({ children }: { children: React.ReactNode }) { return <div className="empty-feature"><span>◎</span><div><h3>प्रकाशित सामग्री उपलब्ध नहीं</h3><p>{children}</p></div></div>; }
function DeclaredWorkAreas({ imageSlots = [] }: { imageSlots?: Awaited<ReturnType<typeof readSiteImageSlots>> }) {
  const areas=[
    { slot:'workarea_temple', title:'वेद एवं भारतीय संस्कृति', body:'समिति के घोषित उद्देश्यों में भारतीय संस्कृति का संरक्षण और अध्ययन शामिल है।' },
    { slot:'workarea_volunteers', title:'जागरूकता और शिक्षा', body:'धर्म, शिक्षा और जनहित के विषयों पर सामाजिक जागरूकता को प्रोत्साहित करना।' },
    { slot:'workarea_kumbh', title:'जनकल्याण और नागरिक सहायता', body:'जनकल्याण, नागरिक सहायता और सामाजिक सेवा के प्रयासों का समन्वय।' },
  ];
  return <><Empty>अभी कोई विशिष्ट परियोजना प्रकाशित नहीं है। नीचे समिति के घोषित कार्यक्षेत्रों का परिचय है; इन्हें पूरी हो चुकी परियोजनाओं या उपलब्धियों के रूप में प्रस्तुत नहीं किया जा रहा।</Empty><section className="page-photo-section"><div className="page-lead"><h2>समिति के <i>घोषित कार्यक्षेत्र</i></h2><p>यह परिचय समिति के मौजूदा उद्देश्य-विवरण पर आधारित है। किसी वास्तविक परियोजना का नाम, स्थान, तारीख और परिणाम अधिकृत जानकारी उपलब्ध होने पर ही जोड़ा जाएगा।</p></div><div className="work-area-grid">{areas.map((area)=>{const managed=imageSlots.find((slot)=>slot.slot_key===area.slot);return <article className="work-area-card" key={area.title}>{managed && <img src={publicMediaUrl(managed.image_path) || ''} alt={managed.alt_text || managed.title} loading="lazy"/>}<div><small>घोषित कार्यक्षेत्र{managed ? ' · प्रतिनिधि तस्वीर' : ''}</small><h3>{area.title}</h3><p>{managed?.caption||area.body}</p>{managed?.credit_url && <span><a href={managed.credit_url} target="_blank" rel="noreferrer">{managed.credit_text||'Image credit'}</a>{managed.license_url && <> · <a href={managed.license_url} target="_blank" rel="noreferrer">{managed.license_text||'License'}</a></>}</span>}</div></article>;})}</div><div className="work-area-cta"><p>समिति की गतिविधियों या सदस्यता के बारे में पूछताछ करें।</p><Link className="button gold" href="/contact">संपर्क करें <span>↗</span></Link></div></section></>;
}
function youtubeVideoId(value: string): string | null {
  try {
    const url = new URL(value);
    const host = url.hostname.toLowerCase();
    if (host !== 'youtube.com' && host !== 'www.youtube.com' && host !== 'm.youtube.com' && host !== 'youtu.be' && host !== 'www.youtu.be') return null;
    const id = host.includes('youtu.be') ? url.pathname.split('/').filter(Boolean)[0] : url.searchParams.get('v') || url.pathname.split('/').filter(Boolean).at(-1);
    return id && /^[A-Za-z0-9_-]{11}$/.test(id) ? id : null;
  } catch { return null; }
}

function documentPreview(item: any) {
  if (item.preview_image_path) return item.preview_image_path;
  return typeof item.file_path === 'string' && /\.(jpe?g|png|webp)(?:[?#].*)?$/i.test(item.file_path) ? item.file_path : null;
}
function Cards({ items, kind }: { items: any[]; kind: string }) {
  if (!items.length) return <Empty>Admin CMS में अधिकृत जानकारी प्रकाशित होने पर वह यहाँ दिखाई देगी।</Empty>;
  return <div className="feature-grid">{items.map((item:any)=><article className="feature-card" id={kind==='news'?item.slug:undefined} key={item.id}>
    {kind === 'videos' && youtubeVideoId(item.youtube_url) && <div className="youtube-video-embed"><iframe src={`https://www.youtube-nocookie.com/embed/${youtubeVideoId(item.youtube_url)}`} title={item.title || 'समिति का YouTube वीडियो'} loading="lazy" allow="accelerometer; autoplay; clipboard-write; encrypted-media; gyroscope; picture-in-picture; web-share" referrerPolicy="strict-origin-when-cross-origin" allowFullScreen/></div>}
    {(item.image_path || item.photo_path || (kind === 'videos' && item.thumbnail_url) || (['reports','awards'].includes(kind) && documentPreview(item))) && <div className="editorial-image"><img src={publicMediaUrl(item.image_path || item.photo_path || (['reports','awards'].includes(kind) ? documentPreview(item) : item.thumbnail_url))} alt={item.image_alt || item.preview_image_alt || item.title || item.name || 'समिति अभिलेख'} loading="lazy"/></div>}
    <div><small><BilingualText hi={item.category || item.location || item.fiscal_year || item.issuer || item.designation || (item.starts_at ? new Date(item.starts_at).toLocaleDateString('hi-IN') : '')} en={item.category_en || item.location_en || item.fiscal_year || item.issuer_en || item.designation_en || item.category || item.location || item.issuer || item.designation || (item.starts_at ? new Date(item.starts_at).toLocaleDateString('en-IN') : '')}/></small><BilingualText as="h3" hi={item.title || item.name || ''} en={item.title_en || item.name || item.title || ''}/>
      {(item.description || item.description_en || item.body || item.body_en || item.biography || item.biography_en) && <BilingualText as="p" hi={item.description || item.body || item.biography || ''} en={item.description_en || item.body_en || item.biography_en || item.description || item.body || item.biography || ''}/>}
      {kind === 'reports' && item.file_path && <a className="textlink" href={item.file_path} target="_blank" rel="noreferrer">रिपोर्ट खोलें ↗</a>}
      {kind === 'awards' && item.file_path && <a className="textlink" href={item.file_path} target="_blank" rel="noreferrer">दस्तावेज़ खोलें ↗</a>}
      {kind === 'news' && item.slug && <Link className="textlink" href={`/news#${item.slug}`}>विवरण देखें ↗</Link>}
      {kind === 'videos' && item.youtube_url && <a className="textlink" href={item.youtube_url} target="_blank" rel="noopener noreferrer">YouTube पर देखें ↗</a>}
    </div></article>)}</div>;
}
export default async function ContentPage({ params }: { params: Promise<{ slug: string }> }) {
  const { slug } = await params; const page = pages[slug]; if (!page) notFound();
  let items: any[] = [], upcomingEvents: any[] = [];
  if (page.kind === 'projects') items = await readPublished('projects');
  if (page.kind === 'news') [items, upcomingEvents] = await Promise.all([readPublished('news', 'published_at'), readUpcomingEvents()]);
  if (page.kind === 'events') items = await readPublished('events', 'starts_at');
  if (page.kind === 'videos') items = await readPublished('videos');
  if (slug === 'activities' || slug === 'welfare') { const [projects, events] = await Promise.all([readPublished('projects'), readPublished('events','starts_at')]); items = [...projects, ...events]; }
  if (slug === 'leadership') items = await readPublished('management_team','sort_order');
  if (slug === 'awards') items = await readPublished('awards');
  if (slug === 'reports') items = await readPublished('annual_audit_reports');
  const organizationStructure = slug === 'structure' ? await loadPublicOrganizationStructure() : null;
  const aboutSections = slug === 'about' ? await readSitePageSections('about') : [];
  const pageSections: SitePageSectionRecord[] = slug !== 'about' && cmsPageSectionSlugs.includes(slug as SitePageSlug)
    ? await readSitePageSections(slug as SitePageSlug)
    : [];
  let albums: any[] = [];
  if (slug === 'gallery') { const db=createClient(); if(db){try{const {data,error}=await db.from('photo_albums').select('*,gallery_images(*)').eq('published',true).eq('archived',false).eq('gallery_images.archived',false).order('created_at',{ascending:false});if(!error)albums=data||[];}catch{}} }
  const imageSlots = await readSiteImageSlots(slug);
  const bannerKey = `banner_${slug.replaceAll('-', '_')}`;
  const bannerSlot = imageSlots.find((item) => item.slot_key === bannerKey);
  const bannerImage = bannerSlot?.image_path ? publicMediaUrl(bannerSlot.image_path) : undefined;
  return <>
    <section className={`page-banner${bannerImage ? ' has-photo' : ''}`}>
      {bannerImage && <div className="page-banner-visual" aria-hidden="true" style={{backgroundImage:`linear-gradient(90deg,rgba(8,28,45,.92),rgba(8,28,45,.62)),url("${bannerImage.replaceAll('\\','').replaceAll('"','%22')}")`}}/>}
      <div className="wrap"><nav className="breadcrumbs" aria-label="Breadcrumb"><Link href="/">मुखपृष्ठ</Link><span>›</span><span>{page.title}</span></nav><span className="eyebrow">{page.eyebrow}</span><h1>{page.title}</h1><p>{page.intro}</p>{page.kind === 'join' && <Link className="button gold membership-hero-cta" href="#membership-application-form">सदस्यता आवेदन करें <span aria-hidden="true">↘</span></Link>}{bannerSlot?.credit_url && <small className="page-image-credit"><a href={bannerSlot.credit_url} target="_blank" rel="noreferrer">{bannerSlot.credit_text || 'Image credit'}</a>{bannerSlot.license_url && <> · <a href={bannerSlot.license_url} target="_blank" rel="noreferrer">{bannerSlot.license_text || 'License'}</a></>}</small>}</div>
    </section>
    <section className="page-content section"><div className="wrap">
      <SiteImageSlotGrid slots={imageSlots} page={slug}/>
      {pageSections.length > 0 && <SitePageSections sections={pageSections} page={slug as SitePageSlug}/>}
      {slug === 'about' && <div className="about-highlights"><article><small>01 · संस्कृति</small><h2>वेद एवं भारतीय संस्कृति</h2><p>समिति के घोषित उद्देश्यों में संरक्षण और अध्ययन शामिल है।</p></article><article><small>02 · जागरूकता</small><h2>सामाजिक जागरूकता</h2><p>धर्म, शिक्षा और जनहित के विषयों पर जागरूकता को प्रोत्साहित करना।</p></article><article><small>03 · जनकल्याण</small><h2>सेवा और सहायता</h2><p>जनकल्याण, नागरिक सहायता और सामाजिक सेवा के प्रयासों का समन्वय।</p></article></div>}
      {slug === 'about' && <SitePageSections sections={aboutSections} page="about"/>}
      {slug === 'structure' && organizationStructure && <OrganizationStructure structure={organizationStructure}/>}
      {slug === 'objectives' && <><div className="objective-grid inner-objectives">{objectives.map((text,i)=><article className="objective-card" key={text}><span>{String(i+1).padStart(2,'0')}</span><p>{text}</p></article>)}</div><Link className="textlink" href="/mission-vision">मिशन एवं विजन देखें ↗</Link></>}
      {slug === 'mission-vision' && <div className="mission-grid"><article><span className="eyebrow dark">ध्येय</span><h2>संरक्षण और <i>जागरूकता</i></h2><p>वेद एवं भारतीय संस्कृति का संरक्षण और धर्म एवं सामाजिक जागरूकता को प्रोत्साहित करना।</p></article><article><span className="eyebrow dark">दृष्टि</span><h2>जनकल्याण और <i>सामाजिक सद्भाव</i></h2><p>समिति के घोषित उद्देश्यों में नागरिक सहायता, शिक्षा, जनहित और समाज में शांति तथा विश्वास को बढ़ावा देना शामिल है।</p></article></div>}
      {slug === 'timely-justice' && <TimelyJusticeArticle/>}
      {slug === 'gallery' && <><div className="gallery-status">{albums.length ? <GalleryAlbums albums={albums}/> : <Empty>समिति के अपने फोटो एल्बम अभी प्रकाशित नहीं हैं। नीचे की तस्वीरें सांस्कृतिक धरोहर और स्वयंसेवा के प्रतिनिधि उदाहरण हैं; वे समिति के कार्यक्रमों की तस्वीरें नहीं हैं।</Empty>}</div><section className="page-photo-section"><div className="page-lead"><h2>संस्कृति और सेवा के <i>प्रतिनिधि चित्र</i></h2><p>खुले लाइसेंस वाली ये तस्वीरें केवल दृश्य संदर्भ देती हैं। समिति की अपनी गतिविधियों की तस्वीरें अधिकृत फोटो एल्बम में अलग से प्रकाशित होंगी।</p></div><RepresentativePhotoStrip pageSlug="gallery"/></section></>}
      {slug === 'projects' && (items.length ? <Cards items={items} kind="projects"/> : <DeclaredWorkAreas imageSlots={imageSlots}/>)}
      {slug === 'news' && <><div className="updates-columns"><section><div className="eyebrow dark">प्रकाशित समाचार</div>{items.length ? <Cards items={items} kind="news"/> : <Empty>अभी कोई समाचार प्रकाशित नहीं है। नई आधिकारिक जानकारी उपलब्ध होने पर यहीं दिखाई देगी।</Empty>}</section><section><div className="eyebrow dark">आगामी कार्यक्रम</div>{upcomingEvents.length ? <Cards items={upcomingEvents} kind="events"/> : <Empty>अभी किसी आगामी कार्यक्रम की सूचना प्रकाशित नहीं है। कार्यक्रम घोषित होने पर तारीख, स्थान और विवरण यहीं दिखेंगे।</Empty>}</section></div><section className="updates-context"><div className="page-lead"><h2>समिति के <i>घोषित उद्देश्य</i></h2><p>समाचार और कार्यक्रमों के साथ समिति के घोषित कार्यक्षेत्र का परिचय। तस्वीरें केवल प्रतिनिधि उदाहरण हैं, समिति की गतिविधियों का दावा नहीं।</p></div><div className="objective-grid">{objectives.slice(0,3).map((text,i)=><article className="objective-card" key={text}><span>{String(i+1).padStart(2,'0')}</span><p>{text}</p></article>)}</div><RepresentativePhotoStrip pageSlug="news"/></section></>}
      {['notices','events','activities','welfare','leadership','reports','awards','videos'].includes(slug) && <Cards items={items} kind={page.kind || slug}/>}
      {page.kind === 'join' && <PublicForm kind="join"/>}
      {slug === 'contact' && <PublicForm kind="contact"/>}
      {slug === 'donate' && <div className="support-notice"><b>भुगतान सुविधा सक्रिय नहीं है</b><p>बैंक विवरण या भुगतान निर्देश इस project में verified public configuration के रूप में उपलब्ध नहीं हैं। किसी भुगतान को इस वेबसाइट से न भेजें। सामान्य पूछताछ के लिए संपर्क फ़ॉर्म का उपयोग करें।</p><Link className="button gold" href="/contact">संपर्क करें <span>↗</span></Link></div>}
      {!page.kind && !['about','structure','objectives','mission-vision','timely-justice','gallery','projects','news','notices','events','activities','welfare','leadership','reports','awards','contact','donate'].includes(slug) && <div className="page-lead"><p>{page.intro}</p><Link className="textlink" href="/join">सदस्यता आवेदन करें ↗</Link></div>}
    </div></section>
  </>;
}

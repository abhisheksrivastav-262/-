'use client';

import { ChangeEvent, FormEvent, useEffect, useState } from 'react';
import { publicMediaUrl } from '../../public-media-url';
import { SECURE_PERMANENT_DELETE_ENABLED } from '../../api/admin/content/permanent-delete-config.mjs';

type PageSectionsKind = 'page_mission_vision_sections' | 'page_objectives_sections' | 'page_structure_sections' | 'page_welfare_sections' | 'page_timely_justice_sections' | 'page_membership_sections' | 'page_join_sections' | 'page_activities_sections' | 'page_donate_sections' | 'page_contact_sections';
export type Kind = 'home_sections' | 'about_sections' | 'projects' | 'news' | 'events' | 'photo_albums' | 'gallery_images' | 'videos' | 'awards' | 'annual_audit_reports' | 'homepage_slides' | 'management_team' | 'site_image_slots' | PageSectionsKind;
type Field = { key: string; label: string; type?: 'textarea' | 'checkbox' | 'album' | 'number' | 'datetime-local' | 'date' | 'image' | 'section'; required?: boolean };
export type ListView = 'active' | 'archived' | 'all';
type DeleteConfirmation = { token: string; expiresAt: string; id: string; type: Kind; label: string; title: string };

const labels: Record<Kind, string> = {
  home_sections: 'मुखपृष्ठ — नई जानकारी / चित्र', about_sections: 'हमारे बारे में — नई जानकारी / चित्र',
  projects: 'परियोजनाएँ', news: 'समाचार', events: 'कार्यक्रम', photo_albums: 'फोटो गैलरी — एल्बम', gallery_images: 'फोटो गैलरी — तस्वीरें',
  videos: 'YouTube वीडियो', awards: 'सम्मान एवं उपलब्धियाँ', annual_audit_reports: 'वार्षिक रिपोर्ट', homepage_slides: 'मुखपृष्ठ — Hero / मुख्य बैनर', management_team: 'प्रबंधन टीम',
  site_image_slots: 'सभी पेज — Image Manager',
  page_mission_vision_sections: 'मिशन एवं विजन पेज', page_objectives_sections: 'उद्देश्य पेज', page_structure_sections: 'संगठन संरचना पेज',
  page_welfare_sections: 'समाज सेवा पेज', page_timely_justice_sections: 'समयबद्ध न्याय पेज', page_membership_sections: 'सदस्यता जानकारी पेज',
  page_join_sections: 'सदस्यता आवेदन पेज', page_activities_sections: 'गतिविधियाँ पेज', page_donate_sections: 'सहयोग जानकारी पेज', page_contact_sections: 'संपर्क पेज',
};

const pageSectionFields: Field[] = [{ key: 'title', label: 'शीर्षक', required: true }, { key: 'title_en', label: 'Title (English)' }, { key: 'body', label: 'विवरण', type: 'textarea' }, { key: 'body_en', label: 'Description (English)', type: 'textarea' }, { key: 'image_path', label: 'तस्वीर का URL' }, { key: 'image_alt', label: 'Alt text (हिन्दी)' }, { key: 'image_alt_en', label: 'Image alt text (English)' }, { key: 'sort_order', label: 'क्रम', type: 'number' }, { key: 'published', label: 'इस पेज पर प्रकाशित करें', type: 'checkbox' }];

const fields: Record<Kind, Field[]> = {
  home_sections: [{ key: 'title', label: 'शीर्षक', required: true }, { key: 'title_en', label: 'Title (English)' }, { key: 'body', label: 'विवरण', type: 'textarea' }, { key: 'body_en', label: 'Description (English)', type: 'textarea' }, { key: 'image_path', label: 'तस्वीर का URL' }, { key: 'image_alt', label: 'Alt text (हिन्दी)' }, { key: 'image_alt_en', label: 'Image alt text (English)' }, { key: 'sort_order', label: 'क्रम', type: 'number' }, { key: 'published', label: 'मुखपृष्ठ पर प्रकाशित करें', type: 'checkbox' }],
  about_sections: [{ key: 'title', label: 'शीर्षक', required: true }, { key: 'title_en', label: 'Title (English)' }, { key: 'body', label: 'विवरण', type: 'textarea' }, { key: 'body_en', label: 'Description (English)', type: 'textarea' }, { key: 'image_path', label: 'तस्वीर का URL' }, { key: 'image_alt', label: 'Alt text (हिन्दी)' }, { key: 'image_alt_en', label: 'Image alt text (English)' }, { key: 'sort_order', label: 'क्रम', type: 'number' }, { key: 'published', label: 'परिचय पेज पर प्रकाशित करें', type: 'checkbox' }],
  projects: [{ key: 'title', label: 'परियोजना का नाम', required: true }, { key: 'title_en', label: 'Project name (English)' }, { key: 'category', label: 'श्रेणी' }, { key: 'category_en', label: 'Category (English)' }, { key: 'location', label: 'क्षेत्र / स्थान' }, { key: 'location_en', label: 'Area / location (English)' }, { key: 'description', label: 'विवरण', type: 'textarea' }, { key: 'description_en', label: 'Description (English)', type: 'textarea' }, { key: 'image_path', label: 'तस्वीर का URL' }, { key: 'image_alt', label: 'तस्वीर का Alt text (हिन्दी)' }, { key: 'image_alt_en', label: 'Image alt text (English)' }, { key: 'published', label: 'वेबसाइट पर प्रकाशित करें', type: 'checkbox' }],
  news: [{ key: 'title', label: 'शीर्षक', required: true }, { key: 'title_en', label: 'Title (English)' }, { key: 'body', label: 'समाचार का पूरा विवरण', type: 'textarea' }, { key: 'body_en', label: 'Full story (English)', type: 'textarea' }, { key: 'image_path', label: 'तस्वीर का URL' }, { key: 'image_alt', label: 'Alt text (हिन्दी)' }, { key: 'image_alt_en', label: 'Image alt text (English)' }, { key: 'published', label: 'वेबसाइट पर प्रकाशित करें', type: 'checkbox' }],
  events: [{ key: 'title', label: 'कार्यक्रम का नाम', required: true }, { key: 'title_en', label: 'Event name (English)' }, { key: 'location', label: 'स्थान' }, { key: 'location_en', label: 'Location (English)' }, { key: 'starts_at', label: 'शुरू होने का समय', type: 'datetime-local' }, { key: 'description', label: 'विवरण', type: 'textarea' }, { key: 'description_en', label: 'Description (English)', type: 'textarea' }, { key: 'image_path', label: 'तस्वीर का URL' }, { key: 'image_alt', label: 'Alt text (हिन्दी)' }, { key: 'image_alt_en', label: 'Image alt text (English)' }, { key: 'published', label: 'वेबसाइट पर प्रकाशित करें', type: 'checkbox' }],
  photo_albums: [{ key: 'title', label: 'एल्बम का नाम', required: true }, { key: 'title_en', label: 'Album name (English)' }, { key: 'description', label: 'एल्बम परिचय', type: 'textarea' }, { key: 'description_en', label: 'Album description (English)', type: 'textarea' }, { key: 'cover_path', label: 'कवर तस्वीर का URL' }, { key: 'image_alt', label: 'Cover alt text (हिन्दी)' }, { key: 'image_alt_en', label: 'Cover alt text (English)' }, { key: 'published', label: 'सार्वजनिक गैलरी में दिखाएँ', type: 'checkbox' }],
  gallery_images: [{ key: 'album_id', label: 'एल्बम', type: 'album', required: true }, { key: 'caption', label: 'तस्वीर का कैप्शन' }, { key: 'caption_en', label: 'Photo caption (English)' }, { key: 'file_path', label: 'तस्वीर का URL', required: true }, { key: 'image_alt', label: 'Alt text (हिन्दी)' }, { key: 'image_alt_en', label: 'Alt text (English)' }, { key: 'sort_order', label: 'क्रम', type: 'number' }],
  videos: [{ key: 'title', label: 'वीडियो शीर्षक', required: true }, { key: 'title_en', label: 'Video title (English)' }, { key: 'description', label: 'विवरण', type: 'textarea' }, { key: 'description_en', label: 'Description (English)', type: 'textarea' }, { key: 'youtube_url', label: 'YouTube HTTPS URL', required: true }, { key: 'thumbnail_url', label: 'Thumbnail URL' }, { key: 'image_alt', label: 'Thumbnail alt text (हिन्दी)' }, { key: 'image_alt_en', label: 'Thumbnail alt text (English)' }, { key: 'category', label: 'श्रेणी' }, { key: 'category_en', label: 'Category (English)' }, { key: 'published', label: 'वेबसाइट पर प्रकाशित करें', type: 'checkbox' }],
  awards: [{ key: 'title', label: 'सम्मान / उपलब्धि', required: true }, { key: 'title_en', label: 'Award / achievement (English)' }, { key: 'issuer', label: 'जारीकर्ता' }, { key: 'issuer_en', label: 'Issuer (English)' }, { key: 'received_on', label: 'प्राप्ति तिथि', type: 'date' }, { key: 'description', label: 'विवरण', type: 'textarea' }, { key: 'description_en', label: 'Description (English)', type: 'textarea' }, { key: 'file_path', label: 'दस्तावेज़ URL' }, { key: 'preview_image_path', label: 'दस्तावेज़ का preview image' }, { key: 'preview_image_alt', label: 'Preview alt text (हिन्दी)' }, { key: 'preview_image_alt_en', label: 'Preview alt text (English)' }, { key: 'published', label: 'वेबसाइट पर प्रकाशित करें', type: 'checkbox' }],
  annual_audit_reports: [{ key: 'fiscal_year', label: 'वित्तीय वर्ष', required: true }, { key: 'title', label: 'रिपोर्ट का शीर्षक', required: true }, { key: 'title_en', label: 'Report title (English)' }, { key: 'file_path', label: 'रिपोर्ट URL', required: true }, { key: 'preview_image_path', label: 'रिपोर्ट का preview image' }, { key: 'preview_image_alt', label: 'Preview alt text (हिन्दी)' }, { key: 'preview_image_alt_en', label: 'Preview alt text (English)' }, { key: 'published', label: 'वेबसाइट पर प्रकाशित करें', type: 'checkbox' }],
  homepage_slides: [{ key: 'title', label: 'मुख्य शीर्षक', required: true }, { key: 'title_en', label: 'Headline (English)' }, { key: 'subtitle', label: 'उपशीर्षक', type: 'textarea' }, { key: 'subtitle_en', label: 'Subtitle (English)', type: 'textarea' }, { key: 'image_url', label: 'तस्वीर का URL' }, { key: 'image_alt', label: 'Alt text (हिन्दी)' }, { key: 'image_alt_en', label: 'Image alt text (English)' }, { key: 'sort_order', label: 'क्रम', type: 'number' }, { key: 'published', label: 'होमपेज पर प्रकाशित करें', type: 'checkbox' }],
  management_team: [{ key: 'name', label: 'नाम', required: true }, { key: 'designation', label: 'पदनाम', required: true }, { key: 'designation_en', label: 'Designation (English)' }, { key: 'biography', label: 'परिचय', type: 'textarea' }, { key: 'biography_en', label: 'Biography (English)', type: 'textarea' }, { key: 'image_alt', label: 'Photo alt text (हिन्दी)' }, { key: 'image_alt_en', label: 'Photo alt text (English)' }, { key: 'sort_order', label: 'क्रम', type: 'number' }, { key: 'published', label: 'वेबसाइट पर प्रकाशित करें', type: 'checkbox' }],
  site_image_slots: [
    { key: 'slot_key', label: 'Image slot key', required: true },
    { key: 'page_slug', label: 'वेबसाइट पेज', required: true },
    { key: 'section_key', label: 'पेज section', type: 'section', required: true },
    { key: 'title', label: 'चित्र शीर्षक (हिन्दी)', required: true },
    { key: 'title_en', label: 'Image title (English)' },
    { key: 'alt_text', label: 'Alt text (हिन्दी)', required: true },
    { key: 'alt_text_en', label: 'Alt text (English)' },
    { key: 'caption', label: 'Caption (हिन्दी)', type: 'textarea' },
    { key: 'caption_en', label: 'Caption (English)', type: 'textarea' },
    { key: 'image_path', label: 'मौजूदा library image चुनें', type: 'image', required: true },
    { key: 'credit_text', label: 'Image credit' }, { key: 'credit_url', label: 'Credit URL' },
    { key: 'license_text', label: 'License' }, { key: 'license_url', label: 'License URL' },
    { key: 'sort_order', label: 'क्रम', type: 'number' }, { key: 'published', label: 'सार्वजनिक वेबसाइट पर प्रकाशित करें', type: 'checkbox' },
  ],
  page_mission_vision_sections: pageSectionFields,
  page_objectives_sections: pageSectionFields,
  page_structure_sections: pageSectionFields,
  page_welfare_sections: pageSectionFields,
  page_timely_justice_sections: pageSectionFields,
  page_membership_sections: pageSectionFields,
  page_join_sections: pageSectionFields,
  page_activities_sections: pageSectionFields,
  page_donate_sections: pageSectionFields,
  page_contact_sections: pageSectionFields,
};

const uploadTargets: Partial<Record<Kind, string>> = { home_sections: 'image_path', about_sections: 'image_path', projects: 'image_path', news: 'image_path', events: 'image_path', photo_albums: 'cover_path', gallery_images: 'file_path', videos: 'thumbnail_url', awards: 'preview_image_path', annual_audit_reports: 'preview_image_path', homepage_slides: 'image_url', management_team: 'photo_path', site_image_slots: 'image_path', page_mission_vision_sections: 'image_path', page_objectives_sections: 'image_path', page_structure_sections: 'image_path', page_welfare_sections: 'image_path', page_timely_justice_sections: 'image_path', page_membership_sections: 'image_path', page_join_sections: 'image_path', page_activities_sections: 'image_path', page_donate_sections: 'image_path', page_contact_sections: 'image_path' };
const emptyValues = (kind: Kind) => fields[kind].some((field) => field.key === 'published') ? { published: false } : {};
function imageSlotKey(page: string, section: string) {
  const normalizedPage = page.replaceAll('-', '_');
  if (page === 'shared' && section === 'header') return 'header_logo';
  if (page === 'shared' && section === 'footer') return 'footer_logo';
  if (page === 'shared' && section === 'brand') return 'favicon';
  if (page === 'verify' && section === 'brand') return 'verification_logo';
  if (page === 'home' && section === 'hero') return 'home_hero';
  if (section === 'banner') return `banner_${normalizedPage}`;
  return `img_${normalizedPage}_${crypto.randomUUID().replaceAll('-', '')}`;
}
const itemImage = (kind: Kind, values: Record<string, any>) => {
  const field = uploadTargets[kind];
  return field ? values[field] as string | null | undefined : null;
};

export function ContentManager({ initialKind = 'projects', initialRecord, initialView = 'active' }: { initialKind?: Kind; initialRecord?: string; initialView?: ListView }) {
  const [kind, setKind] = useState<Kind>(initialKind);
  const [view, setView] = useState<ListView>(initialView);
  const [items, setItems] = useState<any[]>([]);
  const [albums, setAlbums] = useState<any[]>([]);
  const [current, setCurrent] = useState<any>(null);
  const [values, setValues] = useState<Record<string, any>>(() => emptyValues(initialKind));
  const [file, setFile] = useState<File | null>(null);
  const [batchFiles, setBatchFiles] = useState<File[]>([]);
  const [filePreview, setFilePreview] = useState('');
  const [clearImage, setClearImage] = useState(false);
  const [message, setMessage] = useState('');
  const [busy, setBusy] = useState(false);
  const [loading, setLoading] = useState(false);
  const [deleteBusy, setDeleteBusy] = useState(false);
  const [deleteConfirmation, setDeleteConfirmation] = useState<DeleteConfirmation | null>(null);
  const [typedDeleteTitle, setTypedDeleteTitle] = useState('');
  const [mediaPaths, setMediaPaths] = useState<Array<{ path: string; title: string; page: string }>>([]);

  useEffect(() => {
    let live = true;
    fetch('/api/admin/image-library', { cache: 'no-store' }).then((response) => response.ok ? response.json() : null)
      .then((result) => { if (live && result) setMediaPaths((result.items || []).filter((item: any) => item.reusable !== false)); }).catch(() => {});
    return () => { live = false; };
  }, []);

  useEffect(() => {
    if (!file) { setFilePreview(''); return; }
    const url = URL.createObjectURL(file);
    setFilePreview(url);
    return () => URL.revokeObjectURL(url);
  }, [file]);

  async function load(module: Kind = kind, listView: ListView = view) {
    setLoading(true);
    try {
      const response = await fetch(`/api/admin/content?type=${module}&view=${listView}`, { cache: 'no-store' });
      const result = await response.json();
      if (!response.ok) { setItems([]); setMessage(result.error || 'कंटेंट लोड नहीं हुआ।'); return; }
      setItems(result.items || []);
      if (initialRecord && module === initialKind) {
        const selected = (result.items || []).find((item: any) => item.id === initialRecord);
        if (selected) edit(selected);
      }
      if (module === 'photo_albums') setAlbums(result.items || []);
      if (module === 'gallery_images') {
        const albumResponse = await fetch('/api/admin/content?type=photo_albums', { cache: 'no-store' });
        const albumResult = await albumResponse.json();
        if (albumResponse.ok) setAlbums(albumResult.items || []);
      }
    } catch { setItems([]); setMessage('कंटेंट लोड नहीं हुआ। नेटवर्क और Admin session जाँचें।'); }
    finally { setLoading(false); }
  }

  useEffect(() => {
    setCurrent(null); setValues(emptyValues(kind)); setFile(null); setClearImage(false);
    void load(kind, view);
  }, [kind, view]);

  function edit(item: any) {
    setCurrent(item);
    const next = { ...item };
    if (next.starts_at) next.starts_at = String(next.starts_at).slice(0, 16);
    setValues(next); setFile(null); setBatchFiles([]); setClearImage(false);
    document.querySelector('.contentform')?.scrollIntoView({ behavior: 'smooth', block: 'start' });
  }

  function change(event: ChangeEvent<HTMLInputElement | HTMLTextAreaElement | HTMLSelectElement>) {
    const element = event.currentTarget;
    const value = element instanceof HTMLInputElement && element.type === 'checkbox' ? element.checked : element.value;
    setValues((previous) => ({ ...previous, [element.name]: value }));
    if (kind === 'site_image_slots' && element.name === 'page_slug' && typeof value === 'string') {
      const section = value === 'shared' ? 'header' : value === 'verify' ? 'brand' : 'content';
      const slotKey = imageSlotKey(value, section);
      setValues((previous) => ({ ...previous, page_slug: value, section_key: section, slot_key: slotKey }));
    }
    if (kind === 'site_image_slots' && element.name === 'section_key' && typeof value === 'string' && !current) {
      setValues((previous) => ({ ...previous, section_key: value, slot_key: imageSlotKey(String(previous.page_slug || ''), value) }));
    }
    if (element.name === uploadTargets[kind]) setClearImage(false);
  }

  async function save(event: FormEvent<HTMLFormElement>) {
    event.preventDefault();
    if (busy) return;
    const formElement = event.currentTarget;
    setBusy(true); setMessage('');
    const next = { ...values };
    const imageKey = uploadTargets[kind];
    let uploadedPath = '';
    try {
      if (!current && (kind === 'gallery_images' || (kind === 'site_image_slots' && values.section_key === 'content')) && batchFiles.length > 1) {
        let saved = 0;
        const saveWarnings: string[] = [];
        for (const [index, batchFile] of batchFiles.entries()) {
          setMessage(`${index + 1}/${batchFiles.length} तस्वीरें अपलोड और सहेजी जा रही हैं…`);
          const upload = new FormData(); upload.set('file', batchFile); upload.set('folder', kind === 'gallery_images' ? 'gallery' : 'site-images');
          const uploadResponse = await fetch('/api/admin/media', { method: 'POST', body: upload });
          const media = await uploadResponse.json();
          if (!uploadResponse.ok) { setBatchFiles([]); setFile(null); const input = formElement.querySelector<HTMLInputElement>('input[type="file"]'); if (input) input.value = ''; throw new Error(`${saved} तस्वीरें सहेजी गईं; अगली upload विफल: ${media.error || 'तस्वीर अपलोड नहीं हुई।'}`); }
          const savedValues = kind === 'gallery_images'
            ? { ...values, file_path: media.path, sort_order: Number(values.sort_order || 0) + index }
            : {
                ...values,
                slot_key: imageSlotKey(String(values.page_slug), 'content'),
                title: batchFiles.length > 1 ? `${String(values.title || batchFile.name)} ${index + 1}` : String(values.title || batchFile.name),
                title_en: values.title_en ? `${String(values.title_en)} ${index + 1}` : undefined,
                image_path: media.path,
                sort_order: Number(values.sort_order || 0) + index,
              };
          const response = await fetch('/api/admin/content', { method: 'POST', headers: { 'content-type': 'application/json' }, body: JSON.stringify({ type: kind, values: savedValues }) });
          const result = await response.json();
          if (!response.ok) { setBatchFiles([]); setFile(null); const input = formElement.querySelector<HTMLInputElement>('input[type="file"]'); if (input) input.value = ''; throw new Error(`${saved} तस्वीरें सहेजी गईं; अगली तस्वीर database में नहीं जुड़ी: ${result.error || 'सहेजना विफल'} Storage file सुरक्षित रखी गई।`); }
          if (result.warning) saveWarnings.push(result.warning);
          saved += 1;
        }
        setMessage(kind === 'gallery_images'
          ? [`${saved} तस्वीरें album में सुरक्षित रूप से जुड़ीं।`, ...new Set(saveWarnings)].join(' ')
          : [`${saved} तस्वीरें चुने हुए page पर draft में जुड़ीं। हर तस्वीर को अलग से Publish करें।`, ...new Set(saveWarnings)].join(' '));
        setValues(emptyValues(kind)); setFile(null); setBatchFiles([]); formElement.reset(); await load(kind, view); return;
      }
      if (file && imageKey) {
        const form = new FormData(); form.set('file', file); form.set('folder', kind);
        const uploadResponse = await fetch('/api/admin/media', { method: 'POST', body: form });
        const media = await uploadResponse.json();
        if (!uploadResponse.ok) throw new Error(media.error || 'तस्वीर अपलोड नहीं हुई।');
        uploadedPath = media.path;
        next[imageKey] = media.path;
      } else if (clearImage && imageKey) next[imageKey] = null;

      const response = await fetch('/api/admin/content', {
        method: current ? 'PATCH' : 'POST', headers: { 'content-type': 'application/json' },
        body: JSON.stringify(current ? { type: kind, id: current.id, values: next } : { type: kind, values: next }),
      });
      const result = await response.json();
      if (!response.ok) {
        if (uploadedPath) {
          const cleanup = await fetch(`/api/admin/media?path=${encodeURIComponent(uploadedPath)}`, { method: 'DELETE' });
          if (!cleanup.ok) result.error = `${result.error || 'सहेजना विफल'} नई अप्रयुक्त तस्वीर साफ नहीं हो सकी; उसे सुरक्षित रखा गया है।`;
          else uploadedPath = '';
        }
        throw new Error(result.code ? `${result.error} (कोड ${result.code})` : result.error || 'सहेजा नहीं जा सका।');
      }
      setMessage([current ? 'बदलाव सहेज दिए गए।' : 'नई सामग्री draft के रूप में सहेजी गई। Publish करने पर ही सार्वजनिक होगी।', result.warning].filter(Boolean).join(' '));
      setCurrent(null); setValues(emptyValues(kind)); setFile(null); setBatchFiles([]); setClearImage(false); formElement.reset();
      await load(kind, view);
    } catch (error) {
      if (uploadedPath) {
        try { await fetch(`/api/admin/media?path=${encodeURIComponent(uploadedPath)}`, { method: 'DELETE' }); } catch { /* failed cleanup remains a harmless unreferenced object */ }
      }
      setMessage(error instanceof Error ? error.message : 'सहेजने में त्रुटि हुई।');
    } finally { setBusy(false); }
  }

  async function action(path: string, init: RequestInit, success: string) {
    if (busy) return;
    setBusy(true); setMessage('');
    try {
      const response = await fetch(path, init);
      const result = await response.json();
      if (!response.ok) throw new Error(result.code ? `${result.error} (कोड ${result.code})` : result.error || 'कार्रवाई पूरी नहीं हुई।');
      setMessage(success); await load(kind, view);
      if (current?.id === result.id) { setCurrent(null); setValues(emptyValues(kind)); }
    } catch (error) { setMessage(error instanceof Error ? error.message : 'कार्रवाई पूरी नहीं हुई।'); }
    finally { setBusy(false); }
  }

  async function archive(item: any) {
    if (!window.confirm('यह सामग्री वेबसाइट से छिपाकर आर्काइव होगी। रिकॉर्ड और storage image सुरक्षित रहेंगे। जारी रखें?')) return;
    await action(`/api/admin/content?type=${kind}&id=${item.id}`, { method: 'DELETE' }, 'सामग्री आर्काइव हुई; रिकॉर्ड और तस्वीर सुरक्षित हैं।');
  }

  async function deleteAttachedImage() {
    if (!current || !image || busy || !/^[a-z0-9-]{1,30}\/[0-9a-f-]{36}\.(jpg|png|webp)$/i.test(image)) return;
    const title = String(values.title || values.name || values.caption || labels[kind]);
    if (!window.confirm(`“${title}” की यह तस्वीर page record से हटाकर storage से स्थायी रूप से delete होगी। अगर यह image कहीं और उपयोग हो रही है, server deletion रोक देगा। जारी रखें?`)) return;
    setBusy(true); setMessage('');
    try {
      const response = await fetch('/api/admin/content/image-delete', {
        method: 'POST', headers: { 'content-type': 'application/json' },
        body: JSON.stringify({ type: kind, id: current.id, path: image }),
      });
      const result = await response.json();
      if (!response.ok) throw new Error(result.error || 'Image delete नहीं हुई।');
      setCurrent(null); setValues(emptyValues(kind)); setFile(null); setBatchFiles([]); setClearImage(false);
      setMessage(result.auditWarning ? 'तस्वीर storage से हट गई; audit log की अंतिम स्थिति update नहीं हुई।' : 'तस्वीर record और storage से हटा दी गई।');
      await load(kind, view);
    } catch (error) { setMessage(error instanceof Error ? error.message : 'Image delete नहीं हुई।'); }
    finally { setBusy(false); }
  }

  async function requestPermanentDelete(item: any) {
    if (!SECURE_PERMANENT_DELETE_ENABLED || deleteBusy) return;
    setDeleteBusy(true); setMessage('');
    try {
      const response = await fetch('/api/admin/content/permanent-delete/confirm', {
        method: 'POST', headers: { 'content-type': 'application/json' },
        body: JSON.stringify({ type: kind, id: item.id }),
      });
      const result = await response.json();
      if (!response.ok) throw new Error(result.error || 'Deletion confirmation जारी नहीं हुई।');
      setDeleteConfirmation({ token: result.token, expiresAt: result.expiresAt, id: result.recordId, type: kind, label: labels[kind], title: result.recordTitle });
      setTypedDeleteTitle('');
    } catch (error) { setMessage(error instanceof Error ? error.message : 'Deletion confirmation जारी नहीं हुई।'); }
    finally { setDeleteBusy(false); }
  }

  async function executePermanentDelete() {
    const confirmation = deleteConfirmation;
    if (!SECURE_PERMANENT_DELETE_ENABLED || !confirmation || typedDeleteTitle !== confirmation.title || deleteBusy) return;
    setDeleteBusy(true); setMessage('');
    try {
      const response = await fetch('/api/admin/content/permanent-delete/execute', {
        method: 'POST', headers: { 'content-type': 'application/json' },
        body: JSON.stringify({ type: confirmation.type, id: confirmation.id, token: confirmation.token, confirmedTitle: typedDeleteTitle }),
      });
      const result = await response.json();
      if (!response.ok) throw new Error(result.code ? `${result.error} (${result.code})` : result.error || 'स्थायी deletion पूरा नहीं हुआ।');
      setDeleteConfirmation(null); setTypedDeleteTitle(''); setMessage('सामग्री और उसका audit entry एक ही database transaction में हटाए गए।');
      await load(kind, view);
    } catch (error) {
      setMessage(error instanceof Error ? error.message : 'स्थायी deletion पूरा नहीं हुआ।');
      // Do not retain a potentially expired or already-consumed token after an attempt.
      setDeleteConfirmation(null); setTypedDeleteTitle('');
    } finally { setDeleteBusy(false); }
  }

  async function togglePublished(item: any) {
    const publish = item.published !== true;
    await action('/api/admin/content', { method: 'PATCH', headers: { 'content-type': 'application/json' }, body: JSON.stringify({ type: kind, id: item.id, action: publish ? 'publish' : 'unpublish' }) }, publish ? 'सामग्री वेबसाइट पर प्रकाशित हुई।' : 'सामग्री वेबसाइट से unpublish हुई।');
  }

  async function restore(item: any) {
    await action('/api/admin/content', { method: 'PATCH', headers: { 'content-type': 'application/json' }, body: JSON.stringify({ type: kind, id: item.id, action: 'restore' }) }, 'सामग्री restore हुई; सार्वजनिक करने के लिए अलग से Publish करें।');
  }

  const image = itemImage(kind, values);
  return <section className="contentmanager">
    <div className="contenthead"><div>
      <div className="eyebrow dark">साइट सामग्री</div><h2>वेबसाइट कंटेंट प्रबंधन</h2>
      <p>मौजूदा Projects, News, Events, Gallery, Videos, Awards और Reports अपनी मूल database tables में सुरक्षित हैं। मुखपृष्ठ/परिचय के नए sections Migration 014 के `site_page_sections` में रहते हैं।</p>
      <p>नया content पहले draft होता है। Preview और विवरण देखकर अलग से Publish करें। तस्वीर बदलने पर पुरानी storage file नहीं मिटती; save failure पर केवल नई अप्रयुक्त upload साफ करने की कोशिश होती है।</p>
    </div><label>वेबसाइट पेज / मॉड्यूल<select value={kind} onChange={(event) => setKind(event.target.value as Kind)}>{Object.entries(labels).map(([key, label]) => <option value={key} key={key}>{label}</option>)}</select></label></div>

    <form className="contentform" onSubmit={save}>
      <h3>{current ? 'सामग्री संपादित करें' : `${labels[kind]} में नई सामग्री जोड़ें`}</h3>
      <div className="contentfields">{fields[kind].filter((field) => field.key !== 'published').map((field) => <label className={field.type === 'textarea' ? 'fieldwide' : ''} key={field.key}>
        {field.label}
        {field.type === 'textarea' ? <textarea name={field.key} value={values[field.key] || ''} onChange={change} rows={4}/>
          : field.type === 'checkbox' ? <input type="checkbox" name={field.key} checked={!!values[field.key]} onChange={change}/>
          : field.type === 'album' ? <select name={field.key} value={values[field.key] || ''} onChange={change} required={field.required}><option value="">एल्बम चुनें</option>{albums.map((album) => <option value={album.id} key={album.id}>{album.title}</option>)}</select>
          : field.key === 'page_slug' && kind === 'site_image_slots' ? <select name={field.key} value={values[field.key] || ''} onChange={change} required><option value="">पेज चुनें</option>{['shared','home','about','mission-vision','objectives','structure','welfare','timely-justice','activities','membership','join','leadership','projects','news','videos','notices','events','gallery','reports','awards','donate','contact','members','verify'].map((page) => <option key={page} value={page}>{page}</option>)}</select>
          : field.type === 'section' ? <select name={field.key} value={values[field.key] || ''} onChange={change} required><option value="">Section चुनें</option>{['banner','hero','representative','work-area','content','header','footer','brand'].map((section) => <option key={section} value={section}>{section}</option>)}</select>
          : (field.type === 'image' || uploadTargets[kind] === field.key) ? <><input name={field.key} type="text" value={values[field.key] ?? ''} onChange={change} required={field.required}/><select aria-label={`${field.label} media library`} value="" onChange={(event) => { if (event.target.value) { setValues((previous) => ({ ...previous, [field.key]: event.target.value })); setClearImage(false); } }}><option value="">Media library से existing image चुनें</option>{mediaPaths.map((media) => <option key={`${media.path}-${media.page}`} value={media.path}>{media.title} · {media.page}</option>)}</select></>
          : <input name={field.key} type={field.type || 'text'} value={values[field.key] ?? ''} onChange={change} required={Boolean(field.required && !(uploadTargets[kind] === field.key && file))}/>
        }
      </label>)}
      {uploadTargets[kind] && <label className="fieldwide">{(kind === 'gallery_images' || (kind === 'site_image_slots' && !current && values.section_key === 'content')) ? 'नई तस्वीरें अपलोड करें' : 'नई तस्वीर अपलोड करें'} (JPEG, PNG, WebP; अधिकतम 8 MB प्रति तस्वीर)<input type="file" multiple={(kind === 'gallery_images' || (kind === 'site_image_slots' && !current && values.section_key === 'content'))} accept="image/jpeg,image/png,image/webp" onChange={(event) => { const selected = Array.from(event.target.files || []); setFile(selected[0] || null); setBatchFiles(selected); if (selected.length) setClearImage(false); }}/></label>}
      </div>
      {filePreview && <div className="cms-image-edit"><img src={filePreview} alt="Save से पहले नई तस्वीर का preview"/><div><b>नई तस्वीर का preview</b><button type="button" className="textbutton cms-remove-image" onClick={() => setFile(null)}>चुनी तस्वीर हटाएँ</button></div></div>}
      {image && !clearImage && !filePreview && <div className="cms-image-edit"><img src={publicMediaUrl(image)} alt="वर्तमान सामग्री की तस्वीर"/><div><b>वर्तमान तस्वीर</b><small>नई तस्वीर चुनने पर पुरानी file सुरक्षित रहती है। स्थायी delete केवल तब होगा जब किसी दूसरे record में इसका उपयोग न हो।</small>{current && /^[a-z0-9-]{1,30}\/[0-9a-f-]{36}\.(jpg|png|webp)$/i.test(image) && <button type="button" className="textbutton cms-remove-image" disabled={busy} onClick={() => void deleteAttachedImage()}>{busy ? 'तस्वीर हटाई जा रही है…' : 'तस्वीर और storage file delete करें'}</button>}{kind !== 'gallery_images' && <button type="button" className="textbutton cms-remove-image" onClick={() => { setClearImage(true); setFile(null); }}>केवल इस record से तस्वीर हटाएँ</button>}{kind === 'gallery_images' && current && <button type="button" className="textbutton cms-remove-image" disabled={busy} onClick={() => void archive(current)}>गैलरी से तस्वीर हटाएँ (Archive)</button>}</div></div>}
      {clearImage && <p className="cms-image-cleared" role="status">सहेजने पर तस्वीर का link record से हटेगा; storage file सुरक्षित रहेगी।</p>}
      <div className="contentactions"><button className="button gold" disabled={busy}>{busy ? 'सहेज रहे हैं…' : current ? 'बदलाव सहेजें' : 'Draft सहेजें'} ↗</button>{current && <button type="button" className="textbutton" onClick={() => { setCurrent(null); setValues(emptyValues(kind)); setFile(null); setClearImage(false); }}>रद्द करें</button>}</div>
    </form>

    {message && <p className="status" role="status">{message}</p>}
    <div className="cms-list-head"><h3>{view === 'archived' ? 'आर्काइव सामग्री' : view === 'all' ? 'सभी सामग्री' : 'मौजूदा सामग्री'} — {labels[kind]}</h3><div><label>सूची <select value={view} onChange={(event) => setView(event.target.value as ListView)}><option value="active">सक्रिय</option><option value="archived">आर्काइव</option><option value="all">सभी</option></select></label><button type="button" className="textbutton" onClick={() => void load() } disabled={loading}>{loading ? 'लोड हो रहा है…' : '↻ Refresh'}</button></div></div>
    {loading ? <p className="emptycms">मौजूदा सामग्री लोड हो रही है…</p> : items.length === 0 ? <p className="emptycms">इस सूची में सामग्री नहीं मिली। लोड की समस्या होने पर ऊपर दिया database code देखें।</p> : <div className="cmslist">{items.map((item) => {
      const src = item.image_path || item.cover_path || item.file_path || item.image_url || item.photo_path || item.thumbnail_url;
      const title = item.title || item.name || item.caption || 'तस्वीर';
      const date = item.created_at ? new Date(item.created_at).toLocaleDateString('hi-IN') : '';
      return <article className="cmsitem" key={item.id}>
        {src ? <img src={publicMediaUrl(src)} alt={`${title} की तस्वीर`}/> : <span className="cmsitem-no-image">तस्वीर नहीं</span>}
        <div className="cmsitem-copy"><b>{title}</b><small>{item.page_slug ? ({ shared: 'साझा', home: 'मुखपृष्ठ', about: 'हमारे बारे में', gallery: 'फोटो गैलरी', 'mission-vision': 'मिशन एवं विजन', objectives: 'उद्देश्य', structure: 'संगठन संरचना', welfare: 'समाज सेवा', 'timely-justice': 'समयबद्ध न्याय', activities: 'गतिविधियाँ', membership: 'सदस्यता', join: 'सदस्यता आवेदन', leadership: 'प्रबंधन टीम', projects: 'परियोजनाएँ', news: 'समाचार', videos: 'वीडियो', notices: 'सूचनाएँ', events: 'कार्यक्रम', reports: 'रिपोर्ट', awards: 'सम्मान', donate: 'सहयोग', contact: 'संपर्क', members: 'सदस्य सूची', verify: 'सत्यापन' } as Record<string, string>)[item.page_slug] || item.page_slug : item.location || item.category || item.fiscal_year || ''} · {date} · {item.archived ? 'आर्काइव' : item.published === false ? 'ड्राफ्ट' : item.published === true ? 'प्रकाशित' : 'एल्बम की स्थिति से नियंत्रित'}</small>
          <details><summary>पूरा विवरण देखें</summary><p>{item.body || item.description || item.biography || item.caption || item.youtube_url || item.file_path || 'अतिरिक्त विवरण नहीं।'}</p>{item.title_en && <p>English: {item.title_en}</p>}{item.body_en && <p>{item.body_en}</p>}</details>
        </div>
        <div className="cmsitem-actions"><button type="button" className="textbutton" onClick={() => edit(item)}>Edit</button>
          {item.archived ? <button type="button" className="textbutton" disabled={busy} onClick={() => void restore(item)}>Restore</button> : <>
            {fields[kind].some((field) => field.key === 'published') && <button type="button" className="textbutton" disabled={busy} onClick={() => void togglePublished(item)}>{item.published ? 'Unpublish' : 'Publish'}</button>}
            <button type="button" className="textbutton" disabled={busy} onClick={() => void archive(item)}>Archive</button>
          </>}
          <button type="button" className="textbutton cms-delete" disabled={!SECURE_PERMANENT_DELETE_ENABLED || busy || deleteBusy} title="स्थायी deletion फिलहाल server-side बंद है" onClick={() => void requestPermanentDelete(item)}>स्थायी Delete (बंद)</button>
        </div>
      </article>;
    })}</div>}
    {!SECURE_PERMANENT_DELETE_ENABLED && <p className="cms-delete-disabled" role="status">स्थायी Delete अभी server और API दोनों पर बंद है। फिलहाल Archive/Restore उपलब्ध है।</p>}
    {deleteConfirmation && <div className="modalback" role="presentation"><section className="usermodal cms-delete-dialog" role="dialog" aria-modal="true" aria-labelledby="cms-delete-title">
      <button type="button" className="modalclose" aria-label="बंद करें" disabled={deleteBusy} onClick={() => { setDeleteConfirmation(null); setTypedDeleteTitle(''); }}>×</button>
      <span className="eyebrow dark">स्थायी deletion की पुष्टि</span>
      <h2 id="cms-delete-title">{deleteConfirmation.label}</h2>
      <p>यह record और database में उसका संबंध स्थायी रूप से हटेगा। Storage image अपने-आप नहीं हटेगी। जारी रखने के लिए नीचे वही नाम लिखें:</p>
      <strong className="cms-delete-confirm-name">{deleteConfirmation.title}</strong>
      <label>नाम की पुष्टि करें<input value={typedDeleteTitle} onChange={(event) => setTypedDeleteTitle(event.target.value)} autoComplete="off" disabled={deleteBusy}/></label>
      <small>Confirmation token {new Date(deleteConfirmation.expiresAt).toLocaleTimeString('hi-IN')} तक मान्य है और एक बार ही उपयोग होगा।</small>
      <div className="contentactions"><button type="button" className="button danger" disabled={!SECURE_PERMANENT_DELETE_ENABLED || deleteBusy || typedDeleteTitle !== deleteConfirmation.title} onClick={() => void executePermanentDelete()}>{deleteBusy ? 'प्रक्रिया चल रही है…' : 'स्थायी रूप से हटाएँ'}</button><button type="button" className="textbutton" disabled={deleteBusy} onClick={() => { setDeleteConfirmation(null); setTypedDeleteTitle(''); }}>रद्द करें</button></div>
    </section></div>}
  </section>;
}

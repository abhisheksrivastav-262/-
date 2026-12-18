'use client';

import { useEffect, useState, type FormEvent } from 'react';
import { defaultSocialLinks, type SocialLinks } from '../../social-links';

const fields: { key: keyof SocialLinks; label: string; hint: string }[] = [
  { key: 'facebook', label: 'Facebook पेज लिंक', hint: 'https://www.facebook.com/…' },
  { key: 'instagram', label: 'Instagram प्रोफ़ाइल लिंक', hint: 'https://www.instagram.com/…' },
  { key: 'youtube', label: 'YouTube चैनल लिंक', hint: 'https://youtube.com/channel/…' },
];

export function SocialMediaManager() {
  const [links, setLinks] = useState<SocialLinks>(defaultSocialLinks);
  const [message, setMessage] = useState('');
  const [loading, setLoading] = useState(true);
  const [saving, setSaving] = useState(false);

  useEffect(() => {
    let active = true;
    void fetch('/api/admin/social-media', { cache: 'no-store' }).then(async (response) => {
      const data = await response.json();
      if (!response.ok) throw new Error(data.error || 'लिंक लोड नहीं हो सके।');
      if (active) setLinks(data.links);
    }).catch((error: unknown) => {
      if (active) setMessage(error instanceof Error ? error.message : 'लिंक लोड नहीं हो सके।');
    }).finally(() => { if (active) setLoading(false); });
    return () => { active = false; };
  }, []);

  async function save(event: FormEvent<HTMLFormElement>) {
    event.preventDefault(); setSaving(true); setMessage('');
    try {
      const response = await fetch('/api/admin/social-media', {
        method: 'PUT', headers: { 'Content-Type': 'application/json' }, body: JSON.stringify({ links }),
      });
      const data = await response.json();
      if (!response.ok) throw new Error(data.error || 'लिंक सेव नहीं हो सके।');
      setLinks(data.links); setMessage('सोशल मीडिया लिंक वेबसाइट पर अपडेट हो गए।');
    } catch (error) {
      setMessage(error instanceof Error ? error.message : 'लिंक सेव नहीं हो सके।');
    } finally { setSaving(false); }
  }

  return <section className="social-media-manager">
    <header><div className="eyebrow dark">सार्वजनिक वेबसाइट</div><h2>सोशल मीडिया लिंक</h2><p>यहाँ सेव किए गए लिंक वेबसाइट के floating social buttons पर दिखेंगे। केवल HTTPS के सही platform links स्वीकार होंगे।</p></header>
    {message && <p className="status" role="status">{message}</p>}
    <form onSubmit={save}>
      {fields.map((field) => <label key={field.key}>{field.label}<input type="url" inputMode="url" autoComplete="url" placeholder={field.hint} maxLength={500} required value={links[field.key]} onChange={(event) => setLinks((current) => ({ ...current, [field.key]: event.target.value }))}/></label>)}
      <button className="button gold" disabled={loading || saving}>{loading ? 'लिंक लोड हो रहे हैं…' : saving ? 'सेव हो रहा है…' : 'लिंक सेव करें ↗'}</button>
    </form>
  </section>;
}

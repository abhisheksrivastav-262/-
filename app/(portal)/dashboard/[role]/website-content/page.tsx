import { notFound } from 'next/navigation';
import Link from 'next/link';
import { ContentManager, type Kind, type ListView } from '../../../../dashboard/[role]/content-manager';

const kinds: Kind[] = ['home_sections','about_sections','projects','news','events','photo_albums','gallery_images','videos','awards','annual_audit_reports','homepage_slides','management_team','site_image_slots','page_mission_vision_sections','page_objectives_sections','page_structure_sections','page_welfare_sections','page_timely_justice_sections','page_membership_sections','page_join_sections','page_activities_sections','page_donate_sections','page_contact_sections'];

export default async function WebsiteContentPage({ params, searchParams }: { params: Promise<{ role: string }>; searchParams: Promise<{ module?: string; record?: string; view?: string }> }) {
  const [{ role }, query] = await Promise.all([params, searchParams]);
  if (role !== 'super_admin') notFound();
  const initialKind = kinds.includes(query.module as Kind) ? query.module as Kind : 'projects';
  const initialRecord = query.record && /^[0-9a-f-]{36}$/i.test(query.record) ? query.record : undefined;
  const initialView: ListView = ['active','archived','all'].includes(query.view || '') ? query.view as ListView : 'active';
  return <><header className="dashboard-top"><div><span className="eyebrow dark">सार्वजनिक वेबसाइट संपादन</span><h1>वेबसाइट सामग्री</h1><p>मुखपृष्ठ/परिचय sections, परियोजनाएँ, समाचार, कार्यक्रम, Gallery, Videos, प्रबंधन टीम, reports और अन्य मौजूदा public content का प्रबंधन यहाँ करें। नई सामग्री पहले draft होगी; Publish करने के बाद ही सार्वजनिक होगी।</p><Link className="button outline" href={`/dashboard/${role}/images`}>सभी वेबसाइट images खोलें ↗</Link></div></header><div className="dashboard-module"><ContentManager initialKind={initialKind} initialRecord={initialRecord} initialView={initialView}/></div></>;
}

import { notFound } from 'next/navigation';
import { ContentManager } from '../../../../dashboard/[role]/content-manager';
import { SocialMediaManager } from '../../../../dashboard/[role]/social-media-manager';

export default async function SocialMediaPage({ params }: { params: Promise<{ role: string }> }) {
  const { role } = await params;
  if (role !== 'super_admin') notFound();
  return <>
    <header className="dashboard-top"><div><span className="eyebrow dark">वेबसाइट और सोशल मीडिया</span><h1>सोशल मीडिया / वीडियो</h1><p>सोशल प्रोफ़ाइल लिंक बदलें और वेबसाइट के लिए YouTube वीडियो जोड़ें या संपादित करें।</p></div></header>
    <div className="dashboard-module"><SocialMediaManager/><ContentManager initialKind="videos"/></div>
  </>;
}

import { notFound } from 'next/navigation';
import { ContentManager } from '../../../../dashboard/[role]/content-manager';

export default async function WebsiteContentPage({ params }: { params: Promise<{ role: string }> }) {
  const { role } = await params;
  if (role !== 'super_admin') notFound();
  return <><header className="dashboard-top"><div><span className="eyebrow dark">सार्वजनिक वेबसाइट संपादन</span><h1>वेबसाइट सामग्री</h1><p>यह सामग्री प्रबंधन admin portal में है; प्रकाशित सामग्री ही सार्वजनिक website पर दिखाई जाएगी।</p></div></header><div className="dashboard-module"><ContentManager/></div></>;
}

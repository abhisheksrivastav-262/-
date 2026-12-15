import { notFound } from 'next/navigation';
import { WebsiteMembersManager } from '../../../../dashboard/[role]/website-members-manager';

export default async function WebsiteMembersPage({ params }: { params: Promise<{ role: string }> }) {
  const { role } = await params;
  if (!['super_admin', 'admin'].includes(role)) notFound();
  return <>
    <header className="dashboard-top">
      <div>
        <span className="eyebrow dark">सार्वजनिक परिचय</span>
        <h1>वेबसाइट सदस्य सूची</h1>
        <p>उम्मीदवार का नाम, पदनाम और पासपोर्ट साइज फ़ोटो प्रबंधन।</p>
      </div>
    </header>
    <div className="dashboard-module"><WebsiteMembersManager/></div>
  </>;
}

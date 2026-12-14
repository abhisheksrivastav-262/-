import { notFound } from 'next/navigation';
import { AdminIDCardManager } from '../../../../id-card-view';

export default async function IDCardsPage({ params }: { params: Promise<{ role: string }> }) {
  const { role } = await params;
  if (!['super_admin', 'admin'].includes(role)) notFound();
  return <><header className="dashboard-top"><div><span className="eyebrow dark">सदस्य सेवाएँ</span><h1>Digital Membership ID Cards</h1><p>सदस्यता कार्ड और उनकी वर्तमान स्थिति का प्रबंधन।</p></div></header><div className="dashboard-module"><AdminIDCardManager/></div></>;
}

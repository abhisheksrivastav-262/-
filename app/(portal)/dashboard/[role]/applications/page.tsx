import { notFound } from 'next/navigation';
import { ApplicationManager } from '../../../../dashboard/[role]/application-manager';

export default async function ApplicationsPage({ params }: { params: Promise<{ role: string }> }) {
  const { role } = await params;
  if (role === 'member') notFound();
  return <><header className="dashboard-top"><div><span className="eyebrow dark">सदस्यता कार्यप्रवाह</span><h1>सदस्यता आवेदन</h1><p>आवेदनों की समीक्षा के लिए अलग कार्यक्षेत्र।</p></div></header><div className="dashboard-module"><ApplicationManager/></div></>;
}

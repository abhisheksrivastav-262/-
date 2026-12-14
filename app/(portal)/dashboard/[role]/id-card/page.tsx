import { notFound } from 'next/navigation';
import { MemberIDCardDashboard } from '../../../../id-card-view';

export default async function MemberIDCardPage({ params }: { params: Promise<{ role: string }> }) {
  const { role } = await params;
  if (role !== 'member') notFound();
  return <><header className="dashboard-top"><div><span className="eyebrow dark">सदस्य क्षेत्र</span><h1>मेरा डिजिटल पहचान पत्र</h1><p>अपना जारी सदस्यता कार्ड देखें, डाउनलोड करें या प्रिंट करें।</p></div></header><div className="dashboard-module"><MemberIDCardDashboard/></div></>;
}

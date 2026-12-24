import { notFound } from 'next/navigation';
import { AppointmentLetterManager } from '../../../../appointment-letter-manager';

export default async function AppointmentLettersPage({ params }: { params: Promise<{ role: string }> }) {
  const { role } = await params;
  if (!['super_admin', 'admin'].includes(role)) notFound();
  return <>
    <header className="dashboard-top"><div><span className="eyebrow dark">सदस्य सेवाएँ</span><h1>नियुक्ति पत्र</h1><p>स्वीकृत सदस्य का विवरण चुनें और प्रिंट योग्य नियुक्ति पत्र तैयार करें।</p></div></header>
    <div className="dashboard-module"><AppointmentLetterManager/></div>
  </>;
}

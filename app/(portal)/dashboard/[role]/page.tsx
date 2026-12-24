import Link from 'next/link';
import { notFound } from 'next/navigation';
import { roleLabels, roles, type AppRole } from '../../../auth/server';
import { LegacyDashboardHashRedirect } from '../../../dashboard/legacy-dashboard-hash-redirect';

const descriptions: Record<string, string> = {
  users: 'खाते, भूमिकाएँ और संगठन क्षेत्र देखें।',
  applications: 'लंबित सदस्यता आवेदनों की समीक्षा करें।',
  idCards: 'जारी सदस्यता पहचान पत्र देखें और प्रबंधित करें।',
  appointmentLetters: 'स्वीकृत पदाधिकारी के विवरण से नियुक्ति पत्र प्रिंट करें।',
  websiteMembers: 'वेबसाइट पर दिखने वाले उम्मीदवार का नाम, पदनाम और पासपोर्ट फ़ोटो प्रबंधित करें।',
  organization: 'संगठन इकाइयाँ और स्वीकृत पदनाम व्यवस्थित करें।',
  website: 'समिति की सार्वजनिक वेबसाइट की सामग्री प्रबंधित करें।',
  referendum: 'वेबसाइट से प्राप्त सहमति, असहमति, आपत्ति और सुझाव देखें।',
};

export default async function DashboardHome({ params }: { params: Promise<{ role: string }> }) {
  const { role } = await params;
  if (!roles.includes(role as AppRole)) notFound();
  const links = [
    ...(role !== 'member' ? [
      { href: `/dashboard/${role}/applications`, title: 'सदस्यता आवेदन', description: descriptions.applications, icon: '▤' },
      { href: `/dashboard/${role}/users`, title: 'उपयोगकर्ता', description: descriptions.users, icon: '♙' },
    ] : []),
    ...(['super_admin', 'admin', 'member'].includes(role) ? [{ href: role === 'member' ? '/dashboard/member/id-card' : `/dashboard/${role}/id-cards`, title: 'Digital ID Cards', description: descriptions.idCards, icon: '▣' }] : []),
    ...(['super_admin', 'admin'].includes(role) ? [{ href: `/dashboard/${role}/appointment-letters`, title: 'नियुक्ति पत्र', description: descriptions.appointmentLetters, icon: '✉' }] : []),
    ...(['super_admin', 'admin'].includes(role) ? [
      { href: `/dashboard/${role}/website-members`, title: 'वेबसाइट सदस्य', description: descriptions.websiteMembers, icon: '🪪' },
      { href: `/dashboard/${role}/organization`, title: 'संगठन संरचना', description: descriptions.organization, icon: '⌘' },
    ] : []),
    ...(role === 'super_admin' ? [{ href: `/dashboard/${role}/website-content`, title: 'वेबसाइट सामग्री', description: descriptions.website, icon: '✎' }] : []),
    ...(role === 'super_admin' ? [{ href: `/dashboard/${role}/social-media`, title: 'सोशल मीडिया / वीडियो', description: 'Facebook, Instagram, YouTube लिंक और प्रकाशित वीडियो प्रबंधित करें।', icon: '▶' }] : []),
    ...(role === 'super_admin' ? [{ href: `/dashboard/${role}/referendum`, title: 'जनमत संग्रह प्रस्ताव', description: descriptions.referendum, icon: '☷' }] : []),
  ];

  return <>
    <LegacyDashboardHashRedirect role={role as AppRole}/>
    <header className="dashboard-top dashboard-home-heading">
      <div><span className="eyebrow dark">सुरक्षित कार्यक्षेत्र</span><h1>{roleLabels[role as AppRole]} डैशबोर्ड</h1><p>हर कार्य का अपना अलग पेज है। बाईं ओर से कोई अनुभाग खोलें।</p></div>
    </header>
    <section className="dashboard-home-content" aria-label="डैशबोर्ड अनुभाग">
      <div className="portal-section-grid">{links.map((item) => <Link className="portal-section-card" href={item.href} key={item.href}>
        <span aria-hidden="true">{item.icon}</span><div><h2>{item.title}</h2><p>{item.description}</p></div><b aria-hidden="true">↗</b>
      </Link>)}</div>
      <Link className="portal-back-website" href="/">सार्वजनिक वेबसाइट अलग से देखें ↗</Link>
    </section>
  </>;
}

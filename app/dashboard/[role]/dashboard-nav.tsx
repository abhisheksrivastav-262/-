'use client';

import Link from 'next/link';
import { usePathname } from 'next/navigation';
import type { AppRole } from '../../auth/server';

const labels: Record<AppRole, string> = {
  super_admin: 'सुपर एडमिन', admin: 'एडमिन', manager: 'मैनेजर', coordinator: 'कोऑर्डिनेटर', member: 'सदस्य',
};

export function DashboardNav({ role, email }: { role: AppRole; email: string }) {
  const pathname = usePathname();
  const base = `/dashboard/${role}`;
  const items = [
    { id: 'dashboard', label: 'डैशबोर्ड', href: base, icon: '▦' },
    ...(role !== 'member' ? [
      { id: 'users', label: 'उपयोगकर्ता', href: `${base}/users`, icon: '♙' },
      { id: 'applications', label: 'सदस्यता आवेदन', href: `${base}/applications`, icon: '▤' },
    ] : []),
    ...(['super_admin', 'admin', 'member'].includes(role) ? [
      { id: 'id-cards', label: 'Digital ID Cards', href: role === 'member' ? `${base}/id-card` : `${base}/id-cards`, icon: '▣' },
    ] : []),
    ...(['super_admin', 'admin'].includes(role) ? [
      { id: 'appointment-letters', label: 'नियुक्ति पत्र', href: `${base}/appointment-letters`, icon: '✉' },
    ] : []),
    ...(['super_admin', 'admin'].includes(role) ? [
      { id: 'website-members', label: 'वेबसाइट सदस्य', href: `${base}/website-members`, icon: '🪪' },
      { id: 'organization', label: 'संगठन संरचना', href: `${base}/organization`, icon: '⌘' },
    ] : []),
    ...(role === 'super_admin' ? [
      { id: 'images', label: 'Website Images', href: `${base}/images`, icon: '▧' },
      { id: 'website-content', label: 'वेबसाइट सामग्री', href: `${base}/website-content`, icon: '✎' },
      { id: 'social-media', label: 'सोशल मीडिया / वीडियो', href: `${base}/social-media`, icon: '▶' },
      { id: 'referendum', label: 'जनमत संग्रह प्रस्ताव', href: `${base}/referendum`, icon: '☷' },
    ] : []),
  ];

  return <aside className="dashboard-sidebar" aria-label="डैशबोर्ड नेविगेशन">
    <div className="sidebar-brand"><img src="/images/abvds-logo.png" alt=""/><div><b>समिति</b><small>प्रबंधन पोर्टल</small></div></div>
    <nav className="sidebar-links">{items.map((item) => {
      const active = item.id === 'dashboard' ? pathname === base : pathname === item.href || pathname.startsWith(`${item.href}/`);
      return <Link key={item.id} href={item.href} className={active ? 'active' : ''} aria-current={active ? 'page' : undefined}>
        <span aria-hidden="true">{item.icon}</span>{item.label}
      </Link>;
    })}</nav>
    <div className="sidebar-account"><span className="avatar-mark">{(email[0] || 'स').toUpperCase()}</span><div><b>{labels[role]}</b><small title={email}>{email}</small></div></div>
    <form action="/api/auth/logout" method="post" className="sidebar-logout"><button type="submit">↪ <span>लॉगआउट</span></button></form>
  </aside>;
}

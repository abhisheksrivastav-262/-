import type { ReactNode } from 'react';
import { DashboardNav } from './[role]/dashboard-nav';
import type { AppRole } from '../auth/server';

export function DashboardShell({
  role,
  email,
  children,
}: {
  role: AppRole;
  email: string;
  children: ReactNode;
}) {
  return <section className="dashboard-page">
    <div className="dashboard-shell">
      <DashboardNav role={role} email={email}/>
      <div className="dashboard-main">{children}<footer className="dashboard-footnote">समिति प्रबंधन पोर्टल · सुरक्षित सत्र</footer></div>
    </div>
  </section>;
}

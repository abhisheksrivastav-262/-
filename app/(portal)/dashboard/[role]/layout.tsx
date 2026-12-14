import { DashboardShell } from '../../../dashboard/dashboard-shell';
import { requireDashboardRole } from '../../../dashboard/dashboard-access';

export default async function RoleDashboardLayout({
  children,
  params,
}: {
  children: React.ReactNode;
  params: Promise<{ role: string }>;
}) {
  const { role: requestedRole } = await params;
  const { user, role } = await requireDashboardRole(requestedRole);
  return <DashboardShell role={role} email={user.email || ''}>{children}</DashboardShell>;
}

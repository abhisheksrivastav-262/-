import { notFound, redirect } from 'next/navigation';
import { getVerifiedRole, roles, type AppRole } from '../auth/server';

export async function requireDashboardRole(requestedRole: string) {
  if (!roles.includes(requestedRole as AppRole)) notFound();
  const { user, role, active } = await getVerifiedRole();
  if (!user) redirect(`/login/${requestedRole}`);
  if (!active) redirect('/account-inactive');
  if (!role) redirect('/login');
  if (role !== requestedRole) redirect(`/dashboard/${role}`);
  return { user, role };
}

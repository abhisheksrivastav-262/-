'use client';

import { useEffect } from 'react';
import { useRouter } from 'next/navigation';
import type { AppRole } from '../auth/server';

const destinations: Record<string, string> = {
  users: 'users',
  applications: 'applications',
  'id-cards': 'id-cards',
  organization: 'organization',
  website: 'website-content',
};

export function LegacyDashboardHashRedirect({ role }: { role: AppRole }) {
  const router = useRouter();
  useEffect(() => {
    const target = destinations[window.location.hash.slice(1)];
    if (target) router.replace(`/dashboard/${role}/${role === 'member' && target === 'id-cards' ? 'id-card' : target}`);
  }, [role, router]);
  return null;
}

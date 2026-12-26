'use client';

import type { ReactNode } from 'react';

export function OrganizationAccordion({ children }: { children: ReactNode }) {
  return <div onClick={(event) => {
    const target = event.target;
    if (!(target instanceof Element)) return;
    const current = target.closest('summary')?.parentElement;
    if (!(current instanceof HTMLDetailsElement) || current.open) return;
    event.currentTarget.querySelectorAll<HTMLDetailsElement>('details.organization-level[open]')
      .forEach((item) => { if (item !== current) item.open = false; });
  }}>{children}</div>;
}

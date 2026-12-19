'use client';

import { useEffect } from 'react';

/** Applies the published favicon slot to browser icon links after hydration. */
export function SiteFavicon({ href }: { href?: string }) {
  useEffect(() => {
    const links = Array.from(document.querySelectorAll<HTMLLinkElement>('link[rel~="icon"]'));
    if (!href) {
      for (const link of links) {
        if (link.dataset.originalHref) link.href = link.dataset.originalHref;
        delete link.dataset.originalHref;
      }
      return;
    }
    if (!links.length) {
      const link = document.createElement('link');
      link.rel = 'icon';
      link.href = href;
      link.dataset.originalHref = '/icon.svg';
      document.head.append(link);
      return;
    }
    for (const link of links) {
      if (!link.dataset.originalHref) link.dataset.originalHref = link.href;
      link.href = href;
    }
  }, [href]);
  return null;
}

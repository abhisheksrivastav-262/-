import { SiteHeader, SiteFooter, FloatingContactButtons } from '../ui';

export default function WebsiteLayout({ children }: { children: React.ReactNode }) {
  return <>
    <SiteHeader />
    <main>{children}</main>
    <SiteFooter />
    <FloatingContactButtons />
  </>;
}

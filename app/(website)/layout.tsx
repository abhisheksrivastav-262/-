import { SiteHeader, SiteFooter, FloatingContactButtons } from '../ui';
import { WebsiteLanguageProvider } from '../language';

export default function WebsiteLayout({ children }: { children: React.ReactNode }) {
  return <WebsiteLanguageProvider>
    <SiteHeader />
    <main>{children}</main>
    <SiteFooter />
    <FloatingContactButtons />
  </WebsiteLanguageProvider>;
}

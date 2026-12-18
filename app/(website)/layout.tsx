import { SiteHeader, SiteFooter, FloatingContactButtons } from '../ui';
import { WebsiteLanguageProvider } from '../language';
import { getWebsiteSocialLinks } from '../social-links-server';

export default async function WebsiteLayout({ children }: { children: React.ReactNode }) {
  const socialLinks = await getWebsiteSocialLinks();
  return <WebsiteLanguageProvider>
    <SiteHeader />
    <main>{children}</main>
    <SiteFooter />
    <FloatingContactButtons socialLinks={socialLinks}/>
  </WebsiteLanguageProvider>;
}

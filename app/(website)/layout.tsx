import { SiteHeader, SiteFooter, FloatingContactButtons } from '../ui';
import { WebsiteLanguageProvider } from '../language';
import { getWebsiteSocialLinks } from '../social-links-server';
import { readSiteImageSlot } from '../site-image-slots';
import { publicMediaUrl } from '../public-media-url';
import { SiteFavicon } from '../site-favicon';

export default async function WebsiteLayout({ children }: { children: React.ReactNode }) {
  const [socialLinks, headerLogo, footerLogo, favicon] = await Promise.all([getWebsiteSocialLinks(), readSiteImageSlot('header_logo'), readSiteImageSlot('footer_logo'), readSiteImageSlot('favicon')]);
  return <WebsiteLanguageProvider>
    <SiteFavicon href={publicMediaUrl(favicon?.image_path)}/>
    <SiteHeader logoUrl={publicMediaUrl(headerLogo?.image_path) || '/images/abvds-logo.png'} logoAlt={headerLogo?.alt_text || 'समिति का आधिकारिक लोगो'}/>
    <main>{children}</main>
    <SiteFooter logoUrl={publicMediaUrl(footerLogo?.image_path) || '/images/abvds-logo.png'} logoAlt={footerLogo?.alt_text || 'समिति का आधिकारिक लोगो'}/>
    <FloatingContactButtons socialLinks={socialLinks}/>
  </WebsiteLanguageProvider>;
}

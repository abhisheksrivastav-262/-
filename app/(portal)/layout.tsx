import Link from 'next/link';

export default function PortalLayout({ children }: { children: React.ReactNode }) {
  return <div className="portal-root">
    <header className="portal-topbar">
      <Link href="/" className="portal-brand">
        <img src="/images/abvds-logo.png" alt="समिति का लोगो"/>
        <span><b>अखिल भारतीय वैदिक धर्म संरक्षक समिति</b><small>प्रबंधन पोर्टल</small></span>
      </Link>
      <Link className="portal-public-link" href="/">सार्वजनिक वेबसाइट ↗</Link>
    </header>
    <main className="portal-main">{children}</main>
    <footer className="portal-footer">समिति प्रबंधन पोर्टल · सुरक्षित सत्र</footer>
  </div>;
}

import { notFound } from 'next/navigation';
import { OrganizationManager } from '../../../../dashboard/[role]/organization-manager';

export default async function OrganizationPage({ params }: { params: Promise<{ role: string }> }) {
  const { role } = await params;
  if (!['super_admin', 'admin'].includes(role)) notFound();
  return <><header className="dashboard-top"><div><span className="eyebrow dark">संगठन प्रबंधन</span><h1>संगठन संरचना</h1><p>संगठन इकाइयों और स्वीकृत पदनामों के लिए अलग पेज।</p></div></header><div className="dashboard-module"><OrganizationManager/></div></>;
}

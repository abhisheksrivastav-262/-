import { notFound } from 'next/navigation';
import { UserManagement } from '../../../../dashboard/[role]/user-management';

export default async function UsersPage({ params }: { params: Promise<{ role: string }> }) {
  const { role } = await params;
  if (role === 'member') notFound();
  return <><PageHeading title="उपयोगकर्ता प्रबंधन"/><div className="dashboard-module"><UserManagement/></div></>;
}

function PageHeading({ title }: { title: string }) {
  return <header className="dashboard-top"><div><span className="eyebrow dark">अलग प्रबंधन अनुभाग</span><h1>{title}</h1><p>यह स्क्रीन आपके सत्यापित role और संगठन क्षेत्र के अनुसार उपलब्ध है।</p></div></header>;
}

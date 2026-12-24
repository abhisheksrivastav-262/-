import { notFound } from 'next/navigation';
import { ReferendumManager } from '../../../../dashboard/[role]/referendum-manager';

export default async function ReferendumAdminPage({ params }: { params: Promise<{ role: string }> }) {
  const { role } = await params;
  if (role !== 'super_admin') notFound();
  return <>
    <header className="dashboard-top"><div><span className="eyebrow dark">नागरिक सहभागिता</span><h1>जनमत संग्रह प्रस्ताव</h1><p>वेबसाइट से मिले सहमति, असहमति, आपत्ति और सुझाव देखें।</p></div></header>
    <div className="dashboard-module"><ReferendumManager/></div>
  </>;
}

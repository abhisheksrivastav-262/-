import type { Metadata } from 'next';
import { createServiceClient } from '../../auth/admin';

export const metadata: Metadata = { title: 'सदस्य सूची | अखिल भारतीय वैदिक धर्म संरक्षक समिति' };
export const dynamic = 'force-dynamic';

type MemberRow = {
  id: string;
  full_name: string;
  user_id: string | null;
  public_directory: boolean;
  public_directory_consent: boolean;
  public_photo: boolean;
  public_photo_consent: boolean;
  photo_path: string | null;
  valid_until: string | null;
  unit: { name: string; district: string | null; state: string | null } | null;
  designation: { name: string } | null;
};

async function loadMembers(): Promise<MemberRow[]> {
  const db = createServiceClient();
  if (!db) return [];
  try {
    const today = new Date().toISOString().slice(0, 10);
    const { data, error } = await db.from('members')
      .select('id,user_id,full_name,public_directory_consent,public_directory,public_photo_consent,public_photo,photo_path,valid_until,unit:organizational_units(name,district,state),designation:designations(name)')
      .eq('status', 'approved')
      .eq('public_directory_consent', true)
      .eq('public_directory', true)
      .or(`valid_until.is.null,valid_until.gte.${today}`)
      .order('full_name', { ascending: true })
      .limit(1000);
    if (error) return [];
    const rows = (data || []) as unknown as MemberRow[];
    const userIds = rows.map((member) => member.user_id).filter((id): id is string => Boolean(id));
    if (!userIds.length) return rows;
    const { data: profiles, error: profileError } = await db.from('profiles')
      .select('id,is_active,account_status').in('id', userIds);
    if (profileError) return [];
    const profileMap = new Map((profiles || []).map((profile) => [profile.id, profile]));
    return rows.filter((member) => {
      if (!member.user_id) return true;
      const profile = profileMap.get(member.user_id);
      return profile?.is_active === true && profile.account_status === 'active';
    });
  } catch { return []; }
}

export default async function MembersPage() {
  const members = await loadMembers();

  return <>
    <section className="simplehero"><div className="wrap"><div className="eyebrow">समिति से जुड़ा परिचय</div><h1>स्वीकृत सदस्य सूची</h1><p>यहाँ केवल अंतिम रूप से स्वीकृत और वर्तमान सदस्यता अवधि वाले सदस्य दिखाए जाते हैं। फोटो केवल सदस्य की स्पष्ट सहमति पर दिखाई जाती है।</p></div></section>
    <section className="simplecontent"><div className="wrap">
      {members.length ? <div className="public-member-grid">{members.map((member) => <article className="public-member-card" key={member.id}>
        {member.public_photo && member.public_photo_consent && member.photo_path ? <img src={`/api/public/members/${member.id}/photo`} alt={`${member.full_name} की सहमति से प्रकाशित फोटो`} loading="lazy"/> : <div className="public-member-avatar" aria-hidden="true">॥</div>}
        <div><h2>{member.full_name}</h2><p>{member.designation?.name || 'समिति सदस्य'}</p><small>{[member.unit?.name, member.unit?.district, member.unit?.state].filter(Boolean).join(' · ') || 'संगठन इकाई उपलब्ध नहीं'}</small></div>
      </article>)}</div> : <div className="empty-feature"><span>॥</span><div><h3>सदस्य सूची उपलब्ध नहीं है</h3><p>स्वीकृत सदस्य रिकॉर्ड उपलब्ध होने पर सूची यहाँ दिखाई देगी।</p></div></div>}
      <p className="formhint">किसी सदस्य की सार्वजनिक फोटो सहमति वापस लेने या सूची में सुधार के लिए समिति से संपर्क करें।</p>
    </div></section>
  </>;
}

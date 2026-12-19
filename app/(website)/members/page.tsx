import type { Metadata } from 'next';
import { createServiceClient } from '../../auth/admin';
import { PublicMembersDirectory, type PublicDirectoryMember } from './public-members-directory';
import { readSiteImageSlots } from '../../site-image-slots';
import { SiteImageSlotGrid } from '../../site-image-slot-grid';
import { publicMediaUrl } from '../../public-media-url';

export const metadata: Metadata = { title: 'सदस्य सूची | अखिल भारतीय वैदिक धर्म संरक्षक समिति' };
export const dynamic = 'force-dynamic';

type MemberRow = {
  id: string;
  created_at: string;
  full_name: string;
  user_id: string | null;
  state: string | null;
  district: string | null;
  tehsil: string | null;
  block: string | null;
  public_directory: boolean;
  public_directory_consent: boolean;
  public_photo: boolean;
  public_photo_consent: boolean;
  photo_path: string | null;
  valid_until: string | null;
  unit: { id: string; name: string; level: number | null; state: string | null; district: string | null; locality: string | null } | null;
  designation: { id: string; name: string } | null;
};

async function loadMembers(): Promise<PublicDirectoryMember[]> {
  const db = createServiceClient();
  if (!db) return [];
  try {
    const today = new Date().toISOString().slice(0, 10);
    const { data, error } = await db.from('members')
      .select('id,user_id,full_name,created_at,state,district,tehsil,block,public_directory_consent,public_directory,public_photo_consent,public_photo,photo_path,valid_until,unit:organizational_units(id,name,level,state,district,locality),designation:designations(id,name)')
      .eq('status', 'approved')
      .eq('public_directory_consent', true)
      .eq('public_directory', true)
      .or(`valid_until.is.null,valid_until.gte.${today}`)
      .order('created_at', { ascending: true })
      .order('id', { ascending: true })
      .limit(1000);
    if (error) return [];
    const rows = (data || []) as unknown as MemberRow[];
    const userIds = rows.map((member) => member.user_id).filter((id): id is string => Boolean(id));
    let activeRows = rows;
    if (userIds.length) {
      const { data: profiles, error: profileError } = await db.from('profiles')
        .select('id,is_active,account_status').in('id', userIds);
      if (profileError) return [];
      const profileMap = new Map((profiles || []).map((profile) => [profile.id, profile]));
      activeRows = rows.filter((member) => {
        if (!member.user_id) return true;
        const profile = profileMap.get(member.user_id);
        return profile?.is_active === true && profile.account_status === 'active';
      });
    }

    const serialById = new Map(activeRows.map((member, index) => [member.id, index + 1]));
    return activeRows.slice().reverse().map((member) => ({
      id: member.id,
      serial_number: serialById.get(member.id)!,
      created_at: member.created_at,
      full_name: member.full_name,
      designation_id: member.designation?.id || null,
      designation_name: member.designation?.name || null,
      state: member.state || member.unit?.state || null,
      district: member.district || member.unit?.district || null,
      tehsil: member.tehsil || null,
      block: member.block || member.unit?.locality || null,
      unit_id: member.unit?.id || null,
      unit_name: member.unit?.name || null,
      unit_level: member.unit?.level ?? null,
      show_photo: Boolean(member.public_photo && member.public_photo_consent && member.photo_path),
    }));
  } catch { return []; }
}

export default async function MembersPage() {
  const [members, imageSlots] = await Promise.all([loadMembers(), readSiteImageSlots('members')]);
  const banner = imageSlots.find((slot) => slot.slot_key === 'banner_members');

  return <>
    <section className={`page-banner${banner ? ' has-photo' : ''}`}>
      {banner && <div className="page-banner-visual" aria-hidden="true" style={{backgroundImage:`linear-gradient(90deg,rgba(8,28,45,.92),rgba(8,28,45,.62)),url("${(publicMediaUrl(banner.image_path) || '').replaceAll('\\','').replaceAll('"','%22')}")`}}/>}
      <div className="wrap"><div className="eyebrow">समिति से जुड़ा परिचय</div><h1>स्वीकृत सदस्य सूची</h1><p>यहाँ केवल अंतिम रूप से स्वीकृत सदस्यों का क्रमांक, पासपोर्ट साइज फ़ोटो, नाम और पदनाम दिखाया जाता है। ऊपर से राज्य, जिला, ब्लॉक/तहसील, मंडल या पदनाम चुनकर सूची देख सकते हैं।</p></div>
    </section>
    <section className="simplecontent"><div className="wrap">
      <SiteImageSlotGrid slots={imageSlots} page="members"/>
      {members.length
        ? <PublicMembersDirectory members={members}/>
        : <div className="empty-feature"><span>॥</span><div><h3>सदस्य सूची उपलब्ध नहीं है</h3><p>स्वीकृत सदस्य रिकॉर्ड उपलब्ध होने पर सूची यहाँ दिखाई देगी।</p></div></div>}
      <p className="formhint">किसी सदस्य की सार्वजनिक फोटो सहमति वापस लेने या सूची में सुधार के लिए समिति से संपर्क करें।</p>
    </div></section>
  </>;
}

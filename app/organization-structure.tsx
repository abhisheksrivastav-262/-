import 'server-only';

import { createServiceClient } from './auth/admin';
import { BilingualText } from './language';
import { ORG_LEVEL_LABELS } from './member-directory-filter';

type OrganizationUnit = {
  id: string;
  parent_id: string | null;
  level: number;
  name: string;
  state: string | null;
  district: string | null;
  locality: string | null;
};

type PublicOfficeBearer = {
  id: string;
  full_name: string;
  designation: string;
  show_photo: boolean;
  sort_order: number;
};

type StructureUnit = OrganizationUnit & { members: PublicOfficeBearer[] };
type OfficeGroup = { designation: string; members: PublicOfficeBearer[] };

export type PublicOrganizationStructure = {
  status: 'ready' | 'unavailable' | 'schema_missing';
  levels: Array<{ number: number; name: string; units: StructureUnit[] }>;
  statePresidents: Array<{ unit_name: string; member: PublicOfficeBearer }>;
};

const emptyLevels = () => ORG_LEVEL_LABELS.map((name, index) => ({ number: index + 1, name, units: [] as StructureUnit[] }));

function emptyStructure(status: PublicOrganizationStructure['status']): PublicOrganizationStructure {
  return {
    status,
    levels: emptyLevels(),
    statePresidents: [],
  };
}

function isGenericMemberDesignation(name: string) {
  return /^(?:(?:समिति|साधारण|सामान्य)\s*)?सदस्य$|^member$/i.test(name.trim());
}

function isPresidentDesignation(name: string) {
  return /अध्यक्ष|president/i.test(name);
}

function isRegionalOrLowerDesignation(name: string) {
  return /प्रदेश|राज्य|pradesh|state|मंडल|मण्डल|division|जिला|district|तहसील|tehsil|ब्लॉक|block|ग्राम|village|नगर|municipal/i.test(name);
}

function isMissingConsentSchema(error: { code?: string } | null | undefined) {
  return error?.code === 'PGRST204' || error?.code === '42703';
}

function groupOfficersByDesignation(members: PublicOfficeBearer[]): OfficeGroup[] {
  const groups = new Map<string, PublicOfficeBearer[]>();
  for (const member of members) {
    const group = groups.get(member.designation) || [];
    group.push(member);
    groups.set(member.designation, group);
  }
  return [...groups.entries()].map(([designation, officers]) => ({
    designation,
    members: officers,
  }));
}

export async function loadPublicOrganizationStructure(): Promise<PublicOrganizationStructure> {
  const db = createServiceClient();
  if (!db) return emptyStructure('unavailable');

  try {
    const today = new Date().toISOString().slice(0, 10);
    const [unitQuery, memberQuery] = await Promise.all([
      db.from('organizational_units')
        .select('id,parent_id,level,name,state,district,locality')
        .eq('active', true)
        .order('level', { ascending: true })
        .order('name', { ascending: true }),
      db.from('members')
        .select('id,user_id,full_name,unit_id,public_directory,public_directory_consent,public_photo,public_photo_consent,photo_path,valid_until,unit:organizational_units(id,name,level,state,district,locality),designation:designations(name,sort_order)')
        .eq('status', 'approved')
        .eq('public_directory_consent', true)
        .eq('public_directory', true)
        .or(`valid_until.is.null,valid_until.gte.${today}`)
        .order('full_name', { ascending: true })
        .limit(2000),
    ]);

    if (memberQuery.error && isMissingConsentSchema(memberQuery.error)) {
      return emptyStructure('schema_missing');
    }
    if (unitQuery.error || memberQuery.error) return emptyStructure('unavailable');

    const units = (unitQuery.data || []) as OrganizationUnit[];
    const activeUnitIds = new Set(units.map((unit) => unit.id));
    const rawMembers = ((memberQuery.data || []) as unknown as Array<{
      id: string;
      user_id: string | null;
      full_name: string;
      unit_id: string | null;
      public_photo: boolean;
      public_photo_consent: boolean;
      photo_path: string | null;
      valid_until: string | null;
      designation: { name: string; sort_order: number } | null;
    }>).filter((member) => Boolean(member.full_name?.trim()));

    const userIds = [...new Set(rawMembers.map((member) => member.user_id).filter((id): id is string => Boolean(id)))];
    let publicMembers = rawMembers;
    if (userIds.length) {
      const { data: profiles, error: profileError } = await db.from('profiles')
        .select('id,is_active,account_status')
        .in('id', userIds);
      if (profileError) return emptyStructure('unavailable');
      const profileMap = new Map((profiles || []).map((profile) => [profile.id, profile]));
      publicMembers = rawMembers.filter((member) => {
        if (!member.user_id) return true;
        const profile = profileMap.get(member.user_id);
        return profile?.is_active === true && profile.account_status === 'active';
      });
    }

    const officesByUnit = new Map<string, PublicOfficeBearer[]>();
    for (const member of publicMembers) {
      if (!member.unit_id || !activeUnitIds.has(member.unit_id)) continue;
      if (member.valid_until && member.valid_until < today) continue;
      const designation = member.designation?.name?.trim() || '';
      if (!designation || isGenericMemberDesignation(designation)) continue;
      const list = officesByUnit.get(member.unit_id) || [];
      list.push({
        id: member.id,
        full_name: member.full_name,
        designation,
        show_photo: Boolean(member.public_photo === true && member.public_photo_consent === true && member.photo_path),
        sort_order: member.designation?.sort_order ?? 9999,
      });
      officesByUnit.set(member.unit_id, list);
    }

    const unitsByLevel = new Map<number, StructureUnit[]>();
    const stateUnits = units.filter((unit) => unit.level === 2).slice(0, 12);
    const statePresidents = stateUnits.flatMap((unit) => {
      const president = (officesByUnit.get(unit.id) || [])
        .filter((office) => isPresidentDesignation(office.designation))
        .sort((a, b) => a.sort_order - b.sort_order || a.full_name.localeCompare(b.full_name, 'hi'))[0];
      return president ? [{ unit_name: unit.name, member: { ...president, designation: 'प्रदेश अध्यक्ष' } }] : [];
    });

    for (const unit of units) {
      const list = unitsByLevel.get(unit.level) || [];
      const offices = officesByUnit.get(unit.id) || [];
      const visibleOffices = offices.filter((office) => {
        if (unit.level === 1 && isRegionalOrLowerDesignation(office.designation)) return false;
        if (unit.level === 2 && isPresidentDesignation(office.designation)) return false;
        return true;
      });
      if (!visibleOffices.length) continue;
      list.push({
        ...unit,
        members: visibleOffices.sort((a, b) => a.sort_order - b.sort_order || a.full_name.localeCompare(b.full_name, 'hi')),
      });
      unitsByLevel.set(unit.level, list);
    }

    return {
      status: 'ready',
      levels: emptyLevels().map((level) => ({ ...level, units: unitsByLevel.get(level.number) || [] })),
      statePresidents,
    };
  } catch {
    return emptyStructure('unavailable');
  }
}

const levelNamesEn = ['National', 'State', 'Division', 'District', 'Tehsil', 'Block', 'Gram Panchayat', 'Nagar Panchayat', 'Municipal Council', 'Municipal Corporation', 'Metropolitan Corporation'];

export function OrganizationStructure({ structure }: { structure: PublicOrganizationStructure }) {
  return <section className="organization-structure" aria-label="समिति की संगठनात्मक संरचना">
    <div className="page-lead">
      <BilingualText as="h2" hi="राष्ट्रीय कार्यकारिणी एवं संगठन पदाधिकारी" en="National Executive and Organization Office Bearers"/>
      <BilingualText as="p" hi="यहाँ केवल स्वीकृत पदाधिकारी दिखेंगे। साधारण सदस्य सदस्य सूची में रहेंगे। नाम सार्वजनिक सूची की सहमति पर और फोटो अलग फोटो-सहमति पर ही दिखाई जाएगी।" en="Only approved office bearers appear here. Ordinary members remain in the Members Directory. Names require public listing consent and photos require separate photo consent."/>
    </div>

    {structure.status === 'schema_missing' && <div className="structure-notice" role="status">
      <strong><BilingualText hi="सार्वजनिक सहमति वाला schema उपलब्ध नहीं है" en="Public consent schema is unavailable"/></strong>
      <BilingualText as="p" hi="सदस्य जानकारी दिखाने के लिए Migration 010 लागू करें। तब तक सदस्य नाम या फोटो यहाँ प्रकाशित नहीं होंगे।" en="Apply Migration 010 to enable public member information. Until then, member names and photos will not be published here."/>
    </div>}
    {structure.status === 'unavailable' && <div className="structure-notice" role="status">
      <strong><BilingualText hi="संगठन विवरण अभी लोड नहीं हो सका" en="Organization details could not be loaded"/></strong>
      <BilingualText as="p" hi="कृपया कुछ देर बाद फिर प्रयास करें।" en="Please try again shortly."/>
    </div>}

    {structure.status === 'ready' && <details className="state-president-section">
      <summary>
        <span className="organization-level-number">12</span>
        <span className="organization-level-title">
          <small><BilingualText hi="प्रदेश नेतृत्व" en="State leadership"/></small>
          <strong><BilingualText hi="12 प्रदेश अध्यक्ष" en="12 State Presidents"/></strong>
        </span>
        <span className="organization-level-count"><BilingualText hi={`${structure.statePresidents.length} उपलब्ध अध्यक्ष`} en={`${structure.statePresidents.length} listed presidents`}/></span>
        <span className="organization-level-chevron" aria-hidden="true">⌄</span>
      </summary>
      <div className="state-president-grid">
        {structure.statePresidents.length ? structure.statePresidents.map(({ unit_name, member }, index) => <article className="state-president-card" key={member.id}>
          <span className="state-president-index">{String(index + 1).padStart(2, '0')}</span>
          {member.show_photo
            ? <img src={`/api/public/members/${member.id}/photo`} alt={`${member.full_name} की सार्वजनिक सहमति वाली फोटो`} loading="lazy"/>
            : <span className="state-president-photo-placeholder" aria-hidden="true">॥</span>}
          <div className="state-president-copy">
            <small>{unit_name}</small>
            <h3>{member.full_name}</h3>
            <p><BilingualText hi="प्रदेश अध्यक्ष" en="State President"/></p>
          </div>
        </article>) : <div className="organization-empty state-president-empty"><strong><BilingualText hi="अभी सार्वजनिक सहमति वाले प्रदेश अध्यक्ष उपलब्ध नहीं हैं" en="No publicly listed State Presidents are available yet"/></strong><BilingualText as="p" hi="सक्रिय स्तर 02 इकाई, स्वीकृत प्रदेश अध्यक्ष पदनाम और सार्वजनिक सूची की सहमति मिलने पर वे यहाँ अपने-आप दिखेंगे।" en="Approved State Presidents will appear here automatically when an active Level 02 unit, the State President designation, and public listing consent are in place."/></div>}
      </div>
    </details>}

    <div className="organization-level-list">
      {structure.levels.map((level) => <details className="organization-level" key={level.number}>
        <summary>
          <span className="organization-level-number">{String(level.number).padStart(2, '0')}</span>
          <span className="organization-level-title">
            <small><BilingualText hi={`स्तर ${String(level.number).padStart(2, '0')}`} en={`Level ${String(level.number).padStart(2, '0')}`}/></small>
            <strong><BilingualText hi={level.number === 1 ? 'राष्ट्रीय · कार्यकारिणी' : level.name} en={level.number === 1 ? 'National · Executive Committee' : levelNamesEn[level.number - 1]}/></strong>
          </span>
          <span className="organization-level-count"><BilingualText hi={`${level.units.length} सक्रिय इकाइयाँ`} en={`${level.units.length} active units`}/></span>
          <span className="organization-level-chevron" aria-hidden="true">⌄</span>
        </summary>
        <div className="organization-units">
          {level.units.length ? level.units.map((unit) => <article className="organization-unit" key={unit.id}>
            <header>
              <h3>{unit.name}</h3>
              <small>{[unit.locality, unit.district, unit.state].filter(Boolean).join(' · ')}</small>
            </header>
            {unit.members.length ? <div className="organization-designation-grid">
              {groupOfficersByDesignation(unit.members).map((group) => <section className="organization-designation-column" key={group.designation}>
                <header><h4>{group.designation}</h4><span>{group.members.length}</span></header>
                <div className="organization-designation-members">
                  {group.members.map((member) => <article className="organization-officer" key={member.id}>
                    {member.show_photo
                      ? <img src={`/api/public/members/${member.id}/photo`} alt={`${member.full_name} की सार्वजनिक सहमति वाली फोटो`} loading="lazy"/>
                      : <span className="organization-officer-placeholder" aria-hidden="true">॥</span>}
                    <div><h5>{member.full_name}</h5><p>{member.designation}</p></div>
                  </article>)}
                </div>
              </section>)}
            </div> : <BilingualText as="p" className="organization-unit-empty" hi="इस इकाई के लिए सार्वजनिक सूची की सहमति वाले सक्रिय पदाधिकारी अभी उपलब्ध नहीं हैं।" en="No active office bearers with public directory consent are available for this unit."/>}
          </article>) : <div className="organization-empty"><strong><BilingualText hi="इस स्तर पर सक्रिय इकाई उपलब्ध नहीं" en="No active units at this level"/></strong><BilingualText as="p" hi="संगठन में सक्रिय इकाई जुड़ने पर यह स्तर अपने-आप अपडेट होगा।" en="This level will update automatically when an active organization unit is added."/></div>}
        </div>
      </details>)}
    </div>
  </section>;
}

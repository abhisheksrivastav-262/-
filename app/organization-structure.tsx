import 'server-only';

import { createServiceClient } from './auth/admin';
import { BilingualText } from './language';
import { OrganizationAccordion } from './organization-accordion';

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
type NamedOffice = { unitName: string | null; member: PublicOfficeBearer };

export type PublicOrganizationStructure = {
  status: 'ready' | 'unavailable' | 'schema_missing';
  levels: Array<{ number: number; name: string; units: StructureUnit[] }>;
  unassignedMembers: PublicOfficeBearer[];
  saintMandalaChair: NamedOffice[];
  stateChairs: NamedOffice[];
};

const executiveNames = [
  ['राष्ट्रीय कार्यकारिणी', 'National Executive'],
  ['राज्य कार्यकारिणी', 'State Executive'],
  ['मण्डल कार्यकारिणी', 'Division Executive'],
  ['जिला कार्यकारिणी', 'District Executive'],
  ['तहसील कार्यकारिणी', 'Tehsil Executive'],
  ['ब्लॉक कार्यकारिणी', 'Block Executive'],
  ['ग्राम पंचायत कार्यकारिणी', 'Gram Panchayat Executive'],
  ['नगर पंचायत कार्यकारिणी', 'Nagar Panchayat Executive'],
  ['नगरपालिका परिषद कार्यकारिणी', 'Municipal Council Executive'],
  ['नगर निगम कार्यकारिणी', 'Municipal Corporation Executive'],
  ['महानगर निगम कार्यकारिणी', 'Metropolitan Corporation Executive'],
] as const;
const emptyLevels = () => executiveNames.map(([name], index) => ({ number: index + 1, name, units: [] as StructureUnit[] }));

function emptyStructure(status: PublicOrganizationStructure['status']): PublicOrganizationStructure {
  return {
    status,
    levels: emptyLevels(),
    unassignedMembers: [],
    saintMandalaChair: [],
    stateChairs: [],
  };
}

function isMemberDesignation(name: string) {
  return /सदस्य|\bmember\b/i.test(name);
}

function isSaintMandalaChair(name: string) {
  return /अध्यक्ष/.test(name) && !/उपाध्यक्ष/.test(name) && /सन्त|संत|सन्‍त/i.test(name) && /मण्डल|मंडल/i.test(name);
}

function isStateChair(name: string) {
  return /(?:प्रदेश|राज्य|pradesh|state)/i.test(name) && /अध्यक्ष|president/i.test(name)
    && !/उपाध्यक्ष|vice[ -]?president/i.test(name);
}

function isDistrictOfficer(name: string) {
  return /जिला|ज़िला|जिल्हा|district/i.test(name) && /अध्यक्ष|ध्यक्ष|president|chair/i.test(name);
}

function designationLevel(name: string): number | null {
  // A regional qualifier at the start identifies the level. A committee name
  // later in a title (for example, अध्यक्ष सन्त मण्डल) does not.
  const title = name.trim().replace(/^(?:अध्यक्ष|उपाध्यक्ष|महामंत्री|मंत्री|मन्त्री|सचिव|सदस्य|president|secretary|member)\s*[-–—:]?\s*/i, '');
  const levels: Array<[number, RegExp]> = [
    [11, /^(?:महानगर\s*निगम|metropolitan corporation)/i],
    [10, /^(?:नगर\s*निगम|municipal corporation)/i],
    [9, /^(?:नगरपालिका|नगर\s*पालिका|municipal council)/i],
    [8, /^(?:नगर\s*पंचायत|nagar panchayat)/i],
    [7, /^(?:ग्राम\s*पंचायत|gram panchayat|village panchayat)/i],
    [6, /^(?:ब्लॉक|ब्लाक|block)/i],
    [5, /^(?:तहसील|tehsil|taluka)/i],
    [4, /^(?:जिला|ज़िला|जिल्हा|district)/i],
    [3, /^(?:मण्डल|मंडल|division)/i],
    [2, /^(?:प्रदेश|राज्य|pradesh|state)/i],
    [1, /^(?:राष्ट्रीय|national)/i],
  ];
  return levels.find(([, pattern]) => pattern.test(title))?.[0] ?? null;
}

function normalizeDistrictName(value: string | null | undefined) {
  return (value || '')
    .trim()
    .replace(/^(?:district|जिला|ज़िला|जिल्हा)\s*/i, '')
    .replace(/\s*(?:district|जिला|ज़िला|जिल्हा)$/i, '')
    .replace(/\s+/g, ' ')
    .toLocaleLowerCase('hi');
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
        .select('id,user_id,full_name,unit_id,state,district,public_directory,public_directory_consent,public_photo,public_photo_consent,photo_path,valid_until,unit:organizational_units(id,name,level,state,district,locality),designation:designations(name,sort_order)')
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
      state: string | null;
      district: string | null;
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
    const unassignedMembers: PublicOfficeBearer[] = [];
    const saintMandalaChair: NamedOffice[] = [];
    const stateChairs: NamedOffice[] = [];
    const districtGroups = new Map<string, StructureUnit>();
    const unitsById = new Map(units.map((unit) => [unit.id, unit]));
    // Some older units have a committee name that identifies its actual
    // level more accurately than the stored level. Use that name for display.
    const unitLevels = new Map(units.map((unit) => [unit.id, designationLevel(unit.name) ?? unit.level]));
    for (const member of publicMembers) {
      if (member.valid_until && member.valid_until < today) continue;
      const designation = member.designation?.name?.trim() || 'सदस्य';
      if (isMemberDesignation(designation)) continue;
      const office = {
        id: member.id,
        full_name: member.full_name,
        designation,
        show_photo: Boolean(member.public_photo === true && member.public_photo_consent === true && member.photo_path),
        sort_order: member.designation?.sort_order ?? 9999,
      };
      let memberUnitId = member.unit_id;
      const assignedUnit = memberUnitId ? unitsById.get(memberUnitId) : null;
      if (isSaintMandalaChair(designation)) {
        saintMandalaChair.push({ unitName: assignedUnit?.name || null, member: office });
        continue;
      }
      if (isStateChair(designation)) {
        stateChairs.push({ unitName: member.state || assignedUnit?.state || assignedUnit?.name || null, member: office });
        continue;
      }
      if (isDistrictOfficer(designation)) {
        const district = member.district?.trim() || assignedUnit?.district?.trim() || null;
        const state = member.state?.trim() || assignedUnit?.state?.trim() || null;
        const districtName = normalizeDistrictName(district);
        const matchingUnit = assignedUnit && unitLevels.get(assignedUnit.id) === 4
          ? assignedUnit
          : units.find((unit) => unitLevels.get(unit.id) === 4 && districtName
            && (normalizeDistrictName(unit.name) === districtName || normalizeDistrictName(unit.district) === districtName)
            && (!state || !unit.state || unit.state.trim().toLocaleLowerCase('hi') === state.toLocaleLowerCase('hi')));
        const key = matchingUnit?.id || `district:${state || ''}:${districtName || ''}`;
        const group: StructureUnit = districtGroups.get(key) || {
          id: key, parent_id: null, level: 4,
          name: district || matchingUnit?.name || 'जिला विवरण उपलब्ध नहीं',
          state, district, locality: null, members: [],
        };
        group.members.push(office);
        districtGroups.set(key, group);
        continue;
      }
      const designatedLevel = designationLevel(designation);
      const assignedLevel = assignedUnit ? unitLevels.get(assignedUnit.id) : null;
      if (designatedLevel === 1 && assignedLevel !== 1) {
        const nationalUnits = units.filter((unit) => unitLevels.get(unit.id) === 1);
        memberUnitId = nationalUnits.length === 1 ? nationalUnits[0].id : null;
      } else if (designatedLevel === 4 && assignedLevel !== 4) {
        const districtName = normalizeDistrictName(member.district || assignedUnit?.district);
        const stateName = (member.state || assignedUnit?.state || '').trim().toLocaleLowerCase('hi');
        const districtMatches = units.filter((unit) => districtName && unitLevels.get(unit.id) === 4 && (
          normalizeDistrictName(unit.name) === districtName || normalizeDistrictName(unit.district) === districtName
        ) && (!stateName || !unit.state || unit.state.trim().toLocaleLowerCase('hi') === stateName));
        if (districtMatches.length === 1) memberUnitId = districtMatches[0].id;
        else memberUnitId = null;
      } else if (designatedLevel !== null && assignedLevel !== designatedLevel) {
        const stateName = (member.state || assignedUnit?.state || '').trim().toLocaleLowerCase('hi');
        const districtName = normalizeDistrictName(member.district || assignedUnit?.district);
        const matches = units.filter((unit) => unitLevels.get(unit.id) === designatedLevel
          && (!stateName || unit.state?.trim().toLocaleLowerCase('hi') === stateName)
          && (!districtName || normalizeDistrictName(unit.district) === districtName));
        memberUnitId = matches.length === 1 ? matches[0].id : null;
      }
      // A generic member has no national designation. Keep them in level 01
      // only when their assigned unit explicitly identifies a national committee.
      if (memberUnitId && unitLevels.get(memberUnitId) === 1 && designatedLevel !== 1
          && (!assignedUnit || designationLevel(assignedUnit.name) !== 1)) memberUnitId = null;
      if (!memberUnitId || !activeUnitIds.has(memberUnitId)) {
        unassignedMembers.push(office);
        continue;
      }
      const list = officesByUnit.get(memberUnitId) || [];
      list.push(office);
      officesByUnit.set(memberUnitId, list);
    }

    const unitsByLevel = new Map<number, StructureUnit[]>();

    for (const unit of units) {
      const level = unitLevels.get(unit.id) ?? unit.level;
      const list = unitsByLevel.get(level) || [];
      const offices = officesByUnit.get(unit.id) || [];
      const visibleOffices = offices;
      if (!visibleOffices.length) continue;
      list.push({
        ...unit,
        level,
        members: visibleOffices.sort((a, b) => a.sort_order - b.sort_order || a.full_name.localeCompare(b.full_name, 'hi')),
      });
      unitsByLevel.set(level, list);
    }

    if (districtGroups.size) {
      const districts = unitsByLevel.get(4) || [];
      for (const group of districtGroups.values()) {
        const existing = districts.find((unit) => unit.id === group.id);
        if (existing) existing.members.push(...group.members);
        else districts.push(group);
      }
      unitsByLevel.set(4, districts);
    }

    return {
      status: 'ready',
      levels: emptyLevels().map((level) => ({ ...level, units: unitsByLevel.get(level.number) || [] })),
      unassignedMembers: unassignedMembers.sort((a, b) => a.sort_order - b.sort_order || a.full_name.localeCompare(b.full_name, 'hi')),
      saintMandalaChair,
      stateChairs,
    };
  } catch {
    return emptyStructure('unavailable');
  }
}

function OfficeDesignationGrid({ members }: { members: PublicOfficeBearer[] }) {
  return <div className="organization-designation-grid">
    {groupOfficersByDesignation(members).map((group) => <section className="organization-designation-column" key={group.designation}>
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
  </div>;
}

export function OrganizationStructure({ structure }: { structure: PublicOrganizationStructure }) {
  return <section className="organization-structure" aria-label="समिति की संगठनात्मक संरचना">
    <div className="page-lead">
      <BilingualText as="h2" hi="राष्ट्रीय कार्यकारिणी एवं संगठन पदाधिकारी" en="National Executive and Organization Office Bearers"/>
      <BilingualText as="p" hi="सार्वजनिक सहमति वाले स्वीकृत पदाधिकारी अपने पद और संगठन स्तर के अनुसार दिखेंगे। सामान्य सदस्य सदस्य सूची में उपलब्ध हैं। फोटो के लिए अलग सहमति आवश्यक है।" en="Approved office bearers appear under their designation and organization level with public consent. General members are listed in the members directory. Photos require separate consent."/>
    </div>

    {structure.status === 'schema_missing' && <div className="structure-notice" role="status">
      <strong><BilingualText hi="सार्वजनिक सहमति वाला schema उपलब्ध नहीं है" en="Public consent schema is unavailable"/></strong>
      <BilingualText as="p" hi="सदस्य जानकारी दिखाने के लिए Migration 010 लागू करें। तब तक सदस्य नाम या फोटो यहाँ प्रकाशित नहीं होंगे।" en="Apply Migration 010 to enable public member information. Until then, member names and photos will not be published here."/>
    </div>}
    {structure.status === 'unavailable' && <div className="structure-notice" role="status">
      <strong><BilingualText hi="संगठन विवरण अभी लोड नहीं हो सका" en="Organization details could not be loaded"/></strong>
      <BilingualText as="p" hi="कृपया कुछ देर बाद फिर प्रयास करें।" en="Please try again shortly."/>
    </div>}

    <OrganizationAccordion>
    {structure.status === 'ready' && structure.saintMandalaChair.length > 0 && <details name="organization-structure-level" className="organization-level">
      <summary><span className="organization-level-number">—</span><span className="organization-level-title"><strong><BilingualText hi="अध्यक्ष सन्त मण्डल" en="Saint Council President"/></strong></span><span className="organization-level-count">{structure.saintMandalaChair.length}</span><span className="organization-level-chevron" aria-hidden="true">⌄</span></summary>
      <div className="organization-units"><OfficeDesignationGrid members={structure.saintMandalaChair.map(({ member }) => member)}/></div>
    </details>}
    {structure.status === 'ready' && structure.stateChairs.length > 0 && <details name="organization-structure-level" className="organization-level">
      <summary><span className="organization-level-number">—</span><span className="organization-level-title"><strong><BilingualText hi="प्रदेश अध्यक्ष" en="State Presidents"/></strong></span><span className="organization-level-count">{structure.stateChairs.length}</span><span className="organization-level-chevron" aria-hidden="true">⌄</span></summary>
      <div className="organization-units">{structure.stateChairs.map(({ unitName, member }) => <article className="organization-unit" key={member.id}>
        {unitName && <header><h3>{unitName}</h3></header>}
        <OfficeDesignationGrid members={[member]}/>
      </article>)}</div>
    </details>}
    <div className="organization-level-list">
      {structure.levels.map((level) => <details name="organization-structure-level" className="organization-level" key={level.number}>
        <summary>
          <span className="organization-level-number">{String(level.number).padStart(2, '0')}</span>
          <span className="organization-level-title">
            <small><BilingualText hi={`स्तर ${String(level.number).padStart(2, '0')}`} en={`Level ${String(level.number).padStart(2, '0')}`}/></small>
            <strong><BilingualText hi={level.name} en={executiveNames[level.number - 1][1]}/></strong>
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
          {unit.members.length ? <OfficeDesignationGrid members={unit.members}/> : <BilingualText as="p" className="organization-unit-empty" hi="इस इकाई के लिए सार्वजनिक सहमति वाले सदस्य अभी उपलब्ध नहीं हैं।" en="No members with public directory consent are available for this unit."/>}
          </article>) : <div className="organization-empty"><strong><BilingualText hi="इस स्तर पर सक्रिय इकाई उपलब्ध नहीं" en="No active units at this level"/></strong><BilingualText as="p" hi="संगठन में सक्रिय इकाई जुड़ने पर यह स्तर अपने-आप अपडेट होगा।" en="This level will update automatically when an active organization unit is added."/></div>}
        </div>
      </details>)}
    </div>

    {structure.status === 'ready' && structure.unassignedMembers.length > 0 && <details name="organization-structure-level" className="organization-level organization-unassigned-level">
      <summary><span className="organization-level-number">—</span><span className="organization-level-title"><small><BilingualText hi="इकाई स्थिति" en="Unit status"/></small><strong><BilingualText hi="सक्रिय इकाई उपलब्ध नहीं" en="No active unit assigned"/></strong></span><span className="organization-level-count">{structure.unassignedMembers.length} सदस्य</span><span className="organization-level-chevron" aria-hidden="true">⌄</span></summary>
      <div className="organization-units"><article className="organization-unit"><OfficeDesignationGrid members={structure.unassignedMembers}/></article></div>
    </details>}
    </OrganizationAccordion>
  </section>;
}

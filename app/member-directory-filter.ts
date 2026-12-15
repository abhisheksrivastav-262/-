export const ORG_LEVEL_LABELS = [
  'राष्ट्रीय',
  'राज्य',
  'मंडल',
  'जिला',
  'तहसील',
  'ब्लॉक',
  'ग्राम पंचायत',
  'नगर पंचायत',
  'नगरपालिका परिषद',
  'नगर निगम',
  'महानगर निगम',
] as const;

export type DirectoryFilterableItem = {
  id: string;
  full_name: string;
  designation_id: string | null;
  designation_name: string | null;
  state: string | null;
  district: string | null;
  tehsil: string | null;
  block: string | null;
  unit_id: string | null;
  unit_name: string | null;
  unit_level: number | null;
};

export type DirectoryFilterState = {
  state: string;
  district: string;
  block: string;
  unitId: string;
  designationId: string;
};

export const EMPTY_DIRECTORY_FILTER: DirectoryFilterState = {
  state: '',
  district: '',
  block: '',
  unitId: '',
  designationId: '',
};

function cleanText(value: string | null | undefined) {
  return value?.trim() || '';
}

function uniqueSorted(values: Array<string | null | undefined>) {
  return [...new Set(values.map(cleanText).filter(Boolean))].sort((a, b) => a.localeCompare(b, 'hi'));
}

export function getAreaMatchText(item: DirectoryFilterableItem) {
  return cleanText(item.block) || cleanText(item.tehsil);
}

export function filterDirectoryItems<T extends DirectoryFilterableItem>(
  items: T[],
  filter: DirectoryFilterState,
): T[] {
  return items.filter((item) => {
    if (filter.state && cleanText(item.state) !== filter.state) return false;
    if (filter.district && cleanText(item.district) !== filter.district) return false;
    if (filter.block && cleanText(item.block) !== filter.block && cleanText(item.tehsil) !== filter.block) return false;
    if (filter.unitId && (item.unit_id || '') !== filter.unitId) return false;
    if (filter.designationId === '__member__') {
      if (item.designation_id) return false;
    } else if (filter.designationId && (item.designation_id || '') !== filter.designationId) {
      return false;
    }
    return true;
  });
}

export function getDirectoryFilterOptions(items: DirectoryFilterableItem[], filter: DirectoryFilterState) {
  const states = uniqueSorted(items.map((item) => item.state));

  const stateScoped = filter.state
    ? items.filter((item) => cleanText(item.state) === filter.state)
    : items;
  const districts = uniqueSorted(stateScoped.map((item) => item.district));

  const districtScoped = filter.district
    ? stateScoped.filter((item) => cleanText(item.district) === filter.district)
    : stateScoped;
  const blocks = uniqueSorted(districtScoped.flatMap((item) => [item.block, item.tehsil]));

  const unitMap = new Map<string, { id: string; name: string; level: number | null }>();
  for (const item of districtScoped) {
    if (item.unit_id && item.unit_name && !unitMap.has(item.unit_id)) {
      unitMap.set(item.unit_id, { id: item.unit_id, name: item.unit_name, level: item.unit_level });
    }
  }
  const units = [...unitMap.values()].sort((a, b) => {
    const levelDiff = (a.level ?? 99) - (b.level ?? 99);
    return levelDiff !== 0 ? levelDiff : a.name.localeCompare(b.name, 'hi');
  });

  const designationMap = new Map<string, string>();
  let hasGeneralMember = false;
  for (const item of items) {
    if (item.designation_id && item.designation_name) {
      designationMap.set(item.designation_id, item.designation_name);
    } else {
      hasGeneralMember = true;
    }
  }
  const designations = [...designationMap.entries()]
    .map(([id, name]) => ({ id, name }))
    .sort((a, b) => a.name.localeCompare(b.name, 'hi'));

  return { states, districts, blocks, units, designations, hasGeneralMember };
}

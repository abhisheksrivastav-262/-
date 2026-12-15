'use client';

import {
  EMPTY_DIRECTORY_FILTER,
  ORG_LEVEL_LABELS,
  getDirectoryFilterOptions,
  type DirectoryFilterState,
  type DirectoryFilterableItem,
} from './member-directory-filter';

export function DirectoryFilterBar({
  items,
  filteredCount,
  filter,
  onChange,
  countLabel = 'उम्मीदवार / सदस्य',
}: {
  items: DirectoryFilterableItem[];
  filteredCount: number;
  filter: DirectoryFilterState;
  onChange: (next: DirectoryFilterState) => void;
  countLabel?: string;
}) {
  const options = getDirectoryFilterOptions(items, filter);
  const hasActiveFilter = Boolean(
    filter.state || filter.district || filter.block || filter.unitId || filter.designationId,
  );

  return <div className="directory-filter-shell">
    <div className="directory-filter-bar" role="search" aria-label="क्षेत्र और श्रेणी के अनुसार फ़िल्टर करें">
      <label>
        राज्य
        <select
          value={filter.state}
          onChange={(event) => onChange({
            ...filter,
            state: event.target.value,
            district: '',
            block: '',
            unitId: '',
          })}
        >
          <option value="">सभी राज्य</option>
          {options.states.map((state) => <option key={state} value={state}>{state}</option>)}
        </select>
      </label>

      <label>
        जिला
        <select
          value={filter.district}
          onChange={(event) => onChange({
            ...filter,
            district: event.target.value,
            block: '',
            unitId: '',
          })}
        >
          <option value="">सभी जिला</option>
          {options.districts.map((district) => <option key={district} value={district}>{district}</option>)}
        </select>
      </label>

      <label>
        ब्लॉक / तहसील
        <select
          value={filter.block}
          onChange={(event) => onChange({ ...filter, block: event.target.value })}
        >
          <option value="">सभी ब्लॉक / तहसील</option>
          {options.blocks.map((block) => <option key={block} value={block}>{block}</option>)}
        </select>
      </label>

      <label>
        इकाई / मंडल
        <select
          value={filter.unitId}
          onChange={(event) => onChange({ ...filter, unitId: event.target.value })}
        >
          <option value="">सभी इकाइयाँ / मंडल</option>
          {options.units.map((unit) => {
            const levelLabel = unit.level && ORG_LEVEL_LABELS[unit.level - 1]
              ? ` (${ORG_LEVEL_LABELS[unit.level - 1]})`
              : '';
            return <option key={unit.id} value={unit.id}>{unit.name}{levelLabel}</option>;
          })}
        </select>
      </label>

      <label>
        पदनाम / श्रेणी
        <select
          value={filter.designationId}
          onChange={(event) => onChange({ ...filter, designationId: event.target.value })}
        >
          <option value="">सभी पदनाम व सदस्य</option>
          {options.hasGeneralMember && <option value="__member__">समिति सदस्य (साधारण सदस्य)</option>}
          {options.designations.map((designation) => <option key={designation.id} value={designation.id}>{designation.name}</option>)}
        </select>
      </label>
    </div>

    <div className="directory-count-bar">
      <p className="directory-count-text" role="status">
        <strong>कुल {countLabel}: {filteredCount}</strong>
        {hasActiveFilter && items.length !== filteredCount ? <span> (कुल {items.length} में से)</span> : null}
      </p>
      {hasActiveFilter && <button
        type="button"
        className="textbutton"
        onClick={() => onChange(EMPTY_DIRECTORY_FILTER)}
      >
        सभी फ़िल्टर हटाएँ
      </button>}
    </div>
  </div>;
}

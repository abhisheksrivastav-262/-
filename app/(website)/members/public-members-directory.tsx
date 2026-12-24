'use client';

import { useState } from 'react';
import { DirectoryFilterBar } from '../../directory-filter-bar';
import {
  EMPTY_DIRECTORY_FILTER,
  filterDirectoryItems,
  type DirectoryFilterState,
  type DirectoryFilterableItem,
} from '../../member-directory-filter';

export type PublicDirectoryMember = DirectoryFilterableItem & {
  show_photo: boolean;
  serial_number: number;
};

function PublicMemberPhoto({ member }: { member: PublicDirectoryMember }) {
  const [failed, setFailed] = useState(false);

  if (!member.show_photo || failed) {
    return <div className="public-member-avatar passport-photo-placeholder" role="img" aria-label={`${member.full_name}: फोटो उपलब्ध नहीं`}>॥</div>;
  }

  return <img
    className="passport-photo"
    src={`/api/public/members/${member.id}/photo`}
    alt={`${member.full_name} की सहमति से प्रकाशित फोटो`}
    loading="lazy"
    onError={() => setFailed(true)}
  />;
}

export function PublicMembersDirectory({ members }: { members: PublicDirectoryMember[] }) {
  const [filter, setFilter] = useState<DirectoryFilterState>(EMPTY_DIRECTORY_FILTER);
  const filtered = filterDirectoryItems(members, filter);

  return <>
    <DirectoryFilterBar
      items={members}
      filteredCount={filtered.length}
      filter={filter}
      onChange={setFilter}
      countLabel="सदस्य"
    />

    {filtered.length ? <div className="public-member-grid">
      {filtered.map((member) => <article className="public-member-card" key={member.id}>
        <PublicMemberPhoto member={member}/>
        <div>
          <span className="member-serial-badge">क्रमांक #{member.serial_number}</span>
          <h2>{member.full_name}</h2>
          <p>{member.designation_name || 'समिति सदस्य'}</p>
        </div>
      </article>)}
    </div> : <div className="empty-feature">
      <span>॥</span>
      <div>
        <h3>चयनित क्षेत्र में सदस्य उपलब्ध नहीं हैं</h3>
        <p>अन्य राज्य, जिला, ब्लॉक या पदनाम चुनकर देखें।</p>
      </div>
    </div>}
  </>;
}

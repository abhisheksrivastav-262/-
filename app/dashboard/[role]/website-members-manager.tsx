'use client';

import { useEffect, useState } from 'react';
import { DesignationApprovalControl, mergeDesignationOption, type DesignationOption } from '../../designation-approval-control';
import { DirectoryFilterBar } from '../../directory-filter-bar';
import {
  EMPTY_DIRECTORY_FILTER,
  filterDirectoryItems,
  type DirectoryFilterState,
  type DirectoryFilterableItem,
} from '../../member-directory-filter';

type WebsiteMember = DirectoryFilterableItem & {
  has_photo: boolean;
  public_directory: boolean;
  public_directory_consent: boolean;
  public_photo: boolean;
  public_photo_consent: boolean;
};

type PendingApplicant = DirectoryFilterableItem & {
  has_photo: boolean;
};

function ApplicantPassportPhoto({ applicant }: { applicant: PendingApplicant }) {
  const [url, setUrl] = useState('');

  useEffect(() => {
    if (!applicant.has_photo) return;
    let active = true;
    fetch(`/api/admin/applications/${applicant.id}/photo`, { cache: 'no-store' })
      .then((res) => (res.ok ? res.json() : null))
      .then((data) => {
        if (active && data?.photo_url) setUrl(data.photo_url);
      })
      .catch(() => {});
    return () => { active = false; };
  }, [applicant.id, applicant.has_photo]);

  if (url) {
    return <img className="passport-photo" src={url} alt={applicant.full_name}/>;
  }
  return <div className="passport-photo-placeholder" aria-hidden="true">॥</div>;
}

export function WebsiteMembersManager() {
  const [members, setMembers] = useState<WebsiteMember[]>([]);
  const [pendingApplicants, setPendingApplicants] = useState<PendingApplicant[]>([]);
  const [designations, setDesignations] = useState<DesignationOption[]>([]);
  const [filter, setFilter] = useState<DirectoryFilterState>(EMPTY_DIRECTORY_FILTER);
  const [loading, setLoading] = useState(true);
  const [busyId, setBusyId] = useState('');
  const [message, setMessage] = useState('');
  const [editingId, setEditingId] = useState('');

  async function load() {
    setLoading(true);
    setMessage('');
    try {
      const response = await fetch('/api/admin/website-members', { cache: 'no-store' });
      const result = await response.json();
      if (!response.ok) {
        setMessage(result.error || 'वेबसाइट सदस्य सूची लोड नहीं हुई।');
        return;
      }
      setMembers(result.members || []);
      setPendingApplicants(result.pending_applicants || []);
      setDesignations(result.designations || []);
    } catch {
      setMessage('वेबसाइट सदस्य सेवा से संपर्क नहीं हो सका।');
    } finally {
      setLoading(false);
    }
  }

  useEffect(() => { void load(); }, []);

  async function updateDesignation(member: WebsiteMember, nextDesignationId: string) {
    setBusyId(member.id);
    setMessage('');
    try {
      const response = await fetch('/api/admin/website-members', {
        method: 'PATCH',
        headers: { 'content-type': 'application/json' },
        body: JSON.stringify({ member_id: member.id, designation_id: nextDesignationId || null }),
      });
      const result = await response.json();
      if (!response.ok) {
        setMessage(result.error || 'पदनाम अपडेट नहीं हुआ।');
        return;
      }
      setMembers((current) => current.map((item) => item.id === member.id
        ? { ...item, designation_id: result.designation_id, designation_name: result.designation_name }
        : item));
      setMessage(`“${member.full_name}” का पदनाम अपडेट हुआ।`);
    } catch {
      setMessage('पदनाम अपडेट नहीं हुआ।');
    } finally {
      setBusyId('');
    }
  }

  async function updateVisibility(member: WebsiteMember, publicDirectory: boolean, publicPhoto: boolean) {
    setBusyId(member.id);
    setMessage('');
    try {
      const response = await fetch(`/api/admin/members/${member.id}/public-profile`, {
        method: 'PATCH',
        headers: { 'content-type': 'application/json' },
        body: JSON.stringify({ public_directory: publicDirectory, public_photo: publicPhoto }),
      });
      const result = await response.json();
      if (!response.ok) {
        setMessage(result.error || 'वेबसाइट स्थिति अपडेट नहीं हुई।');
        return;
      }
      setMembers((current) => current.map((item) => item.id === member.id
        ? { ...item, public_directory: result.public_directory, public_photo: result.public_photo }
        : item));
    } catch {
      setMessage('वेबसाइट स्थिति अपडेट नहीं हुई।');
    } finally {
      setBusyId('');
    }
  }

  const allItems: DirectoryFilterableItem[] = [...members, ...pendingApplicants];
  const filteredMembers = filterDirectoryItems(members, filter);
  const filteredApplicants = filterDirectoryItems(pendingApplicants, filter);
  const totalFiltered = filteredMembers.length + filteredApplicants.length;

  return <section className="website-members-manager">
    <div className="umhead">
      <div>
        <div className="eyebrow dark">सार्वजनिक वेबसाइट प्रदर्शन</div>
        <h2>वेबसाइट सदस्य व आवेदक सूची</h2>
        <p>यहाँ केवल उम्मीदवार का क्रमांक, नाम, पदनाम और पासपोर्ट साइज फ़ोटो दिखती है। ऊपर से राज्य, जिला, ब्लॉक/तहसील, मंडल/इकाई या पदनाम चुनकर किसी भी क्षेत्र की संख्या देख सकते हैं।</p>
      </div>
      <button type="button" className="button outline darkoutline" onClick={() => void load()}>↻ Refresh</button>
    </div>

    {!loading && <DirectoryFilterBar
      items={allItems}
      filteredCount={totalFiltered}
      filter={filter}
      onChange={setFilter}
      countLabel="उम्मीदवार / सदस्य"
    />}

    {message && <p className="status" role="status">{message}</p>}

    {loading ? <p className="status">सूची लोड हो रही है…</p> : <>
      <h3>स्वीकृत सदस्य ({filteredMembers.length})</h3>
      {filteredMembers.length ? <div className="website-members-grid">
        {filteredMembers.map((member, index) => {
          const isEditing = editingId === member.id;
          return <article className="website-member-card" key={member.id}>
            <div className="website-member-top">
              {member.has_photo
                ? <img className="passport-photo" src={`/api/admin/members/${member.id}/photo`} alt={member.full_name} loading="lazy"/>
                : <div className="passport-photo-placeholder" aria-hidden="true">॥</div>}
              <div className="website-member-identity">
                <span className="member-serial-badge">सदस्यता क्रमांक #{index + 1}</span>
                <h4>{member.full_name}</h4>
                <p className="website-member-designation">{member.designation_name || 'समिति सदस्य'}</p>
                <div className="website-member-toggles">
                  <label>
                    <input
                      type="checkbox"
                      checked={member.public_directory}
                      disabled={busyId === member.id || (!member.public_directory && !member.public_directory_consent)}
                      onChange={(event) => void updateVisibility(member, event.target.checked, event.target.checked && member.public_photo)}
                    />
                    वेबसाइट पर दिखाएँ
                  </label>
                  <label>
                    <input
                      type="checkbox"
                      checked={member.public_photo}
                      disabled={busyId === member.id || !member.public_directory || !member.has_photo || !member.public_photo_consent}
                      onChange={(event) => void updateVisibility(member, member.public_directory, event.target.checked)}
                    />
                    फ़ोटो दिखाएँ
                  </label>
                </div>
                <button
                  type="button"
                  className="textbutton"
                  onClick={() => setEditingId(isEditing ? '' : member.id)}
                >
                  {isEditing ? 'पदनाम संपादन बंद करें' : 'पदनाम बदलें / बनाएँ'}
                </button>
              </div>
            </div>
            {isEditing && <div className="website-member-edit">
              <DesignationApprovalControl
                designations={designations}
                value={member.designation_id || ''}
                disabled={busyId === member.id}
                onChange={(nextId) => void updateDesignation(member, nextId)}
                onCreated={(created) => setDesignations((current) => mergeDesignationOption(current, created))}
              />
            </div>}
          </article>;
        })}
      </div> : <p className="emptycms">चयनित क्षेत्र/श्रेणी में कोई स्वीकृत सदस्य नहीं मिला।</p>}

      {filteredApplicants.length > 0 && <>
        <h3 className="website-members-subheading">वेबसाइट से आए लंबित आवेदक ({filteredApplicants.length})</h3>
        <div className="website-members-grid">
          {filteredApplicants.map((applicant, index) => <article className="website-member-card" key={applicant.id}>
            <div className="website-member-top">
              <ApplicantPassportPhoto applicant={applicant}/>
              <div className="website-member-identity">
                <span className="member-serial-badge">आवेदन क्रमांक #{index + 1}</span>
                <h4>{applicant.full_name}</h4>
                <p className="website-member-designation">आवेदन लंबित (सदस्य / पदाधिकारी)</p>
                <small className="website-member-note">अंतिम स्वीकृति के बाद वेबसाइट पर प्रकाशित किया जा सकेगा।</small>
              </div>
            </div>
          </article>)}
        </div>
      </>}
    </>}
  </section>;
}

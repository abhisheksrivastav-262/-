'use client';

import { useEffect, useState } from 'react';
import { SECURE_ADMIN_DELETIONS_ENABLED } from '../../api/admin/content/permanent-delete-config.mjs';
import { DesignationApprovalControl, mergeDesignationOption, type DesignationOption } from '../../designation-approval-control';
import { DirectoryFilterBar } from '../../directory-filter-bar';
import {
  EMPTY_DIRECTORY_FILTER,
  filterDirectoryItems,
  type DirectoryFilterState,
  type DirectoryFilterableItem,
} from '../../member-directory-filter';

type WebsiteMember = DirectoryFilterableItem & {
  created_at: string;
  has_photo: boolean;
  public_directory: boolean;
  public_directory_consent: boolean;
  public_photo: boolean;
  public_photo_consent: boolean;
};

type PendingApplicant = DirectoryFilterableItem & {
  created_at: string;
  has_photo: boolean;
  can_delete: boolean;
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
    const needsDirectoryConsent = publicDirectory && !member.public_directory_consent;
    const needsPhotoConsent = publicPhoto && !member.public_photo_consent;
    const consentAttested = needsDirectoryConsent || needsPhotoConsent;
    if (consentAttested && !window.confirm('सदस्य की स्पष्ट अनुमति पहले से प्राप्त होने की पुष्टि करें। पुष्टि करने पर आपकी सहमति-पुष्टि activity log में दर्ज होगी। क्या अनुमति प्राप्त है?')) return;
    setBusyId(member.id);
    setMessage('');
    try {
      const response = await fetch(`/api/admin/members/${member.id}/public-profile`, {
        method: 'PATCH',
        headers: { 'content-type': 'application/json' },
        body: JSON.stringify({ public_directory: publicDirectory, public_photo: publicPhoto, consent_attested: consentAttested }),
      });
      const result = await response.json();
      if (!response.ok) {
        setMessage(result.error || 'वेबसाइट स्थिति अपडेट नहीं हुई।');
        return;
      }
      setMembers((current) => current.map((item) => item.id === member.id
        ? {
            ...item,
            public_directory: result.public_directory,
            public_photo: result.public_photo,
            public_directory_consent: result.public_directory_consent,
            public_photo_consent: result.public_photo_consent,
          }
        : item));
      setMessage(`“${member.full_name}” की सार्वजनिक वेबसाइट स्थिति अपडेट हुई।`);
    } catch {
      setMessage('वेबसाइट स्थिति अपडेट नहीं हुई।');
    } finally {
      setBusyId('');
    }
  }

  async function deleteApplicant(applicant: PendingApplicant) {
    if (!SECURE_ADMIN_DELETIONS_ENABLED) { setMessage('लंबित आवेदन का स्थायी deletion अस्थायी रूप से बंद है। आवेदन सुरक्षित रखा गया।'); return; }
    if (!window.confirm(`क्या आप ${applicant.full_name} का लंबित आवेदन स्थायी रूप से हटाना चाहते हैं? यह वापस नहीं किया जा सकेगा।`)) return;
    setBusyId(applicant.id);
    setMessage('');
    try {
      const response = await fetch(`/api/admin/applications/${applicant.id}`, { method: 'DELETE' });
      const result = await response.json();
      if (!response.ok) {
        setMessage(result.error || 'आवेदन हटाया नहीं जा सका।');
        return;
      }
      setPendingApplicants((current) => current.filter((item) => item.id !== applicant.id));
      setMessage(result.photo_removed === false
        ? 'आवेदन हट गया; निजी फोटो की सफाई पूरी नहीं हुई। कृपया तकनीकी सहायता से संपर्क करें।'
        : 'लंबित आवेदन और उसकी निजी फोटो हटा दी गई।');
    } catch {
      setMessage('आवेदन हटाने की पुष्टि नहीं हो सकी। सूची refresh करके स्थिति जाँचें।');
    } finally {
      setBusyId('');
    }
  }

  async function removeMemberFromWebsite(member: WebsiteMember) {
    if (!member.public_directory || busyId) return;
    if (!window.confirm(`“${member.full_name}” सार्वजनिक वेबसाइट सदस्य सूची और वहाँ की फोटो से हटेंगे। सदस्यता रिकॉर्ड सुरक्षित रहेगा और बाद में फिर दिखाया जा सकता है। जारी रखें?`)) return;
    setBusyId(member.id); setMessage('');
    try {
      const response = await fetch('/api/admin/website-members', {
        method: 'PATCH', headers: { 'content-type': 'application/json' },
        body: JSON.stringify({ action: 'remove_from_website', member_id: member.id }),
      });
      const result = await response.json();
      if (!response.ok) throw new Error(result.error || 'सदस्य वेबसाइट से नहीं हटे।');
      setMembers((current) => current.map((item) => item.id === member.id
        ? { ...item, public_directory: false, public_photo: false }
        : item));
      setMessage(`“${member.full_name}” वेबसाइट सूची से हटाए गए। सदस्यता रिकॉर्ड सुरक्षित है।`);
    } catch (error) { setMessage(error instanceof Error ? error.message : 'सदस्य वेबसाइट से नहीं हटे।'); }
    finally { setBusyId(''); }
  }

  const allItems: DirectoryFilterableItem[] = [...members, ...pendingApplicants];
  const filteredMembers = filterDirectoryItems(members.filter((member) => member.public_directory), filter)
    .slice().sort((a, b) => Date.parse(b.created_at) - Date.parse(a.created_at) || b.id.localeCompare(a.id));
  const filteredHiddenMembers = filterDirectoryItems(members.filter((member) => !member.public_directory), filter)
    .slice().sort((a, b) => Date.parse(b.created_at) - Date.parse(a.created_at) || b.id.localeCompare(a.id));
  const chronologicalPublicMembers = members.filter((member) => member.public_directory)
    .slice().sort((a, b) => Date.parse(a.created_at) - Date.parse(b.created_at) || a.id.localeCompare(b.id));
  const filteredApplicants = filterDirectoryItems(pendingApplicants, filter)
    .slice().sort((a, b) => Date.parse(b.created_at) - Date.parse(a.created_at) || b.id.localeCompare(a.id));
  const chronologicalApplicants = pendingApplicants.slice()
    .sort((a, b) => Date.parse(a.created_at) - Date.parse(b.created_at) || a.id.localeCompare(b.id));
  const totalFiltered = filteredMembers.length + filteredHiddenMembers.length + filteredApplicants.length;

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
      <h3>वेबसाइट पर दिख रहे स्वीकृत सदस्य ({filteredMembers.length})</h3>
      {filteredMembers.length ? <div className="website-members-grid">
        {filteredMembers.map((member) => {
          const serialNumber = chronologicalPublicMembers.findIndex((item) => item.id === member.id) + 1;
          const isEditing = editingId === member.id;
          return <article className="website-member-card" key={member.id}>
            <div className="website-member-top">
              {member.has_photo
                ? <img className="passport-photo" src={`/api/admin/members/${member.id}/photo`} alt={member.full_name} loading="lazy"/>
                : <div className="passport-photo-placeholder" aria-hidden="true">॥</div>}
              <div className="website-member-identity">
                <span className="member-serial-badge">सदस्यता क्रमांक #{serialNumber}</span>
                <h4>{member.full_name}</h4>
                <p className="website-member-designation">{member.designation_name || 'समिति सदस्य'}</p>
                <div className="website-member-toggles">
                  <label>
                    <input
                      type="checkbox"
                      checked={member.public_directory}
                      disabled={busyId === member.id}
                      onChange={(event) => void updateVisibility(member, event.target.checked, event.target.checked && member.public_photo)}
                    />
                    वेबसाइट पर दिखाएँ
                  </label>
                  <label>
                    <input
                      type="checkbox"
                      checked={member.public_photo}
                      disabled={busyId === member.id || (!member.public_directory && !member.public_photo)}
                      onChange={(event) => void updateVisibility(member, member.public_directory, event.target.checked)}
                    />
                    फ़ोटो दिखाएँ
                  </label>
                </div>
                {(!member.public_directory_consent || !member.public_photo_consent) && <small className="website-member-note">दिखाने पर सहमति पहले से प्राप्त होने की पुष्टि माँगी जाएगी। फोटो के लिए सदस्य सूची consent, अलग फोटो consent और उपलब्ध फोटो जरूरी हैं।</small>}
                <button
                  type="button"
                  className="textbutton"
                  onClick={() => setEditingId(isEditing ? '' : member.id)}
                >
                  {isEditing ? 'पदनाम संपादन बंद करें' : 'पदनाम बदलें / बनाएँ'}
                </button>
                <button type="button" className="textbutton application-delete-button" disabled={busyId === member.id} onClick={() => void removeMemberFromWebsite(member)}>
                  {busyId === member.id ? 'सूची से हटाया जा रहा है…' : 'वेबसाइट सूची से हटाएँ'}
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

      {filteredHiddenMembers.length > 0 && <details className="website-hidden-members">
        <summary>वेबसाइट सूची से हटाए गए सदस्य ({filteredHiddenMembers.length}) — रिकॉर्ड सुरक्षित हैं</summary>
        <p>इन सदस्यों का सार्वजनिक प्रदर्शन बंद है। सूची के checkbox से सहमति की जाँच के बाद इन्हें फिर दिखाया जा सकता है।</p>
        <div className="website-members-grid">{filteredHiddenMembers.map((member) => {
          const isEditing = editingId === member.id;
          return <article className="website-member-card" key={member.id}>
            <div className="website-member-top">
              {member.has_photo ? <img className="passport-photo" src={`/api/admin/members/${member.id}/photo`} alt={member.full_name} loading="lazy"/> : <div className="passport-photo-placeholder" aria-hidden="true">॥</div>}
              <div className="website-member-identity">
                <span className="member-serial-badge">वेबसाइट से हटाया गया</span><h4>{member.full_name}</h4><p className="website-member-designation">{member.designation_name || 'समिति सदस्य'}</p>
                <div className="website-member-toggles"><label><input type="checkbox" checked={member.public_directory} disabled={busyId === member.id} onChange={(event) => void updateVisibility(member, event.target.checked, event.target.checked && member.public_photo)}/> वेबसाइट पर दिखाएँ</label><label><input type="checkbox" checked={member.public_photo} disabled={busyId === member.id || (!member.public_directory && !member.public_photo)} onChange={(event) => void updateVisibility(member, member.public_directory, event.target.checked)}/> फ़ोटो दिखाएँ</label></div>
                <button type="button" className="textbutton" onClick={() => setEditingId(isEditing ? '' : member.id)}>{isEditing ? 'पदनाम संपादन बंद करें' : 'पदनाम बदलें / बनाएँ'}</button>
              </div>
            </div>
            {isEditing && <div className="website-member-edit"><DesignationApprovalControl designations={designations} value={member.designation_id || ''} disabled={busyId === member.id} onChange={(nextId) => void updateDesignation(member, nextId)} onCreated={(created) => setDesignations((current) => mergeDesignationOption(current, created))}/></div>}
          </article>;
        })}</div>
      </details>}

      {filteredApplicants.length > 0 && <>
        <h3 className="website-members-subheading">वेबसाइट से आए लंबित आवेदक ({filteredApplicants.length})</h3>
        <div className="website-members-grid">
          {filteredApplicants.map((applicant) => {
            const chronologicalPosition = chronologicalApplicants.findIndex((item) => item.id === applicant.id);
            const serialNumber = chronologicalPosition + 1;
            return <article className="website-member-card" key={applicant.id}>
            <div className="website-member-top">
              <ApplicantPassportPhoto applicant={applicant}/>
              <div className="website-member-identity">
                <span className="member-serial-badge">आवेदन क्रमांक #{serialNumber}</span>
                <h4>{applicant.full_name}</h4>
                <p className="website-member-designation">आवेदन लंबित (सदस्य / पदाधिकारी)</p>
                <small className="website-member-note">अंतिम स्वीकृति के बाद वेबसाइट पर प्रकाशित किया जा सकेगा।</small>
                {applicant.can_delete && <button type="button" className="textbutton application-delete-button" disabled={!SECURE_ADMIN_DELETIONS_ENABLED || busyId === applicant.id} onClick={() => void deleteApplicant(applicant)}>{!SECURE_ADMIN_DELETIONS_ENABLED ? 'आवेदन हटाना बंद है' : busyId === applicant.id ? 'हटाया जा रहा है…' : 'आवेदन हटाएँ'}</button>}
              </div>
            </div>
            </article>;
          })}
        </div>
      </>}
    </>}
  </section>;
}

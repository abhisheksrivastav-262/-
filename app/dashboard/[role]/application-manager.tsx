'use client';

import { useEffect, useRef, useState, type FormEvent } from 'react';
import { DesignationApprovalControl, mergeDesignationOption, type DesignationOption } from '../../designation-approval-control';
import { SECURE_ADMIN_DELETIONS_ENABLED } from '../../api/admin/content/permanent-delete-config.mjs';

const ORG_LEVELS = ['राष्ट्रीय', 'राज्य', 'मंडल', 'जिला', 'तहसील', 'ब्लॉक', 'ग्राम पंचायत', 'नगर पंचायत', 'नगरपालिका परिषद', 'नगर निगम', 'महानगर निगम'];

type Application = {
  id: string;
  application_reference: string;
  full_name: string;
  parent_name: string | null;
  date_of_birth: string | null;
  gender: string | null;
  occupation: string | null;
  education: string | null;
  email: string;
  mobile: string;
  state: string | null;
  district: string | null;
  tehsil: string | null;
  block: string | null;
  address_line1: string | null;
  address_line2: string | null;
  pincode: string | null;
  referrer_name: string | null;
  referrer_member_no: string | null;
  declaration_accepted: boolean;
  requested_membership_no: string | null;
  public_directory_consent: boolean;
  public_photo_consent: boolean;
  assigned_unit_id: string | null;
  assigned_unit: { id: string; name: string; state: string | null; district: string | null } | null;
  has_photo: boolean;
  message: string | null;
  status: string;
  approval_stage: string;
  member_id: string | null;
  membership_no: string | null;
  member_unit_id: string | null;
  member_designation_id: string | null;
  created_at: string;
};

function value(text: string | null | undefined) {
  return text?.trim() || '—';
}

function approvalStageLabel(stage: string | null | undefined) {
  switch (stage) {
    case 'pending_coordinator': return 'समन्वयक समीक्षा';
    case 'pending_manager': return 'प्रबंधक समीक्षा';
    case 'pending_admin': return 'अंतिम Admin समीक्षा';
    case 'approved': return 'स्वीकृत';
    case 'rejected': return 'अस्वीकृत';
    default: return 'समीक्षा लंबित';
  }
}

const genderLabels: Record<string, string> = {
  male: 'पुरुष',
  female: 'महिला',
  other: 'अन्य',
  prefer_not_to_say: 'बताना नहीं चाहते',
};

function date(value: string | null) {
  if (!value) return '—';
  const parsed = new Date(`${value.slice(0, 10)}T00:00:00`);
  return Number.isNaN(parsed.getTime()) ? '—' : parsed.toLocaleDateString('hi-IN');
}

function ApplicationPhoto({
  application,
  photoUrl,
  busy,
  onLoad,
}: {
  application: Application;
  photoUrl?: string;
  busy: boolean;
  onLoad: (application: Application) => Promise<void>;
}) {
  const placeholder = useRef<HTMLDivElement>(null);
  const requested = useRef(false);

  useEffect(() => {
    if (!application.has_photo || photoUrl || !placeholder.current || typeof IntersectionObserver === 'undefined') return;
    const observer = new IntersectionObserver((entries) => {
      if (entries.some((entry) => entry.isIntersecting) && !requested.current) {
        requested.current = true;
        void onLoad(application);
      }
    }, { rootMargin: '160px' });
    observer.observe(placeholder.current);
    return () => observer.disconnect();
  }, [application, photoUrl, onLoad]);

  if (photoUrl) {
    return <div className="application-photo-link">
      <a href={photoUrl} target="_blank" rel="noreferrer" referrerPolicy="no-referrer" aria-label={`${application.full_name} की निजी आवेदन फोटो खोलें`}>
        <img className="application-photo" src={photoUrl} alt={`${application.full_name} की आवेदन फोटो`}/>
      </a>
      <small>निजी फोटो · 5 मिनट का लिंक</small>
      <button type="button" className="textbutton" disabled={busy} onClick={() => void onLoad(application)}>नया सुरक्षित लिंक</button>
    </div>;
  }

  return application.has_photo
    ? <div ref={placeholder}>
        <button className="application-photo-placeholder photo-view-button" type="button" disabled={busy} onClick={() => { requested.current = true; void onLoad(application); }} aria-label={`${application.full_name} की सुरक्षित फोटो देखें`}>
          <span aria-hidden="true">▧</span><small>{busy ? 'फोटो खुल रही है…' : 'स्क्रीन पर आते ही सुरक्षित फोटो खुलेगी · न खुले तो दबाएँ'}</small>
        </button>
      </div>
    : <div className="application-photo-placeholder"><span aria-hidden="true">▧</span><small>फोटो उपलब्ध नहीं</small></div>;
}

export function ApplicationManager() {
  const [items, setItems] = useState<Application[]>([]);
  const [units, setUnits] = useState<any[]>([]);
  const [designations, setDesignations] = useState<DesignationOption[]>([]);
  const [role, setRole] = useState('');
  const [unit, setUnit] = useState<Record<string, string>>({});
  const [designation, setDesignation] = useState<Record<string, string>>({});
  const [reason, setReason] = useState<Record<string, string>>({});
  const [photoUrls, setPhotoUrls] = useState<Record<string, string>>({});
  const [photoBusy, setPhotoBusy] = useState('');
  const [message, setMessage] = useState('');
  const [lastApprovedMemberId, setLastApprovedMemberId] = useState('');
  const [statusFilter, setStatusFilter] = useState<'all' | 'pending' | 'approved' | 'rejected'>('all');
  const [unitBusyId, setUnitBusyId] = useState('');
  const [editingUnitId, setEditingUnitId] = useState('');
  const [unitDraft, setUnitDraft] = useState({ name: '', state: '', district: '', locality: '' });
  const [unitCreatorForAppId, setUnitCreatorForAppId] = useState('');
  const [newUnitForm, setNewUnitForm] = useState({ level: 1, name: '', parent_id: '', locality: '', district: '', state: '' });
  const [busy, setBusy] = useState('');
  const [createOpen, setCreateOpen] = useState(false);
  const [featureSchemaReady, setFeatureSchemaReady] = useState(true);

  async function load() {
    setMessage('');
    try {
      const [applicationResponse, unitResponse, designationResponse] = await Promise.all([
        fetch('/api/admin/applications', { cache: 'no-store' }),
        fetch('/api/admin/units', { cache: 'no-store' }),
        fetch('/api/admin/designations', { cache: 'no-store' }),
      ]);
      const [applicationJson, unitJson, designationJson] = await Promise.all([
        applicationResponse.json(), unitResponse.json(), designationResponse.json(),
      ]);
      if (!applicationResponse.ok) {
        setMessage(applicationJson.error || 'आवेदन लोड नहीं हुए।');
        return;
      }
      setItems(applicationJson.applications || []);
      setRole(applicationJson.actor_role || '');
      setFeatureSchemaReady(applicationJson.feature_schema_ready !== false);
      if (unitResponse.ok) setUnits(unitJson.units || []);
      if (designationResponse.ok) setDesignations(designationJson.designations || []);
    } catch {
      setMessage('आवेदन सेवा से संपर्क नहीं हो सका। कृपया फिर से प्रयास करें।');
    }
  }

  useEffect(() => { void load(); }, []);

  async function showPhoto(application: Application) {
    setPhotoBusy(application.id);
    setMessage('');
    try {
      const response = await fetch(`/api/admin/applications/${application.id}/photo`, { cache: 'no-store' });
      const result = await response.json();
      if (!response.ok) {
        setMessage(result.error || 'सुरक्षित फोटो लिंक नहीं मिला।');
        return;
      }
      setPhotoUrls((current) => ({ ...current, [application.id]: result.photo_url }));
    } catch {
      setMessage('फोटो लोड नहीं हुई। कृपया फिर से प्रयास करें।');
    } finally {
      setPhotoBusy('');
    }
  }

  async function replacePhoto(application: Application, file: File | null) {
    if (!file) return;
    const form = new FormData();
    form.set('photo', file);
    setPhotoBusy(application.id);
    setMessage('');
    try {
      const response = await fetch(`/api/admin/applications/${application.id}/photo`, { method: 'PUT', body: form });
      const result = await response.json();
      if (!response.ok) { setMessage(result.error || 'फोटो बदली नहीं गई।'); return; }
      setPhotoUrls((current) => { const next = { ...current }; delete next[application.id]; return next; });
      setMessage('नई फोटो सुरक्षित हुई। सार्वजनिक फोटो सहमति फिर से दर्ज करनी होगी।');
      await load();
    } catch { setMessage('फोटो बदली नहीं गई। कृपया फिर प्रयास करें।'); }
    finally { setPhotoBusy(''); }
  }

  async function deleteApplication(application: Application) {
    if (!SECURE_ADMIN_DELETIONS_ENABLED) { setMessage('लंबित आवेदन का स्थायी deletion अस्थायी रूप से बंद है। आवेदन सुरक्षित रखा गया।'); return; }
    if (application.status !== 'pending') return;
    if (!window.confirm(`क्या आप ${application.full_name} का लंबित आवेदन स्थायी रूप से हटाना चाहते हैं? यह क्रिया वापस नहीं की जा सकती।`)) return;

    setBusy(application.id);
    setMessage('');
    try {
      const response = await fetch(`/api/admin/applications/${application.id}`, { method: 'DELETE' });
      const result = await response.json();
      if (!response.ok) {
        setMessage(result.error || 'आवेदन हटाया नहीं जा सका।');
        return;
      }
      setItems((current) => current.filter((item) => item.id !== application.id));
      setPhotoUrls((current) => {
        const next = { ...current };
        delete next[application.id];
        return next;
      });
      setMessage(result.photo_removed === false
        ? 'आवेदन हट गया है। निजी फोटो की सफाई पूरी नहीं हुई; Admin से जाँच कराएँ।'
        : 'लंबित आवेदन और उसकी निजी फोटो हटा दी गई।');
    } catch {
      setMessage('आवेदन हटाया नहीं जा सका। कृपया फिर से प्रयास करें।');
    } finally {
      setBusy('');
    }
  }

  async function act(application: Application, action: 'advance' | 'approve' | 'reject' | 'keep_pending') {
    const id = application.id;
    const approvalUnitId = unit[id] ?? application.member_unit_id ?? application.assigned_unit_id ?? '';
    const approvalDesignationId = designation[id] ?? application.member_designation_id ?? '';
    if (action === 'reject' && !reason[id]?.trim()) {
      setMessage('अस्वीकृति का कारण लिखें।');
      return;
    }
    if (action === 'approve' && !approvalUnitId) {
      setMessage('स्वीकृति अभी नहीं हो सकती: पहले इस आवेदन के लिए एक सक्रिय सदस्य इकाई चुनें। इकाई सूची खाली हो तो संगठन संरचना में इकाई बनाएँ।');
      return;
    }
    if (action === 'approve' && !units.some((entry) => entry.active && entry.id === approvalUnitId)) {
      setMessage('चुनी गई संगठन इकाई सक्रिय या आपके अधिकार क्षेत्र में उपलब्ध नहीं है। सक्रिय इकाई चुनें।');
      return;
    }
    if (action === 'approve' && !featureSchemaReady) {
      setMessage('अंतिम स्वीकृति के लिए Migration 010 आवश्यक है। पहले supabase/migrations/202611030010_admin_application_tools_and_public_members.sql को database में लागू करें।');
      return;
    }
    const directSuperAdminApproval = action === 'approve' && role === 'super_admin' && application.approval_stage !== 'pending_admin';
    const prompt = action === 'reject'
      ? 'इस आवेदन को अस्वीकार करें?'
      : action === 'approve'
        ? directSuperAdminApproval
          ? 'यह आवेदन Coordinator/Manager चरण छोड़कर सीधे अंतिम रूप से स्वीकृत होगा और सदस्यता संख्या व ID Card जारी होंगे। क्या आप जारी रखना चाहते हैं?'
          : 'इस सदस्यता आवेदन को अंतिम रूप से स्वीकृत करें?'
        : action === 'advance'
          ? 'आवेदन अगले समीक्षा चरण को भेजें?'
          : 'आवेदन को इसी चरण में लंबित रखें?';
    if (!window.confirm(prompt)) return;

    setBusy(id);
    setMessage('');
    try {
      const response = await fetch('/api/admin/applications', {
        method: 'POST',
        headers: { 'content-type': 'application/json' },
        body: JSON.stringify({
          application_id: id,
          action,
          unit_id: approvalUnitId,
          designation_id: approvalDesignationId || null,
          reason: reason[id],
        }),
      });
      const result = await response.json();
      if (!response.ok) {
        setMessage(result.error || 'आवेदन अपडेट नहीं हुआ।');
        return;
      }
      if (action === 'keep_pending') {
        setMessage('आवेदन लंबित रखा गया है।');
        return;
      }
      if (action === 'approve' && typeof result.member_id === 'string') {
        setLastApprovedMemberId(result.member_id);
      }
      await load();
      setMessage(action === 'approve'
        ? result.linked_existing_member
          ? 'आवेदन मौजूदा स्वीकृत सदस्य रिकॉर्ड से जुड़ गया। खाते की भूमिका नहीं बदली; उपलब्ध सहमति वाली फोटो और विवरण अपडेट हुए। Digital ID Card उसी सदस्य रिकॉर्ड में उपलब्ध है।'
          : 'आवेदन स्वीकृत हो गया और सदस्य Digital ID Card सूची में जुड़ गया।'
        : 'आवेदन कार्य पूरा हुआ।');
    } catch {
      setMessage('आवेदन अपडेट नहीं हुआ। कृपया फिर से प्रयास करें।');
    } finally {
      setBusy('');
    }
  }

  async function saveEdits(event: FormEvent<HTMLFormElement>, application: Application) {
    event.preventDefault();
    const values = Object.fromEntries(new FormData(event.currentTarget).entries());
    if (!values.assigned_unit_id) delete values.assigned_unit_id;
    if (!featureSchemaReady) {
      delete values.requested_membership_no;
      delete values.public_directory_consent;
      delete values.public_photo_consent;
    }
    const payload: Record<string, unknown> = { application_id: application.id, ...values };
    if (featureSchemaReady) {
      payload.public_directory_consent = values.public_directory_consent === 'true';
      payload.public_photo_consent = values.public_photo_consent === 'true';
    }
    const response = await fetch('/api/admin/applications', {
      method: 'PATCH', headers: { 'content-type': 'application/json' },
      body: JSON.stringify(payload),
    });
    const result = await response.json();
    if (!response.ok) { setMessage(result.error || 'आवेदन संशोधित नहीं हुआ।'); return; }
    setMessage('आवेदन की जानकारी सुरक्षित रूप से संशोधित हुई।');
    await load();
  }

  async function createApplication(event: FormEvent<HTMLFormElement>) {
    event.preventDefault();
    const formElement = event.currentTarget;
    setBusy('create');
    setMessage('');
    try {
      const form = new FormData(formElement);
      form.set('public_photo_consent', form.get('public_photo_consent') === 'true' ? 'true' : 'false');
      const response = await fetch('/api/admin/applications/create', { method: 'POST', body: form });
      const result = await response.json();
      if (!response.ok) { setMessage(result.error || 'आवेदन दर्ज नहीं हुआ।'); return; }
      formElement.reset();
      setCreateOpen(false);
      setMessage(result.feature_schema_ready === false
        ? 'आवेदन निजी रूप से दर्ज हुआ। सदस्यता संख्या और सार्वजनिक सहमति Migration 010 के बाद दर्ज करें; अभी कोई जानकारी public नहीं है।'
        : 'समिति की ओर से आवेदन दर्ज हुआ; यह अंतिम स्वीकृति तक लंबित रहेगा।');
      await load();
    } catch {
      setMessage('आवेदन दर्ज नहीं हुआ। कृपया फिर प्रयास करें।');
    } finally { setBusy(''); }
  }

  function hasActiveApprovalUnit(application: Application) {
    const selectedUnitId = unit[application.id] ?? application.member_unit_id ?? application.assigned_unit_id ?? '';
    return units.some((entry) => entry.active && entry.id === selectedUnitId);
  }

  async function toggleUnitActive(targetUnit: any, nextActive: boolean) {
    setUnitBusyId(targetUnit.id);
    setMessage('');
    try {
      const response = await fetch('/api/admin/units', {
        method: 'PATCH',
        headers: { 'content-type': 'application/json' },
        body: JSON.stringify({ id: targetUnit.id, active: nextActive }),
      });
      const result = await response.json();
      if (!response.ok) {
        setMessage(result.error || 'इकाई स्थिति नहीं बदली।');
        return;
      }
      setMessage(`इकाई “${targetUnit.name}” अब ${nextActive ? 'सक्रिय' : 'निष्क्रिय'} है।`);
      await load();
    } catch {
      setMessage('इकाई स्थिति बदलने में त्रुटि हुई।');
    } finally {
      setUnitBusyId('');
    }
  }

  function startEditUnit(entry: any) {
    setEditingUnitId(entry.id);
    setUnitDraft({
      name: entry.name || '',
      state: entry.state || '',
      district: entry.district || '',
      locality: entry.locality || '',
    });
  }

  async function saveUnitEdit(unitId: string) {
    if (unitDraft.name.trim().length < 2) {
      setMessage('इकाई का नाम कम से कम 2 अक्षरों का लिखें।');
      return;
    }
    setUnitBusyId(unitId);
    setMessage('');
    try {
      const response = await fetch('/api/admin/units', {
        method: 'PATCH',
        headers: { 'content-type': 'application/json' },
        body: JSON.stringify({
          id: unitId,
          name: unitDraft.name.trim(),
          state: unitDraft.state.trim(),
          district: unitDraft.district.trim(),
          locality: unitDraft.locality.trim(),
        }),
      });
      const result = await response.json();
      if (!response.ok) {
        setMessage(result.error || 'इकाई अपडेट नहीं हुई।');
        return;
      }
      setEditingUnitId('');
      setMessage('संगठन इकाई का नाम और विवरण अपडेट हो गया।');
      await load();
    } catch {
      setMessage('इकाई अपडेट करने में त्रुटि हुई।');
    } finally {
      setUnitBusyId('');
    }
  }

  async function createUnitForApplication(applicationId: string) {
    if (newUnitForm.name.trim().length < 2) {
      setMessage('इकाई का नाम कम से कम 2 अक्षरों का लिखें।');
      return;
    }
    if (newUnitForm.level > 1 && !newUnitForm.parent_id) {
      setMessage('स्तर 2 या उससे ऊपर के लिए Parent इकाई चुनें।');
      return;
    }
    setUnitBusyId(`create-${applicationId}`);
    setMessage('');
    try {
      const response = await fetch('/api/admin/units', {
        method: 'POST',
        headers: { 'content-type': 'application/json' },
        body: JSON.stringify({
          level: newUnitForm.level,
          name: newUnitForm.name.trim(),
          parent_id: newUnitForm.level > 1 ? newUnitForm.parent_id : null,
          locality: newUnitForm.locality.trim(),
          district: newUnitForm.district.trim(),
          state: newUnitForm.state.trim(),
        }),
      });
      const result = await response.json();
      if (!response.ok) {
        setMessage(result.error || 'नई इकाई नहीं बनी।');
        return;
      }
      if (result.unit) {
        setUnits((current) => [...current, result.unit]);
      } else {
        await load();
      }
      setUnit((current) => ({ ...current, [applicationId]: result.id }));
      setUnitCreatorForAppId('');
      setNewUnitForm({ level: 1, name: '', parent_id: '', locality: '', district: '', state: '' });
      setMessage(`नई इकाई “${result.unit?.name || newUnitForm.name.trim()}” बनाकर इस आवेदन के लिए चयनित कर दी गई।`);
    } catch {
      setMessage('नई इकाई बनाने में त्रुटि हुई।');
    } finally {
      setUnitBusyId('');
    }
  }

  function unitMetaLabel(entry: any) {
    const levelLabel = entry.level && ORG_LEVELS[entry.level - 1] ? ORG_LEVELS[entry.level - 1] : '';
    const loc = [entry.locality, entry.district, entry.state].filter(Boolean).join(', ');
    return [levelLabel, loc || entry.name, entry.active ? 'सक्रिय' : 'निष्क्रिय'].filter(Boolean).join(' · ');
  }

  const visibleItems = items.filter((entry) => statusFilter === 'all' || entry.status === statusFilter);
  const pendingCount = items.filter((entry) => entry.status === 'pending').length;
  const approvedCount = items.filter((entry) => entry.status === 'approved').length;
  const rejectedCount = items.filter((entry) => entry.status === 'rejected').length;

  return <section className="applicationmanager">
    <div className="eyebrow dark">चरणबद्ध सदस्यता कार्यप्रवाह</div>
    <h2>सदस्यता आवेदन समीक्षा</h2>
    <p>केवल आपके वर्तमान चरण और संगठन क्षेत्र के आवेदन दिखते हैं। आप लंबित विवरण सुधार सकते हैं या आवेदक की ओर से नया फ़ॉर्म दर्ज कर सकते हैं। अंतिम स्वीकृति के बाद ही सदस्यता संख्या जारी होगी।</p>
    {!featureSchemaReady && <p className="status" role="status">लंबित आवेदन दिख रहे हैं। सदस्यता संख्या/सहमति वाले नए विकल्प चालू करने के लिए database में Migration 010 लागू करना आवश्यक है।</p>}
    {(role === 'admin' || role === 'super_admin') && !units.some((entry) => entry.active) && <p className="status" role="status">अभी कोई सक्रिय संगठन इकाई उपलब्ध नहीं है। Super Admin बिना इकाई का आवेदन निजी रूप से दर्ज कर सकता है; अंतिम स्वीकृति से पहले संगठन इकाई बनाकर आवेदन में चुनना आवश्यक है।</p>}
    {message && <p className="status" role="status">{message}{lastApprovedMemberId && <> {' '}<a href={`/dashboard/${role}/id-cards?member=${encodeURIComponent(lastApprovedMemberId)}`}>Digital ID Card खोलें ↗</a></>}</p>}
    <div className="application-status-tabs" role="tablist" aria-label="आवेदन स्थिति फ़िल्टर">
      <button type="button" role="tab" aria-selected={statusFilter === 'all'} className={`designation-mode-chip${statusFilter === 'all' ? ' active' : ''}`} onClick={() => setStatusFilter('all')}>सभी आवेदन ({items.length})</button>
      <button type="button" role="tab" aria-selected={statusFilter === 'pending'} className={`designation-mode-chip${statusFilter === 'pending' ? ' active' : ''}`} onClick={() => setStatusFilter('pending')}>लंबित ({pendingCount})</button>
      <button type="button" role="tab" aria-selected={statusFilter === 'approved'} className={`designation-mode-chip${statusFilter === 'approved' ? ' active' : ''}`} onClick={() => setStatusFilter('approved')}>स्वीकृत ({approvedCount})</button>
      <button type="button" role="tab" aria-selected={statusFilter === 'rejected'} className={`designation-mode-chip${statusFilter === 'rejected' ? ' active' : ''}`} onClick={() => setStatusFilter('rejected')}>अस्वीकृत ({rejectedCount})</button>
    </div>
    {(role === 'admin' || role === 'super_admin') && units.length > 0 && <details className="application-create-panel" open={units.some((entry) => !entry.active)}>
      <summary>संगठन इकाइयाँ — सक्रिय / निष्क्रिय करें ({units.length})</summary>
      <div className="unit-inline-toggle-list">
        {units.map((entry) => <div className="unit-inline-toggle-row" key={entry.id}>
          {editingUnitId === entry.id ? <div className="unit-inline-edit-form">
            <input value={unitDraft.name} onChange={(e) => setUnitDraft({ ...unitDraft, name: e.target.value })} placeholder="इकाई का नाम *" maxLength={160}/>
            <input value={unitDraft.locality} onChange={(e) => setUnitDraft({ ...unitDraft, locality: e.target.value })} placeholder="स्थानीय क्षेत्र" maxLength={120}/>
            <input value={unitDraft.district} onChange={(e) => setUnitDraft({ ...unitDraft, district: e.target.value })} placeholder="जिला" maxLength={100}/>
            <input value={unitDraft.state} onChange={(e) => setUnitDraft({ ...unitDraft, state: e.target.value })} placeholder="राज्य" maxLength={80}/>
            <div className="unit-inline-toggle-actions">
              <button type="button" className="button gold" disabled={unitBusyId === entry.id} onClick={() => void saveUnitEdit(entry.id)}>सहेजें</button>
              <button type="button" className="textbutton" onClick={() => setEditingUnitId('')}>रद्द करें</button>
            </div>
          </div> : <>
            <div>
              <b>{entry.name}</b>
              <small>{unitMetaLabel(entry)}</small>
            </div>
            <div className="unit-inline-toggle-actions">
              <button type="button" className="designation-mode-chip" onClick={() => startEditUnit(entry)}>संपादित करें</button>
              <button type="button" className={`designation-mode-chip${entry.active ? ' active' : ''}`} disabled={unitBusyId === entry.id || entry.active} onClick={() => void toggleUnitActive(entry, true)}>सक्रिय करें</button>
              <button type="button" className={`designation-mode-chip${!entry.active ? ' active' : ''}`} disabled={unitBusyId === entry.id || !entry.active} onClick={() => void toggleUnitActive(entry, false)}>निष्क्रिय करें</button>
            </div>
          </>}
        </div>)}
      </div>
    </details>}
    {(role === 'admin' || role === 'super_admin') && <details className="application-create-panel" open={createOpen} onToggle={(event) => setCreateOpen(event.currentTarget.open)}>
      <summary>समिति की ओर से किसी सदस्य का आवेदन भरें</summary>
      <form className="form membership-grid application-create-form" onSubmit={createApplication}>
        <label>पूरा नाम *<input name="full_name" required minLength={2} maxLength={120}/></label>
        <label>पिता / माता / जीवनसाथी *<input name="parent_name" required minLength={2} maxLength={120}/></label>
        <label>जन्म तिथि *<input type="date" name="date_of_birth" required max={new Date().toISOString().slice(0,10)}/></label>
        <label>लिंग<select name="gender" defaultValue=""><option value="">चुनें</option><option value="male">पुरुष</option><option value="female">महिला</option><option value="other">अन्य</option><option value="prefer_not_to_say">बताना नहीं चाहते</option></select></label>
        <label>मोबाइल नंबर *<input name="mobile" required inputMode="tel" maxLength={20}/></label>
        <label>ईमेल *<input name="email" type="email" required maxLength={254}/></label>
        <label>पता *<input name="address_line1" required minLength={4} maxLength={200}/></label>
        <label>अतिरिक्त पता<input name="address_line2" maxLength={200}/></label>
        <label>राज्य *<input name="state" required minLength={2} maxLength={80}/></label>
        <label>जिला *<input name="district" required minLength={2} maxLength={100}/></label>
        <label>तहसील<input name="tehsil" maxLength={100}/></label>
        <label>ब्लॉक<input name="block" maxLength={100}/></label>
        <label>पिन कोड *<input name="pincode" required inputMode="numeric" pattern="[0-9]{6}" maxLength={6}/></label>
        <label>संगठन इकाई{role !== 'super_admin' ? ' *' : ''}<select name="assigned_unit_id" required={role !== 'super_admin'} defaultValue=""><option value="">{role === 'super_admin' ? 'केंद्रीय समीक्षा · बाद में इकाई दें' : 'इकाई चुनें'}</option>{units.filter((entry) => entry.active).map((entry) => <option value={entry.id} key={entry.id}>{entry.name}</option>)}</select></label>
        <label>व्यवसाय<input name="occupation" maxLength={120}/></label>
        <label>शिक्षा<input name="education" maxLength={120}/></label>
        <label>आवेदक किसके माध्यम से समिति में आए हैं? (संदर्भ देने वाले का नाम)<input name="referrer_name" maxLength={120} placeholder="पूरा नाम लिखें (वैकल्पिक)"/></label>
        <label>संदर्भ सदस्यता संख्या<input name="referrer_member_no" maxLength={40}/></label>
        <label className="fieldwide">आवेदन का परिचय<textarea name="message" rows={3} maxLength={3000}/></label>
        <label>फोटो (वैकल्पिक, JPG/PNG, अधिकतम 4 MB)<input name="photo" type="file" accept="image/jpeg,image/png,.jpg,.jpeg,.png"/></label>
        <label className="application-consent-field"><input type="checkbox" name="declaration_accepted" value="true" required/><span>आवेदक ने जानकारी की घोषणा पढ़कर सहमति दी है। *</span></label>
        {featureSchemaReady ? <>
          <label>सदस्यता संख्या (यदि पहले से आवंटित)<input name="requested_membership_no" maxLength={40}/></label>
          <label className="application-consent-field"><input type="checkbox" name="public_directory_consent" value="true" required/><span>आवेदक की सार्वजनिक सदस्य सूची सहमति दर्ज है। *</span></label>
          <label className="application-consent-field"><input type="checkbox" name="public_photo_consent" value="true"/><span>अंतिम स्वीकृति के बाद फोटो सार्वजनिक दिखाने की स्पष्ट सहमति दर्ज है।</span></label>
          <p className="application-membership-number-note">दर्ज सदस्यता संख्या केवल अंतिम स्वीकृति पर लागू होगी। खाली छोड़ने पर स्वीकृति trigger संख्या जारी करेगा।</p>
        </> : <p className="application-membership-number-note">Migration 010 लागू होने तक आवेदन और फोटो निजी रूप से सुरक्षित होंगे। सदस्यता संख्या/सार्वजनिक सहमति अभी दर्ज नहीं होगी।</p>}
        <button className="button gold" disabled={busy === 'create'}>{busy === 'create' ? 'दर्ज हो रहा है…' : 'लंबित आवेदन दर्ज करें ↗'}</button>
      </form>
    </details>}
    {visibleItems.map((application, index) => {
      const selectedUnitId = unit[application.id] ?? application.member_unit_id ?? application.assigned_unit_id ?? '';
      const selectedDesignationId = designation[application.id] ?? application.member_designation_id ?? '';
      const selectedUnit = units.find((entry) => entry.id === selectedUnitId) || null;
      // The list is newest-first, so the oldest item at the bottom is #1.
      // These are display-only serials and naturally compact after deletion.
      const serialNumber = visibleItems.length - index;
      return <article className="applicationrow application-review-card" key={application.id}>
      <div className="application-record">
        <div className="application-record-heading">
          <div>
            <small className="application-ref-label">क्रमांक {serialNumber} · संदर्भ: {application.application_reference}</small>
            <h3>{application.full_name}</h3>
            <span className="unitbadge">{approvalStageLabel(application.approval_stage)}</span>
          </div>
          <ApplicationPhoto
            application={application}
            photoUrl={photoUrls[application.id]}
            busy={photoBusy === application.id}
            onLoad={showPhoto}
          />
        </div>
        <label className="application-photo-replace">फोटो बदलें (JPG/PNG, 4 MB तक)<input type="file" accept="image/jpeg,image/png,.jpg,.jpeg,.png" disabled={photoBusy === application.id} onChange={(event) => { void replacePhoto(application, event.currentTarget.files?.[0] || null); event.currentTarget.value = ''; }}/></label>
        <div className="application-detail-grid">
          <p><b>पिता / माता / जीवनसाथी</b><span>{value(application.parent_name)}</span></p>
          <p><b>जन्म तिथि</b><span>{date(application.date_of_birth)}</span></p>
          <p><b>लिंग</b><span>{application.gender ? genderLabels[application.gender] || '—' : '—'}</span></p>
          <p><b>मोबाइल</b><span>{application.mobile}</span></p>
          <p><b>ईमेल</b><span>{application.email}</span></p>
          <p><b>व्यवसाय</b><span>{value(application.occupation)}</span></p>
          <p><b>शिक्षा</b><span>{value(application.education)}</span></p>
          <p className="detail-wide"><b>पता</b><span>{[application.address_line1, application.address_line2, application.block, application.tehsil, application.district, application.state, application.pincode].filter(Boolean).join(', ') || '—'}</span></p>
          <p className="detail-wide"><b>इच्छित संगठन इकाई</b><span>{application.assigned_unit ? [application.assigned_unit.name, application.assigned_unit.district, application.assigned_unit.state].filter(Boolean).join(', ') : 'केंद्रीय समीक्षा · इकाई निर्धारित नहीं'}</span></p>
          <p><b>संदर्भ देने वाला</b><span>{value(application.referrer_name)}</span></p>
          <p><b>संदर्भ सदस्यता संख्या</b><span>{value(application.referrer_member_no)}</span></p>
          <p><b>आवंटित की जाने वाली सदस्यता संख्या</b><span>{value(application.requested_membership_no)}</span></p>
          <p><b>फोटो सार्वजनिक सहमति</b><span>{application.public_photo_consent ? 'हाँ' : 'नहीं'}</span></p>
          <p><b>सदस्य सूची सहमति</b><span>{application.public_directory_consent ? 'हाँ' : 'नहीं'}</span></p>
          <p><b>जानकारी की घोषणा</b><span>{application.declaration_accepted ? 'स्वीकार की' : 'पुराने आवेदन में दर्ज नहीं'}</span></p>
          <p className="detail-wide"><b>आवेदन तिथि</b><span>{new Date(application.created_at).toLocaleString('hi-IN')}</span></p>
          <p className="detail-wide"><b>परिचय / आवेदन का कारण</b><span className="application-message">{value(application.message)}</span></p>
        </div>
      </div>

      <details className="application-edit-panel">
        <summary>आवेदन विवरण संशोधित करें</summary>
        <form className="form membership-grid application-edit-form" onSubmit={(event) => void saveEdits(event, application)}>
          <label>पूरा नाम<input name="full_name" defaultValue={application.full_name} required minLength={2} maxLength={120}/></label>
          <label>पिता / माता / जीवनसाथी<input name="parent_name" defaultValue={application.parent_name || ''} required minLength={2} maxLength={120}/></label>
          <label>मोबाइल<input name="mobile" defaultValue={application.mobile} required maxLength={20}/></label>
          <label>ईमेल<input name="email" type="email" defaultValue={application.email} required maxLength={254}/></label>
          <label>जन्म तिथि<input name="date_of_birth" type="date" defaultValue={application.date_of_birth || ''}/></label>
          <label>लिंग<select name="gender" defaultValue={application.gender || ''}><option value="">चुनें</option><option value="male">पुरुष</option><option value="female">महिला</option><option value="other">अन्य</option><option value="prefer_not_to_say">बताना नहीं चाहते</option></select></label>
          <label>व्यवसाय<input name="occupation" defaultValue={application.occupation || ''} maxLength={120}/></label>
          <label>शिक्षा<input name="education" defaultValue={application.education || ''} maxLength={120}/></label>
          <label>राज्य<input name="state" defaultValue={application.state || ''} maxLength={80}/></label>
          <label>जिला<input name="district" defaultValue={application.district || ''} maxLength={100}/></label>
          <label>पिन कोड<input name="pincode" defaultValue={application.pincode || ''} maxLength={6}/></label>
          <label>पता<input name="address_line1" defaultValue={application.address_line1 || ''} maxLength={200}/></label>
          <label>अतिरिक्त पता<input name="address_line2" defaultValue={application.address_line2 || ''} maxLength={200}/></label>
          <label>तहसील<input name="tehsil" defaultValue={application.tehsil || ''} maxLength={100}/></label>
          <label>ब्लॉक / क्षेत्र<input name="block" defaultValue={application.block || ''} maxLength={100}/></label>
          <label>आवेदक किसके माध्यम से समिति में आए हैं? (संदर्भ देने वाले का नाम)<input name="referrer_name" defaultValue={application.referrer_name || ''} maxLength={120} placeholder="पूरा नाम लिखें (वैकल्पिक)"/></label>
          <label>संदर्भ सदस्यता संख्या<input name="referrer_member_no" defaultValue={application.referrer_member_no || ''} maxLength={40}/></label>
          <label className="fieldwide">आवेदन का परिचय<textarea name="message" defaultValue={application.message || ''} rows={3} maxLength={3000}/></label>
          <label>संगठन इकाई<select name="assigned_unit_id" defaultValue={application.assigned_unit_id || ''}><option value="">आवेदन में इकाई निर्धारित नहीं</option>{units.filter((entry) => entry.active).map((entry) => <option key={entry.id} value={entry.id}>{entry.name}</option>)}</select></label>
          {featureSchemaReady ? <>
            <label>सदस्यता संख्या (वैकल्पिक)<input name="requested_membership_no" defaultValue={application.requested_membership_no || ''} maxLength={40}/></label>
            <label className="application-consent-field"><input type="checkbox" name="public_directory_consent" value="true" defaultChecked={application.public_directory_consent}/><span>सार्वजनिक सदस्य सूची में नाम/पद दिखाने की सहमति</span></label>
            <label className="application-consent-field"><input type="checkbox" name="public_photo_consent" value="true" defaultChecked={application.public_photo_consent}/><span>फोटो वेबसाइट पर सार्वजनिक दिखाने की सहमति</span></label>
          </> : <p className="application-membership-number-note fieldwide">Migration 010 तक manual सदस्यता संख्या और सार्वजनिक सहमति edit नहीं होगी। वर्तमान आवेदन निजी रहेगा।</p>}
          <button className="button outline darkoutline">परिवर्तन सुरक्षित करें</button>
        </form>
      </details>

      {role === 'admin' || role === 'super_admin' ? <div className="applicationactions">
        {application.status === 'approved' && <div className="application-approval-hint fieldwide" role="status">
          यह आवेदन स्वीकृत हो चुका है।{application.membership_no ? ` सदस्यता संख्या: ${application.membership_no}` : ''} नीचे से इकाई या पदनाम बदलकर फिर से अपडेट कर सकते हैं।
        </div>}
        {application.status === 'rejected' && <div className="application-approval-hint fieldwide" role="status">
          यह आवेदन अस्वीकृत किया गया है। नीचे से इसे पुनः स्वीकृत या लंबित कर सकते हैं।
        </div>}
        <label>सदस्य इकाई<select value={selectedUnitId} onChange={(event) => setUnit({ ...unit, [application.id]: event.target.value })}>
          <option value="">इकाई चुनें</option>
          {units.map((entry) => <option key={entry.id} value={entry.id}>{entry.name}{!entry.active ? ' (निष्क्रिय)' : ''}</option>)}
        </select></label>
        <DesignationApprovalControl
          designations={designations}
          value={selectedDesignationId}
          disabled={busy === application.id}
          onChange={(designationId) => setDesignation((current) => ({ ...current, [application.id]: designationId }))}
          onCreated={(created) => setDesignations((current) => mergeDesignationOption(current, created))}
        />
        <div className="designation-inline-panel">
          <div className="designation-inline-bar">
            <span className="website-member-note">सदस्य इकाई: {selectedUnit ? `${selectedUnit.name} (${selectedUnit.active ? 'सक्रिय' : 'निष्क्रिय'})` : 'चयनित नहीं'}</span>
            <button
              type="button"
              className="designation-create-toggle"
              onClick={() => {
                setUnitCreatorForAppId(unitCreatorForAppId === application.id ? '' : application.id);
                setNewUnitForm({ level: 1, name: '', parent_id: '', locality: '', district: '', state: '' });
              }}
            >
              {unitCreatorForAppId === application.id ? '× बंद करें' : '+ नई इकाई जोड़ें'}
            </button>
          </div>
          {unitCreatorForAppId === application.id && <div className="unit-inline-edit-form">
            <select value={newUnitForm.level} onChange={(e) => setNewUnitForm({ ...newUnitForm, level: Number(e.target.value), parent_id: '' })}>
              {ORG_LEVELS.map((label, idx) => <option key={idx + 1} value={idx + 1}>{idx + 1}. {label}</option>)}
            </select>
            <input value={newUnitForm.name} onChange={(e) => setNewUnitForm({ ...newUnitForm, name: e.target.value })} placeholder="नई इकाई का नाम *" maxLength={160}/>
            {newUnitForm.level > 1 && <select value={newUnitForm.parent_id} onChange={(e) => setNewUnitForm({ ...newUnitForm, parent_id: e.target.value })}>
              <option value="">Parent इकाई चुनें *</option>
              {units.filter((u) => u.level === newUnitForm.level - 1 && u.active).map((p) => <option key={p.id} value={p.id}>{p.name}{p.district ? ` · ${p.district}` : ''}</option>)}
            </select>}
            <input value={newUnitForm.locality} onChange={(e) => setNewUnitForm({ ...newUnitForm, locality: e.target.value })} placeholder="स्थानीय क्षेत्र" maxLength={120}/>
            <input value={newUnitForm.district} onChange={(e) => setNewUnitForm({ ...newUnitForm, district: e.target.value })} placeholder="जिला" maxLength={100}/>
            <input value={newUnitForm.state} onChange={(e) => setNewUnitForm({ ...newUnitForm, state: e.target.value })} placeholder="राज्य" maxLength={80}/>
            <div className="unit-inline-toggle-actions">
              <button type="button" className="button gold" disabled={unitBusyId === `create-${application.id}`} onClick={() => void createUnitForApplication(application.id)}>
                {unitBusyId === `create-${application.id}` ? 'सहेजा जा रहा है…' : 'इकाई बनाएँ'}
              </button>
              <button type="button" className="textbutton" onClick={() => setUnitCreatorForAppId('')}>रद्द करें</button>
            </div>
          </div>}
        </div>
        {selectedUnit && <div className="unit-inline-toggle-row fieldwide">
          {editingUnitId === selectedUnit.id ? <div className="unit-inline-edit-form">
            <input value={unitDraft.name} onChange={(e) => setUnitDraft({ ...unitDraft, name: e.target.value })} placeholder="इकाई का नाम *" maxLength={160}/>
            <input value={unitDraft.locality} onChange={(e) => setUnitDraft({ ...unitDraft, locality: e.target.value })} placeholder="स्थानीय क्षेत्र" maxLength={120}/>
            <input value={unitDraft.district} onChange={(e) => setUnitDraft({ ...unitDraft, district: e.target.value })} placeholder="जिला" maxLength={100}/>
            <input value={unitDraft.state} onChange={(e) => setUnitDraft({ ...unitDraft, state: e.target.value })} placeholder="राज्य" maxLength={80}/>
            <div className="unit-inline-toggle-actions">
              <button type="button" className="button gold" disabled={unitBusyId === selectedUnit.id} onClick={() => void saveUnitEdit(selectedUnit.id)}>सहेजें</button>
              <button type="button" className="textbutton" onClick={() => setEditingUnitId('')}>रद्द करें</button>
            </div>
          </div> : <>
            <div>
              <b>{selectedUnit.name}</b>
              <small>{unitMetaLabel(selectedUnit)}</small>
            </div>
            <div className="unit-inline-toggle-actions">
              <button type="button" className="designation-mode-chip" onClick={() => startEditUnit(selectedUnit)}>संपादित करें</button>
              <button type="button" className={`designation-mode-chip${selectedUnit.active ? ' active' : ''}`} disabled={unitBusyId === selectedUnit.id || selectedUnit.active} onClick={() => void toggleUnitActive(selectedUnit, true)}>सक्रिय करें</button>
              <button type="button" className={`designation-mode-chip${!selectedUnit.active ? ' active' : ''}`} disabled={unitBusyId === selectedUnit.id || !selectedUnit.active} onClick={() => void toggleUnitActive(selectedUnit, false)}>निष्क्रिय करें</button>
            </div>
          </>}
        </div>}
        {(role === 'super_admin' || role === 'admin') && <>
          {!featureSchemaReady && <div className="application-approval-hint" role="status">अंतिम स्वीकृति के लिए Migration 010 लागू करें: <code>supabase/migrations/202611030010_admin_application_tools_and_public_members.sql</code></div>}
          {!hasActiveApprovalUnit(application) && <div className="application-approval-hint" role="status">
            {!units.some((entry) => entry.active)
              ? <>पहले संगठन इकाई सक्रिय करें। <a href={`/dashboard/${role}/organization`}>संगठन इकाई जोड़ें ↗</a></>
              : 'स्वीकृति से पहले सक्रिय सदस्य इकाई चुनें या ऊपर से इकाई सक्रिय करें।'}
          </div>}
          <button className="button gold" disabled={busy === application.id} onClick={() => void act(application, 'approve')}>
            अंतिम स्वीकृति करें
          </button>
          <label>अस्वीकृति कारण<input value={reason[application.id] || ''} onChange={(event) => setReason({ ...reason, [application.id]: event.target.value })}/></label>
          <button className="textbutton" disabled={busy === application.id} onClick={() => void act(application, 'reject')}>अस्वीकार करें</button>
        </>}
        {['pending_coordinator', 'pending_manager'].includes(application.approval_stage) && <button className="button outline darkoutline" disabled={busy === application.id} onClick={() => void act(application, 'advance')}>समीक्षा स्वीकार कर अगले चरण को भेजें ↗</button>}
        <button className="textbutton keep-pending-button" disabled={busy === application.id} onClick={() => void act(application, 'keep_pending')}>लंबित रखें</button>
        {application.status === 'pending' && <button type="button" className="textbutton application-delete-button" disabled={!SECURE_ADMIN_DELETIONS_ENABLED || busy === application.id} onClick={() => void deleteApplication(application)}>
          {!SECURE_ADMIN_DELETIONS_ENABLED ? 'आवेदन हटाना बंद है' : busy === application.id ? 'कार्य चल रहा है…' : 'लंबित आवेदन हटाएँ'}
        </button>}
      </div> : <div className="applicationactions">
        <button className="button gold" disabled={busy === application.id} onClick={() => void act(application, 'advance')}>समीक्षा स्वीकार कर अगले चरण को भेजें ↗</button>
        <button className="textbutton keep-pending-button" disabled={busy === application.id} onClick={() => void act(application, 'keep_pending')}>लंबित रखें</button>
      </div>}
    </article>;
    })}
    {!visibleItems.length && <p className="emptycms">इस श्रेणी में कोई आवेदन नहीं है।</p>}
  </section>;
}

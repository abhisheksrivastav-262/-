'use client';
import { useEffect, useState, type FormEvent } from 'react';

const levels = ['राष्ट्रीय', 'राज्य', 'मंडल', 'जिला', 'तहसील', 'ब्लॉक', 'ग्राम पंचायत', 'नगर पंचायत', 'नगरपालिका परिषद', 'नगर निगम', 'महानगर निगम'];

export function OrganizationManager() {
  const [units, setUnits] = useState<any[]>([]);
  const [designations, setDesignations] = useState<any[]>([]);
  const [role, setRole] = useState('');
  const [message, setMessage] = useState('');
  const [busy, setBusy] = useState(false);
  const [level, setLevel] = useState(1);
  const [editingUnitId, setEditingUnitId] = useState('');
  const [unitDraft, setUnitDraft] = useState({ name: '', state: '', district: '', locality: '' });
  const [editingDesigId, setEditingDesigId] = useState('');
  const [desigDraft, setDesigDraft] = useState('');

  async function load() {
    const [u, d] = await Promise.all([
      fetch('/api/admin/units', { cache: 'no-store' }),
      fetch('/api/admin/designations', { cache: 'no-store' }),
    ]);
    const [uj, dj] = await Promise.all([u.json(), d.json()]);
    if (u.ok) {
      setUnits(uj.units || []);
      setRole(uj.actor_role);
    } else setMessage(uj.error);
    if (d.ok) setDesignations(dj.designations || []);
  }

  useEffect(() => { void load(); }, []);

  async function createUnit(e: FormEvent<HTMLFormElement>) {
    e.preventDefault();
    const form = e.currentTarget;
    setBusy(true);
    const data = Object.fromEntries(new FormData(form).entries());
    const r = await fetch('/api/admin/units', {
      method: 'POST',
      headers: { 'content-type': 'application/json' },
      body: JSON.stringify({ ...data, level }),
    });
    const j = await r.json();
    setMessage(r.ok ? 'संगठन इकाई बना दी गई।' : j.error);
    if (r.ok) { form.reset(); await load(); }
    setBusy(false);
  }

  async function toggle(unit: any) {
    const action = unit.active ? 'निष्क्रिय' : 'सक्रिय';
    if (!window.confirm(`इकाई “${unit.name}” को ${action} करें? यह soft status change है; रिकॉर्ड नहीं मिटेगा।`)) return;
    const r = await fetch('/api/admin/units', {
      method: 'PATCH',
      headers: { 'content-type': 'application/json' },
      body: JSON.stringify({ id: unit.id, active: !unit.active }),
    });
    const j = await r.json();
    setMessage(r.ok ? 'स्थिति बदल गई।' : j.error);
    if (r.ok) await load();
  }

  async function saveUnit(unitId: string) {
    if (unitDraft.name.trim().length < 2) {
      setMessage('इकाई का नाम कम से कम 2 अक्षरों का लिखें।');
      return;
    }
    setBusy(true);
    const r = await fetch('/api/admin/units', {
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
    const j = await r.json();
    setMessage(r.ok ? 'संगठन इकाई अपडेट हो गई।' : j.error);
    if (r.ok) { setEditingUnitId(''); await load(); }
    setBusy(false);
  }

  async function addDesignation(e: FormEvent<HTMLFormElement>) {
    e.preventDefault();
    const form = e.currentTarget;
    setBusy(true);
    const name = String(new FormData(form).get('name') || '');
    const r = await fetch('/api/admin/designations', {
      method: 'POST',
      headers: { 'content-type': 'application/json' },
      body: JSON.stringify({ name }),
    });
    const j = await r.json();
    setMessage(r.ok ? 'स्वीकृत पदनाम सूची में जुड़ा।' : j.error);
    if (r.ok) { form.reset(); await load(); }
    setBusy(false);
  }

  async function saveDesignation(desigId: string) {
    if (desigDraft.trim().length < 2) {
      setMessage('पदनाम कम से कम 2 अक्षरों का लिखें।');
      return;
    }
    setBusy(true);
    const r = await fetch('/api/admin/designations', {
      method: 'PATCH',
      headers: { 'content-type': 'application/json' },
      body: JSON.stringify({ id: desigId, name: desigDraft.trim() }),
    });
    const j = await r.json();
    setMessage(r.ok ? 'पदनाम अपडेट हो गया।' : j.error);
    if (r.ok) { setEditingDesigId(''); await load(); }
    setBusy(false);
  }

  const parents = units.filter((u) => u.level === level - 1 && u.active);
  const canEdit = role === 'super_admin' || role === 'admin';

  return <section className="orgmanager">
    <div className="eyebrow dark">११ स्तर की संरचना</div>
    <h2>संगठन इकाइयाँ और स्वीकृत पदनाम</h2>
    <p>केवल ऊपर दिए गए आधिकारिक संगठन स्तर उपयोग होते हैं। कोई पदनाम स्वतः नहीं बनाया गया—Admin या Super Admin समिति द्वारा स्वीकृत नाम दर्ज व संपादित कर सकता है।</p>
    {message && <p className="status">{message}</p>}
    <details className="invitepanel">
      <summary>संगठन इकाई जोड़ें</summary>
      <form className="form inviteform" onSubmit={createUnit}>
        <label>संगठन स्तर<select value={level} onChange={(e) => setLevel(Number(e.target.value))}>{levels.map((x, i) => <option key={i + 1} value={i + 1}>{i + 1}. {x}</option>)}</select></label>
        <label>इकाई का नाम<input name="name" required minLength={2} maxLength={160}/></label>
        {level > 1 && <label>Parent इकाई<select name="parent_id" required><option value="">Parent चुनें</option>{parents.map((p) => <option value={p.id} key={p.id}>{p.name}{p.district ? ` · ${p.district}` : ''}</option>)}</select></label>}
        <label>राज्य<input name="state" maxLength={80}/></label>
        <label>जिला<input name="district" maxLength={100}/></label>
        <label>स्थानीय क्षेत्र<input name="locality" maxLength={120}/></label>
        <button className="button gold" disabled={busy || (level > 1 && parents.length === 0)}>इकाई जोड़ें ↗</button>
        {level > 1 && parents.length === 0 && <small className="fieldwide">पहले पिछले स्तर की सक्रिय parent इकाई बनाएँ।</small>}
      </form>
    </details>
    <div className="orgunitlist">
      {units.map((u) => <article className="orgunitrow" key={u.id}>
        <span className="unitbadge">{u.level}</span>
        {editingUnitId === u.id ? <div className="unit-inline-edit-form">
          <input value={unitDraft.name} onChange={(e) => setUnitDraft({ ...unitDraft, name: e.target.value })} placeholder="इकाई का नाम *" maxLength={160}/>
          <input value={unitDraft.locality} onChange={(e) => setUnitDraft({ ...unitDraft, locality: e.target.value })} placeholder="स्थानीय क्षेत्र" maxLength={120}/>
          <input value={unitDraft.district} onChange={(e) => setUnitDraft({ ...unitDraft, district: e.target.value })} placeholder="जिला" maxLength={100}/>
          <input value={unitDraft.state} onChange={(e) => setUnitDraft({ ...unitDraft, state: e.target.value })} placeholder="राज्य" maxLength={80}/>
          <div className="unit-inline-toggle-actions">
            <button type="button" className="button gold" disabled={busy} onClick={() => void saveUnit(u.id)}>सहेजें</button>
            <button type="button" className="textbutton" onClick={() => setEditingUnitId('')}>रद्द करें</button>
          </div>
        </div> : <>
          <div>
            <b>{u.name}</b>
            <small>{levels[u.level - 1]} · {[u.locality, u.district, u.state].filter(Boolean).join(', ') || 'स्थान निर्धारित नहीं'} · {u.active ? 'सक्रिय' : 'निष्क्रिय'}</small>
          </div>
          {canEdit && <div className="unit-inline-toggle-actions">
            <button type="button" className="textbutton" onClick={() => { setEditingUnitId(u.id); setUnitDraft({ name: u.name || '', state: u.state || '', district: u.district || '', locality: u.locality || '' }); }}>संपादित करें</button>
            <button type="button" className="textbutton" onClick={() => toggle(u)}>{u.active ? 'निष्क्रिय करें' : 'सक्रिय करें'}</button>
          </div>}
        </>}
      </article>)}
      {!units.length && <p className="emptycms">संगठन में अभी कोई इकाई दर्ज नहीं है। आधिकारिक इकाइयों को parent क्रम से जोड़ें।</p>}
    </div>
    <section className="designationarea">
      <h3>पदनाम</h3>
      <p>यह सूची समिति द्वारा दर्ज वास्तविक/स्वीकृत पदनामों से आती है।</p>
      <div className="designationchips">
        {designations.map((d) => editingDesigId === d.id
          ? <span key={d.id} className="designation-chip-edit">
              <input value={desigDraft} onChange={(e) => setDesigDraft(e.target.value)} maxLength={100}/>
              <button type="button" className="textbutton" disabled={busy} onClick={() => void saveDesignation(d.id)}>सहेजें</button>
              <button type="button" className="textbutton" onClick={() => setEditingDesigId('')}>रद्द करें</button>
            </span>
          : <span key={d.id}>{d.name}{canEdit && <button type="button" className="textbutton" onClick={() => { setEditingDesigId(d.id); setDesigDraft(d.name); }}> ✎</button>}</span>)}
        {!designations.length && <small>अभी कोई स्वीकृत पदनाम दर्ज नहीं है।</small>}
      </div>
      {canEdit && <form className="designationform" onSubmit={addDesignation}>
        <label>स्वीकृत पदनाम<input name="name" required minLength={2} maxLength={100} placeholder="समिति का अनुमोदित पदनाम"/></label>
        <button className="button gold" disabled={busy}>पदनाम जोड़ें</button>
      </form>}
    </section>
  </section>;
}

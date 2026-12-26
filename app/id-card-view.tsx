'use client';

import { useEffect, useState } from 'react';
import { QRCodeSVG } from 'qrcode.react';
import { DesignationApprovalControl, mergeDesignationOption } from './designation-approval-control';
import type { PublicMembershipStatus } from './id-card-domain';

export type MembershipCard = {
  id: string;
  member_id: string;
  full_name: string;
  mobile: string;
  address: string | null;
  membership_no: string;
  member_status: string;
  designation: string | null;
  unit: string | null;
  unit_location: string | null;
  photo_url: string | null;
  issued_at: string;
  valid_until: string | null;
  status: PublicMembershipStatus;
  qr_image_url: string;
};

function displayDate(value: string | null) {
  if (!value) return 'सदस्यता सक्रिय रहने तक';
  const date = new Date(value.length === 10 ? `${value}T00:00:00` : value);
  return Number.isNaN(date.getTime()) ? '—' : date.toLocaleDateString('hi-IN');
}

function statusClass(status: PublicMembershipStatus) {
  return `member-card-status status-${status.toLowerCase()}`;
}

function printCardElement(element: HTMLElement, title: string) {
  const printWindow = window.open('', '_blank');
  if (!printWindow) {
    document.body.classList.add('printing-member-id-card');
    window.addEventListener('afterprint', () => document.body.classList.remove('printing-member-id-card'), { once: true });
    window.print();
    return;
  }

  const cardContent = element.querySelector<HTMLElement>('.member-id-card-pair') || element;
  const printStyles = `<style>
    @page{size:175.2mm 54mm;margin:0}
    *{box-sizing:border-box}html,body{width:175.2mm;height:54mm;min-width:0;margin:0;padding:0;background:#fff;color:#142f46;font-family:Arial,"Noto Serif Devanagari",serif}
    body{display:grid;place-items:center;overflow:hidden}.member-id-card-pair{display:grid;grid-template-columns:85.6mm 85.6mm;gap:4mm;align-items:center;justify-content:center;width:175.2mm;height:54mm;margin:0}
    .member-id-card-side{position:relative;isolation:isolate;overflow:hidden;width:85.6mm;height:54mm;margin:0;border:1px solid #d6dce0;border-top:1mm solid #d58a3a;border-radius:2mm;background:#fff;box-shadow:0 1mm 3mm #112a3c25;font-family:Arial,"Noto Serif Devanagari",serif;-webkit-print-color-adjust:exact;print-color-adjust:exact}
    .member-id-card-side:after{position:absolute;z-index:-1;right:-14mm;bottom:-27mm;width:55mm;height:55mm;border:1px solid #d8af7052;border-radius:50%;content:""}
    .member-id-card-front{display:grid;grid-template-rows:27% 1fr 8%}.member-card-header{display:flex;align-items:center;gap:2mm;padding:1.5mm 3mm;background:linear-gradient(105deg,#102a42,#1b415b);color:#fff}.member-card-header>img{flex:0 0 auto;width:9mm;height:9mm;border:1px solid #d8af70;border-radius:50%;background:#fff}.member-card-header>div{display:grid;min-width:0;line-height:1.2}.member-card-header b{font-size:2.7mm;font-weight:600}.member-card-header small{margin-top:.5mm;color:#e9c37e;font-size:2mm}.member-card-front-label{align-self:flex-start;margin-left:auto;padding:1mm 1.5mm;border:1px solid #e6bd7b8c;color:#f2d6a5;font-size:1.8mm;white-space:nowrap}
    .member-card-front-body{display:grid;grid-template-columns:25% 1fr;gap:3mm;min-height:0;padding:2mm 3mm 1mm;align-items:center}.member-card-photo{width:100%;height:94%;overflow:hidden;border:1px solid #e6e1d7;background:#f3f0e8}.member-card-photo>img{display:block;width:100%;height:100%;object-fit:cover}.member-card-photo-fallback{display:grid;width:100%;height:100%;place-content:center;justify-items:center;color:#8b7753}.member-card-photo-fallback span{font-size:8mm}.member-card-photo-fallback small{font-size:2mm}.member-card-person{min-width:0}.member-card-person h2{overflow:hidden;margin:1mm 0;color:#132f50;font-family:Georgia,"Noto Serif Devanagari",serif;font-size:4mm;font-weight:600;line-height:1.3;text-overflow:ellipsis;white-space:nowrap}.member-card-number-panel{display:grid;gap:.5mm;width:max-content;max-width:100%;padding:1mm 2mm;border-left:1mm solid #c87932;background:#fbf4e8}.member-card-number-label{margin:0;color:#73818a;font-size:1.7mm;letter-spacing:.1mm}.member-card-number{color:#a45b27;font-size:2.7mm;letter-spacing:.1mm}.member-card-fields{display:grid;grid-template-columns:1fr 1fr;gap:1mm 2mm;margin-top:1.5mm}.member-card-fields p,.member-card-back-details p{display:grid;gap:.4mm;min-width:0;margin:0}.member-card-fields p:first-child{grid-column:1/-1}.member-card-fields small,.member-card-back-details small{color:#75828a;font-size:1.7mm;text-transform:uppercase}.member-card-fields b,.member-card-back-details b{overflow:hidden;color:#253c4c;font-size:2mm;font-weight:600;text-overflow:ellipsis;white-space:nowrap}
    .member-card-front-footer{display:flex;align-items:center;justify-content:space-between;gap:2mm;padding:0 3mm;background:#f4f0e7;color:#65737d;font-size:1.8mm}.member-card-status{display:inline-flex;align-items:center;gap:1mm;width:max-content;padding:.7mm 1.5mm;border:1px solid #d8e9db;background:#f0f7f1;color:#27623b;font-size:2mm}.member-card-status i{width:1.5mm;height:1.5mm;border-radius:50%;background:currentColor}.status-suspended{border-color:#f0d1a7;background:#fff7e8;color:#905719}.status-inactive{border-color:#e5d8bc;background:#f7f3e9;color:#716044}.status-invalid{border-color:#edc6c1;background:#fff1ef;color:#9b3d36}.member-card-person>.member-card-status{padding:.6mm 1.2mm;font-size:1.8mm}
    .member-id-card-back{display:grid;grid-template-rows:22% 1fr auto 9%;padding:0 3mm 1.5mm;background:linear-gradient(135deg,#fff 0%,#fff 60%,#f5f1e8 100%)}.member-card-back-header{display:flex;align-items:center;justify-content:space-between;margin:0 -3mm;padding:1.5mm 3mm;background:#112c43;color:#fff}.member-card-back-header>div{display:grid;gap:.5mm}.member-card-back-header b{font-size:2.8mm;font-weight:600}.member-card-back-header small{color:#e5c38e;font-size:1.8mm}.member-card-back-header>span{color:#e5c38e;font-size:2.5mm;font-weight:700;letter-spacing:.4mm}.member-card-back-body{display:grid;grid-template-columns:35% 1fr;gap:2mm;align-items:center;padding:.5mm 0}.member-card-qr{display:grid;place-items:center;width:100%;aspect-ratio:1;padding:1mm;border:1px solid #e4dfd3;background:#fff}.member-card-qr img,.member-card-qr svg{display:block;width:100%;height:100%;object-fit:contain}.member-card-back-details{display:grid;gap:1mm}.member-card-back-details .member-card-status{padding:.5mm 1mm;font-size:1.8mm}.member-card-verify-url{overflow-wrap:anywhere;margin-top:.3mm;color:#72808b;font-size:1.7mm;line-height:1.3}.member-card-back-note{padding:1mm 1.5mm;border-left:.6mm solid #d58a3a;background:#f8f5ed;color:#697680;font-size:1.7mm;line-height:1.5}.member-card-back-footer{display:flex;align-items:flex-end;justify-content:space-between;gap:2mm;color:#445d6d;font-size:1.8mm;font-weight:600}.member-card-back-footer span:last-child{font-family:Arial,sans-serif;font-size:1.7mm}
    .member-card-fields b,.member-card-back-details b{overflow:visible;text-overflow:clip;white-space:normal;overflow-wrap:anywhere;line-height:1.25}
    .member-card-person{align-self:center}.member-card-person h2{white-space:normal;overflow-wrap:anywhere;line-height:1.15;font-size:3.5mm;margin:.6mm 0}
    .member-card-fields{grid-template-columns:minmax(0,1fr);gap:.6mm;margin-top:1mm}
    .member-card-front-body{padding:1mm 3mm;gap:2mm}
    .member-card-back-body{grid-template-columns:29% minmax(0,1fr);gap:1.5mm;min-height:0}
    .member-card-back-details{min-width:0;gap:.6mm;align-content:center}
    .member-card-back-details b{font-size:1.8mm}
    .member-card-back-note{font-size:1.5mm;line-height:1.25;padding:.6mm 1mm}
  </style>`;
  printWindow.document.open();
  printWindow.document.write(`<!doctype html><html><head><meta charset="utf-8"><meta name="viewport" content="width=device-width,initial-scale=1"><base href="${window.location.origin}/"><title>${title.replace(/[<&>]/g, '')}</title>${printStyles}</head><body></body></html>`);
  printWindow.document.close();
  printWindow.document.body.appendChild(printWindow.document.importNode(cardContent, true));

  const runPrint = async () => {
    await Promise.all(Array.from(printWindow.document.images).map((image) => image.decode().catch(() => undefined)));
    await printWindow.document.fonts?.ready;
    printWindow.focus();
    window.setTimeout(() => printWindow.print(), 250);
  };
  if (printWindow.document.readyState === 'complete') void runPrint();
  else printWindow.addEventListener('load', () => { void runPrint(); }, { once: true });
}

export function MembershipIDCard({ card, canReissue = false, onClose, onReissued }: {
  card: MembershipCard;
  canReissue?: boolean;
  onClose?: () => void;
  onReissued?: () => void;
}) {
  const [message, setMessage] = useState('');
  const [qrFallback, setQrFallback] = useState(false);

  useEffect(() => {
    setQrFallback(false);
  }, [card.qr_image_url]);

  function printCard() {
    const safeNumber = card.membership_no.replace(/[^a-z0-9-]/gi, '-');
    const cardElement = document.querySelector<HTMLElement>('.member-id-card-printable');
    if (cardElement) printCardElement(cardElement, `ABVDS-ID-${safeNumber}`);
  }

  async function reissueCard() {
    const button = document.activeElement instanceof HTMLButtonElement ? document.activeElement : null;
    if (button) button.disabled = true;
    setMessage('ID Card दोबारा जारी हो रहा है…');
    try {
      const response = await fetch(`/api/admin/members/${card.member_id}/id-card`, { method: 'POST' });
      const result = await response.json();
      if (!response.ok) throw new Error(result.error || 'ID Card दोबारा जारी नहीं हुआ।');
      setMessage('ID Card फिर से जारी हुआ। पुराना QR बंद कर दिया गया है; सदस्यता संख्या वही है।');
      onReissued?.();
    } catch (error) {
      setMessage(error instanceof Error ? error.message : 'ID Card दोबारा जारी नहीं हुआ।');
    } finally {
      if (button) button.disabled = false;
    }
  }

  return <section className="member-id-card-printable" aria-label={`सदस्य ID Card ${card.membership_no}`}>
    <div className="member-id-card-toolbar">
      <div><span className={statusClass(card.status)}><i aria-hidden="true"/> {card.status}</span><span className="member-card-toolbar-number">{card.membership_no}</span></div>
      <div className="member-id-card-controls">
        {canReissue && <button className="button outline darkoutline" type="button" onClick={() => void reissueCard()}>ID Card दोबारा जारी करें</button>}
        <button className="button gold" type="button" onClick={printCard}>PDF डाउनलोड करें</button>
        <button className="button outline darkoutline" type="button" onClick={printCard}>प्रिंट करें</button>
        {onClose && <button className="member-card-close" type="button" onClick={onClose} aria-label="बंद करें">×</button>}
      </div>
      <small className="member-card-print-hint">PDF या प्रिंट के लिए “Save as PDF” चुनें। Front और back एक ही landscape पेज पर साथ में होंगे।</small>
      {message && <small className="member-card-action-message" role="status">{message}</small>}
    </div>

    <div className="member-id-card-pair">
      <article className="member-id-card-side member-id-card-front">
        <header className="member-card-header">
          <img src="/images/abvds-logo.png" alt="समिति का आधिकारिक लोगो"/>
          <div><b>अखिल भारतीय वैदिक धर्म संरक्षक समिति</b><small>सत्यं वद। धर्मं चर।</small><small className="member-card-address">मुख्य कार्यालय: मुखिया गली, भूपतवाला, हरिद्वार, उत्तराखंड - 249410</small></div>
          <span className="member-card-front-label">सदस्य परिचय पत्र</span>
        </header>
        <div className="member-card-front-body">
          <div className="member-card-photo">
            {card.photo_url ? <img src={card.photo_url} alt={`${card.full_name} की पासपोर्ट फोटो`} referrerPolicy="no-referrer"/> : <div className="member-card-photo-fallback"><span aria-hidden="true">ॐ</span><small>सदस्य फोटो</small></div>}
          </div>
          <div className="member-card-person">
            <span className={statusClass(card.status)}><i aria-hidden="true"/> {card.status}</span>
            <h2>{card.full_name}</h2>
            <div className="member-card-number-panel"><p className="member-card-number-label">सदस्यता संख्या / MEMBERSHIP NO.</p><strong className="member-card-number">{card.membership_no}</strong></div>
            <div className="member-card-fields">
              <p><small>पदनाम</small><b>{card.designation || 'सदस्य'}</b></p>
              <p><small>मोबाइल</small><b>{card.mobile || '—'}</b></p>
            </div>
          </div>
        </div>
        <footer className="member-card-front-footer"><span>सत्यं वद। धर्मं चर।</span><span>आधिकारिक सदस्य पहचान पत्र</span></footer>
      </article>

      <article className="member-id-card-side member-id-card-back">
        <header className="member-card-back-header"><div><b>सदस्यता सत्यापन</b><small>QR scan करके वर्तमान स्थिति देखें</small></div><span>ABVDS</span></header>
        <div className="member-card-back-body">
          <div className="member-card-qr">
            {qrFallback
              ? <QRCodeSVG value="https://www.vdssamiti.com/members" size={118} level="Q" includeMargin title="ABVDS membership directory"/>
              : <img src={card.qr_image_url} width="118" height="118" alt={`सदस्यता सत्यापन QR ${card.membership_no}`} referrerPolicy="same-origin" onError={() => setQrFallback(true)}/>}
          </div>
          <div className="member-card-back-details">
            <p><small>जारी होने की तिथि</small><b>{displayDate(card.issued_at)}</b></p>
            <p><small>वैधता</small><b>{displayDate(card.valid_until)}</b></p>
            <p><small>वर्तमान स्थिति</small><b className={statusClass(card.status)}><i aria-hidden="true"/> {card.status}</b></p>
            <p className="member-card-verify-url">www.vdssamiti.com/verify</p>
            <p className="member-card-person-address" style={{ overflowWrap: 'anywhere', fontSize: '1.8mm', lineHeight: 1.2, margin: 0 }}><small>सदस्य का पता</small><b>{card.address || '—'}</b></p>
          </div>
        </div>
        <div className="member-card-back-note">यह कार्ड समिति की संपत्ति है। QR Code में व्यक्तिगत विवरण नहीं है। सत्यापन के लिए आधिकारिक वेबसाइट का उपयोग करें।<br/>मुख्य कार्यालय: मुखिया गली, भूपतवाला, हरिद्वार, उत्तराखंड - 249410</div>
        <footer className="member-card-back-footer"><span>सत्यं वद। धर्मं चर।</span><span>www.vdssamiti.com</span></footer>
      </article>
    </div>
  </section>;
}

export function MemberIDCardDashboard() {
  const [card, setCard] = useState<MembershipCard | null>(null);
  const [message, setMessage] = useState('');
  const [loading, setLoading] = useState(true);

  useEffect(() => {
    let active = true;
    fetch('/api/member/id-card', { cache: 'no-store' })
      .then(async (response) => {
        const result = await response.json();
        if (!response.ok) throw new Error(result.error || 'ID Card उपलब्ध नहीं है।');
        if (active) setCard(result.card);
      })
      .catch((error) => { if (active) setMessage(error instanceof Error ? error.message : 'ID Card लोड नहीं हुआ।'); })
      .finally(() => { if (active) setLoading(false); });
    return () => { active = false; };
  }, []);

  return <section className="member-card-dashboard">
    <div className="eyebrow dark">डिजिटल सदस्य पहचान</div>
    <h2>आपका Membership ID Card</h2>
    <p>यह कार्ड अंतिम स्वीकृत सदस्यता और पहले से जारी सदस्यता संख्या से जुड़ा है। QR scan पर वर्तमान स्थिति दिखाई देगी।</p>
    {loading ? <p className="status">ID Card लोड हो रहा है…</p>
      : card ? <MembershipIDCard card={card}/>
        : <div className="member-card-unavailable" role="status"><span aria-hidden="true">▣</span><div><b>ID Card अभी उपलब्ध नहीं है</b><p>{message || 'अंतिम स्वीकृति के बाद कार्ड जारी होगा।'}</p></div></div>}
  </section>;
}

type AdminCardRow = {
  member_id: string;
  full_name: string;
  membership_no: string | null;
  member_status: string;
  has_card?: boolean;
  designation: string | null;
  unit: string | null;
  valid_until: string | null;
  status: PublicMembershipStatus;
  public_directory: boolean;
  public_photo: boolean;
  public_directory_consent: boolean;
  public_photo_consent: boolean;
  has_photo: boolean;
};

export type AdminApplicationCandidate = {
  id: string;
  full_name: string;
  parent_name: string | null;
  date_of_birth: string | null;
  gender: string | null;
  occupation: string | null;
  education: string | null;
  message: string | null;
  mobile: string;
  email: string;
  state: string | null;
  district: string | null;
  tehsil: string | null;
  block: string | null;
  address_line1: string | null;
  address_line2: string | null;
  pincode: string | null;
  referrer_name: string | null;
  referrer_member_no: string | null;
  requested_membership_no: string | null;
  approval_stage: string;
  assigned_unit_id: string | null;
  assigned_unit: { name: string; district: string | null; state: string | null } | null;
  has_photo: boolean;
  application_reference: string;
};

function applicationValue(value: string | null | undefined) {
  return value?.trim() || '—';
}

function applicationStageLabel(stage: string | null | undefined) {
  switch (stage) {
    case 'pending_coordinator': return 'समन्वयक समीक्षा';
    case 'pending_manager': return 'प्रबंधक समीक्षा';
    case 'pending_admin': return 'अंतिम Admin समीक्षा';
    default: return 'समीक्षा लंबित';
  }
}

function applicationDate(value: string | null) {
  if (!value) return '—';
  const parsed = new Date(`${value.slice(0, 10)}T00:00:00`);
  return Number.isNaN(parsed.getTime()) ? '—' : parsed.toLocaleDateString('hi-IN');
}

export function ApplicantIDCardPreview({ application, photoUrl, designation, onClose }: {
  application: AdminApplicationCandidate;
  photoUrl: string;
  designation: string;
  onClose: () => void;
}) {
  function printPreview() {
    const previewElement = document.querySelector<HTMLElement>('.application-id-card-preview');
    if (previewElement) printCardElement(previewElement, `ABVDS-APPLICATION-${application.application_reference}`);
  }

  const address = [application.address_line1, application.address_line2, application.block, application.tehsil, application.district, application.state, application.pincode]
    .filter(Boolean).join(', ') || '—';

  return <div className="id-card-modal" role="presentation" onMouseDown={(event) => { if (event.target === event.currentTarget) onClose(); }}>
    <div role="dialog" aria-modal="true" aria-label={`${application.full_name} का आवेदन ID Card preview`}>
      <section className="member-id-card-printable application-id-card-preview" aria-label="अस्थायी आवेदन पहचान preview">
        <div className="member-id-card-toolbar">
          <div><span className="member-card-status status-inactive"><i aria-hidden="true"/> आवेदन लंबित</span><span className="member-card-toolbar-number">आधिकारिक सदस्यता कार्ड नहीं</span></div>
          <div className="member-id-card-controls">
            <button className="button gold" type="button" onClick={printPreview}>PDF सेव / प्रिंट करें</button>
            <button className="button outline darkoutline" type="button" onClick={printPreview}>प्रिंट करें</button>
            <button className="member-card-close" type="button" onClick={onClose} aria-label="बंद करें">×</button>
          </div>
          <small className="member-card-print-hint">“Save as PDF” चुनें; front और back एक landscape पेज पर साथ आएँगे। यह आवेदन preview है, आधिकारिक Membership ID नहीं।</small>
        </div>
        <div className="member-id-card-pair">
          <article className="member-id-card-side member-id-card-front">
            <header className="member-card-header">
              <img src="/images/abvds-logo.png" alt="समिति का आधिकारिक लोगो"/>
              <div><b>अखिल भारतीय वैदिक धर्म संरक्षक समिति</b><small>सत्यं वद। धर्मं चर।</small><small className="member-card-address">मुख्य कार्यालय: मुखिया गली, भूपतवाला, हरिद्वार, उत्तराखंड - 249410</small></div>
              <span className="member-card-front-label">आवेदन preview</span>
            </header>
            <div className="member-card-front-body">
              <div className="member-card-photo">{photoUrl ? <img src={photoUrl} alt={`${application.full_name} की आवेदन फोटो`} referrerPolicy="no-referrer"/> : <div className="member-card-photo-fallback"><span aria-hidden="true">ॐ</span><small>आवेदन फोटो</small></div>}</div>
              <div className="member-card-person">
                <span className="member-card-status status-inactive"><i aria-hidden="true"/> आवेदन लंबित</span>
                <h2>{application.full_name}</h2>
                <p className="member-card-number-label">आवेदन संदर्भ</p>
                <strong className="member-card-number">{application.application_reference}</strong>
                <div className="member-card-fields">
                  <p><small>पिता / माता / गुरु</small><b>{application.parent_name || '—'}</b></p>
                  <p><small>इच्छित पद</small><b>{designation || 'सदस्य'}</b></p>
                  <p><small>जन्म तिथि</small><b>{applicationDate(application.date_of_birth)}</b></p>
                  <p><small>मोबाइल</small><b>{application.mobile}</b></p>
                </div>
              </div>
            </div>
            <footer className="member-card-front-footer"><span>अंतिम स्वीकृति के बाद ही सदस्य ID बनेगी</span><span>आवेदन पूर्वावलोकन</span></footer>
          </article>
          <article className="member-id-card-side member-id-card-back applicant-preview-back">
            <header className="member-card-back-header"><div><b>आवेदन विवरण</b><small>केवल समिति की आंतरिक समीक्षा हेतु</small></div><span>ABVDS</span></header>
            <div className="applicant-preview-details">
              <p><small>ईमेल</small><b>{application.email || '—'}</b></p>
              <p><small>लिंग</small><b>{{ male: 'पुरुष', female: 'महिला', other: 'अन्य', prefer_not_to_say: 'बताना नहीं चाहते' }[application.gender || ''] || '—'}</b></p>
              <p><small>व्यवसाय / शिक्षा</small><b>{[application.occupation, application.education].filter(Boolean).join(' · ') || '—'}</b></p>
              <p className="applicant-preview-address"><small>पता</small><b>{address}</b></p>
              <p><small>संदर्भ देने वाला</small><b>{application.referrer_name || '—'}{application.referrer_member_no ? ` · ${application.referrer_member_no}` : ''}</b></p>
            </div>
            <div className="member-card-back-note">यह आवेदन preview है, Membership ID नहीं। सदस्यता संख्या और QR केवल अंतिम स्वीकृति तथा सदस्यता जारी होने के बाद मिलेंगे।</div>
            <footer className="member-card-back-footer"><span>मुख्य कार्यालय: हरिद्वार, उत्तराखंड - 249410</span><span>vdssamiti.com</span></footer>
          </article>
        </div>
      </section>
    </div>
  </div>;
}

export function AdminIDCardManager() {
  const [cards, setCards] = useState<AdminCardRow[]>([]);
  const [applications, setApplications] = useState<AdminApplicationCandidate[]>([]);
  const [selectedApplication, setSelectedApplication] = useState<AdminApplicationCandidate | null>(null);
  const [applicationPhotoUrl, setApplicationPhotoUrl] = useState('');
  const [applicationPhotoMessage, setApplicationPhotoMessage] = useState('');
  const [applicationPhotoLoading, setApplicationPhotoLoading] = useState(false);
  const [candidateChoice, setCandidateChoice] = useState('');
  const [approvalUnits, setApprovalUnits] = useState<{ id: string; name: string; state: string | null; district: string | null; active: boolean }[]>([]);
  const [approvalDesignations, setApprovalDesignations] = useState<{ id: string; name: string }[]>([]);
  const [approvalUnitId, setApprovalUnitId] = useState('');
  const [approvalDesignationId, setApprovalDesignationId] = useState('');
  const [approvalOptionsLoading, setApprovalOptionsLoading] = useState(false);
  const [approvingAndGenerating, setApprovingAndGenerating] = useState(false);
  const [approvalMessage, setApprovalMessage] = useState('');
  const [actorRole, setActorRole] = useState('');
  const [applicationPreviewVisible, setApplicationPreviewVisible] = useState(false);
  const [selected, setSelected] = useState<MembershipCard | null>(null);
  const [query, setQuery] = useState('');
  const [filter, setFilter] = useState('all');
  const [message, setMessage] = useState('');
  const [loading, setLoading] = useState(true);

  async function load() {
    setMessage('');
    try {
      const [response, applicationResponse] = await Promise.all([
        fetch('/api/admin/id-cards', { cache: 'no-store' }),
        fetch('/api/admin/applications', { cache: 'no-store' }),
      ]);
      const [result, applicationResult] = await Promise.all([response.json(), applicationResponse.json()]);
      if (!response.ok) throw new Error(result.error || 'ID Card सूची लोड नहीं हुई।');
      setCards(result.cards || []);
      if (applicationResponse.ok) {
        setApplications((applicationResult.applications || []).filter((item: { status?: string }) => !item.status || item.status === 'pending'));
        setActorRole(applicationResult.actor_role || '');
      } else {
        setApplications([]);
        setActorRole('');
      }
    } catch (error) {
      setMessage(error instanceof Error ? error.message : 'ID Card सूची उपलब्ध नहीं है।');
    } finally {
      setLoading(false);
    }
  }

  useEffect(() => {
    void load().then(() => {
      if (typeof window === 'undefined') return;
      const memberParam = new URLSearchParams(window.location.search).get('member');
      if (memberParam) {
        setCandidateChoice(`member:${memberParam}`);
        void openCard(memberParam);
      }
    });
  }, []);

  async function openCard(memberId: string): Promise<boolean> {
    setMessage('');
    try {
      const response = await fetch(`/api/admin/members/${memberId}/id-card`, { cache: 'no-store' });
      const result = await response.json();
      if (!response.ok) throw new Error(result.error || 'ID Card नहीं खुला।');
      setSelected(result.card);
      return true;
    } catch (error) {
      setMessage(error instanceof Error ? error.message : 'ID Card नहीं खुला।');
      return false;
    }
  }

  async function chooseCandidate(value: string) {
    setCandidateChoice(value);
    setSelectedApplication(null);
    setApplicationPhotoUrl('');
    setApplicationPhotoMessage('');
    setApprovalMessage('');
    setApplicationPreviewVisible(false);
    setApprovalUnits([]);
    setApprovalDesignations([]);
    setApprovalUnitId('');
    setApprovalDesignationId('');
    if (!value) return;
    if (value.startsWith('member:')) {
      const memberId = value.slice('member:'.length);
      const matched = cards.find((card) => card.member_id === memberId);
      if (matched) {
        await generateOrOpenCard(matched);
      } else {
        await openCard(memberId);
      }
      return;
    }

    const applicationId = value.slice('application:'.length);
    const application = applications.find((item) => item.id === applicationId);
    if (!application) {
      setApplicationPhotoMessage('यह आवेदन सूची में उपलब्ध नहीं है। सूची Refresh करें।');
      return;
    }
    setSelectedApplication(application);
    setApprovalUnitId(application.assigned_unit_id || '');
    setApprovalOptionsLoading(true);
    try {
      const [unitsResponse, designationsResponse] = await Promise.all([
        fetch('/api/admin/units', { cache: 'no-store' }),
        fetch('/api/admin/designations', { cache: 'no-store' }),
      ]);
      const [unitsResult, designationsResult] = await Promise.all([unitsResponse.json(), designationsResponse.json()]);
      if (!unitsResponse.ok) throw new Error(unitsResult.error || 'सक्रिय संगठन इकाइयाँ उपलब्ध नहीं हैं।');
      if (!designationsResponse.ok) throw new Error(designationsResult.error || 'पदनाम उपलब्ध नहीं हैं।');
      const activeUnits = (unitsResult.units || []).filter((unit: { active?: boolean }) => unit.active === true);
      setApprovalUnits(activeUnits);
      setApprovalDesignations(designationsResult.designations || []);
      if (!activeUnits.length) setApprovalMessage('कोई सक्रिय संगठन इकाई नहीं है। पहले सक्रिय इकाई बनाएँ।');
    } catch (error) {
      setApprovalMessage(error instanceof Error ? error.message : 'स्वीकृति विकल्प लोड नहीं हुए।');
    } finally {
      setApprovalOptionsLoading(false);
    }
    if (!application.has_photo) return;
    setApplicationPhotoLoading(true);
    try {
      const response = await fetch(`/api/admin/applications/${application.id}/photo`, { cache: 'no-store' });
      const result = await response.json();
      if (!response.ok) throw new Error(result.error || 'आवेदन की निजी फोटो उपलब्ध नहीं हुई।');
      setApplicationPhotoUrl(result.photo_url);
    } catch (error) {
      setApplicationPhotoMessage(error instanceof Error ? error.message : 'आवेदन की फोटो नहीं खुली।');
    } finally {
      setApplicationPhotoLoading(false);
    }
  }

  async function approveAndGenerateCard() {
    if (!selectedApplication || !['pending_admin', 'pending_coordinator', 'pending_manager'].includes(selectedApplication.approval_stage)) return;
    const directSuperAdminApproval = selectedApplication.approval_stage !== 'pending_admin';
    if (directSuperAdminApproval && actorRole !== 'super_admin') {
      setApprovalMessage('Coordinator/Manager चरण छोड़कर अंतिम approval केवल Super Admin कर सकता है।');
      return;
    }
    if (!approvalUnitId) {
      setApprovalMessage('अंतिम स्वीकृति से पहले सक्रिय संगठन इकाई चुनें।');
      return;
    }
    const confirmed = window.confirm(
      directSuperAdminApproval
        ? 'यह आवेदन Coordinator/Manager चरण छोड़कर सीधे अंतिम रूप से स्वीकृत होगा। चरण छोड़ने का audit record बनेगा, सदस्य खाता आमंत्रित/लिंक होगा और स्वीकृति के बाद ID Card जारी होगा। क्या जारी रखें?'
        : 'यह आवेदन अंतिम रूप से स्वीकृत होगा। सदस्य खाता आमंत्रित/लिंक किया जाएगा और स्वीकृति के बाद ID Card जारी होगा। क्या जारी रखें?',
    );
    if (!confirmed) return;

    setApprovingAndGenerating(true);
    setApprovalMessage('अंतिम स्वीकृति और ID Card जारी करने की प्रक्रिया चल रही है…');
    try {
      const response = await fetch('/api/admin/applications', {
        method: 'POST',
        headers: { 'content-type': 'application/json' },
        body: JSON.stringify({
          application_id: selectedApplication.id,
          action: 'approve',
          unit_id: approvalUnitId,
          designation_id: approvalDesignationId || null,
        }),
      });
      const result = await response.json();
      if (!response.ok) throw new Error(result.error || 'आवेदन स्वीकृत नहीं हुआ।');

      const approvedMemberId = typeof result.member_id === 'string' ? result.member_id : '';
      setSelectedApplication(null);
      setCandidateChoice('');
      setApprovalMessage('आवेदन स्वीकृत हो गया। जारी ID Card खोल रहे हैं…');
      await load();
      if (approvedMemberId) {
        const cardOpened = await openCard(approvedMemberId);
        if (!cardOpened) {
          setMessage('आवेदन स्वीकृत हुआ, लेकिन ID Card अभी नहीं खुला। जाँचें कि approved-member card issuance migration और trigger लागू हैं।');
        }
      }
    } catch (error) {
      const failureMessage = error instanceof Error ? error.message : 'स्वीकृति या ID Card जारी नहीं हुआ।';
      setApprovalMessage(failureMessage);
      // Keep a printable application identity preview available when final
      // approval is blocked by Auth email delivery. This preview is expressly
      // not a membership ID and never receives a membership number or QR.
      setApplicationPreviewVisible(true);
    } finally {
      setApprovingAndGenerating(false);
    }
  }

  async function generateOrOpenCard(item: AdminCardRow) {
    if (item.has_card !== false) {
      await openCard(item.member_id);
      return;
    }
    setMessage('ID Card जारी किया जा रहा है…');
    try {
      const response = await fetch(`/api/admin/members/${item.member_id}/id-card`, { method: 'POST' });
      const result = await response.json();
      if (!response.ok) throw new Error(result.error || 'ID Card जारी नहीं हुआ।');
      await load();
      await openCard(item.member_id);
    } catch (error) {
      setMessage(error instanceof Error ? error.message : 'ID Card जारी नहीं हुआ।');
    }
  }

  async function advanceApplicationReview() {
    if (!selectedApplication || !['pending_coordinator', 'pending_manager'].includes(selectedApplication.approval_stage)) return;
    if (!['super_admin', 'admin'].includes(actorRole)) {
      setApprovalMessage('इस चरण को आगे भेजने की अनुमति केवल अधिकृत reviewer को है।');
      return;
    }
    if (!window.confirm('आवेदन की समीक्षा स्वीकार करके इसे अगले निर्धारित चरण में भेजें?')) return;

    setApprovingAndGenerating(true);
    setApprovalMessage('समीक्षा चरण अपडेट हो रहा है…');
    try {
      const response = await fetch('/api/admin/applications', {
        method: 'POST',
        headers: { 'content-type': 'application/json' },
        body: JSON.stringify({ application_id: selectedApplication.id, action: 'advance' }),
      });
      const result = await response.json();
      if (!response.ok) throw new Error(result.error || 'आवेदन अगले चरण में नहीं भेजा गया।');
      setSelectedApplication((current) => current && current.id === selectedApplication.id
        ? { ...current, approval_stage: result.approval_stage }
        : current);
      setApprovalMessage(`आवेदन ${applicationStageLabel(result.approval_stage)} में भेज दिया गया।`);
      await load();
    } catch (error) {
      setApprovalMessage(error instanceof Error ? error.message : 'आवेदन अगले चरण में नहीं भेजा गया।');
    } finally {
      setApprovingAndGenerating(false);
    }
  }

  async function updatePublicProfile(item: AdminCardRow, publicDirectory: boolean, publicPhoto: boolean) {
    setMessage('');
    const response = await fetch(`/api/admin/members/${item.member_id}/public-profile`, {
      method: 'PATCH', headers: { 'content-type': 'application/json' },
      body: JSON.stringify({ public_directory: publicDirectory, public_photo: publicPhoto }),
    });
    const result = await response.json();
    if (!response.ok) { setMessage(result.error || 'वेबसाइट सूची अपडेट नहीं हुई।'); return; }
    setCards((current) => current.map((card) => card.member_id === item.member_id
      ? { ...card, public_directory: result.public_directory, public_photo: result.public_photo }
      : card));
  }

  const filtered = cards.filter((card) => {
    const matchQuery = `${card.full_name} ${card.membership_no || ''} ${card.unit || ''}`.toLowerCase().includes(query.toLowerCase());
    return matchQuery && (filter === 'all' || card.status === filter);
  });

  return <section className="admin-id-card-manager">
    <div className="id-card-manager-heading"><div><span className="eyebrow dark">सीमित संगठन क्षेत्र</span><h2>Digital Membership ID Cards</h2><p>सूची server-side organizational scope से filter होती है। Super Admin सभी जारी कार्ड देख सकते हैं।</p></div><button className="button outline darkoutline" type="button" onClick={() => void load()}>↻ Refresh</button></div>
    <section className="id-card-candidate-panel" aria-label="आवेदनकर्ता या approved member चुनें">
      <label htmlFor="id-card-candidate">आवेदनकर्ता / सदस्य चुनें</label>
      <select id="id-card-candidate" value={candidateChoice} onChange={(event) => void chooseCandidate(event.target.value)}>
        <option value="">नाम चुनें…</option>
        {applications.length > 0 && <optgroup label="लंबित आवेदन — केवल विवरण देखें">
          {applications.map((application) => <option value={`application:${application.id}`} key={`application-${application.id}`}>
            {application.full_name} · {application.application_reference}
          </option>)}
        </optgroup>}
        {cards.filter((card) => card.member_status === 'approved').length > 0 && <optgroup label="Final approved members — ID Card उपलब्ध">
          {cards.filter((card) => card.member_status === 'approved').map((card) => <option value={`member:${card.member_id}`} key={`member-${card.member_id}`}>
            {card.full_name} · {card.membership_no || 'सदस्यता संख्या उपलब्ध नहीं'}
          </option>)}
        </optgroup>}
      </select>
      {candidateChoice.startsWith('member:') && (() => {
        const selectedMember = cards.find((card) => card.member_id === candidateChoice.slice('member:'.length));
        if (!selectedMember) return null;
        return <div className="id-card-approval-controls" style={{ gridColumn: '1 / -1' }}>
          <div>
            <b>{selectedMember.full_name}</b>
            <small>{selectedMember.membership_no || 'सदस्यता संख्या उपलब्ध नहीं'} · {selectedMember.designation || 'सदस्य'} · {selectedMember.unit || '—'}</small>
          </div>
          <button type="button" className="button gold" onClick={() => void generateOrOpenCard(selectedMember)}>
            {selectedMember.has_card === false ? 'ID Card Generate करें ↗' : 'ID Card देखें / PDF डाउनलोड करें ↗'}
          </button>
        </div>;
      })()}
      {selectedApplication && <div className="id-card-applicant-preview">
        {applicationPhotoUrl
          ? <img src={applicationPhotoUrl} alt="आवेदनकर्ता की निजी photo" referrerPolicy="no-referrer"/>
          : <div className="id-card-applicant-photo-placeholder">{applicationPhotoLoading ? 'फोटो खुल रही है…' : selectedApplication.has_photo ? 'फोटो उपलब्ध नहीं खुली' : 'फोटो उपलब्ध नहीं'}</div>}
        <div className="id-card-applicant-information">
          <h3>{selectedApplication.full_name}</h3>
          <p className="id-card-approval-note">आवेदन चरण: {applicationStageLabel(selectedApplication.approval_stage)}। अंतिम स्वीकृति और जारी membership number के बाद ही official ID Card बनेगा।</p>
          <dl>
            <div><dt>आवेदन संदर्भ</dt><dd>{selectedApplication.application_reference}</dd></div>
            <div><dt>पिता / माता / जीवनसाथी</dt><dd>{applicationValue(selectedApplication.parent_name)}</dd></div>
            <div><dt>जन्म तिथि</dt><dd>{applicationDate(selectedApplication.date_of_birth)}</dd></div>
            <div><dt>लिंग</dt><dd>{{ male: 'पुरुष', female: 'महिला', other: 'अन्य', prefer_not_to_say: 'बताना नहीं चाहते' }[selectedApplication.gender || ''] || '—'}</dd></div>
            <div><dt>मोबाइल</dt><dd>{selectedApplication.mobile}</dd></div>
            <div><dt>ईमेल</dt><dd>{selectedApplication.email}</dd></div>
            <div><dt>व्यवसाय / शिक्षा</dt><dd>{[selectedApplication.occupation, selectedApplication.education].filter(Boolean).join(' · ') || '—'}</dd></div>
            <div className="id-card-applicant-address"><dt>पता</dt><dd>{[selectedApplication.address_line1, selectedApplication.address_line2, selectedApplication.block, selectedApplication.tehsil, selectedApplication.district, selectedApplication.state, selectedApplication.pincode].filter(Boolean).join(', ') || '—'}</dd></div>
            <div><dt>इच्छित इकाई</dt><dd>{selectedApplication.assigned_unit ? [selectedApplication.assigned_unit.name, selectedApplication.assigned_unit.district, selectedApplication.assigned_unit.state].filter(Boolean).join(' · ') : 'केंद्रीय समीक्षा'}</dd></div>
            <div><dt>पूर्व-आवंटित सदस्यता संख्या</dt><dd>{applicationValue(selectedApplication.requested_membership_no)}</dd></div>
            <div><dt>संदर्भ देने वाला</dt><dd>{applicationValue(selectedApplication.referrer_name)}{selectedApplication.referrer_member_no ? ` · ${selectedApplication.referrer_member_no}` : ''}</dd></div>
            <div className="id-card-applicant-address"><dt>आवेदन का परिचय</dt><dd>{applicationValue(selectedApplication.message)}</dd></div>
          </dl>
          {applicationPhotoMessage && <p className="status" role="status">{applicationPhotoMessage}</p>}
          <p className="id-card-selected-applicant"><b>चयनित आवेदक:</b> {selectedApplication.full_name}</p>
          <button type="button" className="button outline darkoutline" onClick={() => setApplicationPreviewVisible(true)}>आवेदन ID Card बनाएं / PDF डाउनलोड करें</button>
          <small className="application-id-card-help">इससे चयनित आवेदन की फोटो और विवरण वाला front/back PDF preview खुलेगा। Official membership ID अंतिम स्वीकृति के बाद बनेगी।</small>
          {selectedApplication.approval_stage === 'pending_admin'
            || (actorRole === 'super_admin' && ['pending_coordinator', 'pending_manager'].includes(selectedApplication.approval_stage))
            ? <div className="id-card-approval-controls">
            <label>सक्रिय संगठन इकाई
              <select value={approvalUnitId} onChange={(event) => setApprovalUnitId(event.target.value)} disabled={approvalOptionsLoading || approvingAndGenerating}>
                <option value="">इकाई चुनें…</option>
                {approvalUnits.map((unit) => <option key={unit.id} value={unit.id}>{[unit.name, unit.district, unit.state].filter(Boolean).join(' · ')}</option>)}
              </select>
            </label>
            <DesignationApprovalControl
              designations={approvalDesignations}
              value={approvalDesignationId}
              disabled={approvalOptionsLoading || approvingAndGenerating}
              label="स्वीकृत पदनाम"
              onChange={setApprovalDesignationId}
              onCreated={(created) => setApprovalDesignations((current) => mergeDesignationOption(current, created))}
            />
            {approvalMessage && <p className="status" role="status">{approvalMessage}</p>}
            {selectedApplication.approval_stage !== 'pending_admin' && <small>सीधी अंतिम स्वीकृति के लिए पहले Migration 010 और फिर Migration 011 लागू होना चाहिए; Coordinator/Manager चरण audit record के साथ छोड़े जाएँगे।</small>}
            <button type="button" className="button gold" onClick={() => void approveAndGenerateCard()} disabled={approvalOptionsLoading || approvingAndGenerating || !approvalUnitId}>
              {approvingAndGenerating ? 'स्वीकृति जारी है…' : selectedApplication.approval_stage === 'pending_admin' ? 'अंतिम स्वीकृति + ID Card जारी करें' : 'सीधे अंतिम स्वीकृति + ID Card जारी करें'}
            </button>
            <small>यह अंतिम approval करेगा; केवल कार्ड बनाने की क्रिया नहीं है।</small>
          </div> : <>
            {approvalMessage && <p className="status" role="status">{approvalMessage}</p>}
            {['super_admin', 'admin'].includes(actorRole) && ['pending_coordinator', 'pending_manager'].includes(selectedApplication.approval_stage)
              ? <button type="button" className="button outline darkoutline" onClick={() => void advanceApplicationReview()} disabled={approvingAndGenerating}>
                  {approvingAndGenerating ? 'समीक्षा आगे बढ़ रही है…' : 'समीक्षा स्वीकार कर अगले चरण को भेजें ↗'}
                </button>
              : <p className="id-card-approval-note">अगले निर्धारित समीक्षा चरण के बाद ही अंतिम approval उपलब्ध होगा।</p>}
          </>}
        </div>
      </div>}
    </section>
    <div className="id-card-manager-filters"><input aria-label="सदस्य कार्ड खोजें" placeholder="नाम, सदस्यता संख्या या इकाई खोजें" value={query} onChange={(event) => setQuery(event.target.value)}/><select aria-label="कार्ड स्थिति" value={filter} onChange={(event) => setFilter(event.target.value)}><option value="all">सभी स्थितियाँ</option><option value="Active">सक्रिय</option><option value="Suspended">निलंबित</option><option value="Inactive">निष्क्रिय / समाप्त</option><option value="Invalid">अमान्य</option></select></div>
    {message && <p className="status" role="status">{message}</p>}
    {loading ? <p className="status">ID Card सूची लोड हो रही है…</p> : <div className="id-card-table"><div className="id-card-list-row id-card-list-head"><span>सदस्य</span><span>पदनाम / इकाई</span><span>स्थिति</span><span>कार्य</span></div>
      {filtered.map((item) => <div className="id-card-list-row" key={item.member_id}><span><b>{item.full_name}</b><small>{item.membership_no || 'सदस्यता संख्या उपलब्ध नहीं'}</small><small>{item.public_directory ? 'वेबसाइट सदस्य सूची में' : 'वेबसाइट सूची में नहीं'}</small></span><span>{item.designation || '—'}<small>{item.unit || '—'}</small></span><span><i className={`id-card-status-dot status-${item.status.toLowerCase()}`}/>{item.has_card === false ? 'ID Card लंबित' : item.status === 'Inactive' && item.member_status === 'expired' ? 'Expired' : item.status}</span><div className="id-card-admin-actions"><label><input type="checkbox" checked={item.public_directory} disabled={item.member_status !== 'approved' || (!item.public_directory && !item.public_directory_consent)} onChange={(event) => void updatePublicProfile(item, event.target.checked, event.target.checked && item.public_photo)}/> नाम सार्वजनिक</label><label><input type="checkbox" checked={item.public_photo} disabled={item.member_status !== 'approved' || !item.public_directory || !item.has_photo || !item.public_photo_consent} onChange={(event) => void updatePublicProfile(item, item.public_directory, event.target.checked)}/> फोटो सार्वजनिक</label><button className="button outline darkoutline" type="button" onClick={() => void generateOrOpenCard(item)}>{item.has_card === false ? 'ID Card Generate करें ↗' : 'देखें / Reissue ↗'}</button></div></div>)}
      {!filtered.length && <p className="emptycms">इस सूची में कोई जारी कार्ड नहीं है।</p>}
    </div>}
    {selected && <div className="id-card-modal" role="presentation" onMouseDown={(event) => { if (event.target === event.currentTarget) setSelected(null); }}><div role="dialog" aria-modal="true" aria-label={`${selected.full_name} का ID Card`}><MembershipIDCard card={selected} canReissue onClose={() => setSelected(null)} onReissued={() => { void load(); void openCard(selected.member_id); }}/></div></div>}
    {applicationPreviewVisible && selectedApplication && <ApplicantIDCardPreview
      application={selectedApplication}
      photoUrl={applicationPhotoUrl}
      designation={approvalDesignations.find((designation) => designation.id === approvalDesignationId)?.name || ''}
      onClose={() => setApplicationPreviewVisible(false)}
    />}
  </section>;
}

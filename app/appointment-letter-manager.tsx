'use client';

import { useEffect, useMemo, useState } from 'react';

type Candidate = {
  id: string;
  full_name: string;
  membership_no: string;
  designation: string;
  place: string;
  address: string;
  photo_url: string | null;
};

function letterDate(date: string) {
  const parsed = new Date(`${date}T00:00:00`);
  return Number.isNaN(parsed.getTime()) ? date : parsed.toLocaleDateString('hi-IN', { day: '2-digit', month: 'long', year: 'numeric' });
}

export function AppointmentLetterManager() {
  const [candidates, setCandidates] = useState<Candidate[]>([]);
  const [candidateId, setCandidateId] = useState('');
  const [issueDate, setIssueDate] = useState(() => new Date().toISOString().slice(0, 10));
  const [loading, setLoading] = useState(true);
  const [error, setError] = useState('');
  const candidate = useMemo(() => candidates.find((item) => item.id === candidateId) || null, [candidates, candidateId]);

  useEffect(() => {
    let current = true;
    fetch('/api/admin/appointment-letters/candidates', { cache: 'no-store' })
      .then(async (response) => {
        const result = await response.json();
        if (!response.ok) throw new Error(result.error || 'सदस्य सूची नहीं खुली।');
        if (current) setCandidates(result.candidates || []);
      })
      .catch((reason) => { if (current) setError(reason instanceof Error ? reason.message : 'सदस्य सूची नहीं खुली।'); })
      .finally(() => { if (current) setLoading(false); });
    return () => { current = false; };
  }, []);

  function printLetter() {
    if (!candidate) return;
    const previousTitle = document.title;
    document.title = `ABVDS-Niyukti-${candidate.membership_no.replace(/[^a-z0-9-]/gi, '-')}`;
    window.addEventListener('afterprint', () => { document.title = previousTitle; }, { once: true });
    window.print();
  }

  return <section className="appointment-letter-manager">
    <div className="appointment-letter-toolbar">
      <div>
        <label htmlFor="appointment-candidate">स्वीकृत सदस्य चुनें</label>
        <select id="appointment-candidate" value={candidateId} onChange={(event) => setCandidateId(event.target.value)} disabled={loading}>
          <option value="">{loading ? 'सदस्य सूची लोड हो रही है…' : 'नाम चुनें…'}</option>
          {candidates.map((item) => <option value={item.id} key={item.id}>{item.full_name} · {item.membership_no} · {item.designation}</option>)}
        </select>
      </div>
      <label>पत्र दिनांक<input type="date" value={issueDate} onChange={(event) => setIssueDate(event.target.value)}/></label>
      <button className="button gold" type="button" onClick={printLetter} disabled={!candidate}>नियुक्ति पत्र प्रिंट / PDF ↗</button>
    </div>
    {error && <p className="appointment-letter-error" role="alert">{error}</p>}
    {!loading && !error && candidates.length === 0 && <p className="appointment-letter-empty">इस संगठन क्षेत्र में पत्र बनाने योग्य कोई सक्रिय, स्वीकृत सदस्य नहीं मिला।</p>}
    {candidate && <>
      <p className="appointment-letter-preview-hint">Preview में नाम, फोटो, पद, सदस्यता संख्या और संगठन स्थान जाँचें। यह पेज केवल print/PDF बनाता है।</p>
      <article className="appointment-letter-printable" aria-label={`${candidate.full_name} का नियुक्ति पत्र`}>
        <div className="appointment-letter-frame">
          <header className="appointment-letter-header">
            <img className="appointment-letter-logo" src="/images/abvds-logo.png" alt="समिति का लोगो"/>
            <div className="appointment-letter-brand-copy">
              <div className="appointment-letter-mottos">॥ सत्यं वद ॥　 ॥ ॐ ॥　 ॥ धर्मं चर ॥</div>
              <h2>अखिल भारतीय वैदिक धर्म संरक्षक समिति</h2>
              <p>वेदो खिलो धर्ममूलम् · पंजीकरण संख्या 492/2024</p>
              <strong>केंद्रीय कार्यकारिणी</strong>
            </div>
            <div className="appointment-letter-om" aria-hidden="true">ॐ</div>
          </header>
          <div className="appointment-letter-title-row">
            <span>पत्र क्रमांक: ABVDS/N-{candidate.membership_no.replace(/^ABVDS-/, '')}</span>
            <h1>नियुक्ति पत्र</h1>
            <span>दिनांक: {letterDate(issueDate)}</span>
          </div>
          <div className="appointment-letter-blessing">सनातन वैदिक धर्म हमारी पहचान</div>
          <main className="appointment-letter-body">
            <div className="appointment-letter-recipient">
              <div>
                <span className="appointment-letter-eyebrow">सेवा में</span>
                <h3>{candidate.full_name}</h3>
                <p>{candidate.place || candidate.address}</p>
                <p className="appointment-letter-address">{candidate.address}</p>
              </div>
              <div className="appointment-letter-photo-wrap">
                {candidate.photo_url ? <img src={candidate.photo_url} alt={`${candidate.full_name} की फोटो`} referrerPolicy="same-origin"/> : <span>फोटो उपलब्ध नहीं</span>}
                <small>सदस्यता संख्या<br/><b>{candidate.membership_no}</b></small>
              </div>
            </div>
            <p className="appointment-letter-greeting">सस्नेह जय श्री राम / ॐ नमो नारायणाय।</p>
            <p className="appointment-letter-paragraph">अखिल भारतीय वैदिक धर्म संरक्षक समिति की केंद्रीय कार्यकारिणी द्वारा आपके समर्पण और समाज सेवा को ध्यान में रखते हुए आपको निम्नलिखित पद पर मनोनीत किया जाता है:</p>
            <div className="appointment-letter-role"><span>पद</span><strong>{candidate.designation}</strong></div>
            <p className="appointment-letter-paragraph">हमें विश्वास है कि आप इस दायित्व का निष्ठापूर्वक निर्वहन करेंगे और वैदिक धर्म, समाज सेवा तथा जनकल्याण के कार्यों में योगदान देंगे।</p>
            <div className="appointment-letter-voluntary"><b>विशेष:</b><span>यह नियुक्ति अवैतनिक एवं स्वैच्छिक है। यह सेवा धर्म, समाज और राष्ट्रहित में समर्पित भाव से अपेक्षित है।</span></div>
            <div className="appointment-letter-signatures">
              <p>ईश्वर आपको दीर्घायु, स्वस्थ और सफल जीवन प्रदान करें।<br/><b>॥ ॐ तत्सत् ॥</b></p>
              <div className="appointment-letter-authority"><span>केंद्रीय कार्यकारिणी के निर्देशानुसार</span><img className="appointment-letter-authority-signature" src="/images/acharya-swami-balaram-muni-signature.png" alt="आचार्य स्वामी बलराम मुनि का हस्ताक्षर"/><b>आचार्य स्वामी बलराम मुनि</b><small>राष्ट्रीय अध्यक्ष</small><small>अखिल भारतीय वैदिक धर्म संरक्षक समिति</small></div>
            </div>
          </main>
          <div className="appointment-letter-footer">॥ वैदिक धर्म ॥ विश्व कल्याण ॥</div>
        </div>
      </article>
    </>}
  </section>;
}

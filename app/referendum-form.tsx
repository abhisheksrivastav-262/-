'use client';

import { useState, type FormEvent } from 'react';

const choices = ['सहमत', 'असहमत', 'आपत्ति', 'सुझाव'] as const;

export function ReferendumForm() {
  const [choice, setChoice] = useState<(typeof choices)[number] | ''>('');
  const [busy, setBusy] = useState(false);
  const [message, setMessage] = useState('');
  const [success, setSuccess] = useState(false);

  async function submit(event: FormEvent<HTMLFormElement>) {
    event.preventDefault();
    const formElement = event.currentTarget;
    setBusy(true);
    setMessage('');
    const form = new FormData(formElement);
    try {
      const response = await fetch('/api/public-submission', {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({
          kind: 'referendum',
          membership_no: String(form.get('membership_no') || ''),
          proposal: String(form.get('proposal') || ''),
          choice,
          details: String(form.get('details') || ''),
        }),
      });
      const result = await response.json();
      if (!response.ok) throw new Error(result.error || 'आपका मत जमा नहीं हो सका।');
      setSuccess(true);
      setMessage('आपका मत समिति को भेज दिया गया है। धन्यवाद।');
      formElement.reset();
      setChoice('');
    } catch (error) {
      setSuccess(false);
      setMessage(error instanceof Error ? error.message : 'आपका मत जमा नहीं हो सका।');
    } finally {
      setBusy(false);
    }
  }

  return <form className="referendum-form" onSubmit={(event) => void submit(event)}>
    <header><span className="eyebrow dark">अपना अभिमत दर्ज करें</span><h2>जनमत संग्रह प्रस्ताव</h2><p>प्रस्ताव और अपनी प्रतिक्रिया साफ़ शब्दों में लिखें। सभी फ़ील्ड आवश्यक हैं।</p></header>
    <div className="referendum-fields">
      <label className="referendum-wide">सदस्यता ID क्रमांक<input name="membership_no" autoCapitalize="characters" autoComplete="off" minLength={3} maxLength={40} pattern="[A-Za-z0-9][A-Za-z0-9/-]{2,39}" required placeholder="जैसे ABVDS-2026-000013"/></label>
      <label className="referendum-wide">जनमत संग्रह का प्रस्ताव<textarea name="proposal" rows={3} minLength={5} maxLength={500} required placeholder="जिस प्रस्ताव पर आप अपना मत दे रहे हैं, उसे लिखें"/></label>
      <fieldset className="referendum-choice-fieldset"><legend>आपका मत</legend><div className="referendum-choice-grid">{choices.map((item) => <label className={choice === item ? 'referendum-choice selected' : 'referendum-choice'} key={item}><input type="radio" name="choice" value={item} checked={choice === item} onChange={() => setChoice(item)} required/><span>{item}</span></label>)}</div></fieldset>
      <label className="referendum-wide">आपत्ति / सुझाव / अभिमत<textarea name="details" rows={5} minLength={2} maxLength={3000} required placeholder="अपने मत का कारण, आपत्ति या सुझाव लिखें"/></label>
    </div>
    <p className="referendum-privacy">केवल स्वीकृत और सक्रिय सदस्यता ID से भेजा गया अभिमत Admin panel में पहुँचेगा। सदस्य का नाम ID रिकॉर्ड से लिया जाएगा।</p>
    <button className="button gold" type="submit" disabled={busy || !choice}>{busy ? 'जमा हो रहा है…' : 'अपना मत जमा करें ↗'}</button>
    {message && <p className={success ? 'referendum-status success' : 'referendum-status error'} role={success ? 'status' : 'alert'}>{message}</p>}
  </form>;
}

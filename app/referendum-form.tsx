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
          name: String(form.get('name') || ''),
          phone: String(form.get('phone') || ''),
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
      <label>आपका नाम<input name="name" autoComplete="name" minLength={2} maxLength={120} required/></label>
      <label>मोबाइल नंबर<input name="phone" type="tel" inputMode="tel" autoComplete="tel" pattern="[0-9+ ()-]{8,20}" minLength={8} maxLength={20} required/></label>
      <label className="referendum-wide">जनमत संग्रह का प्रस्ताव<textarea name="proposal" rows={3} minLength={5} maxLength={500} required placeholder="जिस प्रस्ताव पर आप अपना मत दे रहे हैं, उसे लिखें"/></label>
      <fieldset className="referendum-choice-fieldset"><legend>आपका मत</legend><div className="referendum-choice-grid">{choices.map((item) => <label className={choice === item ? 'referendum-choice selected' : 'referendum-choice'} key={item}><input type="radio" name="choice" value={item} checked={choice === item} onChange={() => setChoice(item)} required/><span>{item}</span></label>)}</div></fieldset>
      <label className="referendum-wide">आपत्ति / सुझाव / अभिमत<textarea name="details" rows={5} minLength={2} maxLength={3000} required placeholder="अपने मत का कारण, आपत्ति या सुझाव लिखें"/></label>
    </div>
    <p className="referendum-privacy">आपका नाम और मोबाइल नंबर आपके अभिमत के साथ समिति के Admin panel में दिखेगा, ताकि समिति प्रतिक्रिया की समीक्षा कर सके।</p>
    <button className="button gold" type="submit" disabled={busy || !choice}>{busy ? 'जमा हो रहा है…' : 'अपना मत जमा करें ↗'}</button>
    {message && <p className={success ? 'referendum-status success' : 'referendum-status error'} role={success ? 'status' : 'alert'}>{message}</p>}
  </form>;
}

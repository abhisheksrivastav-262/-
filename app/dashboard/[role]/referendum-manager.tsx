'use client';

import { useCallback, useEffect, useState } from 'react';

type Submission = { id: string; name: string; mobile: string; message: string; status: string; created_at: string };

function parseMessage(message: string) {
  const proposal = message.match(/प्रस्ताव:\s*([\s\S]*?)(?:\n\nमत:|$)/)?.[1]?.trim() || '—';
  const choice = message.match(/मत:\s*([\s\S]*?)(?:\n\nविवरण:|$)/)?.[1]?.trim() || '—';
  const details = message.match(/विवरण:\s*([\s\S]*)$/)?.[1]?.trim() || '—';
  return { proposal, choice, details };
}

export function ReferendumManager() {
  const [submissions, setSubmissions] = useState<Submission[]>([]);
  const [loading, setLoading] = useState(true);
  const [error, setError] = useState('');
  const [filter, setFilter] = useState('सभी');
  const [removing, setRemoving] = useState('');
  const [notice, setNotice] = useState('');

  async function remove(item: Submission) {
    if (removing || !window.confirm(`“${item.name}” की जनमत प्रतिक्रिया सूची से हटाएँ?`)) return;
    setRemoving(item.id);
    setNotice('');
    try {
      const response = await fetch(`/api/admin/referendum?id=${encodeURIComponent(item.id)}`, { method: 'DELETE' });
      const result = await response.json();
      if (!response.ok) throw new Error(result.error || 'प्रतिक्रिया हटाई नहीं जा सकी।');
      setSubmissions((current) => current.filter((entry) => entry.id !== item.id));
      setNotice('प्रतिक्रिया सूची से हटा दी गई।');
    } catch (reason) {
      setNotice(reason instanceof Error ? reason.message : 'प्रतिक्रिया हटाई नहीं जा सकी।');
    } finally {
      setRemoving('');
    }
  }

  const load = useCallback(async () => {
    setLoading(true);
    setError('');
    try {
      const response = await fetch('/api/admin/referendum', { cache: 'no-store' });
      const result = await response.json();
      if (!response.ok) throw new Error(result.error || 'जनमत प्रतिक्रियाएँ लोड नहीं हुईं।');
      setSubmissions(result.submissions || []);
    } catch (reason) {
      setError(reason instanceof Error ? reason.message : 'जनमत प्रतिक्रियाएँ लोड नहीं हुईं।');
    } finally {
      setLoading(false);
    }
  }, []);

  useEffect(() => { void load(); }, [load]);
  const choices = ['सहमत', 'असहमत', 'आपत्ति', 'सुझाव'];
  const visible = submissions.filter((item) => filter === 'सभी' || parseMessage(item.message).choice === filter);

  return <section className="referendum-admin">
    <div className="referendum-admin-heading"><div><span className="eyebrow dark">प्राप्त अभिमत</span><h2>जनमत संग्रह प्रतिक्रियाएँ</h2><p>वेबसाइट से जमा किए गए प्रस्ताव, मत, आपत्तियाँ और सुझाव।</p></div><button type="button" className="button outline darkoutline" onClick={() => void load()} disabled={loading}>↻ Refresh</button></div>
    <div className="referendum-admin-filters"><b>कुल प्रतिक्रियाएँ: {submissions.length}</b><label>मत<select value={filter} onChange={(event) => setFilter(event.target.value)}><option>सभी</option>{choices.map((choice) => <option key={choice}>{choice}</option>)}</select></label></div>
    {notice && <p className="status" role="status">{notice}</p>}
    {loading ? <p className="status">प्रतिक्रियाएँ लोड हो रही हैं…</p> : error ? <p className="referendum-status error" role="alert">{error}</p> : visible.length ? <div className="referendum-submission-list">{visible.map((item) => {
      const response = parseMessage(item.message);
      return <article className="referendum-submission" key={item.id}>
        <header><span className={`referendum-vote referendum-vote-${response.choice === 'सहमत' ? 'agree' : response.choice === 'असहमत' ? 'disagree' : 'comment'}`}>{response.choice}</span><time dateTime={item.created_at}>{new Date(item.created_at).toLocaleString('hi-IN')}</time></header>
        <h3>{response.proposal}</h3><p className="referendum-submission-details">{response.details}</p>
        <footer><b>{item.name}</b><span>सदस्यता ID / पूर्व संपर्क: {item.mobile}</span><span>स्थिति: {item.status}</span></footer>
        <button type="button" className="textbutton application-delete-button" disabled={Boolean(removing)} onClick={() => void remove(item)}>{removing === item.id ? 'हटाया जा रहा है…' : 'Delete / सूची से हटाएँ'}</button>
      </article>;
    })}</div> : <div className="referendum-admin-empty">अभी कोई जनमत प्रतिक्रिया नहीं आई है।</div>}
  </section>;
}

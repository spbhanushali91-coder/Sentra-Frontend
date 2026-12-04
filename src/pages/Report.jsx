import { useEffect, useState } from 'react';
import { CATS } from '../api';

// Local date (toISOString is UTC and gives yesterday in India before 5:30 AM).
const today = () => { const d = new Date(); return new Date(d - d.getTimezoneOffset() * 60000).toISOString().slice(0, 10); };
const MAX_MB = 5;

const EMPTY = () => ({ title: '', category: '', date: today(), location: '', description: '', anon: false, file: '' });

export default function Report({ user, onSubmit }) {
  // Draft is per user and per tab (sessionStorage). The file has to be chosen again.
  const KEY = 'sentra:draft:' + user.id;
  const [f, setF] = useState(() => {
    try { return { ...EMPTY(), ...JSON.parse(sessionStorage.getItem(KEY)), file: '' }; } catch { return EMPTY(); }
  });
  useEffect(() => { try { sessionStorage.setItem(KEY, JSON.stringify(f)); } catch { /* ignore */ } }, [f, KEY]);
  const [er, setEr] = useState({});
  const [done, setDone] = useState(null);
  const set = (k) => (e) => setF({ ...f, [k]: e.target.type === 'checkbox' ? e.target.checked : e.target.value });

  const submit = (e) => {
    e.preventDefault();
    const x = {};
    if (f.title.trim().length < 5) x.title = 'Enter a title of at least 5 characters.';
    if (!f.category) x.category = 'Choose a category.';
    if (f.description.trim().length < 20) x.description = 'Describe what happened in at least 20 characters.';
    if (!f.date) x.date = 'Choose the date of the incident.';
    else if (f.date > today()) x.date = 'The date cannot be in the future.';
    if (!f.location.trim()) x.location = 'Enter where it happened.';
    setEr(x);
    if (Object.keys(x).length) return;
    setDone(onSubmit(f));
    setF(EMPTY());
  };

  if (done)
    return (
      <div className="card">
        <h1>Report received</h1>
        <p>Keep this reference ID. You will need it to follow your report.</p>
        <div className="ref">{done}</div>
        <p className="mu">Status: Pending. It updates here when an administrator reviews it.</p>
        <button className="btn" onClick={() => setDone(null)}>Submit another report</button>
      </div>
    );

  return (
    <div className="card">
      <h1>Report an incident</h1>
      <form onSubmit={submit} noValidate>
        <label htmlFor="title">Title</label>
        <input id="title" value={f.title} onChange={set('title')} />
        {er.title && <p className="err" role="alert">{er.title}</p>}
        <label htmlFor="category">Category</label>
        <select id="category" value={f.category} onChange={set('category')}>
          <option value="">Select a category</option>
          {CATS.map((c) => <option key={c}>{c}</option>)}
        </select>
        {er.category && <p className="err" role="alert">{er.category}</p>}
        <div className="row">
          <div><label htmlFor="date">Date of incident</label><input id="date" type="date" max={today()} value={f.date} onChange={set('date')} />{er.date && <p className="err" role="alert">{er.date}</p>}</div>
          <div><label htmlFor="location">Location</label><input id="location" value={f.location} onChange={set('location')} />{er.location && <p className="err" role="alert">{er.location}</p>}</div>
        </div>
        <label htmlFor="description">What happened?</label>
        <textarea id="description" value={f.description} onChange={set('description')} />
        {er.description && <p className="err" role="alert">{er.description}</p>}
        <label htmlFor="file">Attachment (optional)</label>
        <input id="file" type="file" accept="image/*,.pdf" onChange={(e) => {
          const file = e.target.files[0];
          const bad = !file ? '' : !(file.type.startsWith('image/') || file.type === 'application/pdf') ? 'Only images or PDF files are allowed.'
            : file.size > MAX_MB * 1024 * 1024 ? `The file must be ${MAX_MB} MB or smaller.` : '';
          if (bad) e.target.value = '';
          setEr({ ...er, file: bad });
          setF({ ...f, file: bad ? '' : file?.name || '' });
        }} />
        {er.file && <p className="err" role="alert">{er.file}</p>}
        <label className="chk">
          <input type="checkbox" checked={f.anon} onChange={set('anon')} />
          <span>Submit anonymously. Administrators will not see who I am.</span>
        </label>
        <p><button className="btn" type="submit">Submit report</button></p>
      </form>
    </div>
  );
}

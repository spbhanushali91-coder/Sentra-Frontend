import { useEffect, useState } from 'react';
import { CATS } from '../api';
import Modal from './Modal';
import UrgentHelp from './UrgentHelp';
import './report.css';

const MAX_MB = 5; // same limit and formats as the server
const TYPES = ['image/jpeg', 'image/png', 'image/gif', 'image/webp', 'application/pdf'];
const today = () => { const d = new Date(); return new Date(d - d.getTimezoneOffset() * 60000).toISOString().slice(0, 10); };
const empty = () => ({ title: '', category: '', date: today(), time: '', location: '', description: '', anon: false, ongoing: '', safe: '' });
// Which urgent help to show: Safe = No wins, then Still happening = Yes, otherwise none.
const levelOf = (x) => (x.safe === 'No' ? 'unsafe' : x.ongoing === 'Yes' ? 'ongoing' : '');
export const draftKey = (userId) => 'sentra:draft:' + userId;
const Req = () => <span className="sd-r-req" aria-hidden="true"> *</span>;

export default function ReportIncident({ user, onSubmit, onDone }) {
  const KEY = draftKey(user.id);
  const [f, setF] = useState(() => {
    try { return { ...empty(), ...JSON.parse(sessionStorage.getItem(KEY)) }; } catch { return empty(); }
  });
  const [file, setFile] = useState(null); // not kept in the draft
  const [over, setOver] = useState(false);
  const [er, setEr] = useState({});
  const [saved, setSaved] = useState('');
  const [done, setDone] = useState(null);
  const [copied, setCopied] = useState('');
  const [busy, setBusy] = useState(false); // true while the report is being sent
  const [sendErr, setSendErr] = useState(''); // error message from the server

  const save = () => {
    try { sessionStorage.setItem(KEY, JSON.stringify(f)); return true; } catch { return false; }
  };
  useEffect(() => { save(); }, [f, KEY]); // auto-save

  const set = (k) => (e) => { setSaved(''); setF({ ...f, [k]: e.target.type === 'checkbox' ? e.target.checked : e.target.value }); };
  const field = (k) => ({ id: k, value: f[k], onChange: set(k), 'aria-invalid': !!er[k], 'aria-describedby': er[k] ? k + '-error' : undefined });
  const error = (k) => er[k] && <p className="sd-error" id={k + '-error'} role="alert">{er[k]}</p>;

  const pick = (chosen) => {
    if (!chosen) return;
    const bad = !TYPES.includes(chosen.type) ? 'Only JPG, PNG, GIF, WebP or PDF files are allowed.'
      : chosen.size > MAX_MB * 1024 * 1024 ? `The file must be ${MAX_MB} MB or smaller.` : '';
    setEr({ ...er, file: bad });
    if (!bad) setFile(chosen);
  };

  const submit = async (e) => {
    e.preventDefault();
    if (busy) return;
    setSendErr('');
    const x = {};
    if (!f.category) x.category = 'Choose a category.';
    if (f.title.trim().length < 5) x.title = 'Enter a title of at least 5 characters.';
    if (!f.date) x.date = 'Choose the date of the incident.';
    else if (f.date > today()) x.date = 'The date cannot be in the future.';
    if (!f.location.trim()) x.location = 'Enter where it happened.';
    if (f.description.trim().length < 20) x.description = 'Describe what happened in at least 20 characters.';
    setEr(x);
    const first = Object.keys(x)[0];
    if (first) return document.getElementById(first)?.focus();
    setBusy(true);
    try {
      // `attachment` is the real File object; the report is only cleared once the server accepted it
      const id = await onSubmit({ ...f, file: file?.name || '', attachment: file });
      setDone({ id, level: levelOf(f) });
      setF(empty());
      setFile(null);
      setSaved('');
      setCopied('');
    } catch (err) {
      setSendErr(err.message || 'Unable to submit the report. Please try again.');
    } finally {
      setBusy(false);
    }
  };

  const copy = async () => {
    try { await navigator.clipboard.writeText(done.id); setCopied('Copied'); }
    catch { setCopied('Could not copy. Please note it down.'); }
  };

  const question = (k, text) => (
    <fieldset className="sd-r-q">
      <legend>{text}</legend>
      <div className="sd-r-opts">
      {['Yes', 'No'].map((v) => (
        <label className="sd-r-radio" key={v}>
          <input type="radio" name={k} value={v} checked={f[k] === v} onChange={set(k)} />{v}
        </label>
      ))}
      </div>
    </fieldset>
  );

  return (
    <>
      <div>
        <h1>Report an incident</h1>
        <p className="sd-muted">Your voice matters. Help us make our campus safer.</p>
      </div>

      <form onSubmit={submit} noValidate className="sd-r-col">
        <div className="sd-r-grid">
          <div className="sd-r-col">
            <section className="sd-box">
              <h3 className="sd-r-title">Incident information</h3>
              <div className="sd-r-two">
                <div>
                  <label htmlFor="category">Category<Req /></label>
                  <select {...field('category')}>
                    <option value="">Select a category</option>
                    {CATS.map((c) => <option key={c}>{c}</option>)}
                  </select>
                  {error('category')}
                </div>
                <div>
                  <label htmlFor="title">Title<Req /></label>
                  <input placeholder="Enter a short title" {...field('title')} />
                  {error('title')}
                </div>
                <div>
                  <label htmlFor="date">Date<Req /></label>
                  <input type="date" max={today()} {...field('date')} />
                  {error('date')}
                </div>
                <div>
                  <label htmlFor="time">Time (optional)</label>
                  <input type="time" {...field('time')} />
                </div>
              </div>
              <label htmlFor="location">Location<Req /></label>
              <input placeholder="For example: Main library, 2nd floor" {...field('location')} />
              {error('location')}
              <label htmlFor="description">Description<Req /></label>
              <textarea maxLength={1000} placeholder="Describe what happened and any other relevant details" {...field('description')} />
              <p className="sd-muted sd-r-count">{f.description.length}/1000</p>
              {error('description')}
            </section>

            <section className="sd-box">
              <h3 className="sd-r-title">Supporting evidence (optional)</h3>
              <label className={'sd-r-drop' + (over ? ' is-over' : '')}
                onDragOver={(e) => { e.preventDefault(); setOver(true); }}
                onDragLeave={() => setOver(false)}
                onDrop={(e) => { e.preventDefault(); setOver(false); pick(e.dataTransfer.files[0]); }}>
                Drag and drop a file here, or click to browse
                <span>JPG, PNG, GIF, WebP or PDF, up to {MAX_MB} MB</span>
                <input type="file" accept=".jpg,.jpeg,.png,.gif,.webp,.pdf" onChange={(e) => { pick(e.target.files[0]); e.target.value = ''; }} />
              </label>
              {error('file')}
              {file && (
                <div className="sd-r-file">
                  <span>{file.name} <span className="sd-muted">({(file.size / 1024 / 1024).toFixed(1)} MB)</span></span>
                  <button type="button" className="sd-btn sd-btn-outline" onClick={() => setFile(null)}>Remove</button>
                </div>
              )}
            </section>
          </div>

          <div className="sd-r-col">
            <section className="sd-box">
              <h3 className="sd-r-title">Privacy</h3>
              <label className="sd-r-switch">
                Report anonymously
                <input type="checkbox" role="switch" checked={f.anon} onChange={set('anon')} />
              </label>
              <p className="sd-muted">Your name will not be shown to administrators.</p>
            </section>

            <section className="sd-box">
              <h3 className="sd-r-title">Safety check</h3>
              {question('ongoing', 'Is the incident still happening?')}
              {question('safe', 'Are you safe right now?')}
              <UrgentHelp level={levelOf(f)} announce />
            </section>
          </div>
        </div>

        <div className="sd-r-actions">
          <button type="button" className="sd-btn sd-btn-outline" onClick={() => setSaved(save() ? 'Draft saved in this tab. Attach the file again after a refresh.' : 'Could not save the draft.')}>Save draft</button>
          <button type="submit" className="sd-btn sd-btn-accent" disabled={busy}>{busy ? 'Submitting…' : 'Submit report'}</button>
        </div>
        {sendErr && <p className="sd-error" role="alert">{sendErr}</p>}
        <p className="sd-muted" role="status">{saved}</p>
      </form>

      {done && (
        <Modal title="Report received" onClose={() => { setDone(null); onDone(); }}>
          <h2>Report received</h2>
          <p className="sd-muted">Keep this reference ID to follow your report.</p>
          <p className="sd-r-ref">{done.id}</p>
          <button type="button" className="sd-btn" onClick={copy}>Copy reference ID</button>
          <p className="sd-muted" role="status">{copied}</p>
          <UrgentHelp level={done.level} size="sm" />
        </Modal>
      )}
    </>
  );
}
import { useEffect, useRef, useState } from 'react';
import { CATS } from '../api';
import Icon from './StaffIcons';
import './staffReport.css';

const MAX_MB = 5; // same limit and formats as the server
const TYPES = ['image/jpeg', 'image/png', 'image/gif', 'image/webp', 'application/pdf'];
const YESNO = ['Yes', 'No'];
const today = () => {
  const d = new Date();
  return new Date(d - d.getTimezoneOffset() * 60000).toISOString().slice(0, 10);
};
const empty = () => ({ title: '', category: '', date: today(), time: '', location: '', description: '', anon: false, ongoing: '', safe: '' });
export const staffDraftKey = (userId) => 'sentra:staff-draft:' + userId;
const Req = () => <span className="st-req" aria-hidden="true"> *</span>;

export default function StaffReport({ user, onSubmit, go }) {
  const KEY = staffDraftKey(user.id);
  const [f, setF] = useState(() => {
    try { return { ...empty(), ...JSON.parse(sessionStorage.getItem(KEY)) }; } catch { return empty(); }
  });
  const [file, setFile] = useState(null); // the File is not kept in the draft
  const [preview, setPreview] = useState('');
  const [over, setOver] = useState(false);
  const [er, setEr] = useState({});
  const [busy, setBusy] = useState(false);
  const [sendErr, setSendErr] = useState('');
  const [done, setDone] = useState(null);
  const [copied, setCopied] = useState('');
  const copyRef = useRef(null);

  // Draft auto-save (this tab only).
  useEffect(() => {
    try { sessionStorage.setItem(KEY, JSON.stringify(f)); } catch { /* ignore */ }
  }, [f, KEY]);

  // Image preview for the chosen file.
  useEffect(() => {
    if (!file || !file.type.startsWith('image/')) { setPreview(''); return undefined; }
    const url = URL.createObjectURL(file);
    setPreview(url);
    return () => URL.revokeObjectURL(url);
  }, [file]);

  // Success sheet: focus the first button, Escape closes it.
  useEffect(() => {
    if (!done) return undefined;
    copyRef.current?.focus();
    const onKey = (e) => { if (e.key === 'Escape') setDone(null); };
    document.addEventListener('keydown', onKey);
    return () => document.removeEventListener('keydown', onKey);
  }, [done]);

  const setVal = (k, v) => {
    setF((p) => ({ ...p, [k]: v }));
    setEr((p) => (p[k] ? { ...p, [k]: '' } : p));
  };
  const set = (k) => (e) => setVal(k, e.target.type === 'checkbox' ? e.target.checked : e.target.value);
  const field = (k) => ({
    id: k, value: f[k], onChange: set(k),
    'aria-invalid': er[k] ? true : undefined,
    'aria-describedby': er[k] ? k + '-error' : undefined,
  });
  const error = (k) => (er[k] ? <p className="st-error" id={k + '-error'} role="alert">{er[k]}</p> : null);

  const pick = (chosen) => {
    if (!chosen) return;
    const bad = !TYPES.includes(chosen.type)
      ? 'Only JPG, PNG, GIF, WebP or PDF files are allowed.'
      : chosen.size > MAX_MB * 1024 * 1024
        ? `The file must be ${MAX_MB} MB or smaller.`
        : '';
    setEr((p) => ({ ...p, file: bad }));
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
    const first = ['category', 'title', 'description', 'date', 'location'].find((k) => x[k]);
    if (first) return document.getElementById(first)?.focus();

    setBusy(true);
    try {
      // The report is only cleared once the server accepted it.
      const id = await onSubmit({ ...f, file: file?.name || '', attachment: file });
      setDone({ id, unsafe: f.safe === 'No', anon: f.anon });
      setF(empty());
      setFile(null);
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

  // What the person still has to fill in (live progress).
  const checks = [
    ['Category chosen', !!f.category],
    ['Title (5+ characters)', f.title.trim().length >= 5],
    ['Description (20+ characters)', f.description.trim().length >= 20],
    ['Date of incident', !!f.date && f.date <= today()],
    ['Location', !!f.location.trim()],
  ];
  const ready = checks.filter(([, ok]) => ok).length;
  const s1 = checks[0][1] && checks[1][1] && checks[2][1];
  const s2 = checks[3][1] && checks[4][1];
  const num = (n, ok) => <span className={'sr-num' + (ok ? ' is-done' : '')}>{ok ? <Icon name="check" size={14} /> : n}</span>;

  const seg = (k, text) => {
    const i = YESNO.indexOf(f[k]);
    return (
      <fieldset className="sr-q">
        <legend>{text}</legend>
        <div className="sr-seg" style={{ '--i': Math.max(i, 0) }} data-none={i < 0 ? '' : undefined}>
          <i className="sr-seg-thumb" aria-hidden="true" />
          {YESNO.map((v) => (
            <label key={v}>
              <input type="radio" name={k} value={v} checked={f[k] === v} onChange={set(k)} />
              <span>{v}</span>
            </label>
          ))}
        </div>
      </fieldset>
    );
  };

  return (
    <>
      <form className="sr-layout" onSubmit={submit} noValidate>
        <div className="sr-main">
          <section className="st-card">
            <h3 className="sr-sec-title">{num(1, s1)} What happened</h3>

            <span className="st-label" id="category-label">Category<Req /></span>
            <div className="sr-chips" role="group" aria-labelledby="category-label">
              {CATS.map((c, i) => (
                <button
                  key={c}
                  id={i === 0 ? 'category' : undefined}
                  type="button"
                  className="sr-chip"
                  aria-pressed={f.category === c}
                  onClick={() => setVal('category', c)}
                >
                  {c}
                </button>
              ))}
            </div>
            {error('category')}

            <label className="st-label" htmlFor="title">Title<Req /></label>
            <input placeholder="A short summary, for example: Broken lock on lab door" maxLength={150} {...field('title')} />
            {error('title')}

            <label className="st-label" htmlFor="description">Description<Req /></label>
            <textarea maxLength={1000} placeholder="Describe what happened and any other relevant details" {...field('description')} />
            <p className="sr-count">{f.description.length}/1000</p>
            {error('description')}
          </section>

          <section className="st-card">
            <h3 className="sr-sec-title">{num(2, s2)} When and where</h3>
            <div className="sr-two">
              <div>
                <label className="st-label" htmlFor="date">Date<Req /></label>
                <input type="date" max={today()} {...field('date')} />
                {error('date')}
              </div>
              <div>
                <label className="st-label" htmlFor="time">Time (optional)</label>
                <input type="time" {...field('time')} />
              </div>
            </div>
            <label className="st-label" htmlFor="location">Location<Req /></label>
            <input placeholder="For example: Main library, 2nd floor" maxLength={200} {...field('location')} />
            {error('location')}
          </section>

          <section className="st-card">
            <h3 className="sr-sec-title">{num(3, !!file)} Evidence (optional)</h3>
            <label
              className={'sr-drop' + (over ? ' is-over' : '')}
              onDragOver={(e) => { e.preventDefault(); setOver(true); }}
              onDragLeave={() => setOver(false)}
              onDrop={(e) => { e.preventDefault(); setOver(false); pick(e.dataTransfer.files[0]); }}
            >
              <strong>Drag a file here, or click to browse</strong>
              <span>JPG, PNG, GIF, WebP or PDF, up to {MAX_MB} MB</span>
              <input type="file" accept=".jpg,.jpeg,.png,.gif,.webp,.pdf" onChange={(e) => { pick(e.target.files[0]); e.target.value = ''; }} />
            </label>
            {error('file')}
            {file && (
              <div className="sr-file">
                {preview ? <img className="sr-thumb" src={preview} alt="" /> : <span className="sr-thumb">PDF</span>}
                <div className="sr-file-name">
                  <strong>{file.name}</strong>
                  <span className="st-muted">{(file.size / 1024 / 1024).toFixed(1)} MB</span>
                </div>
                <button type="button" className="st-btn st-btn-ghost" onClick={() => setFile(null)}>Remove</button>
              </div>
            )}
          </section>
        </div>

        <aside className="sr-side">
          <section className="st-card">
            <h3>Privacy</h3>
            <label className="sr-switch">
              Report anonymously
              <input type="checkbox" role="switch" checked={f.anon} onChange={set('anon')} />
            </label>
            <p className="st-muted" style={{ marginTop: 8 }}>
              Administrators will not see your name. The report still appears in your own My reports.
            </p>
          </section>

          <section className="st-card">
            <h3 style={{ marginBottom: 14 }}>Safety check</h3>
            {seg('ongoing', 'Is the incident still happening?')}
            {seg('safe', 'Are you safe right now?')}
            {f.safe === 'No' && (
              <p className="sr-alert" role="alert">Do not wait for this form. Call 112 or contact campus security now.</p>
            )}
          </section>

          <section className="st-card">
            <h3>Ready to submit</h3>
            <div className="sr-bar" role="progressbar" aria-valuemin={0} aria-valuemax={checks.length} aria-valuenow={ready} aria-label="Required fields completed">
              <div className="sr-bar-fill" style={{ '--p': (ready / checks.length) * 100 }} />
            </div>
            <ul className="sr-list">
              {checks.map(([label, ok]) => <li key={label} className={ok ? 'is-on' : ''}>{label}</li>)}
            </ul>
          </section>

          <div className="sr-actions">
            <button type="submit" className="st-btn st-btn-accent" disabled={busy}>{busy ? 'Submitting…' : 'Submit report'}</button>
            {sendErr && <p className="st-error" role="alert">{sendErr}</p>}
            <p className="st-muted">Your draft saves automatically in this tab. An attached file is not kept after a refresh.</p>
          </div>
        </aside>
      </form>

      {done && (
        <div className="sr-overlay" onMouseDown={(e) => { if (e.target === e.currentTarget) setDone(null); }}>
          <div className="sr-sheet" role="dialog" aria-modal="true" aria-labelledby="sr-done-title">
            <div className="sr-check"><Icon name="check" size={40} /></div>
            <h2 id="sr-done-title">Report received</h2>
            <p className="st-muted">
              Keep this reference ID to follow your report.{done.anon ? ' It was submitted anonymously.' : ''}
            </p>
            <p className="sr-ref">{done.id}</p>
            <p className="st-muted" role="status">{copied}</p>
            {done.unsafe && <p className="sr-alert">This form does not send an emergency alert. Call 112 now.</p>}
            <div className="sr-sheet-actions">
              <button ref={copyRef} type="button" className="st-btn st-btn-accent" onClick={copy}>Copy reference ID</button>
              <button type="button" className="st-btn" onClick={() => go('track',done.id)}>Track this report</button>
              <button type="button" className="st-btn st-btn-ghost" onClick={() => go('reports')}>View my reports</button>
              <button type="button" className="st-btn st-btn-ghost" onClick={() => setDone(null)}>Report another</button>
            </div>
          </div>
        </div>
      )}
    </>
  );
}
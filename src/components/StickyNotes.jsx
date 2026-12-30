import { useCallback, useEffect, useState } from 'react';
import { loadNotes, addNote, deleteNote } from '../api';
import './StickyNotes.css';

const when = (d) => new Date(d).toLocaleString('en-IN', { day: 'numeric', month: 'short', hour: 'numeric', minute: '2-digit' });
const calm = () => window.matchMedia('(prefers-reduced-motion: reduce)').matches;

// Types the text out once; screen readers get the full text at once.
function Typed({ text }) {
  const [n, setN] = useState(calm() ? text.length : 0);
  useEffect(() => {
    if (calm()) return undefined;
    const t = setInterval(() => setN((x) => (x >= text.length ? x : x + 1)), 40);
    return () => clearInterval(t);
  }, [text]);
  return (
    <>
      <span aria-hidden="true">{text.slice(0, n)}</span>
      <span className="sn-sr">{text}</span>
    </>
  );
}

// Internal sticky notes of one report (admin + assigned staff). History comes back for admins only.
export default function StickyNotes({ refId }) {
  const [notes, setNotes] = useState([]);
  const [history, setHistory] = useState([]);
  const [text, setText] = useState('');
  const [busy, setBusy] = useState(false);
  const [error, setError] = useState('');
  const [showAll, setShowAll] = useState(false);

  const merge = (list, more) =>
    [
      ...more.map((m) => ({ ...m, mine: m.mine ?? list.find((n) => n.id === m.id)?.mine })), // socket copies carry no "mine"
      ...list.filter((n) => !more.some((m) => m.id === n.id)),
    ].sort((a, b) => new Date(b.at) - new Date(a.at));

  const load = useCallback(async () => {
    const r = await loadNotes(refId);
    if (r.error) return setError(r.error);
    setError('');
    setNotes((l) => merge(l, r.notes).filter((n) => r.notes.some((x) => x.id === n.id)));
    setHistory(r.history);
  }, [refId]);

  useEffect(() => {
    load();
    const onNote = (e) => {
      const d = e.detail;
      if (d.referenceId !== refId) return;
      if (d.removedId) setNotes((l) => l.filter((n) => n.id !== d.removedId));
      else setNotes((l) => merge(l, [d.note]));
    };
    window.addEventListener('sentra:note', onNote);
    return () => window.removeEventListener('sentra:note', onNote);
  }, [load, refId]);

  const save = async (e) => {
    e.preventDefault();
    if (!text.trim() || busy) return;
    setBusy(true);
    setError('');
    const r = await addNote(refId, text.trim());
    if (r.error) setError(r.error);
    else {
      setNotes((l) => merge(l, [r.note]));
      setText('');
    }
    setBusy(false);
  };

  const remove = async (id) => {
    if (!window.confirm('Remove this note?')) return;
    setError('');
    const r = await deleteNote(refId, id);
    if (r.error) return setError(r.error);
    setNotes((l) => l.filter((n) => n.id !== id));
    load();
  };

  const [latest, ...older] = notes;
  const closeBtn = (n) => n.mine && (
    <button type="button" className="sn-x" aria-label="Remove note" title="Remove note" onClick={() => remove(n.id)}>×</button>
  );

  return (
    <aside className="sn" aria-label="Internal notes">
      {latest && (
        <div key={latest.id} className="sn-note" role="status">
          {closeBtn(latest)}
          <h4>📌 Internal note</h4>
          <p className="sn-text"><Typed text={latest.text} /></p>
          <small>— {latest.by} · {when(latest.at)}</small>
        </div>
      )}

      {(showAll ? older : older.slice(0, 2)).map((n) => (
        <div key={n.id} className="sn-old">
          {closeBtn(n)}
          <p>{n.text}</p>
          <small>— {n.by} · {when(n.at)}</small>
        </div>
      ))}

      {older.length > 2 && (
        <button type="button" className="sn-more" onClick={() => setShowAll(!showAll)}>
          {showAll ? 'Show less' : `Show ${older.length - 2} more`}
        </button>
      )}

      <form className="sn-form" onSubmit={save}>
        <textarea rows="3" maxLength="500" value={text} disabled={busy} aria-label="New internal note"
          placeholder="Write an internal note…" onChange={(e) => setText(e.target.value)} />
        <button type="submit" disabled={busy || !text.trim()}>{busy ? 'Saving…' : 'Stick note'}</button>
        <span>Only admin and the assigned staff can see this.</span>
      </form>

      {error && <p className="sn-error" role="alert">{error}</p>}

      {history.length > 0 && (
        <details className="sn-log">
          <summary>Change history ({history.length})</summary>
          <ul>
            {history.map((h) => (
              <li key={h.id}>
                <b>{h.by}</b> · {h.type}{h.from ? `: ${h.from} → ${h.to}` : h.to ? `: ${h.to}` : ''}
                <small> · {when(h.at)}</small>
              </li>
            ))}
          </ul>
        </details>
      )}
    </aside>
  );
}

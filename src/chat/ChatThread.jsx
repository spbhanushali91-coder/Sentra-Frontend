// One report's chat, used by student, staff and admin.
//   <ChatThread key={ref} refId={ref} onChanged={reloadList} onOpenReport={openFn} initialThread="reporter" />
// The server decides who may see what; "internal" tab appears only when chat.hasInternal is true.
import { useCallback, useEffect, useRef, useState } from 'react';
import { loadChatThread, sendChatMessage } from '../api';
import { connectAlerts } from '../realtime';
import './chat.css';

const MAX = 1000;

const who = (m, chat) => {
  if (m.mine) return 'You';
  if (m.from === 'team') return 'Campus team';
  if (m.from === 'reporter') return chat.anon ? 'Anonymous reporter' : 'Reporter';
  if (m.from === 'staff') return chat.staff || 'Staff';
  return 'Admin';
};
const when = (at) => new Date(at).toLocaleString('en-IN', { day: 'numeric', month: 'short', hour: 'numeric', minute: '2-digit' });

export default function ChatThread({ refId, initialThread = 'reporter', onChanged, onOpenReport }) {
  const [thread, setThread] = useState(initialThread);
  const [data, setData] = useState(null); // { key, chat, messages }
  const [drafts, setDrafts] = useState({ reporter: '', internal: '' }); // separate, so a note can't be sent to the reporter
  const [error, setError] = useState('');
  const [busy, setBusy] = useState(false);
  const logRef = useRef(null);
  const latest = useRef(0); // ignores an older answer that arrives late
  const changed = useRef(onChanged);
  changed.current = onChanged;

  const key = refId + ':' + thread;
  const current = data?.key === key ? data : null;
  const chat = data?.chat?.id === refId ? data.chat : null;
  const internal = thread === 'internal';
  const text = drafts[thread];

  const load = useCallback(async () => {
    const mine = ++latest.current;
    const r = await loadChatThread(refId, thread);
    if (mine !== latest.current) return;
    if (r.error) return setError(r.error);
    setError('');
    setData({ key: refId + ':' + thread, chat: r.chat, messages: r.messages });
    changed.current?.(); // opening marks it read
  }, [refId, thread]);

  useEffect(() => {
    setError('');
    load();
    let wasOffline = false;
    const live = connectAlerts({
      onChat: (d) => { if (d.referenceId === refId && d.thread === thread) load(); },
      onStatus: (s) => {
        if (s === 'offline') wasOffline = true;
        if (s === 'online' && wasOffline) { wasOffline = false; load(); } // catch up after a disconnect
      },
    });
    return () => { latest.current++; live.close(); };
  }, [refId, thread, load]);

  const count = current?.messages.length;
  useEffect(() => {
    const el = logRef.current;
    if (el) el.scrollTop = el.scrollHeight;
  }, [count, key]);

  const send = async (e) => {
    e.preventDefault();
    const body = text.trim();
    if (!body || busy || !current) return;
    setBusy(true);
    setError('');
    const r = await sendChatMessage(refId, body, thread);
    setBusy(false);
    if (r.error) return setError(r.error);
    setDrafts((d) => ({ ...d, [thread]: '' }));
    setData((d) => (d?.key === key ? { ...d, messages: r.messages } : d));
    changed.current?.();
  };

  return (
    <section className={'chat' + (internal ? ' chat-internal' : '')}>
      {chat && (
        <header className="chat-head">
          <div>
            <strong>{chat.id} · {chat.category}</strong>
            <span>{chat.title}</span>
            <span>{chat.location} · {chat.status}{chat.side !== 'reporter' && ' · Staff: ' + (chat.staff || 'not assigned')}</span>
          </div>
          {onOpenReport && <button type="button" onClick={() => onOpenReport(chat.id)}>View report</button>}
        </header>
      )}

      {chat?.hasInternal && (
        <div className="chat-tabs">
          <button type="button" aria-pressed={!internal} onClick={() => setThread('reporter')}>Reporter chat</button>
          <button type="button" aria-pressed={internal} onClick={() => setThread('internal')}>Internal (staff)</button>
        </div>
      )}
      {internal && <p className="chat-note">Only admin and assigned staff can see this. The reporter cannot.</p>}

      <div className="chat-log" ref={logRef} role="log" aria-live="polite">
        {!current && !error && <p className="chat-empty">Loading…</p>}
        {current && !current.messages.length && <p className="chat-empty">No messages yet.</p>}
        {current?.messages.map((m, i) => (
          <div key={i} className={'chat-msg' + (m.mine ? ' is-mine' : '')}>
            <small>{who(m, current.chat)} · {when(m.at)}</small>
            <p>{m.text}</p>
          </div>
        ))}
      </div>

      {error && <p className="chat-error" role="alert">{error}</p>}
      {chat?.closed ? (
        <p className="chat-note">This report is resolved, so messages are closed.</p>
      ) : (
        <form className="chat-form" onSubmit={send}>
          <textarea
            rows={2}
            maxLength={MAX}
            aria-label="Write a message"
            placeholder={internal ? 'Internal message' : chat?.side === 'reporter' ? 'Message the campus team' : 'Message the reporter'}
            value={text}
            onChange={(e) => setDrafts((d) => ({ ...d, [thread]: e.target.value }))}
            onKeyDown={(e) => { if (e.key === 'Enter' && !e.shiftKey && !e.nativeEvent.isComposing) send(e); }}
          />
          <button type="submit" disabled={busy || !current || !text.trim()}>{busy ? 'Sending…' : 'Send'}</button>
        </form>
      )}
    </section>
  );
}

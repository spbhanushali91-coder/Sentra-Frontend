// Admin "Messages" page: one chat per report, so it is always clear which incident is being discussed.
import { useCallback, useEffect, useState } from 'react';
import { loadChats } from '../api';
import { connectAlerts } from '../realtime';
import ChatThread from '../chat/ChatThread';
import './AdminMessages.css';

const FILTERS = ['All', 'Unread', 'Staff', 'Reporter'];
const REF_RE = /^SEN-\d{4}-\d{6}$/;
const unreadOf = (c) => c.unread.reporter + c.unread.internal;

const matches = {
  All: () => true,
  Unread: (c) => unreadOf(c) > 0,
  Staff: (c) => Boolean(c.staff),
  Reporter: (c) => c.last?.thread === 'reporter',
};

const preview = (c) => {
  const m = c.last;
  if (!m) return 'No messages yet';
  const who = m.mine ? 'You' : m.from === 'staff' ? c.staff || 'Staff' : m.from === 'reporter' ? 'Reporter' : m.from === 'team' ? 'Campus team' : 'Admin';
  return (m.thread === 'internal' ? '[Internal] ' : '') + who + ': ' + m.text;
};

export default function AdminMessages({ onOpenReport, staffView, openId   }) {
  const filters = staffView ? ['All', 'Unread'] : FILTERS;
  const [chats, setChats] = useState(null);
  const [error, setError] = useState('');
  const [query, setQuery] = useState('');
  const [filter, setFilter] = useState('All');
  const [open, setOpen] = useState(openId ? { id: openId, thread: 'reporter' } : null); // { id, thread }
  
  const load = useCallback(async () => {
    const r = await loadChats();
    if (r.error) return setError(r.error);
    setError('');
    setChats(r.chats);
  }, []);

  useEffect(() => {
    load();
    const live = connectAlerts({
      onChat: load,
      onStatus: (s) => { if (s === 'online') load(); }, // catch up after a reconnect
    });
    return () => live.close();
  }, [load]);

  const q = query.trim().toLowerCase();
  const list = (chats || []).filter(
    (c) => matches[filter](c) && (!q || [c.id, c.staff, c.title, c.category].join(' ').toLowerCase().includes(q))
  );
  // A report with no staff and no messages is not in the list; typing its full ID opens a new chat.
  const ref = query.trim().toUpperCase();
  const canStart = chats && REF_RE.test(ref) && !chats.some((c) => c.id === ref);

  return (
    <div className="am">
      <aside className="am-list">
        <h1>Messages</h1>
        <input
          type="search"
          aria-label="Search chats"
          placeholder={staffView ? 'Reference ID or title' : 'Reference ID or staff name'}
          value={query}
          onChange={(e) => setQuery(e.target.value)}
        />
        <div className="am-filters">
          {filters.map((f) => (
            <button key={f} type="button" aria-pressed={filter === f} onClick={() => setFilter(f)}>{f}</button>
          ))}
        </div>

        {error && <p className="chat-error" role="alert">{error}</p>}
        {!chats && !error && <p className="am-empty">Loading…</p>}
        {canStart && (
          <button type="button" className="am-item" onClick={() => setOpen({ id: ref, thread: 'reporter' })}>
            Open chat for {ref}
          </button>
        )}
        {chats && !list.length && !canStart && <p className="am-empty">No chats found.</p>}

        {list.map((c) => (
          <button
            key={c.id}
            type="button"
            className="am-item"
            aria-current={open?.id === c.id || undefined}
            onClick={() => setOpen({ id: c.id, thread: !c.unread.reporter && c.unread.internal ? 'internal' : 'reporter' })}
          >
            <span className="am-top">
              <strong>{c.id}</strong>
              {unreadOf(c) > 0 && <em>{unreadOf(c)} new</em>}
            </span>
            <span>{c.category} · {c.location}</span>
            <span className="am-preview">{preview(c)}</span>
          </button>
        ))}
      </aside>

      <div className="am-chat">
        {open ? (
          <ChatThread key={open.id} refId={open.id} initialThread={open.thread} onChanged={load} onOpenReport={onOpenReport} />
        ) : (
          <p className="am-empty">Select a chat.</p>
        )}
      </div>
    </div>
  );
}

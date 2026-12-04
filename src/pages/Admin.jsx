import { useState } from 'react';
import Badge from '../components/Badge';
import { CATS, STATUSES, adminView } from '../api';

function Detail({ inc, onSave }) {
  const [s, setS] = useState(inc.status);
  const [c, setC] = useState(inc.category);
  const [a, setA] = useState(inc.assignee);
  const [o, setO] = useState(inc.outcome);
  return (
    <div className="card">
      <h2>{inc.id}</h2>
      <p><strong>{inc.title}</strong></p>
      <p>{inc.description}</p>
      <p className="mu">
        Reporter: {inc.anon ? 'Identity withheld (anonymous)' : inc.who} · {inc.location || 'No location'} · {inc.createdAt}
        {inc.file ? ' · Attachment: ' + inc.file : ''}
      </p>
      <div className="row">
        <div><label htmlFor="s">Status</label><select id="s" value={s} onChange={(e) => setS(e.target.value)}>{STATUSES.map((x) => <option key={x}>{x}</option>)}</select></div>
        <div><label htmlFor="c">Category</label><select id="c" value={c} onChange={(e) => setC(e.target.value)}>{CATS.map((x) => <option key={x}>{x}</option>)}</select></div>
        <div><label htmlFor="a">Assigned to</label><input id="a" value={a} onChange={(e) => setA(e.target.value)} /></div>
      </div>
      <label htmlFor="o">Outcome note</label>
      <textarea id="o" value={o} onChange={(e) => setO(e.target.value)} />
      <p><button className="btn" onClick={() => onSave(inc.id, { status: s, category: c, assignee: a, outcome: o })}>Save changes</button></p>
    </div>
  );
}

export default function Admin({ user, items, onUpdate }) {
  const [fs, setFs] = useState('');
  const [fc, setFc] = useState('');
  const [sel, setSel] = useState(null);

  // Role guard (AC-01). The backend must enforce this too.
  if (user.role !== 'admin')
    return (
      <div className="card deny" role="alert">
        <h2>Access refused</h2>
        <p>The administrator dashboard is only available to administrators.</p>
      </div>
    );

  const all = items.map(adminView);
  const list = all.filter((i) => (!fs || i.status === fs) && (!fc || i.category === fc));
  const cur = all.find((i) => i.id === sel);
  const stats = [['Total', all.length], ...STATUSES.map((s) => [s, all.filter((i) => i.status === s).length])];

  return (
    <div>
      <h1>Administrator dashboard</h1>
      <div className="grid">
        {stats.map(([l, n]) => <div className="card" key={l}><div className="stat">{n}</div><div className="mu">{l}</div></div>)}
      </div>
      <div className="card">
        <div className="row">
          <div><label htmlFor="fs">Filter by status</label><select id="fs" value={fs} onChange={(e) => setFs(e.target.value)}><option value="">All statuses</option>{STATUSES.map((x) => <option key={x}>{x}</option>)}</select></div>
          <div><label htmlFor="fc">Filter by category</label><select id="fc" value={fc} onChange={(e) => setFc(e.target.value)}><option value="">All categories</option>{CATS.map((x) => <option key={x}>{x}</option>)}</select></div>
        </div>
        <div className="tw" style={{ marginTop: '.8rem' }}>
          <table>
            <thead><tr><th>Reference</th><th>Title</th><th>Category</th><th>Status</th><th></th></tr></thead>
            <tbody>
              {list.map((i) => (
                <tr key={i.id} className={i.id === sel ? 'sel' : ''}>
                  <td>{i.id}</td><td>{i.title}</td><td>{i.category}</td><td><Badge s={i.status} /></td>
                  <td><button className="btn alt" onClick={() => setSel(i.id)} aria-label={'Open ' + i.id}>Open</button></td>
                </tr>
              ))}
            </tbody>
          </table>
        </div>
        {!list.length && <p className="mu">No reports match these filters.</p>}
      </div>
      {cur && <Detail key={cur.id} inc={cur} onSave={onUpdate} />}
    </div>
  );
}

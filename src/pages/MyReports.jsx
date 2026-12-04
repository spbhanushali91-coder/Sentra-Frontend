import { useState } from 'react';
import Badge from '../components/Badge';

export default function MyReports({ items, user, go }) {
  const mine = items.filter((i) => i.reporter === user.id);
  const [sel, setSel] = useState(null);
  const cur = mine.find((i) => i.id === sel);
  return (
    <>
    <div className="card">
      <h1>My reports</h1>
      {mine.length ? (
        <div className="tw">
          <table>
            <thead><tr><th>Reference</th><th>Title</th><th>Date</th><th>Status</th><th></th></tr></thead>
            <tbody>
              {mine.map((i) => (
                <tr key={i.id}>
                  <td>{i.id}</td>
                  <td>{i.title}{i.anon && <span className="mu"> (anonymous)</span>}</td>
                  <td>{i.createdAt}</td>
                  <td><Badge s={i.status} /></td>
                  <td><button className="btn alt" onClick={() => setSel(i.id)} aria-label={'View ' + i.id}>View</button></td>
                </tr>
              ))}
            </tbody>
          </table>
        </div>
      ) : (
        <p>You have not submitted any reports yet. <button className="btn alt" onClick={() => go('report')}>Report an incident</button></p>
      )}
    </div>
    {cur && (
      <div className="card" aria-live="polite">
        <h2>{cur.id}</h2>
        <p><strong>{cur.title}</strong> <Badge s={cur.status} /></p>
        <p>{cur.description}</p>
        <p className="mu">{cur.category} · {cur.location || 'No location'} · {cur.createdAt}{cur.file ? ' · Attachment: ' + cur.file : ''}</p>
        <p><strong>Outcome:</strong> {cur.outcome || 'No update yet.'}</p>
        <button className="btn alt" onClick={() => setSel(null)}>Close</button>
      </div>
    )}
    </>
  );
}

import Badge from '../components/Badge';
import { STATUSES } from '../api';

export default function Dashboard({ items, user, go }) {
  const mine = items.filter((i) => i.reporter === user.id);
  const recent = mine.slice(-3).reverse();
  return (
    <div>
      <h1>Welcome, {user.name}</h1>
      <p><button className="btn" onClick={() => go('report')}>Report an incident</button></p>
      <div className="grid">
        {STATUSES.map((s) => (
          <div className="card" key={s}><div className="stat">{mine.filter((i) => i.status === s).length}</div><div className="mu">{s}</div></div>
        ))}
      </div>
      <div className="card">
        <h2>Recent reports</h2>
        {recent.length ? (
          <>
            <ul>{recent.map((i) => <li key={i.id}>{i.id}: {i.title} <Badge s={i.status} /></li>)}</ul>
            <button className="btn alt" onClick={() => go('mine')}>View all my reports</button>
          </>
        ) : <p className="mu">You have not submitted any reports yet.</p>}
      </div>
    </div>
  );
}

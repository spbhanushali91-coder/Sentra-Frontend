import { useEffect, useState } from 'react';
import { loadUsers, updateUser } from '../api';

const ROLE_NAMES = { student: 'Student', staff: 'Staff', admin: 'Admin' };

// Old accounts have no isApproved value, so only an explicit false means "pending".
const stateOf = (u) => {
  if (u.isActive === false) return 'Disabled';
  return u.isApproved === false ? 'Pending' : 'Active';
};

export default function Users() {
  const [users, setUsers] = useState([]);
  const [loading, setLoading] = useState(true);
  const [search, setSearch] = useState('');
  const [role, setRole] = useState('');
  const [busy, setBusy] = useState('');
  const [message, setMessage] = useState('');
  const [error, setError] = useState('');

  useEffect(() => {
    let active = true;
    const load = () => loadUsers().then((r) => {
      if (!active) return;
      if (r.error) setError(r.error);
      else setUsers(r.users);
      setLoading(false);
    });

    load();
    window.addEventListener('sentra:users', load); // sent by realtime.js on a new staff sign-up
    return () => {
      active = false;
      window.removeEventListener('sentra:users', load);
    };
  }, []);

  const act = async (user, action) => {
    if (busy) return;
    if (action === 'disable' && !window.confirm(`Disable ${user.name}? They will not be able to sign in.`)) return;

    setBusy(user.id);
    setMessage('');
    setError('');
    const r = await updateUser(user.id, action);
    if (r.error) {
      setError(r.error);
    } else {
      setUsers((list) => list.map((u) => (u.id === r.user.id ? r.user : u)));
      const done = { approve: 'approved', disable: 'disabled', enable: 'enabled' };
      setMessage(`${r.user.name} ${done[action]}.`);
    }
    setBusy('');
  };

  const q = search.trim().toLowerCase();
  const shown = users.filter((u) =>
    (!role || u.role === role) &&
    (!q || [u.name, u.email, u.department, u.staffId, u.rollNo]
      .some((v) => String(v || '').toLowerCase().includes(q))));
  const pending = users.filter((u) => u.role === 'staff' && stateOf(u) === 'Pending').length;

  return (
    <>
      <div className="sd-top">
        <div>
          <h1>User management</h1>
          <p className="sd-muted">
            Approve new staff and disable accounts. Staff waiting for approval: {pending}
          </p>
        </div>
      </div>

      <section className="sd-box">
        <div className="sd-ad-filters">
          <label>
            Search
            <input
              value={search}
              onChange={(e) => setSearch(e.target.value)}
              placeholder="Name, email, department or ID"
            />
          </label>
          <label>
            Role
            <select value={role} onChange={(e) => setRole(e.target.value)}>
              <option value="">All roles</option>
              {Object.entries(ROLE_NAMES).map(([k, v]) => <option key={k} value={k}>{v}</option>)}
            </select>
          </label>
        </div>

        {loading && <p className="sd-muted">Loading users…</p>}
        {message && <p role="status">{message}</p>}
        {error && <p className="sd-error" role="alert">{error}</p>}

        <div className="tw">
          <table className="sd-m-table">
            <thead>
              <tr>
                <th>Name</th>
                <th>Email</th>
                <th>Role</th>
                <th>Department</th>
                <th>Status</th>
                <th>Action</th>
              </tr>
            </thead>
            <tbody>
              {shown.map((u) => (
                <tr key={u.id}>
                  <td className="sd-wrap">{u.name}</td>
                  <td>{u.email}</td>
                  <td>{ROLE_NAMES[u.role] || u.role}</td>
                  <td>{u.department || '—'}</td>
                  <td>{stateOf(u)}</td>
                  <td>
                    {u.role === 'admin' ? '—' : (
                      <>
                        {u.role === 'staff' && u.isApproved === false && (
                          <button type="button" className="sd-btn sd-btn-accent sd-small"
                            disabled={!!busy} onClick={() => act(u, 'approve')}>
                            Approve
                          </button>
                        )}{' '}
                        <button type="button" className="sd-btn sd-btn-outline sd-small"
                          disabled={!!busy} onClick={() => act(u, u.isActive === false ? 'enable' : 'disable')}>
                          {u.isActive === false ? 'Enable' : 'Disable'}
                        </button>
                      </>
                    )}
                  </td>
                </tr>
              ))}
            </tbody>
          </table>
        </div>

        {!loading && !shown.length && <p className="sd-muted">No users found.</p>}
      </section>
    </>
  );
}

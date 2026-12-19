import { useState } from 'react';
import { signIn, signUp } from '../api';

const LABEL = { student: 'Student', staff: 'Staff', admin: 'Administrator' };

export default function Auth({ role, onBack, onAuth }) {
  const canSignUp = role !== 'admin'; // admin accounts are created by the institution, not self-registered
  const [mode, setMode] = useState('in');
  const [f, setF] = useState({ name: '', email: '', password: '', confirm: '' });
  const [er, setEr] = useState({});
  const [msg, setMsg] = useState('');
  const [busy, setBusy] = useState(false); // true while the request is in flight
  const set = (k) => (e) => setF({ ...f, [k]: e.target.value });
  const up = mode === 'up';

  const submit = async (e) => {
    e.preventDefault();
    if (busy) return;
    const x = {};
    if (up && f.name.trim().length < 2) x.name = 'Enter your full name.';
    if (!/^\S+@\S+\.\S+$/.test(f.email)) x.email = 'Enter a valid email address.';
    if (up && f.password.length < 8) x.password = 'Use at least 8 characters.';
    if (!up && !f.password) x.password = 'Enter your password.';
    if (up && f.confirm !== f.password) x.confirm = 'Passwords do not match.';
    setEr(x);
    if (Object.keys(x).length) return;

    setBusy(true);
    try {
      if (up) {
        const r = await signUp({ ...f, role });
        if (r.error) {
          // "already exists" belongs under the email box; anything else (network, rate limit...) goes in the form message
          return setEr(/already exists/i.test(r.error) ? { email: r.error } : { form: r.error });
        }
        setMode('in');
        setF({ ...f, password: '', confirm: '' });
        setMsg('Account created. Sign in to continue.');
      } else {
        const r = await signIn({ ...f, role });
        if (r.error) return setEr({ form: r.error });
        onAuth(r.user);
      }
    } finally {
      setBusy(false);
    }
  };
  const Field = (k, label, type = 'text', auto) => (
    <>
      <label htmlFor={k}>{label}</label>
      <input id={k} type={type} value={f[k]} onChange={set(k)} autoComplete={auto} />
      {er[k] && <p className="err" role="alert">{er[k]}</p>}
    </>
  );

  return (
    <main className="narrow">
      <button className="btn alt" onClick={onBack}>Change role</button>
      <div className="card" style={{ marginTop: '1rem' }}>
        <h1>{up ? 'Create your account' : 'Sign in'} as {LABEL[role].toLowerCase()}</h1>
        {canSignUp && (
          <div className="tabs" role="tablist">
            <button role="tab" aria-selected={!up} onClick={() => { setMode('in'); setEr({}); }}>Sign in</button>
            <button role="tab" aria-selected={up} onClick={() => { setMode('up'); setEr({}); setMsg(''); }}>New user? Sign up</button>
          </div>
        )}
        {msg && <p className="ok" role="status">{msg}</p>}
        <form onSubmit={submit} noValidate>
          {up && Field('name', 'Full name', 'text', 'name')}
          {Field('email', 'Campus email', 'email', 'username')}
          {Field('password', 'Password', 'password', up ? 'new-password' : 'current-password')}
          {up && Field('confirm', 'Confirm password', 'password', 'new-password')}
          {er.form && <p className="err" role="alert">{er.form}</p>}
          <p><button className="btn" type="submit" disabled={busy}>{busy ? 'Please wait…' : up ? 'Create account' : 'Sign in'}</button></p>
        </form>
        {!canSignUp && <p className="mu">Administrator accounts are issued by your institution.</p>}
      </div>
    </main>
  );
}
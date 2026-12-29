
import { useState } from 'react';
import { signIn, signUp } from '../api';

const LABEL = {
  student: 'Student',
  staff: 'Staff',
  admin: 'Administrator',
};

const INITIAL_FORM = {
  name: '',
  email: '',
  password: '',
  confirm: '',
  phone: '',
  rollNo: '',
  department: '',
  year: '',
  staffId: '',
  designation: '',
  availability: 'available',
};

export default function Auth({ role, onBack, onAuth }) {
  const canSignUp = role !== 'admin';

  const [mode, setMode] = useState('in');
  const [f, setF] = useState({ ...INITIAL_FORM });
  const [er, setEr] = useState({});
  const [msg, setMsg] = useState('');
  const [busy, setBusy] = useState(false);

  const up = mode === 'up';

  const set = (k) => (e) =>
    setF((prev) => ({ ...prev, [k]: e.target.value }));

  const validate = () => {
    const x = {};

    if (up && f.name.trim().length < 2) {
      x.name = 'Enter your full name.';
    }

    if (!/^\S+@\S+\.\S+$/.test(f.email.trim())) {
      x.email = 'Enter a valid email address.';
    }

    if (up && f.password.length < 8) {
      x.password = 'Use at least 8 characters.';
    }

    if (!up && !f.password) {
      x.password = 'Enter your password.';
    }

    if (up && f.confirm !== f.password) {
      x.confirm = 'Passwords do not match.';
    }

    if (up) {
      const phone = f.phone.replace(/[\s()-]/g, '');

      if (!/^\+?\d{10,15}$/.test(phone)) {
        x.phone = 'Enter a valid mobile number.';
      }

      if (!f.department.trim()) {
        x.department = 'Enter your department.';
      }

      if (role === 'student') {
        if (!f.rollNo.trim()) {
          x.rollNo = 'Enter your roll number.';
        }

        if (!f.year.trim()) {
          x.year = 'Enter your academic year.';
        }
      }

      if (role === 'staff') {
        if (!f.staffId.trim()) {
          x.staffId = 'Enter your staff ID.';
        }

        if (!f.designation.trim()) {
          x.designation = 'Enter your designation.';
        }

        if (!['available', 'busy', 'offline'].includes(f.availability)) {
          x.availability = 'Select a valid availability.';
        }
      }
    }

    return x;
  };

  const submit = async (e) => {
    e.preventDefault();

    if (busy) return;

    const errors = validate();
    setEr(errors);

    if (Object.keys(errors).length) return;

    setBusy(true);
    setMsg('');

    try {
      if (up) {
        const payload = {
          name: f.name.trim(),
          email: f.email.trim(),
          password: f.password,
          role,
          phone: f.phone,
          department: f.department.trim(),
        };

        if (role === 'student') {
          payload.rollNo = f.rollNo.trim();
          payload.year = f.year.trim();
        }

        if (role === 'staff') {
          payload.staffId = f.staffId.trim();
          payload.designation = f.designation.trim();
          payload.availability = f.availability;
        }

        const r = await signUp(payload);

        if (r.error) {
          return setEr(
            /already exists/i.test(r.error)
              ? { email: r.error }
              : { form: r.error }
          );
        }

        setMode('in');
        setF((prev) => ({
          ...prev,
          password: '',
          confirm: '',
        }));
        setEr({});
        setMsg(role === 'staff'
          ? 'Account created. Please wait for admin approval before signing in.'
          : 'Account created. Sign in to continue.');
        } else {
        const r = await signIn({
          email: f.email.trim(),
          password: f.password,
          role,
        });

        if (r.error) {
          return setEr({ form: r.error });
        }

        onAuth(r.user);
      }
    } catch (error) {
      setEr({
        form: 'Something went wrong. Please try again.',
      });
    } finally {
      setBusy(false);
    }
  };

  const Field = (k, label, type = 'text', auto) => (
    <div className="auth-field" key={k}>
      <label htmlFor={k}>{label}</label>
      <input
        id={k}
        type={type}
        value={f[k]}
        onChange={set(k)}
        autoComplete={auto}
      />
      {er[k] && (
        <p className="err" role="alert">{er[k]}</p>
      )}
    </div>
  );

  const AvailabilityField = () => (
    <div className="auth-field">
      <label htmlFor="availability">Current availability</label>
      <select
        id="availability"
        value={f.availability}
        onChange={set('availability')}
      >
        <option value="available">Available</option>
        <option value="busy">Busy</option>
        <option value="offline">Offline</option>
      </select>
      {er.availability && (
        <p className="err" role="alert">{er.availability}</p>
      )}
    </div>
  );

  return (
    <main className="narrow">
      <button className="btn alt" type="button" onClick={onBack}>
        Change role
      </button>

      <div className="card" style={{ marginTop: '1rem' }}>
        <h1>
          {up ? 'Create your account' : 'Sign in'} as{' '}
          {LABEL[role].toLowerCase()}
        </h1>

        {canSignUp && (
          <div className="tabs" role="tablist">
            <button
              type="button"
              role="tab"
              aria-selected={!up}
              onClick={() => {
                setMode('in');
                setEr({});
                setMsg('');
              }}
            >
              Sign in
            </button>

            <button
              type="button"
              role="tab"
              aria-selected={up}
              onClick={() => {
                setMode('up');
                setEr({});
                setMsg('');
              }}
            >
              New user? Sign up
            </button>
          </div>
        )}

        {msg && <p className="ok" role="status">{msg}</p>}

        <form onSubmit={submit} noValidate>
          {up && (
            <>
              {Field('name', 'Full name', 'text', 'name')}
              {Field('phone', 'Mobile number', 'tel', 'tel')}

              {Field('department', 'Department')}

              {role === 'student' && (
                <>
                  {Field('rollNo', 'Roll number')}
                  {Field('year', 'Academic year')}
                </>
              )}

              {role === 'staff' && (
                <>
                  {Field('staffId', 'Staff ID')}
                  {Field('designation', 'Designation')}
                  <AvailabilityField />
                </>
              )}
            </>
          )}

          {Field('email', 'Campus email', 'email', 'username')}

          {Field(
            'password',
            'Password',
            'password',
            up ? 'new-password' : 'current-password'
          )}

          {up && Field(
            'confirm',
            'Confirm password',
            'password',
            'new-password'
          )}

          {er.form && (
            <p className="err" role="alert">{er.form}</p>
          )}

          <p>
            <button className="btn" type="submit" disabled={busy}>
              {busy
                ? 'Please wait…'
                : up
                  ? 'Create account'
                  : 'Sign in'}
            </button>
          </p>
        </form>

        {!canSignUp && (
          <p className="mu">
            Administrator accounts are issued by your institution.
          </p>
        )}
      </div>
    </main>
  );
}

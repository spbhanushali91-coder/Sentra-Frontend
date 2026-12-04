const ROLES = [
  ['student', 'Student', 'Report an incident and follow its progress.'],
  ['staff', 'Staff', 'Report an incident and follow its progress.'],
  ['admin', 'Administrator', 'Review, categorise and resolve reports.'],
];
export default function RoleSelect({ onPick }) {
  return (
    <main className="narrow">
      <h1>Welcome to Sentra</h1>
      <p className="mu">A safe place to report incidents on campus. Choose how you will use it.</p>
      <div className="roles">
        {ROLES.map(([k, t, d]) => (
          <button key={k} className="role" onClick={() => onPick(k)}>
            <strong>{t}</strong>
            <span className="mu">{d}</span>
          </button>
        ))}
      </div>
    </main>
  );
}

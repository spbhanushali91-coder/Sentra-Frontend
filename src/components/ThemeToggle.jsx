export default function ThemeToggle({ theme, onToggle }) {
  const dark = theme === 'dark';
  return (
    <button className="tt" onClick={onToggle} aria-pressed={dark} aria-label={dark ? 'Switch to light mode' : 'Switch to dark mode'}>
      <span aria-hidden="true">{dark ? '☀' : '☾'}</span> {dark ? 'Light' : 'Dark'}
    </button>
  );
}

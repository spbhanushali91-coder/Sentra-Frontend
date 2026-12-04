export default function Badge({ s }) {
  return <span className={'b b-' + s.replace(' ', '')}>{s}</span>;
}

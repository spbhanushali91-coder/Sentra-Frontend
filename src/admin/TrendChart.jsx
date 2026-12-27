// Reports per month (last 12). Plain SVG, no chart library needed.
export default function TrendChart({ data }) {
  const W = 720, H = 250, L = 34, R = 8, T = 18, B = 34;
  const max = Math.max(4, ...data.map((d) => d.total));
  const top = Math.ceil(max / 4) * 4;
  const bw = (W - L - R) / data.length;
  const y = (v) => T + (H - T - B) * (1 - v / top);
  const total = data.reduce((a, d) => a + d.total, 0);
  const summary = `Reports per month, last 12 months. ${total} in total. ` + data.map((d) => `${d.label}: ${d.total}`).join(', ') + '.';
  return (
    <figure className="sd-chart">
      <svg viewBox={`0 0 ${W} ${H}`} role="img" aria-label={summary}>
        {[0, top / 2, top].map((v) => (
          <g key={v}>
            <line x1={L} x2={W - R} y1={y(v)} y2={y(v)} className="sd-chart-grid" />
            <text x={L - 6} y={y(v) + 4} textAnchor="end" className="sd-chart-txt">{v}</text>
          </g>
        ))}
        {data.map((d, i) => {
          const x = L + i * bw + bw * 0.2;
          const w = bw * 0.6;
          return (
            <g key={d.month}>
              <rect x={x} y={y(d.total)} width={w} height={Math.max(0, y(0) - y(d.total))} rx="3" className="sd-chart-total" />
              <rect x={x} y={y(d.resolved)} width={w} height={Math.max(0, y(0) - y(d.resolved))} rx="3" className="sd-chart-res" />
              {d.total > 0 && <text x={x + w / 2} y={y(d.total) - 5} textAnchor="middle" className="sd-chart-val">{d.total}</text>}
              <text x={x + w / 2} y={H - 12} textAnchor="middle" className="sd-chart-txt">{d.label}</text>
            </g>
          );
        })}
      </svg>
      <figcaption className="sd-muted"><span className="sd-key k-total" /> Received <span className="sd-key k-res" /> Of those, resolved</figcaption>
    </figure>
  );
}
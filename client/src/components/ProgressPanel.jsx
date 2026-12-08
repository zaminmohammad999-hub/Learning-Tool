import { useState } from 'react';
import { Link, useNavigate } from 'react-router-dom';

/** Short axis labels for the six modules; falls back to the first part of the full name. */
const SHORT = { D1: 'VS Code', D2: 'Git & GitHub', D3: 'Claude Code', D4: 'AI Skills', D5: 'APIs & MCP', D6: 'AI Apps' };
const shortName = (d) => SHORT[d.id] || d.name.split(/ & |,/)[0];

/** The headline: how much of the course has been covered, as a ring. */
function Ring({ covered, total }) {
  const pct = total ? covered / total : 0;
  const r = 58;
  const c = 2 * Math.PI * r;
  return (
    <svg viewBox="0 0 140 140" className="ring" role="img" aria-label={`${Math.round(pct * 100)}% of the course covered: ${covered} of ${total} exercises`}>
      <circle cx="70" cy="70" r={r} className="ring-track" />
      {covered > 0 && (
        <circle cx="70" cy="70" r={r} className="ring-fill" strokeDasharray={`${pct * c} ${c}`} transform="rotate(-90 70 70)" />
      )}
      <text x="70" y="68" textAnchor="middle" className="ring-num">{Math.round(pct * 100)}%</text>
      <text x="70" y="88" textAnchor="middle" className="ring-cap">covered</text>
    </svg>
  );
}

/** Spider chart: one axis per module, value = share of that module's exercises taught. The goal is the full outer shape. */
function Spider({ domains, active, setActive }) {
  const navigate = useNavigate();
  const n = domains.length;
  const cx = 160;
  const cy = 128;
  const R = 92;
  const at = (i, f) => {
    const a = (-90 + (360 / n) * i) * (Math.PI / 180);
    return [cx + Math.cos(a) * R * f, cy + Math.sin(a) * R * f];
  };
  const poly = (f) => domains.map((_, i) => at(i, typeof f === 'function' ? f(i) : f).join(',')).join(' ');
  const val = (i) => domains[i].coverage.covered / (domains[i].coverage.total || 16);
  return (
    <svg viewBox="0 0 320 256" className="spider" role="img" aria-label="Spider chart of how much of each module has been covered">
      {[0.25, 0.5, 0.75].map((f) => <polygon key={f} points={poly(f)} className="spider-grid" />)}
      <polygon points={poly(1)} className="spider-goal" />
      {domains.map((_, i) => {
        const [x, y] = at(i, 1);
        return <line key={i} x1={cx} y1={cy} x2={x} y2={y} className="spider-axis" />;
      })}
      <polygon points={poly(val)} className="spider-area" />
      {domains.map((d, i) => {
        const [x, y] = at(i, val(i));
        const [lx, ly] = at(i, 1.16);
        const cos = Math.cos((-90 + (360 / n) * i) * (Math.PI / 180));
        const anchor = Math.abs(cos) < 0.2 ? 'middle' : cos > 0 ? 'start' : 'end';
        const on = active === i;
        return (
          <g
            key={d.id}
            role="link"
            style={{ cursor: 'pointer' }}
            onClick={() => navigate(`/curriculum#${d.id}`)}
            onKeyDown={(e) => e.key === 'Enter' && navigate(`/curriculum#${d.id}`)}
            onMouseEnter={() => setActive(i)}
            onMouseLeave={() => setActive(null)}
            onFocus={() => setActive(i)}
            onBlur={() => setActive(null)}
            tabIndex={0}
            aria-label={`${d.name}: ${d.coverage.covered} of ${d.coverage.total} exercises taught`}
          >
            <circle cx={x} cy={y} r={14} fill="transparent" />
            <circle cx={x} cy={y} r={on ? 6 : 4.5} className="spider-dot" />
            <text x={lx} y={ly + (Math.abs(cos) < 0.2 ? (ly < cy ? -2 : 10) : 4)} textAnchor={anchor} className={`spider-label ${on ? 'on' : ''}`}>
              {shortName(d)}
            </text>
          </g>
        );
      })}
    </svg>
  );
}

/** Home's first card: overall progress (ring + lessons bar) and coverage per module (spider chart). */
export default function ProgressPanel({ s }) {
  const [active, setActive] = useState(null);
  const cov = s.coverage;
  const d = active != null ? s.domains[active] : null;
  return (
    <section className="card section progress-panel" aria-labelledby="progress-title">
      <div className="card-head">
        <h2 id="progress-title">Progress</h2>
        <Link className="btn quiet small" to="/curriculum">Open course map →</Link>
      </div>
      <div className="progress-grid">
        <div className="progress-overall">
          <Link to="/curriculum" className="ring-link" aria-label="Open the course map">
            <Ring covered={cov.covered} total={cov.total || 96} />
          </Link>
          <div className="stack" style={{ gap: 12, minWidth: 0, flex: 1 }}>
            <div>
              <div className="row between"><span className="sub">Exercises taught</span><strong>{cov.covered} of {cov.total || 96}</strong></div>
              <div className="bar" role="progressbar" aria-label="Exercises taught" aria-valuenow={cov.covered} aria-valuemin={0} aria-valuemax={cov.total || 96}>
                <span style={{ width: `${(cov.covered / (cov.total || 96)) * 100}%` }} />
              </div>
            </div>
            <div>
              <div className="row between"><span className="sub">Lessons done</span><strong>{s.lessons.held} of 24</strong></div>
              <div className="bar" role="progressbar" aria-label="Lessons done" aria-valuenow={s.lessons.held} aria-valuemin={0} aria-valuemax={24}>
                <span style={{ width: `${(s.lessons.held / 24) * 100}%` }} />
              </div>
            </div>
          </div>
        </div>
        <div className="progress-spider">
          <Spider domains={s.domains} active={active} setActive={setActive} />
          <p className="caption spider-readout" aria-live="polite">
            {d ? (
              <><strong>{d.name}</strong>: {d.coverage.covered} of {d.coverage.total} exercises covered</>
            ) : (
              'Covered so far in each module. The goal is to fill the outer shape. Click a module to see its lessons.'
            )}
          </p>
        </div>
      </div>
      <ul className="module-legend" aria-label="Covered per module">
        {s.domains.map((m, i) => (
          <li key={m.id} className={active === i ? 'on' : ''} onMouseEnter={() => setActive(i)} onMouseLeave={() => setActive(null)}>
            <Link to={`/curriculum#${m.id}`}>
              <span className="faint">{i + 1}</span> {shortName(m)} <strong>{m.coverage.covered}/{m.coverage.total}</strong>
            </Link>
          </li>
        ))}
      </ul>
    </section>
  );
}

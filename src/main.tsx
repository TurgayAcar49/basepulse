import { StrictMode, useEffect, useState } from 'react';
import type { ReactNode } from 'react';
import { createRoot } from 'react-dom/client';
import '@fontsource/ibm-plex-mono/latin-400.css';
import '@fontsource/ibm-plex-mono/latin-600.css';
import {
  Activity, ArrowDownRight, ArrowRight, ArrowUpRight, BarChart3, CalendarDays, ChevronRight,
  Database, GitFork, Github, Info, LayoutGrid, Menu, RefreshCw, Repeat2, ShieldCheck, Target,
  Users, Wallet, X,
} from 'lucide-react';
import { ActivityChart } from './ActivityChart.tsx';
import { activityRanges, MIN_COHORT } from './analytics.ts';
import type { ActivityRange, Snapshot } from './analytics.ts';
import { count, dayRange, decimal, percent, updatedLabel } from './format.ts';
import { protocols } from './protocols.ts';
import { loadSnapshot } from './snapshot.ts';
import './style.css';

const github = 'https://github.com/TurgayAcar49/basepulse';
const navigation = [
  { id: 'overview', label: 'Overview', icon: LayoutGrid },
  { id: 'comparison', label: 'Protocol comparison', icon: BarChart3 },
  { id: 'retention', label: 'User retention', icon: Repeat2 },
  { id: 'wallets', label: 'Wallet behaviour', icon: Wallet },
  { id: 'methodology', label: 'Methodology', icon: GitFork },
  { id: 'sources', label: 'Data sources', icon: Database },
  { id: 'about', label: 'About', icon: Info },
];
type Protocol = typeof protocols[number];
type Results = Snapshot['results'][ActivityRange];
type State = { status: 'loading' | 'empty' | 'error' } | { status: 'ready'; data: Snapshot };

function ExternalLink({ to, children }: { to: string; children: ReactNode }) {
  return <a href={to} target="_blank" rel="noreferrer">{children}<ArrowUpRight size={14} aria-hidden="true" /></a>;
}

function ProtocolMark({ protocol }: { protocol: Protocol }) {
  return <span className={`protocol-mark ${protocol.id}`} aria-hidden="true">{protocol.letter}</span>;
}

function HeroArt() {
  return <div className="hero-art" aria-hidden="true">
    <svg viewBox="0 0 490 210" preserveAspectRatio="xMidYMid slice">
      <defs>
        <pattern id="hero-grid" width="24" height="24" patternUnits="userSpaceOnUse"><path d="M24 0H0V24" fill="none" stroke="#6389ea" strokeOpacity=".18" /></pattern>
        <linearGradient id="hero-lines" x1="0" y1="1" x2="1" y2="0"><stop stopColor="#3571ee" stopOpacity="0" /><stop offset=".55" stopColor="#447dec" stopOpacity=".5" /><stop offset="1" stopColor="#5889ff" stopOpacity=".2" /></linearGradient>
      </defs>
      <rect width="490" height="210" fill="url(#hero-grid)" />
      {Array.from({ length: 13 }, (_, i) => <path key={i}
        d={`M${10 + i * 5} ${218 + i * 5} C 157 ${252 + i * 7}, 164 ${145 + i * 3}, 243 ${108 + i * 4} S 386 ${118 + i * 8}, 446 ${24 + i * 5} S 519 ${-39 + i * 6}, 553 ${-44 + i * 9}`}
        fill="none" stroke="url(#hero-lines)" strokeWidth="1.2" />)}
      <path d="M175 154h45l13-14h29l11-12h43l26-26h35l21-21h57" fill="none" stroke="#6899ff" strokeOpacity=".66" />
      <circle cx="342" cy="102" r="3" fill="#99b8ff" /><circle cx="398" cy="81" r="3" fill="#99b8ff" />
    </svg>
  </div>;
}

function MetricCard({ icon, title, value, note }: { icon: ReactNode; title: string; value: string; note: string }) {
  return <div className="metric">
    <div className="metric-top"><span>{title}</span><span className="metric-icon">{icon}</span></div>
    <strong>{value}</strong><small>{note}</small>
  </div>;
}

function ScoreRanking({ metrics }: { metrics?: Results }) {
  const sorted = [...protocols].sort((a, b) => (metrics?.[b.id].score ?? -1) - (metrics?.[a.id].score ?? -1));
  return <section className="panel ranking" aria-labelledby="ranking-title">
    <div className="panel-header">
      <div><h2 id="ranking-title">Organic Retention Score</h2><p>Protocol ranking · 0–100</p></div>
      <span className="metric-icon"><Target size={17} /></span>
    </div>
    <ol>{sorted.map(protocol => {
      const score = metrics?.[protocol.id].score;
      return <li key={protocol.id}>
        <div><ProtocolMark protocol={protocol} /><span>{protocol.name}</span><strong>{decimal(score)}</strong></div>
        <div className="score-track" aria-hidden="true"><span style={{ width: `${score ?? 0}%`, background: protocol.color }} /></div>
      </li>;
    })}</ol>
    <a className="ranking-link" href="#methodology">How the score works <ArrowRight size={14} /></a>
  </section>;
}

function Comparison({ metrics, range, snapshot }: { metrics?: Results; range: ActivityRange; snapshot?: Snapshot }) {
  const [sort, setSort] = useState<'transactions' | 'active' | 'returningRate' | 'score'>('active');
  const sorted = [...protocols].sort((a, b) => (metrics?.[b.id][sort] ?? -1) - (metrics?.[a.id][sort] ?? -1));
  const heading = (label: string, key: typeof sort) => <th scope="col" aria-sort={sort === key ? 'descending' : 'none'}>
    <button type="button" onClick={() => setSort(key)}>{label}{sort === key && <ArrowDownRight size={13} />}</button>
  </th>;
  return <section id="comparison" className="panel compare-section" aria-labelledby="comparison-title">
    <div className="panel-header">
      <div><h2 id="comparison-title">Protocol comparison</h2><p>Successful direct calls to tracked Base routers</p></div>
      <span className="period-label"><CalendarDays size={14} />{snapshot ? dayRange(snapshot.observation.end - range, snapshot.observation.end) : `Last ${range} days`}</span>
    </div>
    <div className="table-window" tabIndex={0} role="region" aria-label="Scrollable protocol comparison">
      <table><thead><tr>
        <th scope="col">Protocol</th>{heading('Total transactions', 'transactions')}{heading('Active wallets', 'active')}
        {heading('Returning rate', 'returningRate')}<th scope="col">7D retention</th><th scope="col">30D retention</th>{heading('Score', 'score')}
      </tr></thead><tbody>{sorted.map(protocol => {
        const row = metrics?.[protocol.id];
        return <tr key={protocol.id}>
          <th scope="row"><span className="table-protocol"><ProtocolMark protocol={protocol} />{protocol.name}</span></th>
          <td>{count(row?.transactions)}</td><td>{count(row?.active)}</td><td>{percent(row?.returningRate)}</td>
          <td>{percent(row?.retention7)}</td><td>{percent(row?.retention30)}</td><td className="score-value">{decimal(row?.score)}</td>
        </tr>;
      })}</tbody></table>
    </div>
  </section>;
}

function Details({ snapshot, metrics, range }: { snapshot?: Snapshot; metrics?: Results; range: ActivityRange }) {
  const obs = snapshot?.observation;
  const window = obs ? dayRange(obs.end - range, obs.end) : `Last ${range} days`;
  return <>
    <section id="retention" className="panel detail" aria-labelledby="retention-title">
      <div className="panel-header"><div><h2 id="retention-title">User retention analytics</h2>
        <p>{obs ? `First observed ${dayRange(obs.cohortStart, obs.cohortEnd)} · followed through ${dayRange(obs.end - 1, obs.end)}` : 'No cohort snapshot available'}</p></div></div>
      <div className="table-window" tabIndex={0} role="region" aria-label="Scrollable cohort results">
        <table><thead><tr><th scope="col">Protocol</th><th scope="col">Eligible wallets</th><th scope="col">Returned by day 7</th><th scope="col">Returned by day 30</th></tr></thead>
          <tbody>{protocols.map(protocol => {
            const row = metrics?.[protocol.id];
            return <tr key={protocol.id}><th scope="row">{protocol.name}</th><td>{count(row?.cohort)}</td>
              <td>{row?.retention7 != null ? `${percent(row.retention7)} (${count(row.returned7)})` : 'N/A'}</td>
              <td>{row?.retention30 != null ? `${percent(row.retention30)} (${count(row.returned30)})` : 'N/A'}</td></tr>;
          })}</tbody>
        </table>
      </div>
      <p className="panel-note">Rates require at least {MIN_COHORT} eligible wallets and use the same cohort for both horizons.</p>
    </section>
    <section id="wallets" className="panel detail" aria-labelledby="wallets-title">
      <div className="panel-header"><div><h2 id="wallets-title">Wallet behaviour</h2><p>{window} · UTC</p></div></div>
      <div className="table-window" tabIndex={0} role="region" aria-label="Scrollable wallet behaviour">
        <table><thead><tr><th scope="col">Protocol</th><th scope="col">Returning</th><th scope="col">One-time</th><th scope="col">Same-day repeat</th><th scope="col">Avg. tx / wallet</th></tr></thead>
          <tbody>{protocols.map(protocol => {
            const row = metrics?.[protocol.id];
            return <tr key={protocol.id}><th scope="row">{protocol.name}</th><td>{count(row?.returning)}</td>
              <td>{count(row?.oneTime)}</td><td>{count(row?.singleDay)}</td><td>{decimal(row?.average)}</td></tr>;
          })}</tbody>
        </table>
      </div>
    </section>
    <div className="info-grid">
      <section id="methodology" className="panel detail prose" aria-labelledby="methodology-title">
        <span className="metric-icon"><GitFork size={18} /></span><h2 id="methodology-title">Methodology</h2>
        <p>Each interaction is a successful top-level Base transaction sent directly to a listed router. The wallet is the transaction sender. Overall figures deduplicate addresses across the tracked protocols.</p>
        <h3>Wallet behaviour</h3>
        <p>Active wallets are distinct observed senders. Returning wallets appear on at least two UTC days in the activity window. One-time wallets appear in exactly one transaction. Same-day repeat wallets have several transactions on just one UTC day.</p>
        <h3>Observed cohort retention</h3>
        <p>We search the full 75-day sample for an address’s first observed call. The cohort covers the middle 30 days, with 15 sampled lookback days before it and 30 sampled follow-up days after it. A return is a later observed day within days 1–7 or 1–30 after first observation.</p>
        <h3>Organic Retention Score</h3>
        <p className="formula">100 × (0.40 × Returning rate + 0.20 × 7D retention + 0.40 × 30D retention)</p>
        <p>This experimental score uses the selected activity window for returning rate and a fixed cohort for retention. Missing inputs yield N/A. Incentives are unverified. Bots, aggregators, smart accounts, and sample coverage can influence these figures. A wallet address may represent several people or belong to someone with several addresses.</p>
      </section>
      <section id="sources" className="panel detail prose" aria-labelledby="sources-title">
        <span className="metric-icon"><Database size={18} /></span><h2 id="sources-title">Data sources</h2>
        {snapshot && obs ? <>
          <dl className="source-meta">
            <div><dt>Provider</dt><dd><ExternalLink to={snapshot.source.url}>{snapshot.source.name}</ExternalLink></dd></div>
            <div><dt>Sample period</dt><dd>{dayRange(obs.start, obs.end)}</dd></div>
            <div><dt>Collected</dt><dd>{updatedLabel(snapshot.collectedAt)}</dd></div>
            <div><dt>Finalized blocks read</dt><dd>{count(snapshot.coverage.blocks)}</dd></div>
          </dl>
          <p>{snapshot.coverage.slotsPerDay} × {snapshot.coverage.secondsPerSlot}-second UTC windows per day. Figures cover observed calls inside those windows. Internal routes, other contracts, and activity outside sampled blocks are outside this dataset.</p>
          <p><ExternalLink to={`https://basescan.org/block/${snapshot.coverage.firstBlock}`}>First block</ExternalLink> · <ExternalLink to={`https://basescan.org/block/${snapshot.coverage.lastBlock}`}>Last block</ExternalLink></p>
        </> : <p>No verified snapshot is currently available.</p>}
        {protocols.map(protocol => <details key={protocol.id}>
          <summary>{protocol.name} contracts and evidence</summary>
          <ul>{(snapshot?.contracts?.find(item => item.id === protocol.id)?.contracts ?? protocol.contracts)
            .map(([name, address, documentation]) => <li key={address}>
            <strong>{name}</strong><ExternalLink to={`https://basescan.org/address/${address}`}><code>{address}</code></ExternalLink>
            <ExternalLink to={documentation}>Official deployment</ExternalLink>
          </li>)}</ul>
          {snapshot?.evidence.filter(item => item.protocol === protocol.id).map(item =>
            <p className="evidence" key={item.hash}><ExternalLink to={`https://basescan.org/tx/${item.hash}`}>Sample call · Block {count(item.block)} · {item.hash.slice(0, 10)}…</ExternalLink></p>)}
        </details>)}
      </section>
    </div>
    <footer id="about"><img src="/mark.svg" alt="" /><div><strong>BasePulse</strong><p>Independent analytics project. No affiliation with or endorsement from Base.</p></div><ExternalLink to={github}>GitHub</ExternalLink></footer>
  </>;
}

function App() {
  const [range, setRange] = useState<ActivityRange>(30);
  const [active, setActive] = useState(window.location.hash.slice(1) || 'overview');
  const [menu, setMenu] = useState(false);
  const [request, setRequest] = useState(0);
  const [state, setState] = useState<State>({ status: 'loading' });

  useEffect(() => {
    const controller = new AbortController();
    loadSnapshot(controller.signal).then(data => {
      if (!controller.signal.aborted) setState(data ? { status: 'ready', data } : { status: 'empty' });
    }).catch(() => {
      if (!controller.signal.aborted) setState({ status: 'error' });
    });
    return () => controller.abort();
  }, [request]);
  useEffect(() => {
    const onHash = () => setActive(window.location.hash.slice(1) || 'overview');
    const onEscape = (event: KeyboardEvent) => {
      if (event.key === 'Escape') setMenu(false);
    };
    window.addEventListener('hashchange', onHash);
    window.addEventListener('keydown', onEscape);
    return () => {
      window.removeEventListener('hashchange', onHash);
      window.removeEventListener('keydown', onEscape);
    };
  }, []);

  const snapshot = state.status === 'ready' ? state.data : undefined;
  const metrics = snapshot?.results[range];
  const all = metrics?.all;
  return <div className="app">
    <a className="skip-link" href="#overview">Skip to dashboard</a>
    <aside id="sidebar" className={`sidebar ${menu ? 'open' : ''}`}>
      <a href="#overview" className="brand" onClick={() => setMenu(false)}>
        <img src="/mark.svg" alt="" /><span><strong>BasePulse</strong><small>BEYOND TRANSACTIONS</small></span>
      </a>
      <nav aria-label="Dashboard sections">
        <span className="nav-label">ANALYTICS</span>
        {navigation.slice(0, 4).map(({ id, label, icon: Icon }) =>
          <a key={id} href={`#${id}`} aria-current={active === id ? 'location' : undefined} onClick={() => setMenu(false)}>
            <Icon size={17} />{label}{active === id && <span className="active-dot" />}
          </a>)}
        <span className="nav-label nav-separator">RESOURCES</span>
        {navigation.slice(4).map(({ id, label, icon: Icon }) =>
          <a key={id} href={`#${id}`} aria-current={active === id ? 'location' : undefined} onClick={() => setMenu(false)}>
            <Icon size={17} />{label}{active === id && <span className="active-dot" />}
          </a>)}
        <a href={github} target="_blank" rel="noreferrer"><Github size={17} />GitHub<ArrowUpRight className="nav-out" size={14} /></a>
      </nav>
      <div className="sidebar-bottom"><span className="base-icon" /><div><b>Base Mainnet</b><small>Chain ID 8453</small></div><i /></div>
    </aside>
    {menu && <button type="button" className="menu-overlay" onClick={() => setMenu(false)} aria-label="Close menu" />}
    <div className="workspace">
      <header className="topbar">
        <div className="breadcrumb">
          <button className="menu-toggle" type="button" aria-expanded={menu} aria-controls="sidebar" aria-label={menu ? 'Close navigation' : 'Open navigation'}
            onClick={() => setMenu(!menu)}>{menu ? <X size={22} /> : <Menu size={22} />}</button>
          <span>Dashboard</span><ChevronRight size={13} /><strong>{navigation.find(item => item.id === active)?.label ?? 'Overview'}</strong>
        </div>
        <div className="update"><span className={snapshot ? 'status-dot' : 'status-dot muted'} />
          {snapshot ? <time dateTime={snapshot.collectedAt}>Updated {updatedLabel(snapshot.collectedAt)}</time> : 'Snapshot unavailable'}
        </div>
      </header>
      <main id="overview">
        <section className="hero" aria-labelledby="hero-title">
          <HeroArt />
          <div className="hero-content">
            <span className="hero-tag"><Activity size={14} /> BASE ECOSYSTEM ANALYTICS</span>
            <h1 id="hero-title">Beyond transactions.</h1>
            <p>Measure what brings users back, not just what brings them in.</p>
            <div className="hero-meta">
              <span><span className="base-icon" /> Base Mainnet</span>
              <span><ShieldCheck size={14} /> {snapshot ? 'Sampled on-chain data' : 'Awaiting on-chain data'}</span>
            </div>
          </div>
        </section>
        {state.status !== 'ready' && <div className="data-notice" role="status">
          <Info size={17} />
          <span>{state.status === 'loading' ? 'Loading the verified Base snapshot…' :
            state.status === 'error' ? 'Snapshot could not be loaded. Metrics are unavailable.' : 'No verified snapshot is available yet.'}</span>
          {state.status !== 'loading' && <button type="button" onClick={() => { setState({ status: 'loading' }); setRequest(request + 1); }}>
            <RefreshCw size={14} /> Retry</button>}
        </div>}
        <section className="overview-metrics" aria-labelledby="metrics-title" aria-busy={state.status === 'loading'}>
          <div className="overview-header">
            <div><h2 id="metrics-title">Ecosystem overview</h2><p>{snapshot ?
              `${dayRange(snapshot.observation.end - range, snapshot.observation.end)} · UTC · Tracked router sample` : 'Tracked router sample · UTC'}</p></div>
            <div className="range-control"><CalendarDays size={16} />
              <div className="segments" aria-label="Activity time range">
                {activityRanges.map(days => <button key={days} type="button" onClick={() => setRange(days)} aria-pressed={days === range}>{days}D</button>)}
              </div>
            </div>
          </div>
          <div className="metrics-grid">
            <MetricCard icon={<Users size={17} />} title="Active wallets" value={count(all?.active)} note="Unique observed senders" />
            <MetricCard icon={<Repeat2 size={17} />} title="Returning wallet rate" value={percent(all?.returningRate)} note={all ? `${count(all.returning)} wallets on 2+ UTC days` : 'Active on 2+ UTC days'} />
            <MetricCard icon={<CalendarDays size={17} />} title="7-day retention" value={percent(all?.retention7)} note="Observed return within 7 days" />
            <MetricCard icon={<Target size={17} />} title="30-day retention" value={percent(all?.retention30)} note="Observed return within 30 days" />
          </div>
        </section>
        <div className="analysis-grid">
          <ActivityChart metrics={metrics} />
          <ScoreRanking metrics={metrics} />
        </div>
        <Comparison metrics={metrics} range={range} snapshot={snapshot} />
        <Details metrics={metrics} range={range} snapshot={snapshot} />
      </main>
    </div>
  </div>;
}

createRoot(document.getElementById('root')!).render(<StrictMode><App /></StrictMode>);

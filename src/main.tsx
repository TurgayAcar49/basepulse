import { lazy, StrictMode, Suspense, useEffect, useState } from 'react';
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
import { LanguageContext, useFormat } from './format.ts';
import type { Language } from './format.ts';
import { protocols } from './protocols.ts';
import { loadSnapshot } from './snapshot.ts';
import './style.css';

const github = 'https://github.com/TurgayAcar49/basepulse';
const VerifiedAnalytics = lazy(() => import('./verified/VerifiedAnalytics.tsx'));
const navigation = [
  { id: 'overview', label: 'Overview', turkish: 'Genel bakış', icon: LayoutGrid },
  { id: 'comparison', label: 'Protocol comparison', turkish: 'Protokol karşılaştırması', icon: BarChart3 },
  { id: 'retention', label: 'User retention', turkish: 'Kullanıcı elde tutma', icon: Repeat2 },
  { id: 'wallets', label: 'Wallet behaviour', turkish: 'Cüzdan davranışı', icon: Wallet },
  { id: 'verified', label: 'Verified Analytics', turkish: 'Doğrulanmış Analiz', icon: ShieldCheck },
  { id: 'methodology', label: 'Methodology', turkish: 'Metodoloji', icon: GitFork },
  { id: 'sources', label: 'Data sources', turkish: 'Veri kaynakları', icon: Database },
  { id: 'about', label: 'About', turkish: 'Hakkında', icon: Info },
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
  const { t, decimal } = useFormat();
  const sorted = [...protocols].sort((a, b) => (metrics?.[b.id].score ?? -1) - (metrics?.[a.id].score ?? -1));
  return <section className="panel ranking" aria-labelledby="ranking-title">
    <div className="panel-header">
      <div><h2 id="ranking-title">{t('Organic Retention Score', 'Organik Elde Tutma Skoru')}</h2><p>{t('Protocol ranking', 'Protokol sıralaması')} · 0–100</p></div>
      <span className="metric-icon"><Target size={17} /></span>
    </div>
    <ol>{sorted.map(protocol => {
      const score = metrics?.[protocol.id].score;
      return <li key={protocol.id}>
        <div><ProtocolMark protocol={protocol} /><span>{protocol.name}</span><strong>{decimal(score)}</strong></div>
        <div className="score-track" aria-hidden="true"><span style={{ width: `${score ?? 0}%`, background: protocol.color }} /></div>
      </li>;
    })}</ol>
    <a className="ranking-link" href="#methodology">{t('How the score works', 'Skor nasıl hesaplanıyor?')} <ArrowRight size={14} /></a>
  </section>;
}

function Comparison({ metrics, range, snapshot }: { metrics?: Results; range: ActivityRange; snapshot?: Snapshot }) {
  const { t, dayRange, count, percent, decimal } = useFormat();
  const [sort, setSort] = useState<'transactions' | 'active' | 'returningRate' | 'score'>('active');
  const sorted = [...protocols].sort((a, b) => (metrics?.[b.id][sort] ?? -1) - (metrics?.[a.id][sort] ?? -1));
  const heading = (label: string, key: typeof sort) => <th scope="col" aria-sort={sort === key ? 'descending' : 'none'}>
    <button type="button" onClick={() => setSort(key)}>{label}{sort === key && <ArrowDownRight size={13} />}</button>
  </th>;
  return <section id="comparison" className="panel compare-section" aria-labelledby="comparison-title">
    <div className="panel-header">
      <div><h2 id="comparison-title">{t('Protocol comparison', 'Protokol karşılaştırması')}</h2><p>{t('Successful direct calls to tracked Base routers', 'İzlenen Base router’larına yapılan başarılı doğrudan çağrılar')}</p></div>
      <span className="period-label"><CalendarDays size={14} />{snapshot ? dayRange(snapshot.observation.end - range, snapshot.observation.end) : t(`Last ${range} days`, `Son ${range} gün`)}</span>
    </div>
    <div className="table-window" tabIndex={0} role="region" aria-label={t('Scrollable protocol comparison', 'Kaydırılabilir protokol karşılaştırması')}>
      <table><thead><tr>
        <th scope="col">{t('Protocol', 'Protokol')}</th>{heading(t('Total transactions', 'Toplam işlem'), 'transactions')}{heading(t('Active wallets', 'Aktif cüzdan'), 'active')}
        {heading(t('Returning rate', 'Geri dönüş oranı'), 'returningRate')}<th scope="col">{t('7D retention', '7 günlük elde tutma')}</th>
        <th scope="col">{t('30D retention', '30 günlük elde tutma')}</th>{heading(t('Score', 'Skor'), 'score')}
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
  const { t, dayRange, count, percent, decimal, updatedLabel, unavailable } = useFormat();
  const obs = snapshot?.observation;
  const window = obs ? dayRange(obs.end - range, obs.end) : t(`Last ${range} days`, `Son ${range} gün`);
  return <>
    <section id="retention" className="panel detail" aria-labelledby="retention-title">
      <div className="panel-header"><div><h2 id="retention-title">{t('User retention analytics', 'Kullanıcı elde tutma analizi')}</h2>
        <p>{obs ? t(
          `First observed ${dayRange(obs.cohortStart, obs.cohortEnd)} · Followed through ${dayRange(obs.end - 1, obs.end)}`,
          `İlk gözlem ${dayRange(obs.cohortStart, obs.cohortEnd)} · Takip sonu ${dayRange(obs.end - 1, obs.end)}`,
        ) : t('No cohort snapshot available', 'Kohort verisi yok')}</p></div></div>
      <div className="table-window" tabIndex={0} role="region" aria-label={t('Scrollable cohort results', 'Kaydırılabilir kohort sonuçları')}>
        <table><thead><tr><th scope="col">{t('Protocol', 'Protokol')}</th><th scope="col">{t('Eligible wallets', 'Kohorttaki cüzdanlar')}</th>
          <th scope="col">{t('Returned by day 7', '7 günde dönen')}</th><th scope="col">{t('Returned by day 30', '30 günde dönen')}</th></tr></thead>
          <tbody>{protocols.map(protocol => {
            const row = metrics?.[protocol.id];
            return <tr key={protocol.id}><th scope="row">{protocol.name}</th><td>{count(row?.cohort)}</td>
              <td>{row?.retention7 != null ? `${percent(row.retention7)} (${count(row.returned7)})` : unavailable}</td>
              <td>{row?.retention30 != null ? `${percent(row.retention30)} (${count(row.returned30)})` : unavailable}</td></tr>;
          })}</tbody>
        </table>
      </div>
      <p className="panel-note">{t(
        `Rates require at least ${MIN_COHORT} eligible wallets and use the same cohort for both horizons.`,
        `Oranlar için en az ${MIN_COHORT} uygun cüzdan gerekir. Her iki süre için aynı kohort kullanılır.`,
      )}</p>
    </section>
    <section id="wallets" className="panel detail" aria-labelledby="wallets-title">
      <div className="panel-header"><div><h2 id="wallets-title">{t('Wallet behaviour', 'Cüzdan davranışı')}</h2><p>{window} · UTC</p></div></div>
      <div className="table-window" tabIndex={0} role="region" aria-label={t('Scrollable wallet behaviour', 'Kaydırılabilir cüzdan davranışı')}>
        <table><thead><tr><th scope="col">{t('Protocol', 'Protokol')}</th><th scope="col">{t('Returning', 'Geri dönen')}</th>
          <th scope="col">{t('One-time', 'Tek işlem yapan')}</th><th scope="col">{t('Same-day repeat', 'Aynı gün tekrar')}</th>
          <th scope="col">{t('Avg. tx / wallet', 'Cüzdan başına ort. işlem')}</th></tr></thead>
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
        <span className="metric-icon"><GitFork size={18} /></span><h2 id="methodology-title">{t('Methodology', 'Metodoloji')}</h2>
        <p>{t(
          'Each interaction is a successful top-level Base transaction sent directly to a listed router. The wallet is the transaction sender. Overall figures deduplicate addresses across the tracked protocols.',
          'Her etkileşim, listedeki router’lardan birine doğrudan gönderilen başarılı bir Base işlemidir. Cüzdan olarak işlemin gönderen adresi kullanılır. Genel metrikler, izlenen protokollerdeki ortak adresleri tek kez sayar.',
        )}</p>
        <h3>{t('Wallet behaviour', 'Cüzdan davranışı')}</h3>
        <p>{t(
          'Active wallets are distinct observed senders. Returning wallets appear on at least two UTC days in the activity window. One-time wallets appear in exactly one transaction. Same-day repeat wallets have several transactions on just one UTC day.',
          'Aktif cüzdanlar gözlemlenen benzersiz gönderenlerdir. Geri dönen cüzdanlar, etkinlik döneminde en az iki farklı UTC gününde görülür. Tek işlem yapan cüzdanlar yalnızca bir işlemde görülür. Aynı gün tekrar edenler bir UTC gününde birden fazla işlem yapar.',
        )}</p>
        <h3>{t('Observed cohort retention', 'Gözlemlenen kohort elde tutması')}</h3>
        <p>{t(
          'We search the full 75-day sample for an address’s first observed call. The cohort covers the middle 30 days, with 15 sampled lookback days before it and 30 sampled follow-up days after it. A return is a later observed day within days 1–7 or 1–30 after first observation.',
          'Bir adresin ilk gözlemlenen çağrısını 75 günlük örneklemde ararız. Kohort ortadaki 30 günü kapsar. Öncesinde 15 günlük geçmişe bakış, sonrasında 30 günlük takip vardır. Geri dönüş, ilk gözlemden sonraki 1–7 veya 1–30. günlerde gözlemlenen bir çağrıdır.',
        )}</p>
        <h3>{t('Organic Retention Score', 'Organik Elde Tutma Skoru')}</h3>
        <p className="formula">{t(
          '100 × (0.40 × Returning rate + 0.20 × 7D retention + 0.40 × 30D retention)',
          '100 × (0,40 × Geri dönüş oranı + 0,20 × 7 günlük elde tutma + 0,40 × 30 günlük elde tutma)',
        )}</p>
        <p>{t(
          'This experimental score uses the selected activity window for returning rate and a fixed cohort for retention. Missing inputs yield N/A. Incentives are unverified. Bots, aggregators, smart accounts, and sample coverage can influence these figures. A wallet address may represent several people or belong to someone with several addresses.',
          'Bu deneysel skor, geri dönüş oranı için seçili etkinlik dönemini, elde tutma için sabit kohortu kullanır. Eksik girdilerde N/A gösterilir. Teşvikler doğrulanmamıştır. Botlar, toplayıcılar, akıllı hesaplar ve örneklem kapsamı sonuçları etkileyebilir. Bir cüzdan adresini birden fazla kişi kullanabilir veya bir kişinin birden fazla adresi olabilir.',
        )}</p>
      </section>
      <section id="sources" className="panel detail prose" aria-labelledby="sources-title">
        <span className="metric-icon"><Database size={18} /></span><h2 id="sources-title">{t('Data sources', 'Veri kaynakları')}</h2>
        {snapshot && obs ? <>
          <dl className="source-meta">
            <div><dt>{t('Provider', 'Sağlayıcı')}</dt><dd><ExternalLink to={snapshot.source.url}>{snapshot.source.name}</ExternalLink></dd></div>
            <div><dt>{t('Sample period', 'Örnekleme dönemi')}</dt><dd>{dayRange(obs.start, obs.end)}</dd></div>
            <div><dt>{t('Collected', 'Toplanma zamanı')}</dt><dd>{updatedLabel(snapshot.collectedAt)}</dd></div>
            <div><dt>{t('Finalized blocks read', 'Okunan kesinleşmiş bloklar')}</dt><dd>{count(snapshot.coverage.blocks)}</dd></div>
          </dl>
          <p>{t(
            `${snapshot.coverage.slotsPerDay} × ${snapshot.coverage.secondsPerSlot}-second UTC windows per day. Figures cover observed calls inside those windows. Internal routes, other contracts, and activity outside sampled blocks are outside this dataset.`,
            `Her UTC gününde ${snapshot.coverage.slotsPerDay} adet ${snapshot.coverage.secondsPerSlot} saniyelik pencere örneklenir. Sonuçlar bu pencerelerde gözlemlenen çağrıları kapsar. İç çağrılar, diğer kontratlar ve örneklenen blokların dışındaki işlemler kapsam dışıdır.`,
          )}</p>
          <p><ExternalLink to={`https://basescan.org/block/${snapshot.coverage.firstBlock}`}>{t('First block', 'İlk blok')}</ExternalLink> · <ExternalLink to={`https://basescan.org/block/${snapshot.coverage.lastBlock}`}>{t('Last block', 'Son blok')}</ExternalLink></p>
        </> : <p>{t('No verified snapshot is currently available.', 'Doğrulanmış veri şu anda yok.')}</p>}
        {protocols.map(protocol => <details key={protocol.id}>
          <summary>{protocol.name} {t('contracts and evidence', 'kontratları ve işlem örnekleri')}</summary>
          <ul>{(snapshot?.contracts?.find(item => item.id === protocol.id)?.contracts ?? protocol.contracts)
            .map(([name, address, documentation]) => <li key={address}>
            <strong>{name}</strong><ExternalLink to={`https://basescan.org/address/${address}`}><code>{address}</code></ExternalLink>
            <ExternalLink to={documentation}>{t('Official deployment', 'Resmi adres kaydı')}</ExternalLink>
          </li>)}</ul>
          {snapshot?.evidence.filter(item => item.protocol === protocol.id).map(item =>
            <p className="evidence" key={item.hash}><ExternalLink to={`https://basescan.org/tx/${item.hash}`}>{t('Sample call · Block', 'Örnek çağrı · Blok')} {count(item.block)} · {item.hash.slice(0, 10)}…</ExternalLink></p>)}
        </details>)}
      </section>
    </div>
    <footer id="about"><img src="/mark.svg" alt="" /><div><strong>BasePulse</strong><p>{t(
      'Independent analytics project. No affiliation with or endorsement from Base.',
      'Bağımsız analiz projesi. Base ile resmi bağlantısı veya Base’in desteği yoktur.',
    )}</p></div><ExternalLink to={github}>GitHub</ExternalLink></footer>
  </>;
}

function Dashboard({ language, switchLanguage }: { language: Language; switchLanguage: () => void }) {
  const { t, dayRange, count, percent, updatedLabel } = useFormat();
  const [range, setRange] = useState<ActivityRange>(30);
  const [active, setActive] = useState(window.location.hash.slice(1) || 'overview');
  const [showVerifier, setShowVerifier] = useState(window.location.hash === '#verified');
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
    const onHash = () => {
      setActive(window.location.hash.slice(1) || 'overview');
      if (window.location.hash === '#verified') setShowVerifier(true);
    };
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
  const currentSection = navigation.find(item => item.id === active) ?? navigation[0];
  return <div className="app">
    <a className="skip-link" href="#overview">{t('Skip to dashboard', 'Panele geç')}</a>
    <aside id="sidebar" className={`sidebar ${menu ? 'open' : ''}`}>
      <a href="#overview" className="brand" onClick={() => setMenu(false)}>
        <img src="/mark.svg" alt="" /><span><strong>BasePulse</strong><small>{t('BEYOND TRANSACTIONS', 'İŞLEM SAYISININ ÖTESİ')}</small></span>
      </a>
      <nav aria-label={t('Dashboard sections', 'Panel bölümleri')}>
        <span className="nav-label">{t('ANALYTICS', 'ANALİZ')}</span>
        {navigation.slice(0, 5).map(({ id, label, turkish, icon: Icon }) =>
          <a key={id} href={`#${id}`} aria-current={active === id ? 'location' : undefined} onClick={() => setMenu(false)}>
            <Icon size={17} />{t(label, turkish)}{active === id && <span className="active-dot" />}
          </a>)}
        <span className="nav-label nav-separator">{t('RESOURCES', 'KAYNAKLAR')}</span>
        {navigation.slice(5).map(({ id, label, turkish, icon: Icon }) =>
          <a key={id} href={`#${id}`} aria-current={active === id ? 'location' : undefined} onClick={() => setMenu(false)}>
            <Icon size={17} />{t(label, turkish)}{active === id && <span className="active-dot" />}
          </a>)}
        <a href={github} target="_blank" rel="noreferrer"><Github size={17} />GitHub<ArrowUpRight className="nav-out" size={14} /></a>
      </nav>
      <div className="sidebar-bottom"><span className="base-icon" /><div><b>Base Mainnet</b><small>{t('Chain ID 8453', 'Zincir kimliği 8453')}</small></div><i /></div>
    </aside>
    {menu && <button type="button" className="menu-overlay" onClick={() => setMenu(false)} aria-label={t('Close menu', 'Menüyü kapat')} />}
    <div className="workspace">
      <header className="topbar">
        <div className="breadcrumb">
          <button className="menu-toggle" type="button" aria-expanded={menu} aria-controls="sidebar"
            aria-label={menu ? t('Close navigation', 'Menüyü kapat') : t('Open navigation', 'Menüyü aç')}
            onClick={() => setMenu(!menu)}>{menu ? <X size={22} /> : <Menu size={22} />}</button>
          <span>{t('Dashboard', 'Panel')}</span><ChevronRight size={13} /><strong>{t(currentSection.label, currentSection.turkish)}</strong>
        </div>
        <div className="topbar-actions">
          <div className="update"><span className={snapshot ? 'status-dot' : 'status-dot muted'} />
            {snapshot ? <time dateTime={snapshot.collectedAt}>{t('Updated', 'Güncellendi')} {updatedLabel(snapshot.collectedAt)}</time> :
              t('Snapshot unavailable', 'Veri yok')}
          </div>
          <button className="language-toggle" type="button" aria-label={t('Switch to Turkish', 'İngilizceye geç')} onClick={switchLanguage}>
            {language === 'en' ? 'TR' : 'EN'}
          </button>
        </div>
      </header>
      <main id="overview">
        <section className="hero" aria-labelledby="hero-title">
          <HeroArt />
          <div className="hero-content">
            <span className="hero-tag"><Activity size={14} /> {t('BASE ECOSYSTEM ANALYTICS', 'BASE EKOSİSTEM ANALİZİ')}</span>
            <h1 id="hero-title">{t('Beyond transactions.', 'İşlem sayısının ötesinde.')}</h1>
            <p>{t('Measure what brings users back, not just what brings them in.', 'Kullanıcıları ilk kez getiren etkenlerin ötesine geç. Geri dönmelerini sağlayan davranışı ölç.')}</p>
            <div className="hero-meta">
              <span><span className="base-icon" /> Base Mainnet</span>
              <span><ShieldCheck size={14} /> {snapshot ? t('Sampled on-chain data', 'Zincir üstü veri örneklemi') :
                t('Awaiting on-chain data', 'Zincir üstü veri bekleniyor')}</span>
            </div>
          </div>
        </section>
        {state.status !== 'ready' && <div className="data-notice" role="status">
          <Info size={17} />
          <span>{state.status === 'loading' ? t('Loading the verified Base snapshot…', 'Doğrulanmış Base verisi yükleniyor…') :
            state.status === 'error' ? t('Snapshot could not be loaded. Metrics are unavailable.', 'Veri yüklenemedi. Metrikler şu anda görüntülenemiyor.') :
              t('No verified snapshot is available yet.', 'Henüz doğrulanmış veri yok.')}</span>
          {state.status !== 'loading' && <button type="button" onClick={() => { setState({ status: 'loading' }); setRequest(request + 1); }}>
            <RefreshCw size={14} /> {t('Retry', 'Yeniden dene')}</button>}
        </div>}
        <section className="overview-metrics" aria-labelledby="metrics-title" aria-busy={state.status === 'loading'}>
          <div className="overview-header">
            <div><h2 id="metrics-title">{t('Ecosystem overview', 'Ekosisteme genel bakış')}</h2><p>{snapshot &&
              `${dayRange(snapshot.observation.end - range, snapshot.observation.end)} · `}{t('Tracked router sample', 'İzlenen router örneklemi')} · UTC</p></div>
            <div className="range-control"><CalendarDays size={16} />
              <div className="segments" aria-label={t('Activity time range', 'Aktivite dönemi')}>
                {activityRanges.map(days => <button key={days} type="button" onClick={() => setRange(days)} aria-pressed={days === range}>{t(`${days}D`, `${days}G`)}</button>)}
              </div>
            </div>
          </div>
          <div className="metrics-grid">
            <MetricCard icon={<Users size={17} />} title={t('Active wallets', 'Aktif cüzdanlar')} value={count(all?.active)}
              note={t('Unique observed senders', 'Gözlemlenen benzersiz gönderenler')} />
            <MetricCard icon={<Repeat2 size={17} />} title={t('Returning wallet rate', 'Cüzdan geri dönüş oranı')} value={percent(all?.returningRate)}
              note={all ? t(`${count(all.returning)} wallets on 2+ UTC days`, `En az 2 UTC gününde ${count(all.returning)} cüzdan`) :
                t('Active on 2+ UTC days', 'En az 2 UTC gününde aktif')} />
            <MetricCard icon={<CalendarDays size={17} />} title={t('7-day retention', '7 günlük elde tutma')} value={percent(all?.retention7)}
              note={t('Observed return within 7 days', '7 gün içinde gözlemlenen dönüş')} />
            <MetricCard icon={<Target size={17} />} title={t('30-day retention', '30 günlük elde tutma')} value={percent(all?.retention30)}
              note={t('Observed return within 30 days', '30 gün içinde gözlemlenen dönüş')} />
          </div>
        </section>
        <div className="analysis-grid">
          <ActivityChart metrics={metrics} />
          <ScoreRanking metrics={metrics} />
        </div>
        <Comparison metrics={metrics} range={range} snapshot={snapshot} />
        <section id="verified" className="panel detail verified-panel" aria-labelledby="verified-title">
          <div className="panel-header"><div>
            <h2 id="verified-title">{t('Verified Analytics', 'Doğrulanmış Analiz')}</h2>
            <p>{t('Pilot report · Base Sepolia', 'Pilot rapor · Base Sepolia')}</p>
          </div></div>
          {showVerifier ? <Suspense fallback={<p className="verified-entry" role="status">{t('Loading verifier…', 'Doğrulayıcı yükleniyor…')}</p>}>
            <VerifiedAnalytics />
          </Suspense> : <div className="verified-entry">
            <button type="button" onClick={() => setShowVerifier(true)}>{t('Open report verifier', 'Rapor doğrulayıcıyı aç')}</button>
          </div>}
        </section>
        <Details metrics={metrics} range={range} snapshot={snapshot} />
      </main>
    </div>
  </div>;
}

function App() {
  const [language, setLanguage] = useState<Language>('en');
  useEffect(() => { document.documentElement.lang = language; }, [language]);

  return <LanguageContext.Provider value={language}>
    <Dashboard language={language} switchLanguage={() => setLanguage(language === 'en' ? 'tr' : 'en')} />
  </LanguageContext.Provider>;
}

createRoot(document.getElementById('root')!).render(<StrictMode><App /></StrictMode>);

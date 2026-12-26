import { useState } from 'react';
import { Activity } from 'lucide-react';
import { protocols } from './protocols.ts';
import { useFormat } from './format.ts';
import type { ActivityRange, Snapshot } from './analytics.ts';

export function ActivityChart({ metrics }: { metrics?: Snapshot['results'][ActivityRange] }) {
  const { t, dayLabel, count } = useFormat();
  const [view, setView] = useState<'transactions' | 'wallets'>('transactions');
  const [hoverDay, setHoverDay] = useState<number>();
  const series = protocols.map(protocol => ({ ...protocol, points: metrics?.[protocol.id].daily ?? [] }));
  const days = metrics?.all.daily ?? [];
  const peak = Math.max(1, ...series.flatMap(line => line.points.map(point => point[view])));
  const step = Math.max(1, Math.ceil(peak / 4));
  const max = step * 4;
  const ticks = [max, step * 3, step * 2, step, 0];
  const width = 660;
  const height = 168;
  const y = (value: number) => 5 + (1 - value / max) * (height - 10);
  const x = (index: number) => 5 + index / Math.max(1, days.length - 1) * (width - 10);
  const hover = days.findIndex(point => point.day === hoverDay);
  const tickIndexes = Array.from({ length: 5 }, (_, i) => Math.round(i * (days.length - 1) / 4));

  return <section className="panel trend-panel" aria-labelledby="activity-title">
    <div className="panel-header">
      <div><h2 id="activity-title">{t('Activity trend', 'Aktivite trendi')}</h2><p>{t('Daily activity across sampled blocks', 'Örneklenen bloklarda günlük aktivite')}</p></div>
      <div className="segments chart-switch" aria-label={t('Activity metric', 'Aktivite metriği')}>
        <button type="button" aria-pressed={view === 'transactions'} onClick={() => setView('transactions')}>{t('Transactions', 'İşlemler')}</button>
        <button type="button" aria-pressed={view === 'wallets'} onClick={() => setView('wallets')}>{t('Wallets', 'Cüzdanlar')}</button>
      </div>
    </div>
    {days.length === 0 ? <div className="chart-empty"><Activity size={24} /><span>{t('Activity data unavailable', 'Aktivite verisi yok')}</span></div> :
      <div className="chart" onPointerLeave={() => setHoverDay(undefined)}>
        <div className="axis-y" aria-hidden="true">{ticks.map(tick => <span key={tick}>{count(tick)}</span>)}</div>
        <div className="plot" tabIndex={0}
          role="group" aria-label={t(
            `Daily ${view}. Use the left and right arrow keys to inspect the chart.`,
            `Günlük ${view === 'transactions' ? 'işlemler' : 'cüzdanlar'}. Grafiği incelemek için sol ve sağ ok tuşlarını kullan.`,
          )}
          onBlur={() => setHoverDay(undefined)}
          onKeyDown={event => {
            if (event.key !== 'ArrowLeft' && event.key !== 'ArrowRight') return;
            event.preventDefault();
            const index = hover < 0 ? 0 : Math.max(0, Math.min(days.length - 1, hover + (event.key === 'ArrowRight' ? 1 : -1)));
            setHoverDay(days[index].day);
          }}
          onPointerMove={event => {
            const bounds = event.currentTarget.getBoundingClientRect();
            const index = Math.round((event.clientX - bounds.left) / bounds.width * (days.length - 1));
            setHoverDay(days[Math.max(0, Math.min(days.length - 1, index))].day);
          }}>
          <svg viewBox={`0 0 ${width} ${height}`} preserveAspectRatio="none" aria-hidden="true">
            {ticks.map(tick => <line key={tick} x1="0" x2={width} y1={y(tick)} y2={y(tick)} className="gridline" />)}
            {series.map(line => <polyline key={line.id} fill="none" stroke={line.color}
              strokeWidth="2" strokeLinejoin="round" vectorEffect="non-scaling-stroke"
              points={line.points.map((point, index) => `${x(index)},${y(point[view])}`).join(' ')} />)}
            {hover >= 0 && <line x1={x(hover)} x2={x(hover)} y1="5" y2={height - 5} className="crosshair" />}
          </svg>
          {hover >= 0 && <div className={`chart-tooltip ${hover > days.length / 2 ? 'flip' : ''}`}
            style={{ left: `${x(hover) / width * 100}%` }} role="status">
            <strong>{dayLabel(days[hover].day)} UTC</strong>
            {series.map(line => <div key={line.id}><span style={{ color: line.color }}>{line.name}</span><b>{count(line.points[hover][view])}</b></div>)}
          </div>}
        </div>
        <div className="axis-x" aria-hidden="true">{tickIndexes.map(i => <span key={i}>{dayLabel(days[i].day)}</span>)}</div>
      </div>}
    <div className="chart-legend">{protocols.map(protocol => <span key={protocol.id}><i style={{ background: protocol.color }} />{protocol.name}</span>)}</div>
  </section>;
}

import type { GridEvent } from './types';

interface Props {
  events: GridEvent[];
  symbols: string[];
}

const EVENT_COLOR: Record<string, string> = {
  ROUND_TRIP: '#4ade80',
  FILL_BUY:   '#60a5fa',
  FILL_SELL:  '#f87171',
  REPLENISH:  '#94a3b8',
  REANCHOR:   '#fbbf24',
  STOP_HIT:   '#ef4444',
};

function fmtTime(ts: number): string {
  const d = new Date(ts - 3 * 3600000); // ART
  return d.toISOString().slice(11, 19);
}

function fmtPrice(p: number): string {
  return p < 1 ? p.toFixed(5) : p < 100 ? p.toFixed(3) : p.toFixed(2);
}

function EventRow({ ev }: { ev: GridEvent }) {
  const sym = ev.sym.replace('USDT', '');
  const time = fmtTime(ev.ts);

  if (ev.event === 'ROUND_TRIP') {
    return (
      <div style={rowStyle}>
        <span style={{ ...badgeStyle, color: '#4ade80', borderColor: 'rgba(74,222,128,0.25)', background: 'rgba(74,222,128,0.08)' }}>RT</span>
        <span style={symStyle}>{sym}</span>
        <span style={descStyle}>
          BUY <span style={{ color: '#60a5fa' }}>${fmtPrice(ev.buyPrice)}</span>
          {' → '}
          SELL <span style={{ color: '#f87171' }}>${fmtPrice(ev.sellPrice)}</span>
        </span>
        <span style={{ ...pnlStyle, color: ev.pnlUSD >= 0 ? '#4ade80' : '#f87171' }}>
          {ev.pnlUSD >= 0 ? '+' : ''}${ev.pnlUSD.toFixed(3)}
        </span>
        <span style={rtNStyle}>#{ev.roundTripN}</span>
        <span style={timeStyle}>{time}</span>
      </div>
    );
  }

  if (ev.event === 'FILL') {
    const color = ev.side === 'BUY' ? '#60a5fa' : '#f87171';
    return (
      <div style={rowStyle}>
        <span style={{ ...badgeStyle, color, borderColor: `${color}44`, background: `${color}14` }}>
          {ev.side}
        </span>
        <span style={symStyle}>{sym}</span>
        <span style={descStyle}>
          <span style={{ color }}>@${fmtPrice(ev.price)}</span>
          <span style={{ color: '#475569' }}> · {ev.qty.toFixed(4)}</span>
        </span>
        <span style={pnlStyle} />
        <span style={rtNStyle} />
        <span style={timeStyle}>{time}</span>
      </div>
    );
  }

  if (ev.event === 'REPLENISH') {
    return (
      <div style={rowStyle}>
        <span style={{ ...badgeStyle, color: '#94a3b8', borderColor: 'rgba(148,163,184,0.2)', background: 'rgba(148,163,184,0.07)' }}>REP</span>
        <span style={symStyle}>{sym}</span>
        <span style={descStyle}>
          BUY <span style={{ color: '#60a5fa' }}>${fmtPrice(ev.buyPrice)}</span>
          {' / '}
          SELL <span style={{ color: '#f87171' }}>${fmtPrice(ev.sellPrice)}</span>
          {(!ev.newBuyId || !ev.newSellId) && (
            <span style={{ color: '#f59e0b', marginLeft: 6 }}>⚠ parcial</span>
          )}
        </span>
        <span style={pnlStyle} />
        <span style={rtNStyle} />
        <span style={timeStyle}>{time}</span>
      </div>
    );
  }

  if (ev.event === 'REANCHOR') {
    return (
      <div style={rowStyle}>
        <span style={{ ...badgeStyle, color: '#fbbf24', borderColor: 'rgba(251,191,36,0.25)', background: 'rgba(251,191,36,0.08)' }}>⚓</span>
        <span style={symStyle}>{sym}</span>
        <span style={descStyle}>
          {ev.dir === 'UP' ? '▲' : '▼'} {fmtPrice(ev.oldCenter)} → {fmtPrice(ev.newCenter)}
        </span>
        <span style={pnlStyle} />
        <span style={rtNStyle} />
        <span style={timeStyle}>{time}</span>
      </div>
    );
  }

  if (ev.event === 'STOP_HIT') {
    return (
      <div style={rowStyle}>
        <span style={{ ...badgeStyle, color: '#ef4444', borderColor: 'rgba(239,68,68,0.25)', background: 'rgba(239,68,68,0.08)' }}>STOP</span>
        <span style={symStyle}>{sym}</span>
        <span style={descStyle}>
          stop <span style={{ color: '#ef4444' }}>${fmtPrice(ev.stopPrice)}</span>
        </span>
        <span style={pnlStyle} />
        <span style={rtNStyle} />
        <span style={timeStyle}>{time}</span>
      </div>
    );
  }

  return null;
}

export default function EventsPanel({ events, symbols }: Props) {
  // Newest first
  const sorted = [...events].sort((a, b) => b.ts - a.ts);

  // PnL del día calculado solo con ROUND_TRIP
  const dayPnl = events
    .filter((e): e is Extract<GridEvent, { event: 'ROUND_TRIP' }> => e.event === 'ROUND_TRIP')
    .reduce((s, e) => s + e.pnlUSD, 0);
  const totalRTs = events.filter((e) => e.event === 'ROUND_TRIP').length;
  const totalFills = events.filter((e) => e.event === 'FILL').length;

  return (
    <div style={{ padding: 16 }}>
      {/* Resumen del día */}
      <div style={{ display: 'flex', gap: 20, marginBottom: 16, padding: '10px 16px', background: '#0f1117', border: '1px solid #1e293b', borderRadius: 8 }}>
        <div>
          <div style={{ fontSize: 8, color: '#475569', textTransform: 'uppercase', marginBottom: 2 }}>PnL día</div>
          <div style={{ fontSize: 14, fontFamily: 'monospace', fontWeight: 700, color: dayPnl >= 0 ? '#4ade80' : '#f87171' }}>
            {dayPnl >= 0 ? '+' : ''}${dayPnl.toFixed(3)}
          </div>
        </div>
        <div style={{ borderLeft: '1px solid #1e293b', paddingLeft: 20 }}>
          <div style={{ fontSize: 8, color: '#475569', textTransform: 'uppercase', marginBottom: 2 }}>Round trips</div>
          <div style={{ fontSize: 14, fontFamily: 'monospace', color: '#94a3b8' }}>{totalRTs}</div>
        </div>
        <div style={{ borderLeft: '1px solid #1e293b', paddingLeft: 20 }}>
          <div style={{ fontSize: 8, color: '#475569', textTransform: 'uppercase', marginBottom: 2 }}>Fills</div>
          <div style={{ fontSize: 14, fontFamily: 'monospace', color: '#64748b' }}>{totalFills}</div>
        </div>
        <div style={{ borderLeft: '1px solid #1e293b', paddingLeft: 20 }}>
          <div style={{ fontSize: 8, color: '#475569', textTransform: 'uppercase', marginBottom: 2 }}>Símbolos activos</div>
          <div style={{ fontSize: 14, fontFamily: 'monospace', color: '#64748b' }}>{symbols.length}</div>
        </div>
      </div>

      {/* Lista de eventos */}
      {sorted.length === 0 ? (
        <div style={{ textAlign: 'center', color: '#334155', fontFamily: 'monospace', fontSize: 12, padding: 48 }}>
          Sin eventos hoy — los fills y round trips aparecerán aquí en tiempo real
        </div>
      ) : (
        <div>
          {/* Cabecera */}
          <div style={{ display: 'grid', gridTemplateColumns: '50px 48px 1fr 72px 32px 56px', gap: 8, padding: '4px 8px', marginBottom: 4 }}>
            {['Tipo', 'Sym', 'Detalle', 'PnL', '#', 'Hora'].map((h) => (
              <div key={h} style={{ fontSize: 8, color: '#334155', textTransform: 'uppercase', letterSpacing: '0.06em' }}>{h}</div>
            ))}
          </div>
          {sorted.map((ev, i) => (
            <EventRow key={i} ev={ev} />
          ))}
        </div>
      )}
    </div>
  );
}

// ─── Estilos compartidos ──────────────────────────────────────────────────────

const rowStyle: React.CSSProperties = {
  display: 'grid',
  gridTemplateColumns: '50px 48px 1fr 72px 32px 56px',
  gap: 8,
  padding: '6px 8px',
  borderRadius: 4,
  marginBottom: 2,
  background: 'rgba(15,17,23,0.6)',
  borderLeft: '2px solid transparent',
  alignItems: 'center',
};

const badgeStyle: React.CSSProperties = {
  fontSize: 9,
  fontFamily: 'monospace',
  padding: '2px 6px',
  borderRadius: 99,
  border: '1px solid',
  textAlign: 'center',
  whiteSpace: 'nowrap',
};

const symStyle: React.CSSProperties = {
  fontSize: 11,
  fontFamily: 'monospace',
  fontWeight: 700,
  color: '#64748b',
};

const descStyle: React.CSSProperties = {
  fontSize: 11,
  fontFamily: 'monospace',
  color: '#94a3b8',
};

const pnlStyle: React.CSSProperties = {
  fontSize: 11,
  fontFamily: 'monospace',
  fontWeight: 700,
  textAlign: 'right',
};

const rtNStyle: React.CSSProperties = {
  fontSize: 9,
  fontFamily: 'monospace',
  color: '#334155',
  textAlign: 'center',
};

const timeStyle: React.CSSProperties = {
  fontSize: 9,
  fontFamily: 'monospace',
  color: '#334155',
  textAlign: 'right',
};

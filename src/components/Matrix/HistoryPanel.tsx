import React, { useState, useEffect, useCallback } from 'react';
import { MOTOR_BASE_URL } from './mockData';

// ─── Types ────────────────────────────────────────────────────────────────────

type HistoryStatus = 'ENTERED' | 'TP' | 'SL' | 'INVALIDATED' | 'EXPIRED' | 'LUPA_FAIL';

interface HistoryRecord {
  _schema: 'matrix_history_v1';
  trade_id: string;
  date: string;
  symbol: string;
  direction: 'SHORT' | 'LONG';
  status: HistoryStatus;
  invalidation_reason?: string;
  signal: { ic4h: number; icir: number; n: number; s1: string };
  lupa_score?: number;
  lupa_threshold?: number;
  lupa_boosted?: boolean;
  lupa_rsi1h?: number;
  entry_price?: number;
  tp_price?: number;
  sl_price?: number;
  capital_usd?: number;
  leverage?: number;
  exit_price?: number;
  outcome?: 'TP_HIT' | 'SL_HIT' | 'RECONCILER' | 'MANUAL';
  pnl_usd?: number;
  duration_ms?: number;
  opened_at: string;
  sealed_at: string;
  closed_at?: string;
}

type FilterMode = 'all' | 'trades' | 'signals';

// ─── Helpers ──────────────────────────────────────────────────────────────────

const STATUS_COLORS: Record<HistoryStatus, { bg: string; border: string; dot: string; label: string }> = {
  TP:          { bg: 'rgba(16,185,129,0.08)', border: 'rgba(16,185,129,0.3)',  dot: '#10b981', label: 'TP HIT' },
  SL:          { bg: 'rgba(239,68,68,0.08)',  border: 'rgba(239,68,68,0.3)',   dot: '#ef4444', label: 'SL HIT' },
  ENTERED:     { bg: 'rgba(99,102,241,0.08)', border: 'rgba(99,102,241,0.3)',  dot: '#818cf8', label: 'ENTERED' },
  INVALIDATED: { bg: 'rgba(234,179,8,0.06)',  border: 'rgba(234,179,8,0.25)', dot: '#eab308', label: 'INVALIDATED' },
  EXPIRED:     { bg: 'rgba(100,116,139,0.08)', border: 'rgba(100,116,139,0.3)', dot: '#64748b', label: 'EXPIRED' },
  LUPA_FAIL:   { bg: 'rgba(168,85,247,0.08)', border: 'rgba(168,85,247,0.3)', dot: '#a855f7', label: 'LUPA FAIL' },
};

function fmt(ms: number): string {
  if (ms < 60_000) return `${Math.round(ms / 1000)}s`;
  if (ms < 3_600_000) return `${Math.round(ms / 60_000)}m`;
  return `${(ms / 3_600_000).toFixed(1)}h`;
}

function artTime(iso: string): string {
  const d = new Date(new Date(iso).getTime() - 3 * 3600_000);
  return d.toISOString().slice(11, 16) + ' ART';
}

// ─── HistoryCard ─────────────────────────────────────────────────────────────

function HistoryCard({ rec }: { rec: HistoryRecord }) {
  const [open, setOpen] = useState(false);
  const c = STATUS_COLORS[rec.status];
  const isTrade = rec.status === 'TP' || rec.status === 'SL' || rec.status === 'ENTERED';
  const dirColor = rec.direction === 'SHORT' ? '#22d3ee' : '#4ade80';

  return (
    <div
      onClick={() => setOpen(o => !o)}
      style={{
        background: c.bg,
        border: `1px solid ${c.border}`,
        borderRadius: 8,
        padding: '10px 14px',
        cursor: 'pointer',
        transition: 'all 0.15s',
        marginBottom: 6,
      }}
    >
      {/* Header row */}
      <div style={{ display: 'flex', alignItems: 'center', gap: 10 }}>
        <div style={{ width: 7, height: 7, borderRadius: '50%', background: c.dot, flexShrink: 0 }} />
        <span style={{ fontSize: 13, fontWeight: 700, fontFamily: 'monospace', color: '#e2e8f0', minWidth: 80 }}>
          {rec.symbol.replace('USDT', '')}
        </span>
        <span style={{ fontSize: 11, fontFamily: 'monospace', color: dirColor }}>
          {rec.direction}
        </span>
        <span style={{ fontSize: 11, fontFamily: 'monospace', color: c.dot, background: c.border, padding: '1px 6px', borderRadius: 4 }}>
          {c.label}
        </span>
        {rec.pnl_usd !== undefined && rec.pnl_usd !== null && (
          <span style={{ fontSize: 12, fontFamily: 'monospace', color: rec.pnl_usd >= 0 ? '#4ade80' : '#f87171', marginLeft: 4 }}>
            {rec.pnl_usd >= 0 ? '+' : ''}${rec.pnl_usd.toFixed(2)}
          </span>
        )}
        {!isTrade && rec.invalidation_reason && (
          <span style={{ fontSize: 10, fontFamily: 'monospace', color: '#64748b', marginLeft: 2 }}>
            {rec.invalidation_reason}
          </span>
        )}
        <div style={{ flex: 1 }} />
        <span style={{ fontSize: 10, fontFamily: 'monospace', color: '#475569' }}>
          {artTime(rec.sealed_at)}
        </span>
        <span style={{ fontSize: 10, color: '#334155' }}>{open ? '▲' : '▼'}</span>
      </div>

      {/* Expanded detail */}
      {open && (
        <div style={{ marginTop: 10, display: 'flex', flexDirection: 'column', gap: 4 }}>
          <div style={{ display: 'grid', gridTemplateColumns: '1fr 1fr', gap: '4px 16px', fontSize: 11, fontFamily: 'monospace', color: '#94a3b8' }}>
            <span>IC4H: <b style={{ color: '#cbd5e1' }}>{rec.signal.ic4h.toFixed(2)}</b></span>
            <span>ICIR: <b style={{ color: '#cbd5e1' }}>{rec.signal.icir.toFixed(2)}</b></span>
            <span>S1: <b style={{ color: '#cbd5e1' }}>{rec.signal.s1}</b></span>
            <span>N: <b style={{ color: '#cbd5e1' }}>{rec.signal.n}</b></span>
            {rec.lupa_score !== undefined && (
              <>
                <span>Lupa score: <b style={{ color: '#a5b4fc' }}>{rec.lupa_score}/8</b>{rec.lupa_boosted ? ' ⚡' : ''}</span>
                {rec.lupa_rsi1h !== undefined && <span>RSI 1h: <b style={{ color: '#cbd5e1' }}>{rec.lupa_rsi1h.toFixed(1)}</b></span>}
              </>
            )}
            {rec.entry_price !== undefined && (
              <>
                <span>Entry: <b style={{ color: '#cbd5e1' }}>${rec.entry_price.toFixed(4)}</b></span>
                <span>Capital: <b style={{ color: '#cbd5e1' }}>${rec.capital_usd?.toFixed(2)}</b> {rec.leverage}x</span>
                <span>SL: <b style={{ color: '#f87171' }}>${rec.sl_price?.toFixed(4)}</b></span>
                <span>TP: <b style={{ color: '#4ade80' }}>${rec.tp_price?.toFixed(4)}</b></span>
              </>
            )}
            {rec.exit_price !== undefined && (
              <>
                <span>Exit: <b style={{ color: '#cbd5e1' }}>${rec.exit_price.toFixed(4)}</b></span>
                {rec.duration_ms !== undefined && <span>Dur: <b style={{ color: '#cbd5e1' }}>{fmt(rec.duration_ms)}</b></span>}
              </>
            )}
            <span style={{ color: '#475569' }}>Opened: {artTime(rec.opened_at)}</span>
            {rec.closed_at && <span style={{ color: '#475569' }}>Closed: {artTime(rec.closed_at)}</span>}
          </div>
          <div style={{ fontSize: 10, fontFamily: 'monospace', color: '#334155', marginTop: 4 }}>
            {rec.trade_id}
          </div>
        </div>
      )}
    </div>
  );
}

// ─── Day group ────────────────────────────────────────────────────────────────

function DayGroup({ date, records, filter }: { date: string; records: HistoryRecord[]; filter: FilterMode }) {
  const filtered = records.filter(r => {
    if (filter === 'trades') return ['TP', 'SL', 'ENTERED'].includes(r.status);
    if (filter === 'signals') return !['TP', 'SL', 'ENTERED'].includes(r.status);
    return true;
  });

  if (filtered.length === 0) return null;

  const trades = records.filter(r => r.status === 'TP' || r.status === 'SL');
  const tpCount = trades.filter(r => r.status === 'TP').length;
  const wr = trades.length > 0 ? Math.round((tpCount / trades.length) * 100) : null;
  const pnl = trades.reduce((s, r) => s + (r.pnl_usd ?? 0), 0);

  return (
    <div style={{ marginBottom: 20 }}>
      {/* Day separator */}
      <div style={{ display: 'flex', alignItems: 'center', gap: 12, marginBottom: 10 }}>
        <div style={{ fontSize: 11, fontFamily: 'monospace', fontWeight: 600, color: '#64748b' }}>{date}</div>
        <div style={{ flex: 1, height: 1, background: 'rgba(51,65,85,0.5)' }} />
        {trades.length > 0 && (
          <div style={{ display: 'flex', gap: 10, fontSize: 10, fontFamily: 'monospace', color: '#475569' }}>
            <span>{trades.length} trades</span>
            {wr !== null && <span style={{ color: wr >= 60 ? '#4ade80' : '#f87171' }}>WR {wr}%</span>}
            <span style={{ color: pnl >= 0 ? '#4ade80' : '#f87171' }}>{pnl >= 0 ? '+' : ''}${pnl.toFixed(2)}</span>
          </div>
        )}
      </div>
      {filtered.map(r => <HistoryCard key={r.trade_id} rec={r} />)}
    </div>
  );
}

// ─── HistoryPanel ─────────────────────────────────────────────────────────────

export default function HistoryPanel() {
  const [dates, setDates]     = useState<string[]>([]);
  const [records, setRecords] = useState<Record<string, HistoryRecord[]>>({});
  const [loading, setLoading] = useState(true);
  const [error, setError]     = useState<string | null>(null);
  const [filter, setFilter]   = useState<FilterMode>('all');

  const load = useCallback(async () => {
    try {
      setLoading(true);
      setError(null);
      const res = await fetch(`${MOTOR_BASE_URL}/ic-matrix/history`);
      if (!res.ok) throw new Error(`HTTP ${res.status}`);
      const data = await res.json() as { dates: string[]; records: Record<string, HistoryRecord[]> };
      setDates(data.dates ?? []);
      setRecords(data.records ?? {});
    } catch (e) {
      setError((e as Error).message);
    } finally {
      setLoading(false);
    }
  }, []);

  useEffect(() => { void load(); }, [load]);

  const totalTrades = Object.values(records).flat().filter(r => r.status === 'TP' || r.status === 'SL');
  const totalTp     = totalTrades.filter(r => r.status === 'TP').length;
  const totalPnl    = totalTrades.reduce((s, r) => s + (r.pnl_usd ?? 0), 0);

  return (
    <div style={{ display: 'flex', flexDirection: 'column', height: '100%', overflow: 'hidden' }}>
      {/* Topbar */}
      <div style={{ display: 'flex', alignItems: 'center', justifyContent: 'space-between', padding: '14px 24px', borderBottom: '1px solid rgba(30,41,59,0.7)', flexShrink: 0 }}>
        <div>
          <div style={{ fontSize: 13, fontWeight: 600, color: '#e2e8f0' }}>History</div>
          {totalTrades.length > 0 ? (
            <div style={{ fontSize: 11, color: '#334155', fontFamily: 'monospace', marginTop: 2 }}>
              {totalTrades.length} trades · WR {Math.round(totalTp / totalTrades.length * 100)}% · PnL{' '}
              <span style={{ color: totalPnl >= 0 ? '#4ade80' : '#f87171' }}>
                {totalPnl >= 0 ? '+' : ''}${totalPnl.toFixed(2)}
              </span>
            </div>
          ) : (
            <div style={{ fontSize: 11, color: '#334155', fontFamily: 'monospace', marginTop: 2 }}>
              {dates.length} días registrados
            </div>
          )}
        </div>

        <div style={{ display: 'flex', gap: 2, background: '#0f1117', border: '1px solid #1e293b', borderRadius: 8, padding: 4 }}>
          {(['all', 'trades', 'signals'] as FilterMode[]).map(f => (
            <button
              key={f}
              onClick={() => setFilter(f)}
              style={{
                padding: '4px 12px',
                borderRadius: 6,
                border: 'none',
                cursor: 'pointer',
                fontSize: 11,
                fontFamily: 'monospace',
                background: filter === f ? '#1e293b' : 'transparent',
                color: filter === f ? '#e2e8f0' : '#475569',
                transition: 'all 0.15s',
              }}
            >
              {f === 'all' ? 'Todo' : f === 'trades' ? 'Trades' : 'Señales'}
            </button>
          ))}
        </div>

        <button
          onClick={() => void load()}
          style={{ background: 'rgba(30,41,59,0.5)', border: '1px solid #1e293b', borderRadius: 6, color: '#64748b', padding: '4px 10px', cursor: 'pointer', fontSize: 11, fontFamily: 'monospace' }}
        >
          ↻ Actualizar
        </button>
      </div>

      {/* Content */}
      <div style={{ flex: 1, overflowY: 'auto', padding: '20px 24px' }}>
        {loading && (
          <div style={{ display: 'flex', alignItems: 'center', justifyContent: 'center', height: 120, color: '#475569', fontFamily: 'monospace', fontSize: 12 }}>
            Cargando historial…
          </div>
        )}

        {!loading && error && (
          <div style={{ display: 'flex', flexDirection: 'column', alignItems: 'center', justifyContent: 'center', height: 160, gap: 8 }}>
            <div style={{ color: '#ef4444', fontFamily: 'monospace', fontSize: 12 }}>Motor offline o error: {error}</div>
            <div style={{ color: '#334155', fontFamily: 'monospace', fontSize: 11 }}>El historial se registra automáticamente a partir de ahora.</div>
          </div>
        )}

        {!loading && !error && dates.length === 0 && (
          <div style={{ display: 'flex', flexDirection: 'column', alignItems: 'center', justifyContent: 'center', height: 200, gap: 12 }}>
            <div style={{ fontSize: 32 }}>📭</div>
            <div style={{ color: '#475569', fontFamily: 'monospace', fontSize: 13 }}>Sin historial aún</div>
            <div style={{ color: '#334155', fontFamily: 'monospace', fontSize: 11, textAlign: 'center', maxWidth: 340 }}>
              El motor empieza a registrar señales y trades desde este momento en adelante.
              Los datos aparecerán aquí a medida que el sistema opere.
            </div>
          </div>
        )}

        {!loading && !error && dates.map(date => (
          <DayGroup key={date} date={date} records={records[date] ?? []} filter={filter} />
        ))}
      </div>
    </div>
  );
}

import React from 'react';
import type { SymbolState, OrderLevel } from './types';

// ─── Colores por estado ───────────────────────────────────────────────────────

type Theme = { border: string; badge: React.CSSProperties; glow?: string; accent?: string };

const STATE_THEME: Record<string, Theme> = {
  NEUTRAL_ACTIVE:  { border: 'rgba(96,165,250,0.4)',  badge: { color: '#60a5fa', background: 'rgba(96,165,250,0.12)',  border: '1px solid rgba(96,165,250,0.25)'  }, glow: 'rgba(96,165,250,0.05)',  accent: '#60a5fa' },
  TRENDING_LONG:   { border: 'rgba(74,222,128,0.45)', badge: { color: '#4ade80', background: 'rgba(74,222,128,0.12)',  border: '1px solid rgba(74,222,128,0.25)'  }, glow: 'rgba(74,222,128,0.06)',  accent: '#4ade80' },
  TRENDING_SHORT:  { border: 'rgba(248,113,113,0.45)',badge: { color: '#f87171', background: 'rgba(248,113,113,0.12)', border: '1px solid rgba(248,113,113,0.25)' }, glow: 'rgba(248,113,113,0.06)', accent: '#f87171' },
  NEUTRAL_WAITING: { border: 'rgba(251,191,36,0.35)', badge: { color: '#fbbf24', background: 'rgba(251,191,36,0.1)',  border: '1px solid rgba(251,191,36,0.2)'   }, accent: '#fbbf24' },
  PAUSED:          { border: 'rgba(251,191,36,0.25)', badge: { color: '#f59e0b', background: 'rgba(245,158,11,0.1)',  border: '1px solid rgba(245,158,11,0.2)'   } },
  IDLE:            { border: '#1e293b',                badge: { color: '#475569', background: 'rgba(71,85,105,0.1)',  border: '1px solid rgba(71,85,105,0.15)'   } },
};

function getTheme(s: SymbolState): Theme {
  if (s.state === 'TRENDING_ACTIVE') {
    return s.config?.type === 'SHORT' ? STATE_THEME.TRENDING_SHORT : STATE_THEME.TRENDING_LONG;
  }
  return STATE_THEME[s.state] ?? STATE_THEME.IDLE;
}

const STATE_LABEL: Record<string, string> = {
  NEUTRAL_ACTIVE:  'NEUTRAL',
  TRENDING_ACTIVE: 'TRENDING',
  NEUTRAL_WAITING: 'ESPERANDO',
  PAUSED:          'PAUSADO',
  IDLE:            'IDLE',
};

// ─── Helpers ──────────────────────────────────────────────────────────────────

function ago(ms: number): string {
  if (!ms) return '—';
  const s = Math.floor((Date.now() - ms) / 1000);
  if (s < 60)   return `${s}s`;
  if (s < 3600) return `${Math.floor(s / 60)}m`;
  return `${Math.floor(s / 3600)}h`;
}

function pct(val: number): string {
  return (val * 100).toFixed(1) + '%';
}

function fillBar(levels: OrderLevel[]): { filled: number; total: number } {
  const buys = levels.filter((l) => l.side === 'BUY');
  return { filled: buys.filter((l) => l.filled).length, total: buys.length };
}

// ─── Componente ───────────────────────────────────────────────────────────────

interface Props {
  state: SymbolState;
  selected: boolean;
  onClick: () => void;
}

export default function GridCard({ state, selected, onClick }: Props) {
  const theme   = getTheme(state);
  const isIdle  = state.state === 'IDLE';
  const isActive = ['NEUTRAL_ACTIVE', 'TRENDING_ACTIVE'].includes(state.state);
  const cfg     = state.config;
  const { filled, total } = fillBar(state.levels);

  const trendDir = state.state === 'TRENDING_ACTIVE'
    ? (cfg?.type === 'SHORT' ? '▼ SHORT' : '▲ LONG')
    : null;

  const cardStyle: React.CSSProperties = {
    position: 'relative',
    background: theme.glow
      ? `radial-gradient(ellipse at top, ${theme.glow}, #0f1117 55%)`
      : '#0f1117',
    border: `1px solid ${selected ? (theme.accent ?? theme.border) : theme.border}`,
    borderRadius: 10,
    overflow: 'hidden',
    cursor: 'pointer',
    transition: 'border-color 0.15s, box-shadow 0.15s',
    boxShadow: selected ? `0 0 0 2px ${theme.accent ?? theme.border}` : 'none',
    opacity: isIdle ? 0.45 : 1,
  };

  if (isIdle) {
    return (
      <div style={{ ...cardStyle, padding: '10px 14px', display: 'flex', alignItems: 'center', justifyContent: 'space-between' }} onClick={onClick}>
        <span style={{ fontSize: 12, fontWeight: 700, fontFamily: 'monospace', color: '#334155' }}>
          {state.symbol.replace('USDT', '')}<span style={{ color: '#1e293b' }}>/USDT</span>
        </span>
        <span style={{ fontSize: 9, fontFamily: 'monospace', padding: '1px 6px', borderRadius: 99, ...theme.badge }}>IDLE</span>
      </div>
    );
  }

  return (
    <div style={cardStyle} onClick={onClick}>
      {/* Accent top bar */}
      {isActive && theme.accent && (
        <div style={{ position: 'absolute', top: 0, left: 0, right: 0, height: 2, background: `linear-gradient(90deg, transparent, ${theme.accent}, transparent)` }} />
      )}

      <div style={{ padding: 14 }}>
        {/* Header */}
        <div style={{ display: 'flex', alignItems: 'flex-start', justifyContent: 'space-between', marginBottom: 10 }}>
          <div>
            <span style={{ fontSize: 13, fontWeight: 700, fontFamily: 'monospace', color: '#e2e8f0' }}>
              {state.symbol.replace('USDT', '')}
              <span style={{ color: '#1e293b', fontWeight: 400 }}>/USDT</span>
            </span>
            {trendDir && (
              <span style={{ marginLeft: 8, fontSize: 11, fontWeight: 700, color: cfg?.type === 'SHORT' ? '#f87171' : '#4ade80' }}>
                {trendDir}
              </span>
            )}
          </div>
          <span style={{ fontSize: 9, fontFamily: 'monospace', padding: '2px 8px', borderRadius: 99, ...theme.badge }}>
            {STATE_LABEL[state.state] ?? state.state}
          </span>
        </div>

        {/* Grid info */}
        {cfg && (
          <div style={{ display: 'grid', gridTemplateColumns: '1fr 1fr 1fr', gap: 6, marginBottom: 10 }}>
            <div>
              <div style={{ fontSize: 8, color: '#475569', textTransform: 'uppercase', letterSpacing: '0.06em', marginBottom: 2 }}>Centro</div>
              <div style={{ fontSize: 11, fontFamily: 'monospace', color: '#94a3b8' }}>${cfg.centerPrice.toFixed(3)}</div>
            </div>
            <div>
              <div style={{ fontSize: 8, color: '#475569', textTransform: 'uppercase', letterSpacing: '0.06em', marginBottom: 2 }}>Rango</div>
              <div style={{ fontSize: 11, fontFamily: 'monospace', color: '#94a3b8' }}>±{pct((cfg.upperLimit - cfg.centerPrice) / cfg.centerPrice)}</div>
            </div>
            <div>
              <div style={{ fontSize: 8, color: '#475569', textTransform: 'uppercase', letterSpacing: '0.06em', marginBottom: 2 }}>Capital</div>
              <div style={{ fontSize: 11, fontFamily: 'monospace', color: '#94a3b8' }}>${cfg.capitalUSD}</div>
            </div>
          </div>
        )}

        {/* Fill bar */}
        {total > 0 && (
          <div style={{ marginBottom: 10 }}>
            <div style={{ display: 'flex', justifyContent: 'space-between', marginBottom: 3 }}>
              <span style={{ fontSize: 8, color: '#475569', textTransform: 'uppercase', letterSpacing: '0.06em' }}>BUYs activos</span>
              <span style={{ fontSize: 10, fontFamily: 'monospace', color: '#64748b' }}>{filled}/{total}</span>
            </div>
            <div style={{ height: 4, background: '#1e293b', borderRadius: 99, overflow: 'hidden' }}>
              <div style={{
                height: '100%',
                borderRadius: 99,
                width: total > 0 ? `${(filled / total) * 100}%` : '0%',
                background: filled === 0 ? '#334155' : filled === total ? '#f87171' : '#60a5fa',
                transition: 'width 0.3s',
              }} />
            </div>
          </div>
        )}

        {/* Stop dinámico */}
        {state.stopPrice != null && (
          <div style={{ display: 'flex', gap: 12, marginBottom: 10 }}>
            <div>
              <div style={{ fontSize: 8, color: '#475569', textTransform: 'uppercase', letterSpacing: '0.06em', marginBottom: 2 }}>Stop</div>
              <div style={{ fontSize: 11, fontFamily: 'monospace', color: '#fbbf24' }}>${state.stopPrice.toFixed(3)}</div>
            </div>
            {state.liqPrice != null && (
              <div style={{ borderLeft: '1px solid #1e293b', paddingLeft: 12 }}>
                <div style={{ fontSize: 8, color: '#475569', textTransform: 'uppercase', letterSpacing: '0.06em', marginBottom: 2 }}>Liq</div>
                <div style={{ fontSize: 11, fontFamily: 'monospace', color: '#ef4444' }}>${state.liqPrice.toFixed(3)}</div>
              </div>
            )}
          </div>
        )}

        {/* PnL + RTs */}
        <div style={{ display: 'flex', alignItems: 'center', justifyContent: 'space-between', borderTop: '1px solid rgba(30,41,59,0.6)', paddingTop: 8, marginTop: 4 }}>
          <div style={{ display: 'flex', gap: 12 }}>
            <div>
              <div style={{ fontSize: 8, color: '#475569', marginBottom: 1 }}>PnL</div>
              <div style={{ fontSize: 12, fontFamily: 'monospace', fontWeight: 700, color: state.pnlAccumUSD >= 0 ? '#4ade80' : '#f87171' }}>
                {state.pnlAccumUSD >= 0 ? '+' : ''}${state.pnlAccumUSD.toFixed(2)}
              </div>
            </div>
            <div>
              <div style={{ fontSize: 8, color: '#475569', marginBottom: 1 }}>RTs</div>
              <div style={{ fontSize: 12, fontFamily: 'monospace', color: '#64748b' }}>{state.roundTrips}</div>
            </div>
            {state.reanchors > 0 && (
              <div>
                <div style={{ fontSize: 8, color: '#475569', marginBottom: 1 }}>⚓</div>
                <div style={{ fontSize: 12, fontFamily: 'monospace', color: '#64748b' }}>{state.reanchors}</div>
              </div>
            )}
          </div>
          <span style={{ fontSize: 9, color: '#1e293b', fontFamily: 'monospace' }}>{ago(state.updatedAt)}</span>
        </div>
      </div>
    </div>
  );
}

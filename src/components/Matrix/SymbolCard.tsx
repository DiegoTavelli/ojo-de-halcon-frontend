import React from 'react';
import type { SymbolState } from './types';

const PHASE_LABEL: Record<string, string> = {
  WAITING_S1:               'S1 ⋯',
  WAITING_M1:               'Hacia M1',
  M1_DETECTED:              'M1',
  WAITING_M1_CONFIRMATION:  'Lupa ✓',
  TRIGGER_ACTIVE:           'Trigger 1m',
  POSITION_OPEN:            'Posición',
  OFFLINE:                  'Offline',
};

type PhaseTheme = { badge: React.CSSProperties; border: string; glow?: string };

const PHASE_THEME: Record<string, PhaseTheme> = {
  WAITING_S1:               { badge: { color: '#475569', background: 'rgba(71,85,105,0.15)', border: '1px solid rgba(71,85,105,0.25)' }, border: '#1e293b' },
  WAITING_M1:               { badge: { color: '#fbbf24', background: 'rgba(251,191,36,0.1)',  border: '1px solid rgba(251,191,36,0.2)' },  border: 'rgba(251,191,36,0.2)' },
  M1_DETECTED:              { badge: { color: '#fb923c', background: 'rgba(251,146,60,0.1)',  border: '1px solid rgba(251,146,60,0.25)' }, border: 'rgba(251,146,60,0.3)' },
  WAITING_M1_CONFIRMATION:  { badge: { color: '#fde047', background: 'rgba(253,224,71,0.1)',  border: '1px solid rgba(253,224,71,0.25)' }, border: 'rgba(253,224,71,0.35)' },
  TRIGGER_ACTIVE:           { badge: { color: '#22d3ee', background: 'rgba(34,211,238,0.1)',  border: '1px solid rgba(34,211,238,0.25)' }, border: 'rgba(34,211,238,0.45)', glow: 'rgba(34,211,238,0.06)' },
  POSITION_OPEN:            { badge: { color: '#4ade80', background: 'rgba(74,222,128,0.1)',  border: '1px solid rgba(74,222,128,0.25)' }, border: 'rgba(74,222,128,0.5)',  glow: 'rgba(74,222,128,0.07)' },
  OFFLINE:                  { badge: { color: '#334155', background: 'rgba(51,65,85,0.1)',    border: '1px solid rgba(51,65,85,0.2)' },    border: '#1e293b' },
};

function ago(ms: number): string {
  const s = Math.floor((Date.now() - ms) / 1000);
  if (s < 60) return `${s}s`;
  return `${Math.floor(s / 60)}m`;
}

interface Props { state: SymbolState; }

export default function SymbolCard({ state }: Props) {
  const theme = PHASE_THEME[state.phase] ?? PHASE_THEME.OFFLINE;
  const isActive = ['M1_DETECTED','WAITING_M1_CONFIRMATION','TRIGGER_ACTIVE','POSITION_OPEN'].includes(state.phase);

  const cardStyle: React.CSSProperties = {
    position: 'relative',
    background: theme.glow ? `radial-gradient(ellipse at top, ${theme.glow}, #0f1117 60%)` : '#0f1117',
    border: `1px solid ${theme.border}`,
    borderRadius: 12,
    overflow: 'hidden',
    boxShadow: isActive ? `0 4px 24px rgba(0,0,0,0.4)` : 'none',
    transition: 'all 0.2s',
  };

  const rsiUp = (state.rsiDelta ?? 0) > 0;

  return (
    <div style={cardStyle}>
      {/* Top accent bar */}
      {state.phase === 'POSITION_OPEN' && (
        <div style={{ position: 'absolute', top: 0, left: 0, right: 0, height: 2, background: 'linear-gradient(90deg, transparent, #4ade80, transparent)' }} />
      )}
      {state.phase === 'TRIGGER_ACTIVE' && (
        <div style={{ position: 'absolute', top: 0, left: 0, right: 0, height: 2, background: 'linear-gradient(90deg, transparent, #22d3ee, transparent)' }} />
      )}

      <div style={{ padding: 16 }}>
        {/* Header */}
        <div style={{ display: 'flex', alignItems: 'flex-start', justifyContent: 'space-between', marginBottom: 12 }}>
          <div>
            <span style={{ fontSize: 13, fontWeight: 700, fontFamily: 'monospace', color: '#e2e8f0' }}>
              {state.symbol.replace('USDT', '')}
              <span style={{ color: '#334155', fontWeight: 400 }}>/USDT</span>
            </span>
            {state.direction && (
              <span style={{ marginLeft: 8, fontSize: 11, fontWeight: 700, color: state.direction === 'SHORT' ? '#f87171' : '#4ade80' }}>
                {state.direction === 'SHORT' ? '▼' : '▲'} {state.direction}
              </span>
            )}
          </div>
          <span style={{ fontSize: 10, fontFamily: 'monospace', padding: '2px 8px', borderRadius: 99, ...theme.badge }}>
            {PHASE_LABEL[state.phase] ?? state.phase}
          </span>
        </div>

        {/* RSI row */}
        <div style={{ display: 'flex', alignItems: 'center', gap: 12, marginBottom: 12 }}>
          <div>
            <div style={{ fontSize: 9, color: '#475569', textTransform: 'uppercase', letterSpacing: '0.06em', marginBottom: 2 }}>RSI 15m</div>
            <div style={{ display: 'flex', alignItems: 'center', gap: 4 }}>
              <span style={{ fontSize: 20, fontWeight: 700, fontFamily: 'monospace', color: '#e2e8f0' }}>
                {state.rsi15m?.toFixed(1) ?? '—'}
              </span>
              {state.rsiDelta != null && (
                <span style={{ fontSize: 11, fontFamily: 'monospace', color: rsiUp ? '#f87171' : '#4ade80' }}>
                  {rsiUp ? '▲' : '▼'} {Math.abs(state.rsiDelta).toFixed(1)}
                </span>
              )}
            </div>
          </div>

          {state.rsi1h != null && (
            <div style={{ borderLeft: '1px solid #1e293b', paddingLeft: 12 }}>
              <div style={{ fontSize: 9, color: '#475569', textTransform: 'uppercase', letterSpacing: '0.06em', marginBottom: 2 }}>RSI 1h</div>
              <div style={{ fontSize: 13, fontFamily: 'monospace', color: '#94a3b8' }}>{state.rsi1h.toFixed(1)}</div>
            </div>
          )}

          {state.distToThreshold != null && (
            <div style={{ borderLeft: '1px solid #1e293b', paddingLeft: 12 }}>
              <div style={{ fontSize: 9, color: '#475569', textTransform: 'uppercase', letterSpacing: '0.06em', marginBottom: 2 }}>Faltan</div>
              <div style={{ fontSize: 13, fontFamily: 'monospace', color: '#fbbf24' }}>{state.distToThreshold.toFixed(1)}pp</div>
            </div>
          )}
        </div>

        {/* Lupa score bar */}
        {state.lupaScore != null && (
          <div style={{ marginBottom: 12 }}>
            <div style={{ display: 'flex', justifyContent: 'space-between', marginBottom: 4 }}>
              <span style={{ fontSize: 9, color: '#475569', textTransform: 'uppercase', letterSpacing: '0.06em' }}>Lupa score</span>
              <span style={{ fontSize: 11, fontFamily: 'monospace', color: '#94a3b8' }}>
                {state.lupaScore}<span style={{ color: '#334155' }}>/{state.lupaMax}</span>
              </span>
            </div>
            <div style={{ height: 5, background: '#1e293b', borderRadius: 99, overflow: 'hidden' }}>
              <div style={{
                height: '100%',
                borderRadius: 99,
                width: `${(state.lupaScore / state.lupaMax) * 100}%`,
                background: state.lupaScore >= 10 ? '#4ade80' : state.lupaScore >= 7 ? '#facc15' : '#d97706',
                transition: 'width 0.3s',
              }} />
            </div>
            {state.lupaScore < 7 && (
              <div style={{ fontSize: 9, color: '#334155', marginTop: 3, fontFamily: 'monospace' }}>umbral: 7/13</div>
            )}
          </div>
        )}

        {/* Posición abierta */}
        {state.phase === 'POSITION_OPEN' && state.position != null && (
          <div style={{ borderTop: '1px solid #1e293b', paddingTop: 12, marginTop: 4 }}>
            <div style={{ display: 'grid', gridTemplateColumns: '1fr 1fr 1fr', gap: 8, textAlign: 'center' }}>
              <div>
                <div style={{ fontSize: 9, color: '#475569' }}>Entry</div>
                <div style={{ fontSize: 11, fontFamily: 'monospace', color: '#e2e8f0' }}>${state.position.entryPrice}</div>
              </div>
              <div>
                <div style={{ fontSize: 9, color: '#f87171' }}>SL</div>
                <div style={{ fontSize: 11, fontFamily: 'monospace', color: '#f87171' }}>${state.position.slPrice}</div>
              </div>
              <div>
                <div style={{ fontSize: 9, color: '#4ade80' }}>TP</div>
                <div style={{ fontSize: 11, fontFamily: 'monospace', color: '#4ade80' }}>${state.position.tpPrice}</div>
              </div>
            </div>
            {state.position.pnlUsd != null && (
              <div style={{ marginTop: 8, textAlign: 'center', fontSize: 14, fontWeight: 700, fontFamily: 'monospace', color: state.position.pnlUsd >= 0 ? '#4ade80' : '#f87171' }}>
                {state.position.pnlUsd >= 0 ? '+' : ''}${state.position.pnlUsd.toFixed(2)}
              </div>
            )}
          </div>
        )}

        {/* Footer */}
        <div style={{ display: 'flex', alignItems: 'center', justifyContent: 'space-between', marginTop: 10, paddingTop: 8, borderTop: '1px solid rgba(30,41,59,0.6)' }}>
          {state.s1 && (
            <span style={{
              fontSize: 9, fontFamily: 'monospace', padding: '1px 6px', borderRadius: 4,
              color: state.s1 === 'BEAR' ? '#f87171' : state.s1 === 'BULL' ? '#4ade80' : '#475569',
              background: state.s1 === 'BEAR' ? 'rgba(248,113,113,0.1)' : state.s1 === 'BULL' ? 'rgba(74,222,128,0.1)' : 'rgba(71,85,105,0.1)',
            }}>
              S1 {state.s1}
            </span>
          )}
          {state.freshGateBlocked && (
            <span style={{ fontSize: 9, color: '#60a5fa', fontFamily: 'monospace' }}>🚪 FG</span>
          )}
          <span style={{ fontSize: 9, color: '#1e293b', fontFamily: 'monospace', marginLeft: 'auto' }}>{ago(state.updatedAt)}</span>
        </div>
      </div>
    </div>
  );
}

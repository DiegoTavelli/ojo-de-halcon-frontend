import React from 'react';
import type { CapitalState } from './types';

interface Props {
  capital: CapitalState;
}

function ago(ms: number): string {
  const s = Math.floor((Date.now() - ms) / 1000);
  if (s < 60) return `${s}s`;
  return `${Math.floor(s / 60)}m`;
}

const card: React.CSSProperties = {
  background: '#0f1117',
  border: '1px solid #1e293b',
  borderRadius: 12,
  padding: 16,
  marginBottom: 10,
};

const label: React.CSSProperties = {
  fontSize: 10,
  color: '#475569',
  textTransform: 'uppercase',
  letterSpacing: '0.08em',
  marginBottom: 4,
  fontFamily: 'monospace',
};

export default function CapitalPanel({ capital }: Props) {
  const usedPct = capital.totalUsd > 0 ? (capital.inUseUsd / capital.totalUsd) * 100 : 0;

  return (
    <div>
      {/* Balance total */}
      <div style={card}>
        <div style={label}>Balance Pilar 2</div>
        <div style={{ fontSize: 22, fontWeight: 700, fontFamily: 'monospace', color: '#e2e8f0' }}>
          ${capital.totalUsd.toFixed(0)}
          <span style={{ fontSize: 12, fontWeight: 400, color: '#475569' }}> USD</span>
        </div>
        <div style={{ marginTop: 10, height: 5, background: '#1e293b', borderRadius: 99, overflow: 'hidden' }}>
          <div style={{ height: '100%', background: 'rgba(99,102,241,0.6)', borderRadius: 99, width: `${usedPct}%`, transition: 'width 0.4s' }} />
        </div>
        <div style={{ display: 'flex', justifyContent: 'space-between', marginTop: 6 }}>
          <span style={{ fontSize: 10, color: '#818cf8', fontFamily: 'monospace' }}>${capital.inUseUsd} en uso</span>
          <span style={{ fontSize: 10, color: '#475569', fontFamily: 'monospace' }}>${capital.availableUsd} libre</span>
        </div>
      </div>

      {/* Posiciones */}
      <div style={card}>
        <div style={label}>Posiciones abiertas</div>
        <div style={{ display: 'flex', alignItems: 'flex-end', gap: 4 }}>
          <span style={{ fontSize: 28, fontWeight: 700, fontFamily: 'monospace', color: '#e2e8f0' }}>{capital.openPositions}</span>
          <span style={{ fontSize: 12, color: '#475569', fontFamily: 'monospace', marginBottom: 4 }}>/ {capital.maxConcurrent} máx</span>
        </div>
        <div style={{ display: 'flex', gap: 4, marginTop: 8 }}>
          {Array.from({ length: capital.maxConcurrent }).map((_, i) => (
            <div key={i} style={{ flex: 1, height: 5, borderRadius: 99, background: i < capital.openPositions ? '#22c55e' : '#1e293b' }} />
          ))}
        </div>
      </div>

      {/* Presupuesto diario */}
      <div style={card}>
        <div style={label}>Presupuesto diario</div>
        <div style={{ display: 'flex', alignItems: 'baseline', gap: 4, marginTop: 4 }}>
          <span style={{ fontSize: 18, fontWeight: 700, fontFamily: 'monospace', color: capital.dailyUsedUsd > capital.dailyBudgetUsd * 0.8 ? '#f59e0b' : '#e2e8f0' }}>
            ${capital.dailyUsedUsd.toFixed(0)}
          </span>
          <span style={{ fontSize: 10, color: '#475569' }}>/ ${capital.dailyBudgetUsd} día</span>
        </div>
        <div style={{ marginTop: 8, height: 5, background: '#1e293b', borderRadius: 99, overflow: 'hidden' }}>
          <div style={{
            height: '100%',
            background: capital.dailyUsedUsd > capital.dailyBudgetUsd * 0.8 ? '#f59e0b' : '#22c55e',
            borderRadius: 99,
            width: `${Math.min(100, capital.dailyBudgetUsd > 0 ? (capital.dailyUsedUsd / capital.dailyBudgetUsd) * 100 : 0)}%`,
            transition: 'width 0.4s',
          }} />
        </div>
        <div style={{ fontSize: 10, color: '#334155', fontFamily: 'monospace', marginTop: 4 }}>
          ${(capital.dailyBudgetUsd - capital.dailyUsedUsd).toFixed(0)} restante hoy
        </div>
      </div>

      <div suppressHydrationWarning style={{ fontSize: 10, color: '#1e293b', fontFamily: 'monospace', textAlign: 'center', marginTop: 4 }}>
        actualizado {ago(capital.updatedAt)}
      </div>
    </div>
  );
}

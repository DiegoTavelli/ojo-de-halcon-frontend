import React, { useState, useEffect, useCallback } from 'react';
import type { SymbolState, CapitalState, NavSection } from './types';
import { MOCK_SYMBOLS, MOCK_CAPITAL, MOTOR_BASE_URL } from './mockData';
import Sidebar from './Sidebar';
import SymbolCard from './SymbolCard';

const PHASE_ORDER: Record<string, number> = {
  POSITION_OPEN: 0,
  TRIGGER_ACTIVE: 1,
  WAITING_M1_CONFIRMATION: 2,
  M1_DETECTED: 3,
  WAITING_M1: 4,
  WAITING_S1: 5,
  OFFLINE: 6,
};

function sortSymbols(arr: SymbolState[]): SymbolState[] {
  return [...arr].sort((a, b) => {
    const pa = PHASE_ORDER[a.phase] ?? 99;
    const pb = PHASE_ORDER[b.phase] ?? 99;
    if (pa !== pb) return pa - pb;
    return (a.distToThreshold ?? 99) - (b.distToThreshold ?? 99);
  });
}

type Filter = 'all' | 'active' | 'waiting';

export default function MatrixApp() {
  const [symbols, setSymbols]   = useState<SymbolState[]>(sortSymbols(MOCK_SYMBOLS));
  const [capital, setCapital]   = useState<CapitalState>(MOCK_CAPITAL);
  const [nav, setNav]           = useState<NavSection>('operations');
  const [filter, setFilter]     = useState<Filter>('all');
  const [motorOnline, setMotor] = useState(false);
  const [useMock, setUseMock]   = useState(true);
  const [tick, setTick]         = useState(0);

  const fetchData = useCallback(async () => {
    try {
      const res = await fetch(`${MOTOR_BASE_URL}/ic-matrix/status`, { signal: AbortSignal.timeout(3000) });
      if (res.ok) {
        const data = await res.json();
        setSymbols(sortSymbols(data.symbols ?? MOCK_SYMBOLS));
        setCapital(data.capital ?? MOCK_CAPITAL);
        setMotor(true);
        setUseMock(false);
        return;
      }
    } catch { /* motor offline */ }
    setMotor(false);
    setUseMock(true);
    setSymbols(sortSymbols(MOCK_SYMBOLS));
    setCapital(MOCK_CAPITAL);
  }, []);

  useEffect(() => {
    fetchData();
    const poll = setInterval(fetchData, 5000);
    const clock = setInterval(() => setTick(t => t + 1), 1000);
    return () => { clearInterval(poll); clearInterval(clock); };
  }, [fetchData]);

  const activeCount = symbols.filter(s =>
    ['POSITION_OPEN','TRIGGER_ACTIVE','WAITING_M1_CONFIRMATION','M1_DETECTED'].includes(s.phase)
  ).length;

  const filtered = symbols.filter(s => {
    if (filter === 'active')  return ['POSITION_OPEN','TRIGGER_ACTIVE','WAITING_M1_CONFIRMATION','M1_DETECTED'].includes(s.phase);
    if (filter === 'waiting') return ['WAITING_M1','WAITING_S1'].includes(s.phase);
    return true;
  });

  const now = new Date();
  const artTime = new Date(now.getTime() - 3 * 3600000).toISOString().slice(11, 19);

  return (
    <div style={{ display: 'flex', height: '100vh', background: '#0a0a0f', overflow: 'hidden', fontFamily: 'system-ui, -apple-system, sans-serif', color: '#e2e8f0' }}>
      <Sidebar active={nav} onNav={setNav} capital={capital} motorOnline={motorOnline} />

      {/* Main */}
      <main style={{ flex: 1, display: 'flex', flexDirection: 'column', overflow: 'hidden' }}>

        {/* Topbar */}
        <div style={{ display: 'flex', alignItems: 'center', justifyContent: 'space-between', padding: '14px 24px', borderBottom: '1px solid rgba(30,41,59,0.7)' }}>
          <div>
            <div style={{ fontSize: 13, fontWeight: 600, color: '#e2e8f0' }}>Live Operations</div>
            <div style={{ fontSize: 11, color: '#334155', fontFamily: 'monospace', marginTop: 2 }}>
              {symbols.length} símbolos · {activeCount} activos
            </div>
          </div>

          {/* Filtros */}
          <div style={{ display: 'flex', gap: 2, background: '#0f1117', border: '1px solid #1e293b', borderRadius: 8, padding: 4 }}>
            {(['all', 'active', 'waiting'] as Filter[]).map(f => (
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
                {f === 'all' ? 'Todos' : f === 'active' ? `Activos (${activeCount})` : 'Esperando'}
              </button>
            ))}
          </div>

          {/* Demo badge */}
          {useMock && (
            <div style={{ display: 'flex', alignItems: 'center', gap: 6, padding: '4px 10px', background: 'rgba(251,191,36,0.08)', border: '1px solid rgba(251,191,36,0.2)', borderRadius: 8 }}>
              <span style={{ fontSize: 10, color: '#fbbf24', fontFamily: 'monospace' }}>DEMO — motor offline</span>
            </div>
          )}
        </div>

        {/* Symbol grid */}
        <div style={{ flex: 1, overflowY: 'auto', padding: '20px 24px' }}>
          {filtered.length === 0 ? (
            <div style={{ display: 'flex', alignItems: 'center', justifyContent: 'center', height: 120, color: '#334155', fontSize: 13, fontFamily: 'monospace' }}>
              Sin símbolos en este filtro
            </div>
          ) : (
            <div style={{
              display: 'grid',
              gridTemplateColumns: 'repeat(auto-fill, minmax(260px, 1fr))',
              gap: 12,
            }}>
              {filtered.map(s => <SymbolCard key={s.symbol} state={s} />)}
            </div>
          )}
        </div>

        {/* Status bar */}
        <div style={{ display: 'flex', justifyContent: 'space-between', padding: '6px 24px', borderTop: '1px solid rgba(30,41,59,0.5)' }}>
          <div style={{ fontSize: 10, color: '#1e293b', fontFamily: 'monospace' }}>
            Polling 5s · {artTime} ART
          </div>
          <div style={{ fontSize: 10, color: '#1e293b', fontFamily: 'monospace' }}>{MOTOR_BASE_URL}</div>
        </div>
      </main>
    </div>
  );
}

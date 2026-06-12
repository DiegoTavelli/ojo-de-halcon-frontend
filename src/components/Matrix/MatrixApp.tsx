import React, { useState, useEffect, useCallback, useRef } from 'react';
import type { SymbolState, CapitalState, NavSection, CardSlide } from './types';
import { MOCK_SYMBOLS, MOCK_CAPITAL, MOTOR_BASE_URL } from './mockData';
import Sidebar from './Sidebar';
import SymbolCard from './SymbolCard';
import SlideCard from './SlideCard';
import HistoryPanel from './HistoryPanel';

// ─── Map motor API response → SymbolState ────────────────────────────────────

function buildSlides(sym: {
  signal?: { key?: string; s1: string; ic4h: number; icir: number; n: number; rsi1h?: number; mechanism?: string };
  swing?: {
    phase: string; m1Rsi: number; lupaScore: number; lupaCapitalRatio?: number; mechanism?: string;
    currentRsi?: number; prevRsi?: number;
    lastEvaluatedPeakRsi?: number; rsi1hAtSignal?: number; s1AtSignal?: string;
    mecC?: { peakRsi: number; dropMin: number; dropValidated: boolean; expiresAt: number; ageMs: number } | null;
  };
  trigger?: { scoreA: number; scoreB: number; total: number; rsi1m: number; obAvg: number; ttlLeft: number };
  invalidation?: { reason: string; detail?: string; invalidatedAt: number };
}): CardSlide[] {
  const slides: CardSlide[] = [];

  if (sym.signal) {
    const lupaReady = sym.swing && sym.swing.lupaScore > 0;
    const isMechB = sym.signal.mechanism === 'B';
    // Parsear S2 del key: "BEAR+GRIS_CLEAN+NEUTRAL" → s2 = "GRIS_CLEAN"
    // Para señales B el key es "MECHANISM_B+DIR" — no tiene S2 real
    const keyParts = (sym.signal.key ?? '').split('+');
    const s2 = !isMechB && keyParts.length > 1 ? keyParts[1] : undefined;
    slides.push({
      type: 'IC_SIGNAL',
      s1: sym.signal.s1,
      s2,
      signalKey: sym.signal.key,
      mechanism: isMechB ? 'MECHANISM_B' : (sym.swing?.mechanism),
      ic4h: sym.signal.ic4h,
      icir: sym.signal.icir,
      n: sym.signal.n,
      rsi1h: sym.signal.rsi1h,
      lupa: lupaReady && sym.swing
        ? {
            score: sym.swing.lupaScore,
            scoreMax: 8,
            capitalRatio: sym.swing.lupaCapitalRatio ?? 0.5,
            mechanism: sym.swing.mechanism ?? 'FAILURE_SWING',
          }
        : undefined,
    });
  }

  if (sym.swing) {
    const entry = sym.trigger
      ? {
          mechanism: 'TRIGGER_1M',
          scoreA: sym.trigger.scoreA,
          scoreB: sym.trigger.scoreB,
          scoreTotal: sym.trigger.total,
          rsi1m: sym.trigger.rsi1m,
          obAvg: sym.trigger.obAvg,
          ttlLeft: sym.trigger.ttlLeft,
        }
      : undefined;
    slides.push({
      type: 'FAILURE_SWING',
      swingPhase: sym.swing.phase,
      m1Rsi: sym.swing.m1Rsi,
      currentRsi: sym.swing.currentRsi,
      prevRsi: sym.swing.prevRsi,
      lastEvaluatedPeakRsi: sym.swing.lastEvaluatedPeakRsi,
      // Fallback al slide IC si el motor no envía el contexto del swing (ej: estado persistido)
      rsi1hAtSignal: sym.swing.rsi1hAtSignal ?? sym.signal?.rsi1h,
      s1AtSignal: sym.swing.s1AtSignal ?? sym.signal?.s1,
      mecC: sym.swing.mecC,
      entry,
    });
  }

  if (sym.invalidation) {
    slides.push({
      type: 'VETO',
      reason: sym.invalidation.reason,
      ts: sym.invalidation.invalidatedAt,
    });
  }

  return slides;
}

type ApiPosition = {
  entry_price: number;
  sl_price: number;
  tp_price: number;
  capital_usd: number;
  pnl_usd: number | null;
  pnl_updated_at: string | null;
};

function mapApiSymbol(raw: Record<string, unknown>): SymbolState {
  const slides = buildSlides(raw as Parameters<typeof buildSlides>[0]);
  const rawPhase = raw.phase as string;
  const phase: SymbolState['phase'] =
    rawPhase === 'POSITION_OPEN'
      ? 'POSITION_OPEN'
      : rawPhase === 'WAITING_S1' || slides.length === 0
        ? (rawPhase as SymbolState['phase'])
        : slides[slides.length - 1]?.type === 'VETO'
          ? 'CANCELLED'
          : (rawPhase as SymbolState['phase']);

  const rawPos = raw.position as ApiPosition | undefined | null;
  const position = rawPos
    ? {
        entryPrice: rawPos.entry_price,
        slPrice: rawPos.sl_price,
        tpPrice: rawPos.tp_price,
        capitalUsd: rawPos.capital_usd,
        pnlUsd: rawPos.pnl_usd ?? undefined,
      }
    : undefined;

  return {
    symbol: raw.symbol as string,
    phase,
    direction: raw.direction as 'SHORT' | 'LONG' | undefined,
    updatedAt: raw.updatedAt as number,
    slides: slides.length > 0 ? slides : undefined,
    position,
    lupaMax: 8,
  };
}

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
  const [useMock, setUseMock]   = useState(() => typeof window !== 'undefined' && localStorage.getItem('matrix_mode') === 'DEMO');
  const [tick, setTick]         = useState(0);
  const [globalStep, setGlobalStep] = useState<1 | 2 | 3 | null>(null);
  const useMockRef              = useRef(useMock);
  useMockRef.current = useMock;

  const fetchLive = useCallback(async () => {
    try {
      const res = await fetch(`${MOTOR_BASE_URL}/ic-matrix/status`, { signal: AbortSignal.timeout(3000) });
      if (res.ok) {
        const data = await res.json();
        const mapped = (data.symbols ?? []).map(mapApiSymbol);
        setSymbols(sortSymbols(mapped.length > 0 ? mapped : MOCK_SYMBOLS));
        setCapital(data.capital ?? MOCK_CAPITAL);
        setMotor(true);
        return;
      }
    } catch { /* motor offline */ }
    setMotor(false);
    setSymbols(sortSymbols(MOCK_SYMBOLS));
    setCapital(MOCK_CAPITAL);
  }, []);

  const showMock = useCallback(() => {
    setMotor(false);
    setSymbols(sortSymbols(MOCK_SYMBOLS));
    setCapital(MOCK_CAPITAL);
  }, []);

  useEffect(() => {
    if (useMockRef.current) showMock(); else void fetchLive();
    const poll  = setInterval(() => { if (!useMockRef.current) void fetchLive(); }, 5000);
    const clock = setInterval(() => setTick(t => t + 1), 1000);
    return () => { clearInterval(poll); clearInterval(clock); };
  }, [fetchLive, showMock]);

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

        {/* History panel — full area */}
        {nav === 'history' && (
          <div style={{ flex: 1, overflow: 'hidden', display: 'flex', flexDirection: 'column' }}>
            <HistoryPanel />
          </div>
        )}

        {/* Live Operations */}
        {nav !== 'history' && (
          <>
            {/* Topbar */}
            <div style={{ display: 'flex', alignItems: 'center', justifyContent: 'space-between', padding: '14px 24px', borderBottom: '1px solid rgba(30,41,59,0.7)' }}>
              <div>
                <div style={{ fontSize: 13, fontWeight: 600, color: '#e2e8f0' }}>Live Operations</div>
                <div style={{ fontSize: 11, color: '#334155', fontFamily: 'monospace', marginTop: 2 }}>
                  {symbols.length} símbolos · {activeCount} activos
                </div>
              </div>

              {/* Global step switcher */}
              <div style={{ display: 'flex', gap: 2, background: '#0f1117', border: '1px solid #1e293b', borderRadius: 8, padding: 4 }}>
                {([1, 2, 3] as const).map(step => (
                  <button
                    key={step}
                    onClick={() => setGlobalStep(g => g === step ? null : step)}
                    style={{
                      padding: '4px 10px',
                      borderRadius: 6,
                      border: 'none',
                      cursor: 'pointer',
                      fontSize: 11,
                      fontFamily: 'monospace',
                      background: globalStep === step ? '#1e293b' : 'transparent',
                      color: globalStep === step ? '#e2e8f0' : '#475569',
                      transition: 'all 0.15s',
                    }}
                  >
                    {step}
                  </button>
                ))}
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

              {/* Demo toggle */}
              <button
                onClick={() => {
                  const next = !useMock;
                  setUseMock(next);
                  localStorage.setItem('matrix_mode', next ? 'DEMO' : 'LIVE');
                  if (next) showMock(); else void fetchLive();
                }}
                style={{
                  display: 'flex', alignItems: 'center', gap: 6,
                  padding: '4px 10px', borderRadius: 8, cursor: 'pointer', border: 'none',
                  background: useMock ? 'rgba(251,191,36,0.08)' : 'rgba(30,41,59,0.5)',
                  color: useMock ? '#fbbf24' : '#475569',
                  fontFamily: 'monospace', fontSize: 10,
                  outline: useMock ? '1px solid rgba(251,191,36,0.25)' : '1px solid #1e293b',
                }}
              >
                {useMock ? '⬡ DEMO' : '⬡ LIVE'}
              </button>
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
                  {filtered.map(s =>
                    s.slides && s.slides.length > 0
                      ? <SlideCard key={s.symbol} state={s} globalStep={globalStep} />
                      : <SymbolCard key={s.symbol} state={s} />
                  )}
                </div>
              )}
            </div>

            {/* Status bar */}
            <div style={{ display: 'flex', justifyContent: 'space-between', padding: '6px 24px', borderTop: '1px solid rgba(30,41,59,0.5)' }}>
              <div suppressHydrationWarning style={{ fontSize: 10, color: '#1e293b', fontFamily: 'monospace' }}>
                Polling 5s · {artTime} ART
              </div>
              <div style={{ fontSize: 10, color: '#1e293b', fontFamily: 'monospace' }}>{MOTOR_BASE_URL}</div>
            </div>
          </>
        )}
      </main>
    </div>
  );
}

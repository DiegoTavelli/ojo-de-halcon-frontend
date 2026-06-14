import { useState, useEffect, useCallback } from 'react';
import type { SymbolState, PoolState, EpisodeRecord, NavSection, ApiResponse, GridEvent } from './types';
import GridCard from './GridCard';
import OrdersPanel from './OrdersPanel';
import PoolPanel from './PoolPanel';
import EventsPanel from './EventsPanel';

const MOTOR_BASE_URL = 'http://localhost:7331';
const POLL_MS = 15_000;

// Símbolos conocidos para mostrar skeleton cuando el motor no está disponible
const KNOWN_SYMBOLS = [
  'DOTUSDT','NEARUSDT','AVAXUSDT','ATOMUSDT','RUNEUSDT','SOLUSDT','ETHUSDT',
  'FILUSDT','LINKUSDT','CRVUSDT','XRPUSDT','AAVEUSDT','UNIUSDT','BNBUSDT','LTCUSDT',
];

// ─── Ordenamiento de cards: activos primero, luego por PnL ───────────────────

const STATE_PRIORITY: Record<string, number> = {
  TRENDING_ACTIVE:  0,
  NEUTRAL_ACTIVE:   1,
  NEUTRAL_WAITING:  2,
  PAUSED:           3,
  IDLE:             4,
};

function sortStates(states: SymbolState[]): SymbolState[] {
  return [...states].sort((a, b) => {
    const pa = STATE_PRIORITY[a.state] ?? 5;
    const pb = STATE_PRIORITY[b.state] ?? 5;
    if (pa !== pb) return pa - pb;
    return b.pnlAccumUSD - a.pnlAccumUSD;
  });
}

// ─── Componente principal ─────────────────────────────────────────────────────

export default function SmartGridApp() {
  const [symbols, setSymbols]       = useState<SymbolState[]>([]);
  const [pool, setPool]             = useState<PoolState | null>(null);
  const [episodes, setEpisodes]     = useState<EpisodeRecord[]>([]);
  const [events, setEvents]         = useState<GridEvent[]>([]);
  const [section, setSection]       = useState<NavSection>('grids');
  const [selected, setSelected]     = useState<string | null>(null);
  const [lastUpdate, setLastUpdate] = useState<number>(0);
  const [error, setError]           = useState<string | null>(null);

  const fetchData = useCallback(async () => {
    try {
      const [stateRes, histRes, eventsRes] = await Promise.all([
        fetch(`${MOTOR_BASE_URL}/smart-grid/state`),
        fetch(`${MOTOR_BASE_URL}/smart-grid/history`),
        fetch(`${MOTOR_BASE_URL}/smart-grid/events`),
      ]);
      if (!stateRes.ok) throw new Error(`HTTP ${stateRes.status}`);
      const data: ApiResponse = await stateRes.json();
      const hist: EpisodeRecord[] = histRes.ok ? await histRes.json() : [];
      const evs: GridEvent[] = eventsRes.ok ? await eventsRes.json() : [];

      setSymbols(sortStates(Object.values(data.symbols)));
      setPool(data.pool);
      setEpisodes(hist);
      setEvents(evs);
      setLastUpdate(Date.now());
      setError(null);
    } catch (e) {
      setError((e as Error).message);
      // Mantener los símbolos conocidos en IDLE para que la grilla no quede vacía
      if (symbols.length === 0) {
        setSymbols(KNOWN_SYMBOLS.map((sym) => ({
          symbol: sym, state: 'IDLE' as const, config: null, levels: [],
          openedAt: null, waitingSince: null, reanchors: 0,
          pnlAccumUSD: 0, roundTrips: 0, lastRegime: null,
          stopOrderId: null, liqPrice: null, stopPrice: null, updatedAt: 0,
        })));
      }
    }
  }, [symbols.length]);

  useEffect(() => {
    fetchData();
    const t = setInterval(fetchData, POLL_MS);
    return () => clearInterval(t);
  }, [fetchData]);

  const selectedState = symbols.find((s) => s.symbol === selected) ?? null;
  const activeCount   = symbols.filter((s) => s.state !== 'IDLE').length;
  const totalPnl      = symbols.reduce((s, sym) => s + sym.pnlAccumUSD, 0);

  return (
    <div style={{ display: 'flex', flexDirection: 'column', height: '100vh', background: '#0a0a0f', color: '#e2e8f0' }}>

      {/* ── Navbar ─────────────────────────────────────────────────────────── */}
      <nav style={{ borderBottom: '1px solid #1e293b', padding: '0 20px', display: 'flex', alignItems: 'center', gap: 0, height: 48, flexShrink: 0 }}>
        <div style={{ fontFamily: 'monospace', fontSize: 13, fontWeight: 700, color: '#60a5fa', marginRight: 28 }}>
          ⬡ Smart Grid
        </div>

        {(['grids', 'orders', 'pool', 'events'] as NavSection[]).map((sec) => (
          <button
            key={sec}
            onClick={() => setSection(sec)}
            style={{
              background: 'none', border: 'none', cursor: 'pointer',
              padding: '0 16px', height: 48,
              fontSize: 11, fontFamily: 'monospace', textTransform: 'uppercase', letterSpacing: '0.08em',
              color: section === sec ? '#e2e8f0' : '#475569',
              borderBottom: section === sec ? '2px solid #60a5fa' : '2px solid transparent',
              transition: 'color 0.15s',
            }}
          >
            {sec === 'grids' ? 'Grids' : sec === 'orders' ? 'Órdenes' : sec === 'pool' ? 'Pool' : `Eventos${events.length ? ` (${events.length})` : ''}`}
          </button>
        ))}

        {/* Stats rápidos */}
        <div style={{ marginLeft: 'auto', display: 'flex', gap: 20, alignItems: 'center' }}>
          <div style={{ textAlign: 'right' }}>
            <div style={{ fontSize: 8, color: '#334155', textTransform: 'uppercase' }}>Activos</div>
            <div style={{ fontSize: 12, fontFamily: 'monospace', color: '#94a3b8' }}>{activeCount}/{symbols.length}</div>
          </div>
          <div style={{ textAlign: 'right' }}>
            <div style={{ fontSize: 8, color: '#334155', textTransform: 'uppercase' }}>PnL total</div>
            <div style={{ fontSize: 12, fontFamily: 'monospace', color: totalPnl >= 0 ? '#4ade80' : '#f87171', fontWeight: 700 }}>
              {totalPnl >= 0 ? '+' : ''}${totalPnl.toFixed(2)}
            </div>
          </div>
          {pool && (
            <div style={{ textAlign: 'right' }}>
              <div style={{ fontSize: 8, color: '#334155', textTransform: 'uppercase' }}>Pool libre</div>
              <div style={{ fontSize: 12, fontFamily: 'monospace', color: '#64748b' }}>${pool.availableUSD.toFixed(0)}</div>
            </div>
          )}
          <div style={{ fontSize: 9, fontFamily: 'monospace', color: error ? '#f87171' : '#1e293b' }}>
            {error ? `✗ ${error}` : lastUpdate ? `↻ ${Math.floor((Date.now() - lastUpdate) / 1000)}s` : '⋯'}
          </div>
        </div>
      </nav>

      {/* ── Contenido ──────────────────────────────────────────────────────── */}
      <div style={{ flex: 1, overflowY: 'auto' }}>

        {/* Vista 1 — Cards de grids */}
        {section === 'grids' && (
          <div style={{ padding: 16 }}>
            {symbols.length === 0 ? (
              <div style={{ textAlign: 'center', color: '#334155', fontFamily: 'monospace', paddingTop: 48 }}>
                {error ? `Error conectando al motor: ${error}` : 'Cargando…'}
              </div>
            ) : (
              <div style={{ display: 'grid', gridTemplateColumns: 'repeat(auto-fill, minmax(220px, 1fr))', gap: 10 }}>
                {symbols.map((s) => (
                  <GridCard
                    key={s.symbol}
                    state={s}
                    selected={selected === s.symbol}
                    onClick={() => {
                      setSelected(s.symbol === selected ? null : s.symbol);
                      if (s.state !== 'IDLE') setSection('orders');
                    }}
                  />
                ))}
              </div>
            )}
          </div>
        )}

        {/* Vista 2 — Órdenes del grid seleccionado */}
        {section === 'orders' && (
          <div>
            {/* Selector de símbolo activo */}
            <div style={{ borderBottom: '1px solid #1e293b', padding: '8px 16px', display: 'flex', gap: 6, flexWrap: 'wrap' }}>
              {symbols.filter((s) => s.state !== 'IDLE').map((s) => (
                <button
                  key={s.symbol}
                  onClick={() => setSelected(s.symbol)}
                  style={{
                    background: selected === s.symbol ? 'rgba(96,165,250,0.1)' : 'none',
                    border: `1px solid ${selected === s.symbol ? 'rgba(96,165,250,0.3)' : '#1e293b'}`,
                    borderRadius: 6, padding: '3px 10px', cursor: 'pointer',
                    fontSize: 10, fontFamily: 'monospace',
                    color: selected === s.symbol ? '#60a5fa' : '#475569',
                  }}
                >
                  {s.symbol.replace('USDT', '')}
                </button>
              ))}
            </div>
            <OrdersPanel state={selectedState} />
          </div>
        )}

        {/* Vista 3 — Pool + historial */}
        {section === 'pool' && pool && (
          <PoolPanel pool={pool} episodes={episodes} />
        )}

        {/* Vista 4 — Eventos del día (FILL, ROUND_TRIP, REPLENISH…) */}
        {section === 'events' && (
          <EventsPanel
            events={events}
            symbols={symbols.filter((s) => s.state !== 'IDLE').map((s) => s.symbol)}
          />
        )}
      </div>
    </div>
  );
}

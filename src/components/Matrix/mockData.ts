import type { SymbolState, CapitalState, CardSlide } from './types';

const now = Date.now();

// ─── Mock slides ──────────────────────────────────────────────────────────────

const solSlides: CardSlide[] = [
  {
    type: 'IC_SIGNAL',
    s1: 'BEAR',
    ic4h: 0.72,
    icir: 1.40,
    n: 287,
    rsi1h: 61.5,
    lupa: { score: 6, scoreMax: 8, capitalRatio: 0.75, mechanism: 'TRIGGER_1M' },
  },
  {
    type: 'FAILURE_SWING',
    swingPhase: 'WAITING_M1_CONFIRMATION',
    m1Rsi: 67.3,
    rsi15m: 63.1,
    entry: {
      mechanism: 'TRIGGER_1M',
      scoreA: 3,
      scoreB: 4,
      scoreTotal: 7,
      rsi1m: 45.2,
      obAvg: 0.72,
      ttlLeft: 312,
    },
  },
];

const linkSlides: CardSlide[] = [
  {
    type: 'IC_SIGNAL',
    s1: 'BEAR',
    ic4h: 0.68,
    icir: 1.25,
    n: 194,
    rsi1h: 59.8,
    lupa: { score: 4, scoreMax: 8, capitalRatio: 0.5, mechanism: 'FAILURE_SWING' },
  },
  {
    type: 'FAILURE_SWING',
    swingPhase: 'WAITING_M1',
    m1Rsi: 64.1,
  },
];

const injSlides: CardSlide[] = [
  {
    type: 'IC_SIGNAL',
    s1: 'BEAR',
    ic4h: 0.79,
    icir: 1.65,
    n: 312,
    rsi1h: 62.0,
  },
  {
    type: 'FAILURE_SWING',
    swingPhase: 'WAITING_M1',
    m1Rsi: 65.8,
  },
  {
    type: 'VETO',
    reason: 'RSI_ZONE_EXIT',
    detail: 'RSI 1h subió a 65 — salió de zona SHORT antes de M2',
    ts: now - 90_000,
  },
];

const avaxSlides: CardSlide[] = [
  {
    type: 'IC_SIGNAL',
    s1: 'BEAR',
    ic4h: 0.81,
    icir: 1.72,
    n: 341,
    rsi1h: 57.0,
    lupa: { score: 8, scoreMax: 8, capitalRatio: 1.0, mechanism: 'FAILURE_SWING' },
  },
];

// ─── Symbol list ─────────────────────────────────────────────────────────────

export const MOCK_SYMBOLS: SymbolState[] = [
  // Trigger 1m activo — slide 2 visible con scores A/B/total
  {
    symbol: 'SOLUSDT',
    phase: 'TRIGGER_ACTIVE',
    direction: 'SHORT',
    updatedAt: now - 800,
    slides: solSlides,
    lupaMax: 8,
  },
  // Failure swing activo, esperando M1
  {
    symbol: 'LINKUSDT',
    phase: 'M1_DETECTED',
    direction: 'SHORT',
    updatedAt: now - 1500,
    slides: linkSlides,
    lupaMax: 8,
  },
  // Vetada — slide veto como último
  {
    symbol: 'INJUSDT',
    phase: 'CANCELLED',
    direction: 'SHORT',
    updatedAt: now - 90_000,
    slides: injSlides,
    lupaMax: 8,
  },
  // Posición abierta
  {
    symbol: 'AVAXUSDT',
    phase: 'POSITION_OPEN',
    direction: 'SHORT',
    updatedAt: now - 500,
    slides: avaxSlides,
    position: { entryPrice: 29.42, slPrice: 30.18, tpPrice: 28.66, capitalUsd: 38, pnlUsd: 4.2 },
    lupaMax: 8,
  },
  // Esperando señal — sin slides (card simple)
  {
    symbol: 'NEARUSDT',
    phase: 'WAITING_S1',
    direction: undefined,
    rsi15m: 42.7, rsiDelta: -1.2, rsi1h: 44.3,
    lupaMax: 13,
    distToThreshold: 2.7,
    updatedAt: now - 2000,
    s1: 'BULL',
  },
  {
    symbol: 'ATOMUSDT',
    phase: 'WAITING_S1',
    direction: undefined,
    rsi15m: 48.2, rsiDelta: -0.3, rsi1h: 47.1,
    lupaMax: 13,
    updatedAt: now - 5000,
    s1: 'BULL',
  },
  {
    symbol: 'STRKUSDT',
    phase: 'WAITING_S1',
    direction: 'SHORT',
    rsi15m: 58.2, rsiDelta: 1.1, rsi1h: 57.4,
    lupaMax: 13,
    distToThreshold: 1.8,
    updatedAt: now - 2000,
    s1: 'BEAR',
  },
  {
    symbol: 'DOTUSDT',
    phase: 'WAITING_S1',
    direction: 'SHORT',
    rsi15m: 57.9, rsiDelta: 0.6, rsi1h: 55.8,
    lupaMax: 13,
    distToThreshold: 2.1,
    updatedAt: now - 2000,
    s1: 'BEAR',
  },
];

export const MOCK_CAPITAL: CapitalState = {
  totalUsd: 500,
  availableUsd: 462,
  inUseUsd: 38,
  openPositions: 1,
  maxConcurrent: 5,
  dailyBudgetUsd: 50,
  dailyUsedUsd: 0,
  updatedAt: now - 1000,
};

export const MOTOR_BASE_URL = 'http://localhost:7331';

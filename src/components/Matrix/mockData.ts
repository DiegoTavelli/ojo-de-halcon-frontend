import type { SymbolState, CapitalState, CardSlide } from './types';

const now = Date.now();

// ─── Mock slides ──────────────────────────────────────────────────────────────

// TRIGGER_ACTIVE — slide IC con lupa + slide FS con trigger A/B/total
const solSlides: CardSlide[] = [
  {
    type: 'IC_SIGNAL',
    s1: 'BEAR',
    s2: 'GRIS_CLEAN',
    signalKey: 'BEAR+GRIS_CLEAN+NEUTRAL',
    mechanism: 'FAILURE_SWING',
    ic4h: 0.72,
    icir: 2.14,
    n: 287,
    rsi1h: 61.5,
    lupa: { score: 6, scoreMax: 8, capitalRatio: 0.75, mechanism: 'FAILURE_SWING' },
  },
  {
    type: 'FAILURE_SWING',
    swingPhase: 'WAITING_M1_CONFIRMATION',
    m1Rsi: 67.3,
    entry: {
      mechanism: 'M1-A',
      score: 6,
      scoreMax: 8,
      capitalRatio: 0.75,
      rsi1m: 45.2,
      obAvg: 0.72,
      ttlLeft: 312,
    },
  },
];

// M1_DETECTED — M1 confirmado, esperando confirmación del tick siguiente
const linkSlides: CardSlide[] = [
  {
    type: 'IC_SIGNAL',
    s1: 'BEAR',
    s2: 'ROJO',
    signalKey: 'BEAR+ROJO+NEUTRAL',
    mechanism: 'FAILURE_SWING',
    ic4h: 0.68,
    icir: 1.88,
    n: 194,
    rsi1h: 59.8,
    lupa: { score: 7, scoreMax: 8, capitalRatio: 0.75, mechanism: 'FAILURE_SWING' },
  },
  {
    type: 'FAILURE_SWING',
    swingPhase: 'WAITING_M1_CONFIRMATION',
    m1Rsi: 64.1,
  },
];

// WAITING_M1 — RSI avanzando hacia 60, todavía sin M1
const aptSlides: CardSlide[] = [
  {
    type: 'IC_SIGNAL',
    s1: 'BEAR',
    s2: 'GRIS_CLEAN',
    signalKey: 'BEAR+GRIS_CLEAN+NEUTRAL',
    mechanism: 'FAILURE_SWING',
    ic4h: -0.50,
    icir: 2.14,
    n: 940,
    rsi1h: 44.7,
  },
  {
    type: 'FAILURE_SWING',
    swingPhase: 'WAITING_M1',
    currentRsi: 45.7,
    prevRsi: 43.3,
  },
];

// CANCELLED — veto siempre último slide
const injSlides: CardSlide[] = [
  {
    type: 'IC_SIGNAL',
    s1: 'BEAR',
    ic4h: 0.79,
    icir: 2.65,
    n: 312,
    rsi1h: 62.0,
  },
  {
    type: 'FAILURE_SWING',
    swingPhase: 'WAITING_M1_CONFIRMATION',
    m1Rsi: 65.8,
  },
  {
    type: 'VETO',
    reason: 'RSI_ZONE_EXIT',
    detail: 'RSI 1h subió a 65 — salió de zona SHORT antes de M2',
    ts: now - 90_000,
  },
];

// POSITION_OPEN — IC slide + barra de posición + PnL
const avaxSlides: CardSlide[] = [
  {
    type: 'IC_SIGNAL',
    s1: 'BEAR',
    s2: 'ROJO',
    signalKey: 'BEAR+ROJO+NEUTRAL',
    mechanism: 'FAILURE_SWING',
    ic4h: 0.81,
    icir: 2.72,
    n: 341,
    rsi1h: 57.0,
    lupa: { score: 8, scoreMax: 8, capitalRatio: 1.0, mechanism: 'FAILURE_SWING' },
  },
];

// ─── Symbol list ─────────────────────────────────────────────────────────────

export const MOCK_SYMBOLS: SymbolState[] = [
  {
    symbol: 'SOLUSDT',
    phase: 'TRIGGER_ACTIVE',
    direction: 'SHORT',
    updatedAt: now - 800,
    slides: solSlides,
    lupaMax: 8,
  },
  {
    symbol: 'LINKUSDT',
    phase: 'M1_DETECTED',
    direction: 'SHORT',
    updatedAt: now - 1500,
    slides: linkSlides,
    lupaMax: 8,
  },
  {
    symbol: 'APTUSDT',
    phase: 'WAITING_M1',
    direction: 'SHORT',
    updatedAt: now - 65_000,
    slides: aptSlides,
    lupaMax: 8,
  },
  {
    symbol: 'INJUSDT',
    phase: 'CANCELLED',
    direction: 'SHORT',
    updatedAt: now - 90_000,
    slides: injSlides,
    lupaMax: 8,
  },
  {
    symbol: 'AVAXUSDT',
    phase: 'POSITION_OPEN',
    direction: 'SHORT',
    updatedAt: now - 500,
    slides: avaxSlides,
    position: { entryPrice: 29.42, slPrice: 30.18, tpPrice: 28.66, capitalUsd: 38, pnlUsd: 4.2 },
    lupaMax: 8,
  },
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
    symbol: 'STRKUSDT',
    phase: 'WAITING_S1',
    direction: 'SHORT',
    rsi15m: 58.2, rsiDelta: 1.1, rsi1h: 57.4,
    lupaMax: 13,
    distToThreshold: 1.8,
    updatedAt: now - 2000,
    s1: 'BEAR',
  },
];

export const MOCK_CAPITAL: CapitalState = {
  totalUsd: 500,
  availableUsd: 424,
  inUseUsd: 76,
  openPositions: 1,
  maxConcurrent: 5,
  dailyBudgetUsd: 50,
  dailyUsedUsd: 12,
  updatedAt: now - 1000,
};

export const MOTOR_BASE_URL = 'http://localhost:7331';

import type { SymbolState, CapitalState } from './types';

const now = Date.now();

export const MOCK_SYMBOLS: SymbolState[] = [
  { symbol: 'SOLUSDT',   phase: 'WAITING_M1',            direction: 'SHORT', rsi15m: 56.3, rsiDelta:  0.9, rsi1h: 58.1, lupaScore: undefined, lupaMax: 13, distToThreshold: 3.7,  updatedAt: now - 2000, s1: 'BEAR' },
  { symbol: 'STRKUSDT',  phase: 'WAITING_M1',            direction: 'SHORT', rsi15m: 58.2, rsiDelta:  1.1, rsi1h: 57.4, lupaScore: undefined, lupaMax: 13, distToThreshold: 1.8,  updatedAt: now - 2000, s1: 'BEAR' },
  { symbol: 'RENDERUSDT',phase: 'WAITING_M1',            direction: 'SHORT', rsi15m: 55.1, rsiDelta:  0.4, rsi1h: 54.9, lupaScore: undefined, lupaMax: 13, distToThreshold: 4.9,  updatedAt: now - 3000, s1: 'BEAR' },
  { symbol: 'INJUSDT',   phase: 'WAITING_M1_CONFIRMATION', direction: 'SHORT', rsi15m: 63.1, rsiDelta: -1.4, rsi1h: 61.0, lupaScore: 8, lupaMax: 13, updatedAt: now - 1000, s1: 'BEAR' },
  { symbol: 'LINKUSDT',  phase: 'TRIGGER_ACTIVE',        direction: 'SHORT', rsi15m: 61.8, rsiDelta: -2.1, rsi1h: 60.2, lupaScore: 9, lupaMax: 13, updatedAt: now - 500,  s1: 'BEAR' },
  { symbol: 'ATOMUSDT',  phase: 'WAITING_S1',            direction: undefined, rsi15m: 48.2, rsiDelta: -0.3, rsi1h: 47.1, lupaScore: undefined, lupaMax: 13, updatedAt: now - 5000, s1: 'BULL' },
  { symbol: 'NEARUSDT',  phase: 'WAITING_M1',            direction: 'LONG',  rsi15m: 42.7, rsiDelta: -1.2, rsi1h: 44.3, lupaScore: undefined, lupaMax: 13, distToThreshold: 2.7,  updatedAt: now - 2000, s1: 'BULL' },
  { symbol: 'AVAXUSDT',  phase: 'POSITION_OPEN',         direction: 'SHORT', rsi15m: 58.4, rsiDelta: -1.8, rsi1h: 57.0, lupaScore: 10, lupaMax: 13, entryPrice: 29.42, slPrice: 30.18, tpPrice: 28.66, pnlUsd: 4.2, capitalUsd: 38, updatedAt: now - 800, s1: 'BEAR' },
  { symbol: 'DOTUSDT',   phase: 'WAITING_M1',            direction: 'SHORT', rsi15m: 57.9, rsiDelta:  0.6, rsi1h: 55.8, lupaScore: undefined, lupaMax: 13, distToThreshold: 2.1,  updatedAt: now - 2000, s1: 'BEAR' },
  { symbol: 'ARBUSDT',   phase: 'WAITING_S1',            direction: undefined, rsi15m: 51.1, rsiDelta:  0.1, rsi1h: 52.3, lupaScore: undefined, lupaMax: 13, updatedAt: now - 4000, s1: 'NEUTRAL' },
  { symbol: 'ENAUSDT',   phase: 'WAITING_M1',            direction: 'SHORT', rsi15m: 59.6, rsiDelta:  0.8, rsi1h: 58.9, lupaScore: undefined, lupaMax: 13, distToThreshold: 0.4,  updatedAt: now - 1500, s1: 'BEAR' },
  { symbol: 'XRPUSDT',   phase: 'WAITING_M1',            direction: 'LONG',  rsi15m: 41.3, rsiDelta: -0.7, rsi1h: 43.1, lupaScore: undefined, lupaMax: 13, distToThreshold: 1.3,  updatedAt: now - 2500, s1: 'BULL' },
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

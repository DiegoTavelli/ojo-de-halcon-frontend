export type SymbolPhase =
  | 'WAITING_S1'
  | 'WAITING_M1'
  | 'M1_DETECTED'
  | 'WAITING_M1_CONFIRMATION'
  | 'TRIGGER_ACTIVE'
  | 'POSITION_OPEN'
  | 'CANCELLED'
  | 'OFFLINE';

// ─── Slide types ─────────────────────────────────────────────────────────────

export interface SlideIcSignal {
  type: 'IC_SIGNAL';
  s1: string;
  s2?: string;
  signalKey?: string;
  mechanism?: string;
  ic4h: number;
  icir: number;
  n: number;
  rsi1h?: number;
  freshGateBlocked?: boolean;
  lupa?: {
    score: number;
    scoreMax: number;
    capitalRatio: number;
    mechanism: string;
  };
}

export interface MecCDisplay {
  peakRsi: number;
  dropMin: number;
  dropValidated: boolean;
  expiresAt: number;
  ageMs: number;
}

export interface SlideFailureSwing {
  type: 'FAILURE_SWING';
  swingPhase: string;
  m1Rsi?: number;
  rsi15m?: number;
  currentRsi?: number;
  prevRsi?: number;
  lastEvaluatedPeakRsi?: number;
  rsi1hAtSignal?: number;
  s1AtSignal?: string;
  mecC?: MecCDisplay | null;
  entry?: {
    mechanism: string;
    scoreA?: number;
    scoreB?: number;
    scoreTotal?: number;
    rsi1m?: number;
    obAvg?: number;
    ttlLeft?: number;
  };
}

export interface SlideVeto {
  type: 'VETO';
  reason: string;
  detail?: string;
  ts: number;
}

export type CardSlide = SlideIcSignal | SlideFailureSwing | SlideVeto;

// ─── Symbol state ─────────────────────────────────────────────────────────────

export interface SymbolState {
  symbol: string;
  phase: SymbolPhase;
  direction?: 'SHORT' | 'LONG';
  updatedAt: number;
  // Slide-based display (present when signal is active)
  slides?: CardSlide[];
  // For sorting (available even without slides)
  distToThreshold?: number;
  // Position data (POSITION_OPEN)
  position?: {
    entryPrice: number;
    slPrice: number;
    tpPrice: number;
    capitalUsd: number;
    pnlUsd?: number;
  };
  // Legacy flat fields — used by SymbolCard for WAITING_S1
  rsi15m?: number;
  rsiDelta?: number;
  rsi1h?: number;
  lupaScore?: number;
  lupaMax: number;
  s1?: string;
  freshGateBlocked?: boolean;
}

export interface CapitalState {
  totalUsd: number;
  availableUsd: number;
  inUseUsd: number;
  openPositions: number;
  maxConcurrent: number;
  dailyBudgetUsd: number;
  dailyUsedUsd: number;
  updatedAt: number;
}

export type NavSection = 'capital' | 'operations' | 'history';

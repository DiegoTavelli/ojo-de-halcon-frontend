export type SymbolPhase =
  | 'WAITING_S1'
  | 'WAITING_M1'
  | 'M1_DETECTED'
  | 'WAITING_M1_CONFIRMATION'
  | 'TRIGGER_ACTIVE'
  | 'POSITION_OPEN'
  | 'OFFLINE';

export interface SymbolState {
  symbol: string;
  phase: SymbolPhase;
  direction?: 'SHORT' | 'LONG';
  rsi15m?: number;
  rsiDelta?: number;        // vs prev tick
  rsi1h?: number;
  lupaScore?: number;
  lupaMax: number;          // always 13
  distToThreshold?: number; // pp restantes para llegar a 60/40
  entryPrice?: number;
  slPrice?: number;
  tpPrice?: number;
  pnlUsd?: number;
  capitalUsd?: number;
  updatedAt: number;        // ms timestamp
  s1?: string;              // BULL / BEAR / NEUTRAL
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

export type NavSection = 'capital' | 'operations';

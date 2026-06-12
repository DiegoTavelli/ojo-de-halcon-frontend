// Tipos para la UI de Smart Grid
// Espeja SgSymbolState + SgPoolState del motor

export type GridState =
  | 'IDLE'
  | 'NEUTRAL_ACTIVE'
  | 'NEUTRAL_WAITING'
  | 'TRENDING_ACTIVE'
  | 'PAUSED';

export type GridType = 'NEUTRAL' | 'LONG' | 'SHORT';
export type Regime = 'LATERAL' | 'GRIS_CLEAN' | 'GRIS_NOISY' | 'TRENDING' | 'NO_GRID';

export interface OrderLevel {
  price: number;
  side: 'BUY' | 'SELL';
  orderId: string | null;
  filled: boolean;
  filledAt: number | null;
  qty: number;
}

export interface GridConfig {
  type: GridType;
  symbol: string;
  centerPrice: number;
  upperLimit: number;
  lowerLimit: number;
  spacingPct: number;
  levels: number;
  capitalUSD: number;
  leverage: number;
  wel: number;
}

export interface SymbolState {
  symbol: string;
  state: GridState;
  config: GridConfig | null;
  levels: OrderLevel[];
  openedAt: number | null;
  waitingSince: number | null;
  reanchors: number;
  pnlAccumUSD: number;
  roundTrips: number;
  lastRegime: Regime | null;
  stopOrderId: string | null;
  liqPrice: number | null;
  stopPrice: number | null;
  updatedAt: number;
}

export interface PoolState {
  totalUSD: number;
  availableUSD: number;
  allocated: Record<string, number>;
  updatedAt: number;
}

export interface ApiResponse {
  symbols: Record<string, SymbolState>;
  pool: PoolState;
}

export interface EpisodeRecord {
  tradeId: string;
  symbol: string;
  type: GridType;
  openedAt: number;
  closedAt: number;
  daysActive: number;
  capitalUSD: number;
  pnlUSD: number;
  roundTrips: number;
  reanchors: number;
  closeReason: string;
  regimeAtOpen: Regime;
  centerPrice: number;
  closePrice: number;
}

// Sección activa del navbar
export type NavSection = 'grids' | 'orders' | 'pool';

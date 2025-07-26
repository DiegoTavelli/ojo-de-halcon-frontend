
export interface Kline {
  time: number; // UTC timestamp in seconds
  open: number;
  high: number;
  low: number;
  close: number;
}

export interface BackendTrade {
  id: string;
  side: "BUY" | "SELL";
  entryPrice: number;
  exitPrice?: number;
  pnl?: number;
  status: "OPEN" | "CLOSED";
  timestamp?: number; // The authoritative time of the event from the backend
}

export interface Trade {
  id: string;
  side: "LONG" | "SHORT";
  entryPrice: number;
  entryTime: number; // For a new trade, this is the sync timestamp.
  exitPrice?: number;
  exitTime?: number; // For a closed trade, this is the sync timestamp.
  pnl?: number;
  status: "OPEN" | "CLOSED";
  // The timestamp of the event that needs to be synced with a kline.
  syncTime: number;
}

export interface FsmEventPayload {
  trade: BackendTrade;
  type: string;
  [key: string]: any;
}

export interface KlineSsePayload {
  openTime: number;
  open: string;
  high: string;
  low: string;
  close: string;
}

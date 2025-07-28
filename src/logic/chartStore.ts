import { createBacktesting } from './useBacktesting';
import type { Timeframe } from './useBacktesting';
export type { Timeframe };
import type { Trade, Kline, Tick } from '../types';

type State = {
  trades: Trade[];
  balance: number;
  equity: number;
  unrealizedPnL: number;
  speed: number;
  isConnected: boolean;
  isStarting: boolean;
  currentTimeframe: Timeframe;
  klineHistory: Record<Timeframe, Kline[]>;
  liveKline: Kline | null;
};

type Listener = (state: State) => void;

const TIMEFRAME_MS: Record<Timeframe, number> = {
  '1m': 1 * 60 * 1000,
  '5m': 5 * 60 * 1000,
  '15m': 15 * 60 * 1000,
  '1h': 60 * 60 * 1000,
  '4h': 4 * 60 * 60 * 1000,
};

// --- Create a singleton store ---
let instance: ReturnType<typeof createChartStore>;

function createChartStore() {
  const backtesting = createBacktesting();
  let state: State = {
    trades: [],
    balance: 1000, // Starting balance
    equity: 1000,
    unrealizedPnL: 0,
    speed: 200, // Default speed
    isConnected: false,
    isStarting: false,
    currentTimeframe: '15m',
    klineHistory: { '1m': [], '5m': [], '15m': [], '1h': [], '4h': [] },
    liveKline: null,
  };
  const listeners = new Set<Listener>();

  const setState = (partialState: Partial<State>) => {
    state = { ...state, ...partialState };
    listeners.forEach((listener) => listener(state));
  };

  // --- Event Handlers ---

  // Listen for completed klines from the background aggregator
  document.addEventListener('kline-aggregated', (e: Event) => {
    const { kline, timeframe } = (e as CustomEvent<{ kline: Kline; timeframe: Timeframe }>).detail;
    
    // Only update history if it's not the currently active timeframe,
    // as the active one is handled by the live tick processing.
    if (timeframe !== state.currentTimeframe) {
      const newHistory = [...(state.klineHistory[timeframe] || [])];
      const lastKline = newHistory[newHistory.length - 1];
      if (lastKline && lastKline.time === kline.time) {
        newHistory[newHistory.length - 1] = kline;
      } else {
        newHistory.push(kline);
      }
      setState({
        klineHistory: { ...state.klineHistory, [timeframe]: newHistory },
      });
    }
  });

  // Listen for live ticks to update the current candle
  document.addEventListener('tick-received', (e: Event) => {
    const { tick } = (e as CustomEvent<{ tick: Tick }>).detail;
    const intervalMs = TIMEFRAME_MS[state.currentTimeframe];
    const klineOpenTime = Math.floor(tick.time / intervalMs) * intervalMs;

    const liveKline = state.liveKline;

    // Case 1: The tick belongs to the currently active live kline
    if (liveKline && liveKline.time * 1000 === klineOpenTime) {
      const updatedKline = {
        ...liveKline,
        high: Math.max(liveKline.high, tick.price),
        low: Math.min(liveKline.low, tick.price),
        close: tick.price,
        volume: (liveKline.volume || 0) + tick.qty,
      };
      setState({ liveKline: updatedKline });
      document.dispatchEvent(new CustomEvent('kline-update', { detail: updatedKline }));
    } else {
      // Case 2: A new kline begins.
      const newLiveKline = {
        time: klineOpenTime / 1000,
        open: tick.price,
        high: tick.price,
        low: tick.price,
        close: tick.price,
        volume: tick.qty,
      };

      let newHistory = state.klineHistory;
      // If there was a previous kline, finalize it and add it to the history.
      if (liveKline) {
        const completedHistory = [...(state.klineHistory[state.currentTimeframe] || []), liveKline];
        newHistory = {
          ...state.klineHistory,
          [state.currentTimeframe]: completedHistory,
        };
      }
      
      // Atomically update the history with the old kline and set the new live kline
      setState({ 
        klineHistory: newHistory,
        liveKline: newLiveKline 
      });

      document.dispatchEvent(new CustomEvent('kline-update', { detail: newLiveKline }));
    }
  });

  document.addEventListener('positions-update', (e: Event) => {
    const trade = (e as CustomEvent<Trade>).detail;
    const existingTradeIndex = state.trades.findIndex((t) => t.id === trade.id);
    let newTrades;
    if (existingTradeIndex !== -1) {
      newTrades = [...state.trades];
      newTrades[existingTradeIndex] = trade;
    } else {
      newTrades = [trade, ...state.trades];
    }
    setState({ trades: newTrades });
  });

  document.addEventListener('balance-update', (e: Event) => {
    const { balance } = (e as CustomEvent<{ balance: number }>).detail;
    setState({ balance });
  });

  document.addEventListener('account-summary-update', (e: Event) => {
    const { equity, unrealizedPnL } = (
      e as CustomEvent<{ equity: number; unrealizedPnL: number }>
    ).detail;
    setState({ equity, unrealizedPnL });
  });

  document.addEventListener('speed-change', (e: Event) => {
    const { speed } = (e as CustomEvent<{ speed: number }>).detail;
    setState({ speed });
  });

  document.addEventListener('pnl-update', (e: Event) => {
    const { symbol, pnl } = (e as CustomEvent<{ symbol: string; pnl: number }>)
      .detail;
    const tradeIndex = state.trades.findIndex(
      (t) => t.symbol === symbol && t.status === 'OPEN',
    );

    if (tradeIndex !== -1) {
      const newTrades = [...state.trades];
      newTrades[tradeIndex] = { ...newTrades[tradeIndex], pnl };
      setState({ trades: newTrades });
    }
  });

  // --- Public API ---
  const store = {
    subscribe: (listener: Listener): (() => void) => {
      listeners.add(listener);
      listener(state); // Immediately notify with current state
      return () => listeners.delete(listener);
    },

    connect: () => {
      backtesting.connect(() => {
        setState({ isConnected: true });
      });
    },

    start: async () => {
      setState({ 
        isStarting: true, 
        trades: [], 
        klineHistory: { '1m': [], '5m': [], '15m': [], '1h': [], '4h': [] },
        liveKline: null 
      });
      backtesting.resetAggregators();
      try {
        const response = await fetch(
          'http://localhost:3000/api/backtesting/start',
          {
            method: 'POST',
            headers: { 'Content-Type': 'application/json' },
            body: JSON.stringify({
              filePath:
                'data/backtesting/BNBUSDT-trades-2025-07-26.csv',
            }),
          },
        );

        if (!response.ok) {
          console.error('Failed to start backtesting:', await response.text());
          setState({ isStarting: false });
        }
      } catch (error) {
        console.error('Error starting backtesting:', error);
        setState({ isStarting: false });
      }
    },

    changeSpeed: backtesting.changeSpeed,

    changeTimeframe: (timeframe: Timeframe) => {
      setState({ currentTimeframe: timeframe, liveKline: null });
      // Dispatch an event to reset the chart with the historical data for the new timeframe
      document.dispatchEvent(new CustomEvent('kline-reset', {
        detail: { klines: state.klineHistory[timeframe] }
      }));
    },

    getState: () => state,
  };

  // --- Initial connection ---
  store.connect();

  return store;
}

export const chartStore = (instance ||= createChartStore());

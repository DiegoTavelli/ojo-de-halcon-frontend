// src/logic/chartStore.ts
import { createBacktesting } from './useBacktesting';
import type { Trade } from '../types';

type State = {
  trades: Trade[];
  balance: number;
  isPlaying: boolean;
  speed: number;
  isConnected: boolean;
  isStarting: boolean;
};

type Listener = (state: State) => void;

// --- Create a singleton store ---
let instance: ReturnType<typeof createChartStore>;

function createChartStore() {
  const backtesting = createBacktesting();
  let state: State = {
    trades: [],
    balance: 1000, // Starting balance
    isPlaying: true,
    speed: 200,
    isConnected: false,
    isStarting: false,
  };
  const listeners = new Set<Listener>();

  const setState = (partialState: Partial<State>) => {
    state = { ...state, ...partialState };
    listeners.forEach(listener => listener(state));
  };

  // --- Event Handlers from Backtesting Logic ---
  document.addEventListener('positions-update', (e: Event) => {
    const trade = (e as CustomEvent<Trade>).detail;
    const existingTradeIndex = state.trades.findIndex(t => t.id === trade.id);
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

  document.addEventListener('playback-state-change', (e: Event) => {
    const { isPlaying } = (e as CustomEvent<{ isPlaying: boolean }>).detail;
    setState({ isPlaying });
  });

  document.addEventListener('speed-change', (e: Event) => {
    const { speed } = (e as CustomEvent<{ speed: number }>).detail;
    setState({ speed });
  });

  document.addEventListener('pnl-update', (e: Event) => {
    debugger
    const { symbol, pnl } = (e as CustomEvent<{ symbol: string, pnl: number }>).detail;
    const tradeIndex = state.trades.findIndex(t => t.symbol === symbol && t.status === 'OPEN');
    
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
        setState({ isStarting: true });
        try {
          const response = await fetch('http://localhost:3000/api/backtesting/start', {
            method: 'POST',
            headers: { 'Content-Type': 'application/json' },
            body: JSON.stringify({
              filePath: 'data/backtesting/BTCUSDT-15m-2020-01-01-to-2025-01-01.csv',
            }),
          });
    
          if (!response.ok) {
            console.error('Failed to start backtesting:', await response.text());
            setState({ isStarting: false });
          }
          // isStarting remains true to show "In Progress"
        } catch (error) {
          console.error('Error starting backtesting:', error);
          setState({ isStarting: false });
        }
    },

    togglePlayback: backtesting.togglePlayback,
    changeSpeed: backtesting.changeSpeed,
    getState: () => state,
  };

  // --- Initial connection ---
  store.connect();

  return store;
}

export const chartStore = (instance ||= createChartStore());

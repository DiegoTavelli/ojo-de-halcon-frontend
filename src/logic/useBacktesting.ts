// /Users/manuelmeneses/dev/binance-bot/front/src/logic/useBacktesting.ts
import type {
  Kline,
  Trade,
  FsmEventPayload,
  TickSsePayload,
} from '../types';
import { createMultiTimeframeAggregator } from './klineAggregator';
import type { Timeframe } from '../types';
export type { Timeframe };

export function createBacktesting() {
  let eventSource: EventSource | null = null;
  let aggregator = createMultiTimeframeAggregator(
    (kline: Kline, timeframe: Timeframe) => {
      dispatch('kline-aggregated', { kline, timeframe });
    },
  );

  function dispatch<T>(eventName: string, detail: T) {
    document.dispatchEvent(new CustomEvent(eventName, { detail }));
  }

  function connect(onOpen: () => void) {
    if (eventSource) {
      eventSource.close();
    }

    eventSource = new EventSource(
      'http://localhost:3000/api/backtesting/events',
    );

    eventSource.onopen = () => {
      if (onOpen) onOpen();
    };

    // Listener for ticks: Dispatch a global event for other modules to consume.
    eventSource.addEventListener('tick.updated', (event: MessageEvent) => {
      try {
        const tickPayload = JSON.parse(event.data) as TickSsePayload;
        const tick = {
          time: tickPayload.time,
          price: parseFloat(tickPayload.price),
          qty: parseFloat(tickPayload.qty),
        };
        dispatch('tick-received', { tick });
      } catch (error) {
        console.error('Failed to parse tick.updated event:', error);
      }
    });

    // Listener for trade events: Dispatch immediately.
    eventSource.addEventListener('fsm.event', (event: MessageEvent) => {
      try {
        const data = JSON.parse(event.data) as FsmEventPayload;
        const backendTrade = data.payload.trade;

        if (backendTrade) {
          const tradeForUi: Trade = {
            id: backendTrade.id,
            symbol: backendTrade.symbol,
            quantity: backendTrade.quantity,
            side: backendTrade.side,
            entryPrice: backendTrade.entryPrice,
            entryTime: backendTrade.timestamp,
            exitPrice: backendTrade.exitPrice,
            exitTime:
              backendTrade.status === 'CLOSED'
                ? backendTrade.timestamp
                : undefined,
            pnl: backendTrade.pnl,
            status: backendTrade.status,
            syncTime: backendTrade.timestamp,
            takeProfitPrice: backendTrade.takeProfitPrice,
          };
          dispatch('positions-update', tradeForUi);
        }
      } catch (error) {
        console.error('Failed to parse fsm.event event:', error);
      }
    });

    // Listener for balance events: Dispatch immediately.
    eventSource.addEventListener('balance.updated', (event: MessageEvent) => {
      try {
        const data = JSON.parse(event.data);
        if (data.balance) {
          dispatch('balance-update', { balance: data.balance });
        }
      } catch (error) {
        console.error('Failed to parse balance.updated event:', error);
      }
    });

    // Listener for PnL events: Dispatch immediately.
    eventSource.addEventListener(
      'position.pnl.updated',
      (event: MessageEvent) => {
        try {
          const data = JSON.parse(event.data);
          if (data.symbol && data.unrealizedPnL !== undefined) {
            dispatch('pnl-update', {
              symbol: data.symbol,
              pnl: data.unrealizedPnL,
            });
          }
        } catch (error) {
          console.error('Failed to parse position.pnl.updated event:', error);
        }
      },
    );

    // Listener for account summary events
    eventSource.addEventListener(
      'account.summary.updated',
      (event: MessageEvent) => {
        try {
          const data = JSON.parse(event.data);
          if (data.equity !== undefined && data.unrealizedPnL !== undefined) {
            dispatch('account-summary-update', {
              equity: data.equity,
              unrealizedPnL: data.unrealizedPnL,
            });
          }
        } catch (error) {
          console.error(
            'Failed to parse account.summary.updated event:',
            error,
          );
        }
      },
    );

    eventSource.onerror = (err) => {
      console.error('EventSource failed:', err);
      if (eventSource) eventSource.close();
    };
  }

  return {
    connect,
    changeSpeed: async (speed: number) => {
      try {
        await fetch('http://localhost:3000/api/backtesting/speed', {
          method: 'POST',
          headers: { 'Content-Type': 'application/json' },
          body: JSON.stringify({ speed }),
        });
        dispatch('speed-change', { speed });
      } catch (error) {
        console.error('Failed to change speed:', error);
      }
    },
    resetAggregators: () => {
      aggregator.reset();
    },
  };
}

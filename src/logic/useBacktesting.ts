// /Users/manuelmeneses/dev/binance-bot/front/src/logic/useBacktesting.ts
import type { Kline, Trade, KlineSsePayload, FsmEventPayload } from '../types';

export function createBacktesting() {
  let eventSource: EventSource | null = null;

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

    // Listener for klines: Dispatch immediately.
    eventSource.addEventListener('kline.updated', (event: MessageEvent) => {
      try {
        const klinePayload = JSON.parse(event.data) as KlineSsePayload;
        dispatch('kline-update', {
          time: klinePayload.openTime / 1000,
          open: parseFloat(klinePayload.open),
          high: parseFloat(klinePayload.high),
          low: parseFloat(klinePayload.low),
          close: parseFloat(klinePayload.close),
        });
      } catch (error) {
        console.error('Failed to parse kline.updated event:', error);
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
            side: backendTrade.side,
            entryPrice: backendTrade.entryPrice,
            entryTime: backendTrade.timestamp,
            exitPrice: backendTrade.exitPrice,
            exitTime: backendTrade.status === 'CLOSED' ? backendTrade.timestamp : undefined,
            pnl: backendTrade.pnl,
            status: backendTrade.status,
            syncTime: backendTrade.timestamp,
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

    eventSource.onerror = (err) => {
      console.error('EventSource failed:', err);
      if (eventSource) eventSource.close();
    };
  }

  return {
    connect,
    // This function now calls the backend to change the speed.
    changeSpeed: async (speed: number) => {
      try {
        await fetch('http://localhost:3000/api/backtesting/speed', {
          method: 'POST',
          headers: { 'Content-Type': 'application/json' },
          body: JSON.stringify({ speed }),
        });
        // Dispatch an event so the UI can update the slider display if needed
        dispatch('speed-change', { speed });
      } catch (error) {
        console.error('Failed to change speed:', error);
      }
    },
  };
}
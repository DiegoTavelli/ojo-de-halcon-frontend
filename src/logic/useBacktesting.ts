// /Users/manuelmeneses/dev/binance-bot/binance-front/src/logic/useBacktesting.ts
import type { Kline, Trade, KlineSsePayload, FsmEventPayload } from "../types";

// --- Composable Function ---

export function createBacktesting() {
  const klineQueue: Kline[] = [];
  // A single, unified queue for ALL trade-related events.
  const tradeEventsQueue: (Trade & { type: "trade" })[] = [];
  const balanceEventsQueue: {
    balance: number;
    syncTime: number;
    type: "balance";
  }[] = [];
  const pnlUpdateQueue: {
    symbol: string;
    pnl: number;
    syncTime: number;
    type: "pnl";
  }[] = [];

  let playbackInterval: number = 200;
  let intervalId: number | null = null;
  let isPlaying: boolean = false;
  let eventSource: EventSource | null = null;

  function dispatch<T>(eventName: string, detail: T) {
    document.dispatchEvent(new CustomEvent(eventName, { detail }));
  }

  /**
   * The main playback loop. It is the ONLY function that sends data to the UI,
   * ensuring perfect synchronization between klines and trades.
   */
  function tick() {
    if (klineQueue.length === 0) return;

    // 1. Always process one kline first. This sets the "current time" for the UI.
    const kline = klineQueue.shift()!;
    dispatch("kline-update", kline);

    // 2. Check the trade queue for any event that matches the kline we just drew.
    let i = tradeEventsQueue.length;
    while (i--) {
      const tradeEvent = tradeEventsQueue[i];
      if (tradeEvent.syncTime / 1000 === kline.time) {
        if (tradeEvent.status === "OPEN") {
          dispatch("trade-update", tradeEvent);
          dispatch("positions-update", tradeEvent);
        } else {
          dispatch("positions-update", tradeEvent);
        }
        tradeEventsQueue.splice(i, 1);
      }
    }

    // 3. Check the balance queue for any event that matches the kline
    let j = balanceEventsQueue.length;
    while (j--) {
      const balanceEvent = balanceEventsQueue[j];
      if (balanceEvent.syncTime / 1000 === kline.time) {
        dispatch("balance-update", { balance: balanceEvent.balance });
        balanceEventsQueue.splice(j, 1);
      }
    }

    // 4. Check the PnL queue for any event that matches the kline
    let k = pnlUpdateQueue.length;
    debugger;
    while (k--) {
      debugger;
      const pnlEvent = pnlUpdateQueue[k];
      if (pnlEvent.syncTime / 1000 === kline.time) {
        dispatch("pnl-update", { symbol: pnlEvent.symbol, pnl: pnlEvent.pnl });
        pnlUpdateQueue.splice(k, 1);
      }
    }
  }

  function startPlayback() {
    if (isPlaying) return;
    if (intervalId) clearInterval(intervalId);
    intervalId = window.setInterval(tick, playbackInterval);
    isPlaying = true;
    dispatch("playback-state-change", { isPlaying });
  }

  function pausePlayback() {
    if (!isPlaying) return;
    if (intervalId) clearInterval(intervalId);
    intervalId = null;
    isPlaying = false;
    dispatch("playback-state-change", { isPlaying });
  }

  function connect(onOpen: () => void) {
    if (eventSource) {
      eventSource.close();
    }

    eventSource = new EventSource(
      "http://localhost:3000/api/backtesting/events"
    );

    eventSource.onopen = () => {
      klineQueue.length = 0;
      tradeEventsQueue.length = 0;
      balanceEventsQueue.length = 0;
      pnlUpdateQueue.length = 0;
      if (onOpen) onOpen();
      if (!isPlaying && !intervalId) {
        startPlayback();
      }
    };

    // Listener for klines: Just add them to the kline queue.
    eventSource.addEventListener("kline.updated", (event: MessageEvent) => {
      try {
        const klinePayload = JSON.parse(event.data) as KlineSsePayload;
        klineQueue.push({
          time: klinePayload.openTime / 1000,
          open: parseFloat(klinePayload.open),
          high: parseFloat(klinePayload.high),
          low: parseFloat(klinePayload.low),
          close: parseFloat(klinePayload.close),
        });
      } catch (error) {
        console.error("Failed to parse kline.updated event:", error);
      }
    });

    // Listener for ALL trade events: Just parse and queue them. No logic, no dispatching.
    eventSource.addEventListener("fsm.event", (event: MessageEvent) => {
      try {
        const data = JSON.parse(event.data) as FsmEventPayload;
        const backendTrade = data.payload.trade;

        if (backendTrade) {
          const syncTimestamp = backendTrade.timestamp || Date.now();

          const tradeForUi: Trade = {
            id: backendTrade.id,
            side: backendTrade.side === "BUY" ? "LONG" : "SHORT",
            entryPrice: backendTrade.entryPrice,
            entryTime: backendTrade.status === "OPEN" ? syncTimestamp : 0, // Set later if needed
            exitPrice: backendTrade.exitPrice,
            exitTime:
              backendTrade.status === "CLOSED" ? syncTimestamp : undefined,
            pnl: backendTrade.pnl,
            status: backendTrade.status,
            syncTime: syncTimestamp,
          };

          // Simply add the fully-formed event to the queue.
          // The tick() function will handle all display logic.
          tradeEventsQueue.push({ ...tradeForUi, type: "trade" });
        }
      } catch (error) {
        console.error("Failed to parse fsm.event event:", error);
      }
    });

    eventSource.addEventListener("balance.updated", (event: MessageEvent) => {
      try {
        const data = JSON.parse(event.data);
        if (data.balance && data.klineTimestamp) {
          balanceEventsQueue.push({
            balance: data.balance,
            syncTime: data.klineTimestamp,
            type: "balance",
          });
        }
      } catch (error) {
        console.error("Failed to parse balance.updated event:", error);
      }
    });

    eventSource.addEventListener(
      "position.pnl.updated",
      (event: MessageEvent) => {
        try {
          const data = JSON.parse(event.data);
          if (
            data.symbol &&
            data.unrealizedPnL !== undefined &&
            data.klineTimestamp
          ) {
            pnlUpdateQueue.push({
              symbol: data.symbol,
              pnl: data.unrealizedPnL,
              syncTime: data.klineTimestamp,
              type: "pnl",
            });
          }
        } catch (error) {
          console.error("Failed to parse position.pnl.updated event:", error);
        }
      }
    );

    eventSource.onerror = (err) => {
      console.error("EventSource failed:", err);
      if (eventSource) eventSource.close();
      pausePlayback();
    };
  }

  return {
    connect,
    togglePlayback: () => {
      if (isPlaying) {
        pausePlayback();
      } else {
        startPlayback();
      }
    },
    changeSpeed: (speed: number) => {
      playbackInterval = speed;
      dispatch("speed-change", { speed });
      if (isPlaying) {
        if (intervalId) clearInterval(intervalId);
        intervalId = window.setInterval(tick, playbackInterval);
      }
    },
  };
}

// /Users/manuelmeneses/dev/binance-bot/binance-front/src/logic/useBacktesting.ts

// --- Type Definitions ---

interface Kline {
  time: number; // UTC timestamp in seconds
  open: number;
  high: number;
  low: number;
  close: number;
}

interface Trade {
  id: string;
  side: 'LONG' | 'SHORT';
  entryPrice: number;
  entryTime: number; // UTC timestamp in milliseconds
  exitPrice?: number;
  pnl?: number;
  status: 'OPEN' | 'CLOSED';
}

interface FsmEventPayload {
  trade: Trade;
  // Other potential properties from the FSM event
  [key: string]: any;
}

interface KlineSsePayload {
    openTime: number;
    open: string;
    high: string;
    low: string;
    close: string;
}

type SsePayload = KlineSsePayload | FsmEventPayload | { [key: string]: any };

interface SseEvent {
  type: 'kline.updated' | 'fsm.event' | string;
  payload: SsePayload;
}

// --- Composable Function ---

// /Users/manuelmeneses/dev/binance-bot/binance-front/src/logic/useBacktesting.ts

// --- Type Definitions ---

interface Kline {
  time: number; // UTC timestamp in seconds
  open: number;
  high: number;
  low: number;
  close: number;
}

interface Trade {
  id: string;
  side: 'LONG' | 'SHORT';
  entryPrice: number;
  entryTime: number; // UTC timestamp in milliseconds
  exitPrice?: number;
  pnl?: number;
  status: 'OPEN' | 'CLOSED';
}

interface FsmEventPayload {
  trade: Trade;
  [key: string]: any;
}

interface KlineSsePayload {
    openTime: number;
    open: string;
    high: string;
    low: string;
    close: string;
}

type SsePayload = KlineSsePayload | FsmEventPayload | { [key: string]: any };

interface SseEvent {
  type: 'kline.updated' | 'fsm.event' | string;
  payload: SsePayload;
}

// --- Composable Function ---

export function createBacktesting() {
  const klineQueue: Kline[] = [];
  const tradeQueue: Trade[] = [];
  let playbackInterval: number = 200;
  let intervalId: number | null = null;
  let isPlaying: boolean = false;
  let eventSource: EventSource | null = null;

  function dispatch<T>(eventName: string, detail: T) {
    document.dispatchEvent(new CustomEvent(eventName, { detail }));
  }

  function handleTradeUpdate(trade: Trade) {
    dispatch('trade-update', trade);
    dispatch('positions-update', trade);
  }

  function tick() {
    if (klineQueue.length === 0) return;

    const kline = klineQueue.shift()!;
    const candleTime = kline.time * 1000;

    dispatch('kline-update', kline);

    while (tradeQueue.length > 0 && tradeQueue[0].entryTime === candleTime) {
      const trade = tradeQueue.shift()!;
      handleTradeUpdate(trade);
    }
  }

  function startPlayback() {
    if (isPlaying) return; // Already playing
    if (intervalId) clearInterval(intervalId);
    intervalId = window.setInterval(tick, playbackInterval);
    isPlaying = true;
    dispatch('playback-state-change', { isPlaying });
  }

  function pausePlayback() {
    if (!isPlaying) return;
    if (intervalId) clearInterval(intervalId);
    intervalId = null;
    isPlaying = false;
    dispatch('playback-state-change', { isPlaying });
  }

  function connect(onOpen: () => void) {
    if (eventSource) {
      eventSource.close();
    }
    
    eventSource = new EventSource("http://localhost:3000/api/backtesting/events");

    eventSource.onopen = () => {
      klineQueue.length = 0;
      tradeQueue.length = 0;
      if (onOpen) onOpen();
    };

    eventSource.onmessage = (event: MessageEvent) => {
      try {
        // Start playback on the very first message received
        if (!isPlaying && !intervalId) {
          startPlayback();
        }

        const eventData: SseEvent = JSON.parse(event.data);
        
        if (eventData.type === "kline.updated") {
          const klinePayload = eventData.payload as KlineSsePayload;
          klineQueue.push({
            time: klinePayload.openTime / 1000,
            open: parseFloat(klinePayload.open),
            high: parseFloat(klinePayload.high),
            low: parseFloat(klinePayload.low),
            close: parseFloat(klinePayload.close),
          });
        } else if (eventData.type === "fsm.event" && (eventData.payload as FsmEventPayload).trade) {
          tradeQueue.push((eventData.payload as FsmEventPayload).trade);
        }
      } catch (error) {
        console.error("Failed to parse or process SSE event:", error);
      }
    };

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
      dispatch('speed-change', { speed });
      if (isPlaying) {
        // Restart with new speed
        if (intervalId) clearInterval(intervalId);
        intervalId = window.setInterval(tick, playbackInterval);
      }
    },
  };
}


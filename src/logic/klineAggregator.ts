// src/logic/klineAggregator.ts
import { Subject, Subscription } from 'rxjs';
import { map, windowTime, mergeMap, reduce, filter } from 'rxjs/operators';
import type { Kline, Tick, Timeframe } from '../types';

type OnKlineCallback = (kline: Kline, timeframe: Timeframe) => void;

// Helper function to create an aggregation pipeline for a specific timeframe
function createKlineStream(
  tick$: Subject<Tick>,
  intervalMs: number,
  timeframe: Timeframe,
) {
  return tick$.pipe(
    // 1. Group ticks into time windows (e.g., every 15 minutes)
    windowTime(intervalMs),
    // 2. For each window (which is an observable itself), process the ticks inside it
    mergeMap((window$) =>
      window$.pipe(
        // 3. Use reduce to calculate the OHLC from all ticks in the window
        reduce(
          (acc, tick) => {
            const price = tick.price;
            acc.high = Math.max(acc.high, price);
            acc.low = Math.min(acc.low, price);
            acc.close = price;
            acc.volume = (acc.volume || 0) + tick.qty;
            acc.lastTickTime = tick.time; // Keep track of the last tick's time
            if (acc.open === null) {
              acc.open = price;
            }
            return acc;
          },
          {
            open: null as number | null,
            high: -Infinity,
            low: Infinity,
            close: 0,
            volume: 0,
            lastTickTime: 0, // Add lastTickTime to accumulator
          },
        ),
        // 4. Filter out empty windows that might occur if there are no ticks
        filter((acc) => acc.open !== null),
        // 5. Map the final aggregated data to our Kline format
        map((acc): Kline => {
          // Use the tick's timestamp to calculate the correct kline time
          const openTime =
            Math.floor(acc.lastTickTime / intervalMs) * intervalMs;
          return {
            time: openTime / 1000, // Chart uses seconds
            open: acc.open!,
            high: acc.high,
            low: acc.low,
            close: acc.close,
            volume: acc.volume,
          };
        }),
      ),
    ),
  );
}

export function createMultiTimeframeAggregator(onKline: OnKlineCallback) {
  const TIMEFRAME_MS: Record<Timeframe, number> = {
    '1m': 1 * 60 * 1000,
    '5m': 5 * 60 * 1000,
    '15m': 15 * 60 * 1000,
    '1h': 60 * 60 * 1000,
    '4h': 4 * 60 * 60 * 1000,
  };

  // A Subject is like an event emitter: we push ticks into it.
  const tick$ = new Subject<Tick>();
  let subscriptions: Subscription[] = [];

  // Create and subscribe to a pipeline for each timeframe
  function setupSubscriptions() {
    for (const tf of Object.keys(TIMEFRAME_MS) as Timeframe[]) {
      const intervalMs = TIMEFRAME_MS[tf];
      const kline$ = createKlineStream(tick$, intervalMs, tf);
      const sub = kline$.subscribe((kline) => {
        onKline(kline, tf);
      });
      subscriptions.push(sub);
    }
  }

  // Listen for ticks from the global event
  document.addEventListener('tick-received', (e: Event) => {
    const { tick } = (e as CustomEvent<{ tick: Tick }>).detail;
    tick$.next(tick);
  });

  // Initial setup
  setupSubscriptions();

  function reset() {
    // Unsubscribe from all old pipelines to prevent memory leaks
    subscriptions.forEach((sub) => sub.unsubscribe());
    subscriptions = [];
    // Set up new pipelines
    setupSubscriptions();
  }

  // The aggregator no longer needs an addTick method, but we keep the reset function
  return { reset };
}

import * as LightweightCharts from 'lightweight-charts';
import { createGrid, type GridOptions } from 'ag-grid-community';
import { AG_GRID_LOCALE_ES } from '@ag-grid-community/locale';

// ─── Tipos ────────────────────────────────────────────────────────────────────

interface RsiPoint { time: number; value: number; }

interface Sim1mData {
  fillPrice: number; fillTs: number;
  slPrice: number;   tpPrice: number;
  exitPrice: number; exitTs: number;
  outcome: string;
  candles:     [number, number, number, number, number][];
  rsi1mRaw:    RsiPoint[];
  rsi15mFresh: RsiPoint[];
}

interface MatrixTrade {
  id: number;
  isOos: 'IS' | 'OOS';
  direction: 'SHORT' | 'LONG';
  mechanism?: 'M1A' | 'CIMA';
  icTableGateOk?: boolean;
  entryTs: number;
  exitTs: number;
  entryPrice: number;
  tpPrice: number;
  slPrice: number;
  exitPrice: number;
  result: 'TP' | 'SL' | 'LOCK';
  bars: number;
  pnlPct: number;
  icSignal: {
    s1: string;
    ic4h: number; icir: number; n: number;
    rsi1hAtSignal: number; capital: number;
  };
  lupa: {
    score: number; threshold: number; boosted: boolean; rsi1h: number;
    rsiScore: number; peakScore: number; timingScore: number;
    slopeScore: number; wickScore: number; rsi4hScore: number;
    macdComboA: number; peakFlipPenalty: number;
    anchorFired?: boolean; tierLabel?: string; capitalRatio?: number;
    rsi1hNorm?: number; breakdown?: string;
  };
  failureSwing: { m1Rsi: number; m1Price: number; m1Ts: number; };
  sim1m?: Sim1mData;
}

interface MatrixFile {
  symbol: string;
  generatedAt: number;
  fromTs: number;
  toTs: number;
  isEndTs: number;
  trades: MatrixTrade[];
}

// ─── Estado global ────────────────────────────────────────────────────────────

let chart: LightweightCharts.IChartApi | null = null;
let candleSeriesRef: LightweightCharts.ISeriesApi<'Candlestick'> | null = null;
let markersHandle: ReturnType<typeof LightweightCharts.createSeriesMarkers> | null = null;
let ro: ResizeObserver | null = null;

/** '15m' = panorámica con todos los trades · '1m' = trigger real del trade actual */
let viewMode: '15m' | '1m' = '15m';
let candles15m: LightweightCharts.CandlestickData<LightweightCharts.UTCTimestamp>[] = [];
let rsi15mAll: { time: LightweightCharts.UTCTimestamp; value: number }[] = [];

let markersShortEntry: LightweightCharts.SeriesMarker<LightweightCharts.Time>[] = [];
let markersLongEntry:  LightweightCharts.SeriesMarker<LightweightCharts.Time>[] = [];
let markersTP:         LightweightCharts.SeriesMarker<LightweightCharts.Time>[] = [];
let markersSL:         LightweightCharts.SeriesMarker<LightweightCharts.Time>[] = [];

type LayerKey = 'entries-short' | 'entries-long' | 'tp' | 'sl';
type FilterKey = 'ALL' | 'IS' | 'OOS' | 'SHORT' | 'LONG' | 'MECH_A' | 'MECH_B' | 'PROD';

const vis: Record<LayerKey, boolean> = {
  'entries-short': true,
  'entries-long':  true,
  'tp':  true,
  'sl':  true,
};

let activeFilter: FilterKey = 'ALL';
let allTrades: MatrixTrade[] = [];
let filteredTrades: MatrixTrade[] = [];
let navIdx = 0;
let lastData: MatrixFile | null = null;

// ─── Helpers ──────────────────────────────────────────────────────────────────

function calcWilderRsi14(closes: number[]): number[] {
  const out = new Array(closes.length).fill(NaN);
  const period = 14;
  if (closes.length < period + 1) return out;
  let avgGain = 0, avgLoss = 0;
  for (let i = 1; i <= period; i++) {
    const d = closes[i] - closes[i - 1];
    if (d >= 0) avgGain += d; else avgLoss += -d;
  }
  avgGain /= period; avgLoss /= period;
  out[period] = avgLoss === 0 ? 100 : 100 - 100 / (1 + avgGain / avgLoss);
  for (let i = period + 1; i < closes.length; i++) {
    const d = closes[i] - closes[i - 1];
    const gain = d >= 0 ? d : 0;
    const loss = d < 0 ? -d : 0;
    avgGain = (avgGain * (period - 1) + gain) / period;
    avgLoss = (avgLoss * (period - 1) + loss) / period;
    out[i] = avgLoss === 0 ? 100 : 100 - 100 / (1 + avgGain / avgLoss);
  }
  return out;
}

function fmtDate(tsMs: number) {
  return new Date(tsMs).toLocaleString('es-AR', {
    dateStyle: 'short', timeStyle: 'short', timeZone: 'UTC',
  }) + ' UTC';
}

function fmtDuration(bars: number) {
  const min = bars * 15;
  return min < 60 ? `${min}m` : `${Math.floor(min / 60)}h ${min % 60}m`;
}

function applyFilter(): MatrixTrade[] {
  return allTrades.filter(t => {
    if (activeFilter === 'IS')     return t.isOos === 'IS';
    if (activeFilter === 'OOS')    return t.isOos === 'OOS';
    if (activeFilter === 'SHORT')  return t.direction === 'SHORT';
    if (activeFilter === 'LONG')   return t.direction === 'LONG';
    if (activeFilter === 'MECH_A') return (t.mechanism ?? 'M1A') === 'M1A';
    if (activeFilter === 'MECH_B') return t.mechanism === 'CIMA';
    if (activeFilter === 'PROD')   return t.icTableGateOk === true;
    return true;
  }).filter(t => {
    if (!vis['entries-short'] && t.direction === 'SHORT') return false;
    if (!vis['entries-long']  && t.direction === 'LONG')  return false;
    return true;
  });
}

// ─── Console content ──────────────────────────────────────────────────────────

function buildSignalText(t: MatrixTrade): string {
  const ic = t.icSignal;
  return [
    `[IC:${t.direction}:SEÑAL]  ${fmtDate(t.entryTs)}`,
    ``,
    `S1 4h      : ${ic.s1}`,
    `RSI 1h     : ${ic.rsi1hAtSignal.toFixed(1)}`,
    `Sesión     : ${t.isOos}`,
    ``,
    `Dirección  : ${t.direction}`,
    `Precio     : $${t.entryPrice.toFixed(4)}`,
  ].join('\n');
}

function buildLupaText(t: MatrixTrade): string {
  const l = t.lupa;

  if (t.mechanism === 'CIMA') {
    const passStr = l.score >= l.threshold ? '✅ PASA' : '❌ NO PASA';
    return [
      `[LUPA:CIMA]  Score ${l.score} / umbral ${l.threshold}  ${passStr}`,
      l.boosted ? `⚡ PREMIUM (score≥4)` : '',
      ``,
      `  ${l.breakdown ?? '—'}`,
      `  ─────────────────`,
      `  Total          :  ${l.score}`,
      ``,
      `RSI 1h al signal : ${l.rsi1h.toFixed(1)}`,
    ].filter(s => s !== '').join('\n');
  }

  // M1A — gate hermético: ANCHOR (tier 1-4) o VAV_RESCUE (rsi1hNorm≤40)
  const anchorStr = l.anchorFired
    ? `✅ ANCHOR (drop acumulado ≤2 velas)`
    : `⚠️ VAV_RESCUE (drop 1 vela, rsi1hNorm≤40)`;
  return [
    `[LUPA:M1A]  ${anchorStr}`,
    ``,
    `  Tier           : ${l.tierLabel ?? '—'}`,
    `  capitalRatio   : ${l.capitalRatio?.toFixed(2) ?? '—'}`,
    `  rsi1hNorm      : ${l.rsi1hNorm?.toFixed(1) ?? '—'}`,
    ``,
    `RSI 1h al signal : ${l.rsi1h.toFixed(1)}`,
  ].join('\n');
}

function buildResultText(t: MatrixTrade): string {
  const fs = t.failureSwing;
  const ico = t.result === 'TP' ? '✅' : t.result === 'LOCK' ? '🔒' : '❌';
  const resultStr = t.result === 'TP' ? 'TP ALCANZADO' : t.result === 'LOCK' ? 'LOCK — GANANCIA PARCIAL' : 'SL EJECUTADO';
  const pnlSign = t.pnlPct >= 0 ? '+' : '';
  return [
    `[FAILURE SWING → ENTRADA]`,
    `  M1 RSI     : ${fs.m1Rsi.toFixed(1)}`,
    `  M1 Precio  : $${fs.m1Price.toFixed(4)}`,
    ``,
    `[RESULTADO]  ${ico} ${resultStr}`,
    ``,
    `  Dirección  : ${t.direction}`,
    `  Entrada    : $${t.entryPrice.toFixed(4)}`,
    `  TP         : $${t.tpPrice.toFixed(4)}`,
    `  SL         : $${t.slPrice.toFixed(4)}`,
    `  Salida     : $${t.exitPrice.toFixed(4)}`,
    `  Duración   : ${fmtDuration(t.bars)}  (${t.bars} barras)`,
    `  PnL        : ${pnlSign}${t.pnlPct.toFixed(3)}%`,
    `  Exit UTC   : ${fmtDate(t.exitTs)}`,
  ].join('\n');
}

// ─── Chart único (toggle 15m panorámica ↔ 1m trigger real) ───────────────────

function teardownChart() {
  if (chart) { chart.remove(); chart = null; }
  candleSeriesRef = null;
  markersHandle = null;
  if (ro) { ro.disconnect(); ro = null; }
  const leg = document.getElementById('rsi-crosshair-legend');
  if (leg) { leg.classList.add('hidden'); leg.innerHTML = ''; }
}

function attachResize(container: HTMLElement) {
  ro = new ResizeObserver(entries => {
    if (!entries.length || !entries[0].contentRect.width) return;
    chart?.applyOptions({ width: entries[0].contentRect.width, height: entries[0].contentRect.height });
  });
  ro.observe(container);
}

function getActiveMarkers(): LightweightCharts.SeriesMarker<LightweightCharts.Time>[] {
  const active: LightweightCharts.SeriesMarker<LightweightCharts.Time>[] = [];
  if (vis['entries-short']) active.push(...markersShortEntry);
  if (vis['entries-long'])  active.push(...markersLongEntry);
  if (vis.tp) active.push(...markersTP);
  if (vis.sl) active.push(...markersSL);
  active.sort((a, b) => (a.time as number) - (b.time as number));
  return active;
}

function updateTfButtons() {
  const btn15 = document.getElementById('tf-15m')!;
  const btn1  = document.getElementById('tf-1m')!;
  btn15.dataset.active = viewMode === '15m' ? '1' : '0';
  btn1.dataset.active  = viewMode === '1m'  ? '1' : '0';

  const outcomeEl = document.getElementById('chart-1m-outcome')!;
  const fillEl    = document.getElementById('chart-1m-fill')!;
  if (viewMode !== '1m') {
    outcomeEl.textContent = '';
    fillEl.textContent    = '';
  }
}

/** Vista panorámica 15m: todos los trades visibles, zoom al trade actual */
function render15mChart(t: MatrixTrade | undefined) {
  const container   = document.getElementById('chart-container')!;
  const placeholder = document.getElementById('chart-placeholder');
  if (placeholder) placeholder.remove();
  teardownChart();

  chart = LightweightCharts.createChart(container, {
    layout: {
      textColor: 'rgba(255,255,255,0.9)',
      background: { type: LightweightCharts.ColorType.Solid, color: '#1a1e26' },
    },
    grid: {
      vertLines: { color: 'rgba(197,203,206,0.08)' },
      horzLines: { color: 'rgba(197,203,206,0.08)' },
    },
    crosshair: { mode: LightweightCharts.CrosshairMode.Normal },
    timeScale: { borderColor: 'rgba(197,203,206,0.4)', timeVisible: true, secondsVisible: false },
    localization: {
      timeFormatter: (ts: number) => new Date(ts * 1000).toLocaleString('es-AR', {
        dateStyle: 'short', timeStyle: 'short', timeZone: 'UTC',
      }) + ' UTC',
    },
    autoSize: true,
  });

  chart.priceScale('right').applyOptions({ scaleMargins: { top: 0.08, bottom: 0.12 } });

  const candleSeries = chart.addSeries(LightweightCharts.CandlestickSeries, {
    upColor: '#26a69a', downColor: '#ef5350',
    borderUpColor: '#26a69a', borderDownColor: '#ef5350',
    wickUpColor: '#26a69a', wickDownColor: '#ef5350',
  });
  candleSeriesRef = candleSeries;
  candleSeries.setData(candles15m);

  if (candles15m.length && lastData) {
    const isEndS = Math.floor(lastData.isEndTs / 1000) as LightweightCharts.UTCTimestamp;
    LightweightCharts.createSeriesMarkers(candleSeries, [{
      time: isEndS,
      position: 'aboveBar',
      color: 'rgba(129,140,248,0.7)',
      shape: 'square',
      size: 0,
      text: '── IS / OOS ──',
    }]);
  }

  markersHandle = LightweightCharts.createSeriesMarkers(candleSeries, getActiveMarkers());

  // ── Panel RSI 15m ──────────────────────────────────────────────────────────
  if (rsi15mAll.length) {
    chart.applyOptions({ layout: { panes: { separatorColor: 'rgba(99,102,241,0.55)', separatorHoverColor: 'rgba(129,140,248,0.5)' } } });
    const rsiPane15 = chart.addPane();
    rsiPane15.setHeight(120);

    const firstTs15 = rsi15mAll[0].time;
    const lastTs15  = rsi15mAll[rsi15mAll.length - 1].time;

    // Área de fondo (fill morado igual que 1m)
    chart.addSeries(LightweightCharts.AreaSeries, {
      topColor: 'rgba(126,87,194,0.13)', bottomColor: 'rgba(126,87,194,0.03)',
      lineColor: 'transparent', priceScaleId: 'rsi15-bg',
      lastValueVisible: false, priceLineVisible: false,
    }, 1).setData([
      { time: firstTs15 as LightweightCharts.UTCTimestamp, value: 70 },
      { time: lastTs15  as LightweightCharts.UTCTimestamp, value: 70 },
    ]);

    // Ancla de escala (0-100)
    const anchor15 = chart.addSeries(LightweightCharts.LineSeries, {
      color: 'transparent', lineWidth: 1,
      lastValueVisible: false, priceLineVisible: false,
      priceScaleId: 'rsi15',
    }, 1);
    anchor15.setData([
      { time: firstTs15 as LightweightCharts.UTCTimestamp, value: 0 },
      { time: lastTs15  as LightweightCharts.UTCTimestamp, value: 100 },
    ]);
    anchor15.priceScale().applyOptions({ scaleMargins: { top: 0.0, bottom: 0.0 }, drawTicks: false });

    // Líneas de nivel
    for (const { price, color } of [
      { price: 70, color: '#787B86' },
      { price: 60, color: 'rgba(42,153,27,0.7)' },
      { price: 50, color: 'rgba(120,123,134,0.4)' },
      { price: 40, color: 'rgba(39,168,34,0.7)' },
      { price: 30, color: '#787B86' },
    ]) {
      anchor15.createPriceLine({ price, color, lineWidth: 1, lineStyle: LightweightCharts.LineStyle.Solid, axisLabelVisible: false });
    }

    // RSI 15m (línea violeta)
    const rsi15Series = chart.addSeries(LightweightCharts.LineSeries, {
      color: '#7E57C2', lineWidth: 1,
      lastValueVisible: false, priceLineVisible: false,
      priceScaleId: 'rsi15',
    }, 1);
    rsi15Series.setData(rsi15mAll as LightweightCharts.LineData<LightweightCharts.UTCTimestamp>[]);

    // Crosshair legend
    chart.subscribeCrosshairMove(param => {
      const leg = document.getElementById('rsi-crosshair-legend');
      if (!leg) return;
      const ts = param.time as number | undefined;
      if (!ts || !param.point) { leg.classList.add('hidden'); return; }
      const bisect = (arr: { time: number }[], t: number) => {
        let lo = 0, hi = arr.length - 1;
        while (lo < hi) { const mid = (lo + hi) >> 1; arr[mid].time < t ? lo = mid + 1 : hi = mid; }
        return lo;
      };
      const i15 = bisect(rsi15mAll, ts);
      const v15 = rsi15mAll[i15]?.value;
      if (v15 === undefined) { leg.classList.add('hidden'); return; }
      leg.classList.remove('hidden');
      leg.innerHTML = `<span style="color:#7E57C2">RSI 15m: <b>${v15.toFixed(1)}</b></span>`;
    });
  }

  if (t) {
    const entryS = Math.floor(t.entryTs / 1000);
    const exitS  = Math.floor(t.exitTs  / 1000);
    const pad    = 3600 * 6;
    chart.timeScale().setVisibleRange({
      from: (entryS - pad) as LightweightCharts.UTCTimestamp,
      to:   (exitS  + pad) as LightweightCharts.UTCTimestamp,
    });
  } else {
    chart.timeScale().fitContent();
  }

  attachResize(container);
}

/** Vista granular 1m: trigger real del trade actual (fill, SL/TP, exit) */
function render1mChart(t: MatrixTrade) {
  const container   = document.getElementById('chart-container')!;
  const placeholder = document.getElementById('chart-placeholder');
  if (placeholder) placeholder.remove();
  const s = t.sim1m;

  if (!s || !s.candles.length) {
    // Sin datos 1m para este trade — fallback defensivo a la vista panorámica
    viewMode = '15m';
    render15mChart(t);
    return;
  }

  teardownChart();

  const outcomeEl = document.getElementById('chart-1m-outcome')!;
  const fillEl    = document.getElementById('chart-1m-fill')!;
  const outcomeColor = s.outcome === 'TP' ? 'text-emerald-400' : s.outcome === 'SL' ? 'text-red-400' : s.outcome === 'LOCK' ? 'text-yellow-400' : 'text-gray-400';
  outcomeEl.className = `text-xs font-mono font-semibold ${outcomeColor}`;
  outcomeEl.textContent = s.outcome;
  const pnlPct = s.outcome === 'TP' || s.outcome === 'LOCK'
    ? ((Math.abs(s.exitPrice - s.fillPrice) / s.fillPrice) * 100).toFixed(3)
    : (-(Math.abs(s.exitPrice - s.fillPrice) / s.fillPrice) * 100).toFixed(3);
  const minToFill = Math.round((s.fillTs - t.entryTs) / 60_000);
  fillEl.textContent = `fill $${s.fillPrice.toFixed(4)}  (+${minToFill}min vs señal 15m)  PnL ${Number(pnlPct) >= 0 ? '+' : ''}${pnlPct}%`;

  chart = LightweightCharts.createChart(container, {
    layout: {
      textColor: 'rgba(255,255,255,0.9)',
      background: { type: LightweightCharts.ColorType.Solid, color: '#1a1e26' },
    },
    grid: {
      vertLines: { color: 'rgba(197,203,206,0.06)' },
      horzLines: { color: 'rgba(197,203,206,0.06)' },
    },
    crosshair: { mode: LightweightCharts.CrosshairMode.Normal },
    timeScale: { borderColor: 'rgba(197,203,206,0.4)', timeVisible: true, secondsVisible: false },
    localization: {
      timeFormatter: (ts: number) => new Date(ts * 1000).toLocaleString('es-AR', {
        dateStyle: 'short', timeStyle: 'short', timeZone: 'UTC',
      }) + ' UTC',
    },
    autoSize: true,
  });

  chart.priceScale('right').applyOptions({ scaleMargins: { top: 0.10, bottom: 0.10 } });

  const cs = chart.addSeries(LightweightCharts.CandlestickSeries, {
    upColor: '#26a69a', downColor: '#ef5350',
    borderUpColor: '#26a69a', borderDownColor: '#ef5350',
    wickUpColor: '#26a69a', wickDownColor: '#ef5350',
  });
  candleSeriesRef = cs;

  const candles1m = s.candles.map(([ts, o, h, l, c]) => ({
    time: Math.floor(ts / 1000) as LightweightCharts.UTCTimestamp,
    open: o, high: h, low: l, close: c,
  }));
  cs.setData(candles1m);

  cs.createPriceLine({ price: s.slPrice, color: '#ef5350', lineWidth: 1, lineStyle: LightweightCharts.LineStyle.Dashed, title: 'SL' });
  cs.createPriceLine({ price: s.tpPrice, color: '#34d399', lineWidth: 1, lineStyle: LightweightCharts.LineStyle.Dashed, title: 'TP' });

  const isShort = t.direction === 'SHORT';
  const markers: LightweightCharts.SeriesMarker<LightweightCharts.Time>[] = [];

  markers.push({
    time: Math.floor(s.fillTs / 1000) as LightweightCharts.UTCTimestamp,
    position: isShort ? 'aboveBar' : 'belowBar',
    color: isShort ? '#22d3ee' : '#34d399',
    shape: isShort ? 'arrowDown' : 'arrowUp',
    text: `FILL $${s.fillPrice.toFixed(4)}`,
  });

  if (s.exitTs && s.exitTs !== s.fillTs) {
    const exitColor = s.outcome === 'TP' ? '#34d399' : s.outcome === 'LOCK' ? '#facc15' : '#ef5350';
    markers.push({
      time: Math.floor(s.exitTs / 1000) as LightweightCharts.UTCTimestamp,
      position: isShort ? 'belowBar' : 'aboveBar',
      color: exitColor,
      shape: 'circle',
      text: `${s.outcome} $${s.exitPrice.toFixed(4)}`,
    });
  }

  markersHandle = LightweightCharts.createSeriesMarkers(cs, markers);

  // ── Panel RSI ──────────────────────────────────────────────────────────────
  if (s.rsi1mRaw?.length || s.rsi15mFresh?.length) {
    // Separador visible entre el chart de velas y el panel RSI
    chart.applyOptions({
      layout: {
        panes: {
          separatorColor:      'rgba(99, 102, 241, 0.55)',
          separatorHoverColor: 'rgba(129, 140, 248, 0.5)',
        },
      },
    });

    const rsiPane = chart.addPane();
    rsiPane.setHeight(120);

    // Fondo sutil del panel RSI: área rellena constante desde 70 hacia abajo
    // con fill color púrpura suave (emula el fill 30-70 del PineScript)
    const firstTs  = (s.rsi15mFresh?.[0]?.time ?? s.rsi1mRaw?.[0]?.time ?? 0) as LightweightCharts.UTCTimestamp;
    const lastTs   = (s.rsi15mFresh?.[s.rsi15mFresh.length - 1]?.time ?? s.rsi1mRaw?.[s.rsi1mRaw.length - 1]?.time ?? 1) as LightweightCharts.UTCTimestamp;
    const bgFill = chart.addSeries(LightweightCharts.AreaSeries, {
      lineColor:   'transparent',
      topColor:    'rgba(126,87,194,0.13)',
      bottomColor: 'rgba(126,87,194,0.03)',
      priceScaleId: 'rsi',
      lastValueVisible: false,
      priceLineVisible: false,
      crosshairMarkerVisible: false,
    }, 1);
    bgFill.setData([
      { time: firstTs, value: 70 },
      { time: lastTs,  value: 70 },
    ] as LightweightCharts.AreaData<LightweightCharts.UTCTimestamp>[]);

    // Anchor series para niveles y escala (invisible, solo para price lines)
    const rsiAnchor = chart.addSeries(LightweightCharts.LineSeries, {
      color: 'transparent',
      lineWidth: 1,
      priceScaleId: 'rsi',
      lastValueVisible: false,
      priceLineVisible: false,
      crosshairMarkerVisible: false,
    }, 1);
    rsiAnchor.priceScale().applyOptions({
      scaleMargins: { top: 0.05, bottom: 0.05 },
      drawTicks: false,
    });
    // Anclar escala fija 0-100
    rsiAnchor.setData([
      { time: firstTs, value: 0   },
      { time: lastTs,  value: 100 },
    ] as LightweightCharts.LineData<LightweightCharts.UTCTimestamp>[]);

    // Niveles del PineScript: 70 gris, 60 verde, 50 gris dim, 40 verde, 30 gris
    const rsiLevels: [number, string, string][] = [
      [70, '#787B86', '70'],
      [60, 'rgba(42,153,27,0.7)', '60'],
      [50, 'rgba(120,123,134,0.4)', '50'],
      [40, 'rgba(39,168,34,0.7)', '40'],
      [30, '#787B86', '30'],
    ];
    for (const [price, color, title] of rsiLevels) {
      rsiAnchor.createPriceLine({ price, color, lineWidth: 1, lineStyle: LightweightCharts.LineStyle.Dashed, title, axisLabelVisible: true });
    }

    // línea violeta: RSI-14 puro sobre cierres 1m
    let rsi1mSeriesRef: LightweightCharts.ISeriesApi<'Line'> | null = null;
    if (s.rsi1mRaw?.length) {
      rsi1mSeriesRef = chart.addSeries(LightweightCharts.LineSeries, {
        color: '#7E57C2',
        lineWidth: 1,
        priceScaleId: 'rsi',
        title: '',
        lastValueVisible: false,
        priceLineVisible: false,
      }, 1);
      rsi1mSeriesRef.setData(s.rsi1mRaw as LightweightCharts.LineData<LightweightCharts.UTCTimestamp>[]);
    }

    // línea amarilla: RSI 15m fresco — valor exacto que chequea el Trigger
    let rsi15mSeriesRef: LightweightCharts.ISeriesApi<'Line'> | null = null;
    if (s.rsi15mFresh?.length) {
      rsi15mSeriesRef = chart.addSeries(LightweightCharts.LineSeries, {
        color: '#F59E0B',
        lineWidth: 1,
        priceScaleId: 'rsi',
        title: '',
        lastValueVisible: false,
        priceLineVisible: false,
      }, 1);
      rsi15mSeriesRef.setData(s.rsi15mFresh as LightweightCharts.LineData<LightweightCharts.UTCTimestamp>[]);
    }

    // Leyenda crosshair top-left del panel RSI
    const legendEl = document.getElementById('rsi-crosshair-legend')!;
    legendEl.classList.remove('hidden');

    const rsi1mData    = s.rsi1mRaw    ?? [];
    const rsi15mData   = s.rsi15mFresh ?? [];

    function findRsiAtTime(data: RsiPoint[], timeS: number): number | null {
      if (!data.length) return null;
      let lo = 0, hi = data.length - 1;
      while (lo < hi) {
        const mid = (lo + hi + 1) >> 1;
        if (data[mid].time <= timeS) lo = mid; else hi = mid - 1;
      }
      return Math.abs(data[lo].time - timeS) < 120 ? data[lo].value : null;
    }

    chart.subscribeCrosshairMove((param) => {
      if (!param.time) {
        legendEl.innerHTML = '';
        return;
      }
      const timeS = param.time as number;
      const v1m   = findRsiAtTime(rsi1mData,  timeS);
      const v15m  = findRsiAtTime(rsi15mData, timeS);
      legendEl.innerHTML =
        `<span style="color:#7E57C2">RSI 1m <b>${v1m  != null ? v1m.toFixed(2)  : '—'}</b></span>` +
        `<span style="color:#aaa">  |  </span>` +
        `<span style="color:#F59E0B">RSI 15m fresco <b>${v15m != null ? v15m.toFixed(2) : '—'}</b></span>`;
    });
  }

  const padS = 5 * 60;
  const fromS = Math.floor(s.candles[0][0] / 1000);
  const toS   = Math.floor(s.candles[s.candles.length - 1][0] / 1000);
  chart.timeScale().setVisibleRange({
    from: (fromS - padS) as LightweightCharts.UTCTimestamp,
    to:   (toS   + padS) as LightweightCharts.UTCTimestamp,
  });

  attachResize(container);
}

function renderActiveChart(t: MatrixTrade | undefined) {
  if (viewMode === '1m' && t) render1mChart(t);
  else                        render15mChart(t);
  updateTfButtons();
}

// ─── Navigator ───────────────────────────────────────────────────────────────

function showTrade(idx: number) {
  if (!filteredTrades.length) return;
  navIdx = Math.max(0, Math.min(idx, filteredTrades.length - 1));
  const t = filteredTrades[navIdx];

  const navLabel = document.getElementById('nav-label')!;
  const navDate  = document.getElementById('nav-date')!;
  const dirColor = t.direction === 'SHORT' ? 'text-cyan-400' : 'text-emerald-400';
  const resColor = t.result === 'TP' ? 'text-emerald-400' : t.result === 'LOCK' ? 'text-yellow-400' : 'text-red-400';
  const pnlSign  = t.pnlPct >= 0 ? '+' : '';
  navLabel.innerHTML =
    `<span class="font-bold text-gray-300">#${t.id}</span> ` +
    `<span class="${dirColor}">${t.direction}</span> ` +
    `<span class="text-gray-400">$${t.entryPrice.toFixed(2)}</span> ` +
    `<span class="${resColor}">${t.result}</span> ` +
    `<span class="text-gray-500">${pnlSign}${t.pnlPct.toFixed(2)}%</span> ` +
    `<span class="text-gray-600">${navIdx + 1}/${filteredTrades.length}</span>`;
  navDate.textContent = `${t.isOos} · ${fmtDate(t.entryTs)}`;

  document.getElementById('console-signal')!.textContent = buildSignalText(t);
  document.getElementById('console-lupa')!.textContent   = buildLupaText(t);
  document.getElementById('console-result')!.textContent = buildResultText(t);

  const resDot = document.getElementById('result-dot')!;
  resDot.className = `w-2 h-2 rounded-full ${t.result === 'TP' ? 'bg-emerald-400' : t.result === 'LOCK' ? 'bg-yellow-400' : 'bg-red-400'}`;

  renderActiveChart(t);

  const prev = document.getElementById('nav-prev') as HTMLButtonElement;
  const next = document.getElementById('nav-next') as HTMLButtonElement;
  if (prev) prev.disabled = navIdx === 0;
  if (next) next.disabled = navIdx === filteredTrades.length - 1;
}

function showTradeById(id: number) {
  const idx = filteredTrades.findIndex(t => t.id === id);
  if (idx >= 0) showTrade(idx);
}

// ─── Markers ─────────────────────────────────────────────────────────────────

function buildMarkers(trades: MatrixTrade[]) {
  markersShortEntry = [];
  markersLongEntry  = [];
  markersTP = [];
  markersSL = [];

  for (const t of trades) {
    const entryS = Math.floor(t.entryTs / 1000) as LightweightCharts.UTCTimestamp;
    const exitS  = Math.floor(t.exitTs  / 1000) as LightweightCharts.UTCTimestamp;
    const isShort = t.direction === 'SHORT';

    const isCima = t.mechanism === 'CIMA';
    const entryM: LightweightCharts.SeriesMarker<LightweightCharts.Time> = {
      time: entryS,
      position: isShort ? 'aboveBar' : 'belowBar',
      color: isCima ? '#a78bfa' : (isShort ? '#22d3ee' : '#34d399'),
      shape: isShort ? 'arrowDown' : 'arrowUp',
      text: `#${t.id} ${isCima ? '[C]' : ''} ${t.direction} $${t.entryPrice.toFixed(2)}`,
    };
    if (isShort) markersShortEntry.push(entryM);
    else         markersLongEntry.push(entryM);

    const exitColor = t.result === 'TP' ? '#34d399' : t.result === 'LOCK' ? '#facc15' : '#ef5350';
    const exitM: LightweightCharts.SeriesMarker<LightweightCharts.Time> = {
      time: exitS,
      position: isShort ? 'belowBar' : 'aboveBar',
      color: exitColor,
      shape: 'circle',
      text: `#${t.id} ${t.result} $${t.exitPrice.toFixed(2)} (${t.pnlPct >= 0 ? '+' : ''}${t.pnlPct.toFixed(2)}%)`,
    };
    if (t.result === 'TP') markersTP.push(exitM);
    else if (t.result === 'LOCK') markersTP.push(exitM);  // LOCK en capa TP (ganancia)
    else                   markersSL.push(exitM);
  }
}

function applyVisibility() {
  if (!candles15m.length) return;

  filteredTrades = applyFilter();
  buildMarkers(filteredTrades);
  buildTable(filteredTrades);
  updateStatsBar(filteredTrades);

  updateLayerButtons();
  updateFilterButtons();

  if (filteredTrades.length) showTrade(Math.min(navIdx, filteredTrades.length - 1));
}

function updateLayerButtons() {
  document.querySelectorAll<HTMLButtonElement>('[data-layer]').forEach(btn => {
    btn.dataset.active = vis[btn.dataset.layer as LayerKey] ? '1' : '0';
  });
}

function updateFilterButtons() {
  document.querySelectorAll<HTMLButtonElement>('[data-filter]').forEach(btn => {
    btn.dataset.active = btn.dataset.filter === activeFilter ? '1' : '0';
  });
}

// ─── Stats bar ────────────────────────────────────────────────────────────────

function updateStatsBar(trades: MatrixTrade[]) {
  const bar = document.getElementById('stats-bar')!;
  if (!trades.length) { bar.style.display = 'none'; return; }
  bar.style.display = 'flex';

  const nTP   = trades.filter(t => t.result === 'TP').length;
  const nLOCK = trades.filter(t => t.result === 'LOCK').length;
  const nSL   = trades.filter(t => t.result === 'SL').length;
  const wr    = ((nTP + nLOCK) / trades.length * 100).toFixed(1);  // LOCK = ganancia
  const nIS   = trades.filter(t => t.isOos === 'IS').length;
  const nOOS  = trades.filter(t => t.isOos === 'OOS').length;
  const nS    = trades.filter(t => t.direction === 'SHORT').length;
  const nL    = trades.filter(t => t.direction === 'LONG').length;
  const nA    = trades.filter(t => (t.mechanism ?? 'M1A') === 'M1A').length;
  const nB    = trades.filter(t => t.mechanism === 'CIMA').length;
  const isWin = (t: MatrixTrade) => t.result === 'TP' || t.result === 'LOCK';
  const wrS   = nS ? (trades.filter(t => t.direction === 'SHORT' && isWin(t)).length / nS * 100).toFixed(0) : '—';
  const wrL   = nL ? (trades.filter(t => t.direction === 'LONG'  && isWin(t)).length / nL * 100).toFixed(0) : '—';
  const wrIS  = nIS  ? (trades.filter(t => t.isOos === 'IS'  && isWin(t)).length / nIS  * 100).toFixed(0) : '—';
  const wrOOS = nOOS ? (trades.filter(t => t.isOos === 'OOS' && isWin(t)).length / nOOS * 100).toFixed(0) : '—';
  const wrA   = nA ? (trades.filter(t => (t.mechanism ?? 'M1A') === 'M1A' && isWin(t)).length / nA * 100).toFixed(0) : '—';
  const wrB   = nB ? (trades.filter(t => t.mechanism === 'CIMA' && isWin(t)).length / nB * 100).toFixed(0) : '—';
  const wrColor = +wr >= 65 ? 'text-emerald-400' : +wr >= 50 ? 'text-yellow-400' : 'text-red-400';

  bar.innerHTML = `
    <span class="text-gray-500 text-xs uppercase tracking-wide self-center">IC Matrix</span>
    <span>📊 <b>${trades.length}</b> trades · WR <b class="${wrColor}">${wr}%</b></span>
    <span class="text-gray-500 text-xs">TP <b class="text-emerald-400">${nTP}</b> · 🔒 <b class="text-yellow-400">${nLOCK}</b> · SL <b class="text-red-400">${nSL}</b></span>
    <span class="text-gray-600">│</span>
    <span class="text-cyan-400">↓ SHORT <b>${nS}</b> · WR ${wrS}%</span>
    <span class="text-emerald-400">↑ LONG <b>${nL}</b> · WR ${wrL}%</span>
    <span class="text-gray-600">│</span>
    <span class="text-gray-400">IS <b>${nIS}</b> · WR ${wrIS}%</span>
    <span class="text-indigo-400">OOS <b>${nOOS}</b> · WR ${wrOOS}%</span>
    <span class="text-gray-600">│</span>
    <span class="text-gray-400">M1A <b>${nA}</b> · WR ${wrA}%</span>
    <span class="text-purple-400">CIMA <b>${nB}</b> · WR ${wrB}%</span>
    ${lastData ? `<span class="text-gray-600 ml-auto text-xs font-mono">gen ${new Date(lastData.generatedAt).toLocaleDateString('es-AR')}</span>` : ''}
  `;
}

// ─── Tabla ────────────────────────────────────────────────────────────────────

function buildTable(trades: MatrixTrade[]) {
  const container = document.getElementById('operations-container')!;
  container.innerHTML = '';
  if (!trades.length) return;

  const gridOptions: GridOptions = {
    theme: 'legacy',
    rowData: trades,
    localeText: AG_GRID_LOCALE_ES,
    domLayout: 'autoHeight',
    columnDefs: [
      { field: 'id',         headerName: '#',         width: 55,  sortable: true },
      { field: 'direction',  headerName: 'Lado',      width: 80,
        cellStyle: (p: any) => ({ color: p.value === 'LONG' ? '#34d399' : '#22d3ee', fontWeight: '600' }) },
      { field: 'isOos',      headerName: 'IS/OOS',    width: 70,
        cellStyle: (p: any) => ({ color: p.value === 'OOS' ? '#818cf8' : '#9ca3af' }) },
      { field: 'mechanism',  headerName: 'Mec',       width: 70,
        valueFormatter: (p: any) => p.value ?? 'M1A',
        cellStyle: (p: any) => ({ color: p.value === 'CIMA' ? '#a78bfa' : '#475569', fontWeight: '600' }) },
      { field: 'entryTs',    headerName: 'Entrada',   width: 145, sortable: true,
        valueFormatter: (p: any) => fmtDate(p.value) },
      { field: 'entryPrice', headerName: 'P.Entrada', width: 110,
        valueFormatter: (p: any) => `$${(p.value as number)?.toFixed(3)}` },
      { field: 'exitPrice',  headerName: 'P.Salida',  width: 110,
        valueFormatter: (p: any) => `$${(p.value as number)?.toFixed(3)}` },
      { field: 'result',     headerName: 'Resultado', width: 95,
        cellStyle: (p: any) => ({ color: p.value === 'TP' ? '#34d399' : p.value === 'LOCK' ? '#facc15' : '#f87171' }) },
      { field: 'pnlPct',     headerName: 'PnL %',     width: 90,  sortable: true,
        valueFormatter: (p: any) => {
          const v = p.value as number;
          return (v >= 0 ? '+' : '') + v.toFixed(3) + '%';
        },
        cellStyle: (p: any) => ({ color: (p.value as number) >= 0 ? '#34d399' : '#f87171' }) },
      { field: 'lupa',       headerName: 'Score',     width: 75,
        valueFormatter: (p: any) => `${(p.value as MatrixTrade['lupa'])?.score ?? '?'} / ${(p.value as MatrixTrade['lupa'])?.threshold ?? '?'}` },
    ],
    onRowClicked: (e: any) => showTradeById((e.data as MatrixTrade).id),
  };

  createGrid(container, gridOptions);
}

// ─── Chart ───────────────────────────────────────────────────────────────────

function buildChart(csvText: string, data: MatrixFile) {
  allTrades = data.trades;
  lastData  = data;
  viewMode  = '15m';

  const rawBars = csvText.trim().split('\n').slice(1).map(line => {
    const [ts, o, h, l, c] = line.split(',');
    return { tsMs: Number(ts), o: +o, h: +h, l: +l, c: +c };
  });
  candles15m = rawBars.map(b => ({
    time: Math.floor(b.tsMs / 1000) as LightweightCharts.UTCTimestamp,
    open: b.o, high: b.h, low: b.l, close: b.c,
  }));
  const rsiValues = calcWilderRsi14(rawBars.map(b => b.c));
  rsi15mAll = rawBars
    .map((b, i) => ({ time: Math.floor(b.tsMs / 1000) as LightweightCharts.UTCTimestamp, value: rsiValues[i] }))
    .filter(p => !isNaN(p.value));

  filteredTrades = applyFilter();
  buildMarkers(filteredTrades);
  buildTable(filteredTrades);
  updateStatsBar(filteredTrades);
  updateLayerButtons();
  updateFilterButtons();
  updateTfButtons();

  const navEl = document.getElementById('trade-nav')!;
  navEl.style.display = 'flex';
  navEl.style.alignItems = 'center';
  navIdx = 0;
  if (filteredTrades.length) showTrade(0);
}

// ─── Load data ────────────────────────────────────────────────────────────────

async function loadSymbol(symbol: string) {
  const dot   = document.getElementById('status-dot')!;
  const label = document.getElementById('status-label')!;
  dot.className   = 'w-2 h-2 rounded-full bg-yellow-400 animate-pulse';
  label.textContent = `Cargando ${symbol}...`;

  try {
    const [tradesRes, candlesRes] = await Promise.all([
      fetch(`/matrix/matrix-backtest-${symbol}.json`, { cache: 'no-store' }),
      fetch(`/matrix/matrix-candles-${symbol}.csv`,  { cache: 'no-store' }),
    ]);

    if (!tradesRes.ok || !candlesRes.ok) {
      dot.className   = 'w-2 h-2 rounded-full bg-yellow-500';
      label.textContent = `⚠️ Sin datos — correr: export-for-ui.ts --symbol=${symbol}`;
      return;
    }

    const [data, csvText] = await Promise.all([
      tradesRes.json() as Promise<MatrixFile>,
      candlesRes.text(),
    ]);

    const wins = data.trades.filter(t => t.result === 'TP' || t.result === 'LOCK').length;
    const wr   = data.trades.length ? (wins / data.trades.length * 100).toFixed(1) : '0';
    dot.className   = 'w-2 h-2 rounded-full bg-emerald-400';
    label.textContent = `${symbol} · ${data.trades.length} trades · WR ${wr}%`;

    buildChart(csvText, data);

  } catch (err) {
    dot.className   = 'w-2 h-2 rounded-full bg-red-500';
    label.textContent = '❌ Error al cargar datos';
    console.error(err);
  }
}

// ─── Evento inicial ───────────────────────────────────────────────────────────

document.addEventListener('DOMContentLoaded', () => {

  const symbolSelect = document.getElementById('symbol-select') as HTMLSelectElement;
  symbolSelect.addEventListener('change', () => {
    navIdx = 0;
    loadSymbol(symbolSelect.value);
  });

  document.getElementById('nav-prev')!.addEventListener('click', () => showTrade(navIdx - 1));
  document.getElementById('nav-next')!.addEventListener('click', () => showTrade(navIdx + 1));

  // Jump to trade by ID (clamp al rango disponible)
  const jumpInput = document.getElementById('nav-jump') as HTMLInputElement;
  const doJump = () => {
    if (!filteredTrades.length) return;
    const raw = parseInt(jumpInput.value, 10);
    if (isNaN(raw)) return;
    // Buscar por ID de trade; si no existe, ir al más cercano disponible
    const idx = filteredTrades.findIndex(t => t.id === raw);
    if (idx >= 0) {
      showTrade(idx);
    } else {
      // Clamp al trade con id más cercano
      let best = 0;
      let bestDist = Infinity;
      filteredTrades.forEach((t, i) => {
        const d = Math.abs(t.id - raw);
        if (d < bestDist) { bestDist = d; best = i; }
      });
      showTrade(best);
      jumpInput.value = String(filteredTrades[best].id);
    }
  };
  document.getElementById('nav-jump-btn')!.addEventListener('click', doJump);
  jumpInput.addEventListener('keydown', e => { if (e.key === 'Enter') doJump(); });

  document.getElementById('tf-15m')!.addEventListener('click', () => {
    if (viewMode === '15m') return;
    viewMode = '15m';
    renderActiveChart(filteredTrades[navIdx]);
  });
  document.getElementById('tf-1m')!.addEventListener('click', () => {
    if (viewMode === '1m') return;
    viewMode = '1m';
    renderActiveChart(filteredTrades[navIdx]);
  });

  document.querySelectorAll<HTMLButtonElement>('[data-layer]').forEach(btn => {
    btn.addEventListener('click', () => {
      vis[btn.dataset.layer as LayerKey] = !vis[btn.dataset.layer as LayerKey];
      applyVisibility();
    });
  });

  document.querySelectorAll<HTMLButtonElement>('[data-filter]').forEach(btn => {
    btn.addEventListener('click', () => {
      activeFilter = btn.dataset.filter as FilterKey;
      navIdx = 0;
      applyVisibility();
    });
  });

  document.addEventListener('keydown', e => {
    if (e.key === 'ArrowLeft')  showTrade(navIdx - 1);
    if (e.key === 'ArrowRight') showTrade(navIdx + 1);
  });

  loadSymbol(symbolSelect.value);
});

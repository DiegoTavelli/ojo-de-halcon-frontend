import * as LightweightCharts from 'lightweight-charts';
import { createGrid, type GridOptions } from 'ag-grid-community';
import { AG_GRID_LOCALE_ES } from '@ag-grid-community/locale';

// ─── Tipos ────────────────────────────────────────────────────────────────────

interface Candle {
  timestamp: number; open: number; high: number; low: number; close: number; volume: number;
  bb4_upper: number | null; bb4_lower: number | null;
  bb20_upper: number | null; bb20_lower: number | null;
  vwap: number | null;
}

interface SmartTrade {
  id: number;
  direction: 'SHORT' | 'LONG';
  smcDetail: string;
  entryTime: number; entryPrice: number;
  exitTime: number; exitPrice: number;
  tpPrice: number; slPrice: number;
  result: 'TP' | 'SL' | 'MAX_TIME' | 'TS';
  pnl: number; win: boolean;
  capitalUsed: number;
  detectorSnapshot: string;
  claudeResponse: string;
  claudeDecision?: 'ENTRAR' | 'ESPERAR' | 'SKIP';
  windowId?: number | null;
  posIdx?: number | null;
  // v2 mean reversion fields
  rsi5m?: number;
  vwapDev?: number;
  atr4hPct?: number;
}

interface OrderBlock  { high: number; low: number; bias: 'BULLISH'|'BEARISH'; ts: number; invalidatedAt: number|null; }
interface StructureBreak { type: 'BOS'|'CHoCH'; direction: 'BULLISH'|'BEARISH'; price: number; ts: number; }

interface SmartFile {
  symbol: string; mode?: string; generatedAt: number;
  params: { tp: number; sl: number; leverage: number; capital: number };
  trades: SmartTrade[];
  orderBlocks: OrderBlock[];
  structureBreaks: StructureBreak[];
}

interface MantisSignal {
  idx: number;
  dt: string;
  ts: number;          // epoch seconds
  price: number;
  signal: 'ENTRY_SIGNAL' | 'PARTIAL_SIGNAL' | 'ALERT' | 'VETO' | 'SKIP' | 'TICK';
  funding: number;
  // v2 fields
  pump_high?: number;
  score?: number;
  rsi_1h?: number;
  rsi_15m?: number;
  peak_zone?: number;
  vol_slope?: number;
  divergence?: number;
  red2?: number;
  rsi_delta?: number | null;
  buf_size?: number;
  // v3 fields
  phase?: string;
  capa1_count?: number;
  lower_highs?: boolean;
  vol_balance?: boolean;
  weak_greens?: boolean;
  tight_range?: boolean;
  range_pct?: number;
  pattern?: string | null;
  score_conf?: number;
  martillo?: boolean;
  macd_neg?: boolean;
  funding_hi?: boolean;
  dynamic_high?: number;
  window_low?: number;
  distrib_since?: number;
  maxDown?: number;
  maxUp?: number;
  endPnl?: number;
}

// ─── CSV parser ───────────────────────────────────────────────────────────────

function parseCandleCSV(text: string): Candle[] {
  return text.trim().split('\n').slice(1).map(line => {
    const cols = line.split(',');
    const num = (s: string) => s === '' || s == null ? null : Number(s);
    if (cols.length >= 10) {
      // v1 format: ts,o,h,l,c,v,bb4u,bb4l,bb20u,bb20l
      const [ts, o, h, l, c, v, bb4u, bb4l, bb20u, bb20l] = cols;
      return {
        timestamp: Math.floor(Number(ts) / 1000),
        open: Number(o), high: Number(h), low: Number(l), close: Number(c), volume: Number(v),
        bb4_upper: num(bb4u), bb4_lower: num(bb4l),
        bb20_upper: num(bb20u), bb20_lower: num(bb20l),
        vwap: null,
      };
    } else {
      // v2 format: ts,o,h,l,c,v,bb20u,bb20l,vwap
      const [ts, o, h, l, c, v, bb20u, bb20l, vwapVal] = cols;
      return {
        timestamp: Math.floor(Number(ts) / 1000),
        open: Number(o), high: Number(h), low: Number(l), close: Number(c), volume: Number(v),
        bb4_upper: null, bb4_lower: null,
        bb20_upper: num(bb20u), bb20_lower: num(bb20l),
        vwap: num(vwapVal),
      };
    }
  });
}

function fmtDate(ts: number) {
  return new Date(ts * 1000).toLocaleString('es-AR', { dateStyle: 'short', timeStyle: 'short' });
}

function parseMantisCSV(text: string): MantisSignal[] {
  const lines  = text.trim().split('\n');
  if (lines.length < 2) return [];
  const isV3   = lines[0].startsWith('dt,ts,price,phase');
  return lines.slice(1)
    .filter(l => l.trim())
    .map((line, rawIdx) => {
      const cols = line.split(',');
      if (isV3) {
        // dt,ts,price,phase,signal,capa1_count,lower_highs,vol_balance,weak_greens,tight_range,
        // range_pct,pattern,score_conf,martillo,macd_neg,funding_hi,funding,dynamic_high,
        // window_low,distrib_since,maxDown,maxUp,endPnl
        const [dt, ts, price, phase, signal, capa1_count, lower_highs, vol_balance,
               weak_greens, tight_range, range_pct, pattern, score_conf,
               martillo, macd_neg, funding_hi, funding, dynamic_high,
               window_low, distrib_since, maxDown, maxUp, endPnl] = cols;
        return {
          idx: rawIdx,
          dt,
          ts: Math.floor(Number(ts) / 1000),
          price: Number(price),
          signal: (signal?.trim() || 'SKIP') as MantisSignal['signal'],
          funding: Number(funding) || 0,
          phase,
          capa1_count: Number(capa1_count) || 0,
          lower_highs: lower_highs === 'true',
          vol_balance: vol_balance === 'true',
          weak_greens: weak_greens === 'true',
          tight_range: tight_range === 'true',
          range_pct: Number(range_pct) || 0,
          pattern: pattern || null,
          score_conf: Number(score_conf) || 0,
          martillo: martillo === 'true',
          macd_neg: macd_neg === 'true',
          funding_hi: funding_hi === 'true',
          dynamic_high: Number(dynamic_high) || 0,
          window_low: Number(window_low) || 0,
          distrib_since: distrib_since ? Number(distrib_since) : undefined,
          maxDown: maxDown ? Number(maxDown) : undefined,
          maxUp: maxUp ? Number(maxUp) : undefined,
          endPnl: endPnl ? Number(endPnl) : undefined,
        };
      } else {
        // v2: dt,ts,price,pump_high,score,signal,rsi_1h,rsi_15m,funding,
        //     peak_zone,vol_slope,divergence,red2,rsi_delta,buf_size
        const [dt, ts, price, pump_high, score, signal, rsi_1h, rsi_15m, funding,
               peak_zone, vol_slope, divergence, red2, rsi_delta, buf_size] = cols;
        return {
          idx: rawIdx,
          dt,
          ts: Math.floor(Number(ts) / 1000),
          price: Number(price),
          pump_high: Number(pump_high),
          score: Number(score),
          signal: signal.trim() as MantisSignal['signal'],
          rsi_1h: Number(rsi_1h),
          rsi_15m: Number(rsi_15m),
          funding: Number(funding),
          peak_zone: Number(peak_zone),
          vol_slope: Number(vol_slope),
          divergence: Number(divergence),
          red2: Number(red2),
          rsi_delta: rsi_delta && rsi_delta.trim() ? Number(rsi_delta) : null,
          buf_size: Number(buf_size),
        };
      }
    });
}

// ─── Estado global ────────────────────────────────────────────────────────────

let chart: LightweightCharts.IChartApi | null = null;
let candleSeriesRef: LightweightCharts.ISeriesApi<'Candlestick'> | null = null;
let markersHandle: any = null;
let bbSeriesAll: LightweightCharts.ISeriesApi<any>[] = [];
let vwapSeries: LightweightCharts.ISeriesApi<'Line'> | null = null;

let markersEntriesShort: LightweightCharts.SeriesMarker<LightweightCharts.Time>[] = [];
let markersEntriesLong:  LightweightCharts.SeriesMarker<LightweightCharts.Time>[] = [];
let markersTPShort:  LightweightCharts.SeriesMarker<LightweightCharts.Time>[] = [];
let markersTPLong:   LightweightCharts.SeriesMarker<LightweightCharts.Time>[] = [];
let markersSLShort:  LightweightCharts.SeriesMarker<LightweightCharts.Time>[] = [];
let markersSLLong:   LightweightCharts.SeriesMarker<LightweightCharts.Time>[] = [];
let markersMAXShort: LightweightCharts.SeriesMarker<LightweightCharts.Time>[] = [];
let markersMAXLong:  LightweightCharts.SeriesMarker<LightweightCharts.Time>[] = [];
let markersTSShort:  LightweightCharts.SeriesMarker<LightweightCharts.Time>[] = [];
let markersTSLong:   LightweightCharts.SeriesMarker<LightweightCharts.Time>[] = [];
let markersStruct:   LightweightCharts.SeriesMarker<LightweightCharts.Time>[] = [];
let markersSignals:  LightweightCharts.SeriesMarker<LightweightCharts.Time>[] = [];

type LayerKey = 'entries-short' | 'entries-long' | 'tp' | 'sl' | 'max' | 'ts' | 'structure' | 'bb' | 'signals' | 'vwap';

const vis: Record<LayerKey, boolean> = {
  'entries-short': true,
  'entries-long':  true,
  'tp':    true,
  'sl':    true,
  'max':   true,
  'ts':    true,
  'structure': false,
  'bb':    false,
  'signals': false,
  'vwap':  false,
};

let allTrades: SmartTrade[] = [];
let navTrades: SmartTrade[] = [];
let navStep       = 0;
let baseLeverage  = 7;
let activeLeverage = parseFloat(localStorage.getItem('colibri_leverage') ?? '7') || 7;
let baseCapital   = 200;  // capital por operación del backtest
let activeCapPerOp = parseFloat(localStorage.getItem('colibri_capital') ?? '20') || 20;
let dateFrom: number | null = null;
let dateTo:   number | null = null;
let lastCandles: Candle[] = [];
let lastData: SmartFile | null = null;
let currentStrategy: 'halcon' | 'colibri' | 'mantis' =
  (sessionStorage.getItem('smart-strategy') as 'halcon' | 'colibri' | 'mantis') ?? 'halcon';
const currentColibriMode = 'smcbb';
let currentColibriSource: 'backtest' | 'live' | 'sim' =
  (sessionStorage.getItem('colibri-source') as 'backtest' | 'live' | 'sim') ?? 'backtest';
let currentMantisType: 'A' | 'B' =
  (sessionStorage.getItem('smart-mantis-type') as 'A' | 'B') ?? 'A';

// ─── Mantis state ─────────────────────────────────────────────────────────────
let mantisAllSignals: MantisSignal[] = [];  // ENTRY + PARTIAL (no TICKs)
let mantisSignals: MantisSignal[] = [];     // filtered by date range
let mantisNavIdx = 0;
let lastMantisCandles: Candle[] = [];
let mantisMarkersHandle: any = null;

function tradesInRange(): SmartTrade[] {
  return allTrades.filter(t => {
    if (dateFrom && t.entryTime < dateFrom) return false;
    if (dateTo   && t.entryTime > dateTo)   return false;
    if (t.direction === 'SHORT' && !vis['entries-short']) return false;
    if (t.direction === 'LONG'  && !vis['entries-long'])  return false;
    return true;
  });
}

// Devuelve el PnL ajustado al leverage activo
function adjPnl(rawPnl: number) {
  return rawPnl * (activeLeverage / baseLeverage) * (activeCapPerOp / baseCapital);
}

function navTotal() { return navTrades.length * 2; }

function exitSummary(t: SmartTrade): string {
  const pnlSign  = t.pnl >= 0 ? '+' : '';
  const ico      = t.result === 'TP' ? '✅' : t.result === 'SL' ? '❌' : '⏱️';
  const titulo   = t.result === 'TP' ? 'SETUP CONFIRMADO — TP alcanzado'
                 : t.result === 'SL' ? 'SETUP FALLIDO — SL ejecutado'
                 : 'TIEMPO MÁXIMO — salida forzada';
  const durMin   = Math.round((t.exitTime - t.entryTime) / 60);
  const durStr   = durMin < 60 ? `${durMin}m` : `${Math.floor(durMin/60)}h ${durMin%60}m`;
  return (
    `${ico} ${titulo}\n` +
    `\n` +
    `Dirección : ${t.direction}\n` +
    `Entrada   : $${t.entryPrice.toFixed(3)}\n` +
    `Salida    : $${t.exitPrice.toFixed(3)}\n` +
    `Duración  : ${durStr}\n` +
    `P&L       : ${pnlSign}$${adjPnl(t.pnl).toFixed(2)}${activeLeverage !== baseLeverage ? ` (${activeLeverage}x)` : ''}\n` +
    `Capital   : $${(t.capitalUsed + adjPnl(t.pnl)).toFixed(2)} (era $${t.capitalUsed.toFixed(2)})\n` +
    (t.result === 'TP'
      ? `\nBB+SMC respondió según lo esperado.\n→ En producción: Operador activo desde +0.6%\n  habría evaluado swap TP→TS si momentum continúa.`
      : t.result === 'TS'
      ? `\nTrailing Stop ejecutado — precio corrió más allá del TP.\n→ Operador capturó el upside extra.`
      : t.result === 'SL'
      ? `\nEl precio no respetó la estructura.\nSL 1% ejecutado.`
      : `\nNi TP ni SL alcanzados dentro del tiempo límite.`)
  );
}

// ─── Navigator ───────────────────────────────────────────────────────────────

function showStep(step: number) {
  if (!navTrades.length) return;
  navStep = Math.max(0, Math.min(step, navTotal() - 1));

  const tradeIdx = Math.floor(navStep / 2);
  const phase    = navStep % 2 === 0 ? 'ENTRADA' : 'SALIDA';
  const t        = navTrades[tradeIdx];

  const navLabel = document.getElementById('nav-label')!;
  const navDate  = document.getElementById('nav-date')!;

  if (phase === 'ENTRADA') {
    const dirColor = t.direction === 'SHORT' ? 'text-cyan-400' : 'text-emerald-400';
    navLabel.innerHTML =
      `<span class="font-bold">#${t.id}</span> ` +
      `<span class="${dirColor}">${t.direction}</span> ` +
      `<span class="text-gray-300">ENTRADA</span> ` +
      `<span class="text-gray-400">$${t.entryPrice.toFixed(2)}</span>`;
    navDate.textContent = fmtDate(t.entryTime);
  } else {
    const resColor = t.result === 'TP' ? 'text-emerald-400' : t.result === 'SL' ? 'text-red-400' : 'text-gray-400';
    const adjP = adjPnl(t.pnl);
    const adjSign = adjP >= 0 ? '+' : '';
    navLabel.innerHTML =
      `<span class="font-bold">#${t.id}</span> ` +
      `<span class="${t.direction === 'SHORT' ? 'text-cyan-400' : 'text-emerald-400'}">${t.direction}</span> ` +
      `<span class="${resColor}">${t.result}</span> ` +
      `<span class="${adjP >= 0 ? 'text-emerald-400' : 'text-red-400'}">${adjSign}$${adjP.toFixed(2)}</span>`;
    navDate.textContent = fmtDate(t.exitTime);
  }

  // DETECTOR→CLAUDE: snapshot en ENTRADA, resumen de salida en SALIDA
  const detectorEl = document.getElementById('console-detector')!;
  const detectorHeader = document.getElementById('detector-header-label');
  if (phase === 'ENTRADA') {
    const isDca = t.posIdx != null && t.posIdx > 1;
    if (detectorHeader) detectorHeader.textContent = isDca ? `DCA ENTRADA #${t.posIdx} — ventana ${t.windowId}` : 'DETECTOR → CLAUDE';
    detectorEl.textContent = isDca
      ? `[DCA:${t.direction}:POSICIÓN_${t.posIdx}]\nventana=${t.windowId} entrada_raíz=ventana #${t.windowId}\nprecio_dca=$${t.entryPrice.toFixed(3)}\n\n(señal raíz evaluada por Claude — esta entrada es automática)`
      : (t.detectorSnapshot || '— sin snapshot —');
  } else {
    if (detectorHeader) detectorHeader.textContent = 'RESULTADO';
    const adjP  = adjPnl(t.pnl);
    const adjSign = adjP >= 0 ? '+' : '';
    detectorEl.textContent =
      `[EXIT:${t.direction}:${t.result}]\n` +
      `entrada=$${t.entryPrice.toFixed(3)} → salida=$${t.exitPrice.toFixed(3)}\n` +
      `pnl=${adjSign}$${adjP.toFixed(2)}${activeLeverage !== baseLeverage ? ` (${activeLeverage}x)` : ''} | capital=$${(t.capitalUsed + adjP).toFixed(2)}\n` +
      `duración: ${Math.round((t.exitTime - t.entryTime)/60)}m`;
  }

  // CLAUDE→ESTRATEGIA: decisión de entrada / análisis post-trade
  const claudeEl = document.getElementById('console-claude')!;
  if (phase === 'ENTRADA') {
    claudeEl.textContent = t.claudeResponse || '— sin análisis —';
  } else {
    claudeEl.textContent = exitSummary(t);
  }

  // Dot de estado
  const dot = document.getElementById('console-dot')!;
  dot.className = `w-2 h-2 rounded-full ${
    phase === 'ENTRADA' ? 'bg-yellow-400'
    : t.result === 'TP' ? 'bg-emerald-400'
    : t.result === 'SL' ? 'bg-red-400'
    : 'bg-gray-400'
  }`;

  // Dot de respuesta
  const resDot = document.getElementById('response-dot')!;
  resDot.className = `w-2 h-2 rounded-full ${
    phase === 'ENTRADA'
      ? (t.claudeResponse ? 'bg-indigo-400' : 'bg-gray-600')
      : t.result === 'TP' ? 'bg-emerald-400' : t.result === 'SL' ? 'bg-red-400' : 'bg-gray-400'
  }`;

  if (chart) {
    const from = (t.entryTime - 86400) as LightweightCharts.UTCTimestamp;
    const to   = (t.exitTime  + 43200) as LightweightCharts.UTCTimestamp;
    chart.timeScale().setVisibleRange({ from, to });
  }
}

// Desde la tabla: buscar el trade en navTrades por id
function showTradePanel(tradeId: number) {
  const idx = navTrades.findIndex(t => t.id === tradeId);
  if (idx >= 0) showStep(idx * 2);
}

// ─── Tabla AG-Grid ────────────────────────────────────────────────────────────

function buildTable(trades: SmartTrade[]) {
  const gridDiv = document.getElementById('operations-container')!;
  gridDiv.innerHTML = '';
  if (!trades.length) return;
  const isV2 = trades.some(t => t.rsi5m != null);
  const gridOptions: GridOptions = {
    theme: 'legacy', rowData: trades, localeText: AG_GRID_LOCALE_ES, domLayout: 'autoHeight',
    columnDefs: [
      { field: 'id', headerName: '#', width: 55, sortable: true },
      { field: 'direction', headerName: 'Lado', width: 80,
        cellStyle: (p: any) => ({ color: p.value === 'LONG' ? '#34d399' : '#22d3ee', fontWeight: '600' }) },
      ...(isV2 ? [] : [{ field: 'smcDetail', headerName: 'SMC', width: 150 } as any]),
      { field: 'entryTime', headerName: 'Entrada', valueFormatter: (p: any) => fmtDate(p.value), width: 135, sortable: true },
      { field: 'entryPrice', headerName: 'P. Entrada', valueFormatter: (p: any) => `$${p.value?.toFixed(3)}`, width: 110 },
      ...(isV2 ? [
        { field: 'rsi5m',    headerName: 'RSI 5m',    valueFormatter: (p: any) => p.value?.toFixed(1) ?? '—', width: 80 } as any,
        { field: 'vwapDev',  headerName: 'VWAP dev',  valueFormatter: (p: any) => p.value != null ? `${p.value > 0 ? '+' : ''}${p.value.toFixed(2)}%` : '—', width: 95 } as any,
      ] : [
        { field: 'tpPrice', headerName: 'TP', valueFormatter: (p: any) => p.value ? `$${p.value?.toFixed(3)}` : '—', width: 100 } as any,
        { field: 'slPrice', headerName: 'SL', valueFormatter: (p: any) => `$${p.value?.toFixed(3)}`, width: 100 } as any,
      ]),
      { field: 'exitTime', headerName: 'Salida', valueFormatter: (p: any) => fmtDate(p.value), width: 135, sortable: true },
      { field: 'exitPrice', headerName: 'P. Salida', valueFormatter: (p: any) => `$${p.value?.toFixed(3)}`, width: 110 },
      { field: 'result', headerName: 'Motivo', width: 90, filter: true,
        cellStyle: (p: any) => ({ color: p.value === 'TP' ? '#34d399' : p.value === 'SL' ? '#f87171' : '#9ca3af' }) },
      { field: 'capitalUsed', headerName: 'Capital', valueFormatter: (p: any) => `$${p.value?.toFixed(2)}`, width: 100 },
      { field: 'pnl', headerName: 'PnL (USD)', width: 110, sortable: true,
        valueFormatter: (p: any) => { const v = adjPnl(p.value); return v >= 0 ? `+$${v.toFixed(2)}` : `-$${Math.abs(v).toFixed(2)}`; },
        cellStyle: (p: any) => ({ color: p.value >= 0 ? '#34d399' : '#f87171' }) },
    ],
    onRowClicked: (e: any) => showTradePanel(e.data.id),
  };
  createGrid(gridDiv, gridOptions);
}

// ─── Visibilidad de capas ─────────────────────────────────────────────────────

function applyVisibility() {
  if (!candleSeriesRef) return;

  // Recalcular navTrades con el rango de fechas activo
  const hasFilter = allTrades.some(t => t.claudeDecision);
  const ranged    = tradesInRange();
  navTrades = hasFilter ? ranged.filter(t => t.claudeDecision === 'ENTRAR') : ranged;
  buildTable(navTrades);

  bbSeriesAll.forEach(s => s.applyOptions({ visible: vis.bb }));
  if (vwapSeries) vwapSeries.applyOptions({ visible: vis.vwap });

  const active: LightweightCharts.SeriesMarker<LightweightCharts.Time>[] = [];
  if (vis['entries-short']) active.push(...markersEntriesShort);
  if (vis['entries-long'])  active.push(...markersEntriesLong);
  // TP/SL/MAX siguen a las direcciones activas
  if (vis.tp) {
    if (vis['entries-short']) active.push(...markersTPShort);
    if (vis['entries-long'])  active.push(...markersTPLong);
  }
  if (vis.sl) {
    if (vis['entries-short']) active.push(...markersSLShort);
    if (vis['entries-long'])  active.push(...markersSLLong);
  }
  if (vis.max) {
    if (vis['entries-short']) active.push(...markersMAXShort);
    if (vis['entries-long'])  active.push(...markersMAXLong);
  }
  if (vis.ts) {
    if (vis['entries-short']) active.push(...markersTSShort);
    if (vis['entries-long'])  active.push(...markersTSLong);
  }
  if (vis.structure) active.push(...markersStruct);
  if (vis.signals)   active.push(...markersSignals);
  active.sort((a, b) => (a.time as number) - (b.time as number));

  if (markersHandle) { markersHandle.setMarkers(active); }
  else if (active.length) { markersHandle = LightweightCharts.createSeriesMarkers(candleSeriesRef, active); }

  // Stats bar
  const statsBar = document.getElementById('stats-bar')!;
  if (allTrades.length) {
    statsBar.style.display = 'flex';

    const mPnl  = ranged.reduce((a, t) => a + adjPnl(t.pnl), 0);
    const mWins = ranged.filter(t => t.pnl > 0).length;
    const mWr   = ranged.length ? (mWins / ranged.length * 100).toFixed(1) : '0';

    const approved  = ranged.filter(t => !t.claudeDecision || t.claudeDecision === 'ENTRAR');
    const skipped   = ranged.filter(t => t.claudeDecision === 'SKIP' || t.claudeDecision === 'ESPERAR');
    const cPnl      = approved.reduce((a, t) => a + adjPnl(t.pnl), 0);
    const cWins     = approved.filter(t => t.pnl > 0).length;
    const cLosses   = approved.filter(t => t.pnl <= 0).length;
    const cWr       = approved.length ? (cWins / approved.length * 100).toFixed(1) : '—';
    const cTP       = approved.filter(t => t.result === 'TP').length;
    const cSL       = approved.filter(t => t.result === 'SL').length;
    const cMAX      = approved.filter(t => t.result === 'MAX_TIME').length;
    const cTS       = approved.filter(t => t.result === 'TS').length;
    const hasFilter = skipped.length > 0;

    // Mecánico: misma lógica
    const mTP  = ranged.filter(t => t.result === 'TP').length;
    const mSL  = ranged.filter(t => t.result === 'SL').length;
    const mMAX = ranged.filter(t => t.result === 'MAX_TIME').length;
    const mTS  = ranged.filter(t => t.result === 'TS').length;

    // Múltiple: separar ventanas evaluadas vs posiciones DCA
    const isMulti = approved.some(t => t.posIdx != null && t.posIdx > 1);
    const approvedWindows = isMulti ? new Set(approved.filter(t => t.posIdx === 1).map(t => t.windowId)).size : null;
    const skippedWindows  = isMulti ? new Set(skipped.filter(t => t.posIdx === 1).map(t => t.windowId)).size : null;
    const approvedLabel   = isMulti
      ? `<b>${approvedWindows}</b> ventanas · <b>${approved.length}</b> pos`
      : `<b>${approved.length}</b> aprobados`;
    const skipLabel       = isMulti ? `🚫 <b class="text-gray-400">${skippedWindows}</b> skip` : `🚫 <b class="text-gray-400">${skipped.length}</b> skip`;

    statsBar.innerHTML = hasFilter ? `
      <span class="text-gray-500 text-xs uppercase tracking-wide self-center">Mecánico</span>
      <span>📊 <b>${ranged.length}</b> trades · WR <b class="text-red-400">${mWr}%</b> · PnL <b class="${mPnl >= 0 ? 'text-emerald-400' : 'text-red-400'}">${mPnl >= 0 ? '+' : ''}$${mPnl.toFixed(2)}</b> · <span class="text-gray-500">TP ${mTP} · SL ${mSL}${mTS ? ` · TS ${mTS}` : ''}${mMAX ? ` · MAX ${mMAX}` : ''}</span></span>
      <span class="text-gray-600">│</span>
      <span class="text-gray-500 text-xs uppercase tracking-wide self-center">Claude</span>
      <span>✅ ${approvedLabel} · WR <b class="${+cWr >= 40 ? 'text-emerald-400' : 'text-yellow-400'}">${cWr}%</b> · <b class="text-emerald-400">${cWins}W</b> / <b class="text-red-400">${cLosses}L</b> · PnL <b class="${cPnl >= 0 ? 'text-emerald-400' : 'text-red-400'}">${cPnl >= 0 ? '+' : ''}$${cPnl.toFixed(2)}</b></span>
      <span class="text-gray-500 text-xs">TP <b class="text-emerald-400">${cTP}</b> · SL <b class="text-red-400">${cSL}</b>${cTS ? ` · TS <b class="text-violet-400">${cTS}</b>` : ''}${cMAX ? ` · MAX <b class="text-gray-400">${cMAX}</b>` : ''} · ${skipLabel}</span>
    ` : `
      <span>📊 <b>${ranged.length}</b> trades · WR <b class="${+mWr >= 45 ? 'text-emerald-400' : 'text-red-400'}">${mWr}%</b> · PnL <b class="${mPnl >= 0 ? 'text-emerald-400' : 'text-red-400'}">${mPnl >= 0 ? '+' : ''}$${mPnl.toFixed(2)}</b></span>
      <span class="text-gray-500 text-xs">TP <b class="text-emerald-400">${mTP}</b> · SL <b class="text-red-400">${mSL}</b>${mTS ? ` · TS <b class="text-violet-400">${mTS}</b>` : ''}${mMAX ? ` · MAX <b class="text-gray-400">${mMAX}</b>` : ''}</span>
    `;
  } else {
    statsBar.style.display = 'none';
  }

  updateButtons();
  buildTable(navTrades);
}

function updateButtons() {
  document.querySelectorAll<HTMLButtonElement>('[data-layer]').forEach(btn => {
    btn.dataset.active = vis[btn.dataset.layer as LayerKey] ? '1' : '0';
  });
}

// ─── Construcción del gráfico ─────────────────────────────────────────────────

function buildChart(candles: Candle[], data: SmartFile) {
  const container   = document.getElementById('chart-container')!;
  const placeholder = document.getElementById('chart-placeholder');
  if (placeholder) placeholder.remove();
  if (chart) { chart.remove(); chart = null; }

  markersHandle = null;
  bbSeriesAll = [];
  vwapSeries = null;
  markersEntriesShort = []; markersEntriesLong = [];
  markersTPShort = []; markersTPLong = [];
  markersSLShort = []; markersSLLong = [];
  markersMAXShort = []; markersMAXLong = [];
  markersTSShort = []; markersTSLong = [];
  markersStruct = [];
  markersSignals = [];
  allTrades  = data.trades;
  const hasFilter = allTrades.some(t => t.claudeDecision);
  const rangedAll = tradesInRange();
  navTrades  = hasFilter ? rangedAll.filter(t => t.claudeDecision === 'ENTRAR') : rangedAll;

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
      timeFormatter: (t: number) => new Date(t * 1000).toLocaleString('es-AR', { dateStyle: 'short', timeStyle: 'short' }),
      priceFormatter: (p: number) => `$${p.toLocaleString('de-DE', { minimumFractionDigits: 2, maximumFractionDigits: 3 })}`,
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
  candleSeries.setData(candles.map(c => ({
    time: c.timestamp as LightweightCharts.UTCTimestamp,
    open: c.open, high: c.high, low: c.low, close: c.close,
  })));

  // BB bands
  const bbOpts = (color: string, dash = false) => ({
    color, lineWidth: 1 as const,
    lineStyle: dash ? LightweightCharts.LineStyle.Dashed : LightweightCharts.LineStyle.Solid,
    priceLineVisible: false, lastValueVisible: false, crosshairMarkerVisible: false,
    visible: false,
  });
  const bb4u  = chart.addSeries(LightweightCharts.LineSeries, bbOpts('rgba(255,80,80,0.7)', true));
  const bb4l  = chart.addSeries(LightweightCharts.LineSeries, bbOpts('rgba(255,80,80,0.7)', true));
  const bb20u = chart.addSeries(LightweightCharts.LineSeries, bbOpts('rgba(220,220,220,0.6)'));
  const bb20l = chart.addSeries(LightweightCharts.LineSeries, bbOpts('rgba(220,220,220,0.6)'));
  const toSeries = (key: keyof Candle) =>
    candles.filter(c => c[key] != null).map(c => ({ time: c.timestamp as LightweightCharts.UTCTimestamp, value: c[key] as number }));
  bb4u.setData(toSeries('bb4_upper')); bb4l.setData(toSeries('bb4_lower'));
  bb20u.setData(toSeries('bb20_upper')); bb20l.setData(toSeries('bb20_lower'));
  bbSeriesAll.push(bb4u, bb4l, bb20u, bb20l);

  // VWAP line (v2 colibri)
  const hasVwap = candles.some(c => c.vwap != null);
  if (hasVwap) {
    vwapSeries = chart.addSeries(LightweightCharts.LineSeries, {
      color: 'rgba(251,191,36,0.8)',
      lineWidth: 1,
      lineStyle: LightweightCharts.LineStyle.Dashed,
      priceLineVisible: false, lastValueVisible: false, crosshairMarkerVisible: false,
      visible: vis.vwap,
    });
    vwapSeries.setData(
      candles.filter(c => c.vwap != null).map(c => ({ time: c.timestamp as LightweightCharts.UTCTimestamp, value: c.vwap! }))
    );
  }

  // Markers de trades — solo los aprobados por Claude (ENTRAR), o todos si no hay filtro
  for (const t of data.trades) {
    if (dateFrom && t.entryTime < dateFrom) continue;
    if (dateTo   && t.entryTime > dateTo)   continue;
    if (hasFilter && t.claudeDecision !== 'ENTRAR') continue;
    const isShort = t.direction === 'SHORT';
    const entryMarker: LightweightCharts.SeriesMarker<LightweightCharts.Time> = {
      time: t.entryTime as LightweightCharts.UTCTimestamp,
      position: isShort ? 'aboveBar' : 'belowBar',
      color: isShort ? '#22d3ee' : '#34d399',
      shape: isShort ? 'arrowDown' : 'arrowUp',
      text: `#${t.id} ${t.direction} $${t.entryPrice.toFixed(2)} [${t.smcDetail}]`,
    };
    if (isShort) markersEntriesShort.push(entryMarker);
    else         markersEntriesLong.push(entryMarker);

    const exitColor = t.result === 'TP' ? '#34d399' : t.result === 'SL' ? '#ef5350' : t.result === 'TS' ? '#a78bfa' : '#9ca3af';
    const exitMarker: LightweightCharts.SeriesMarker<LightweightCharts.Time> = {
      time: t.exitTime as LightweightCharts.UTCTimestamp,
      position: isShort ? 'belowBar' : 'aboveBar',
      color: exitColor, shape: 'circle',
      text: `#${t.id} ${t.result} $${t.exitPrice.toFixed(2)} ${t.pnl >= 0 ? '+' : ''}$${t.pnl}`,
    };
    if (t.result === 'TP')       { if (isShort) markersTPShort.push(exitMarker);  else markersTPLong.push(exitMarker);  }
    else if (t.result === 'SL')  { if (isShort) markersSLShort.push(exitMarker);  else markersSLLong.push(exitMarker);  }
    else if (t.result === 'TS')  { if (isShort) markersTSShort.push(exitMarker);  else markersTSLong.push(exitMarker);  }
    else                         { if (isShort) markersMAXShort.push(exitMarker); else markersMAXLong.push(exitMarker); }
  }

  // Señales — señales rechazadas/pendientes (SKIP/ESPERAR) y sin decisión.
  // Si hay filtro Claude activo, ENTRAR ya aparece como entry arrow — excluirlo para evitar solapamiento.
  for (const t of data.trades) {
    if (dateFrom && t.entryTime < dateFrom) continue;
    if (dateTo   && t.entryTime > dateTo)   continue;
    const dec = t.claudeDecision;
    // Con filtro activo: solo mostrar las señales que Claude rechazó o pausó
    if (hasFilter && dec === 'ENTRAR') continue;
    const isShort = t.direction === 'SHORT';
    const color  = dec === 'SKIP'    ? '#6b7280'
                 : dec === 'ESPERAR' ? '#f59e0b'
                 : '#9ca3af';
    const label  = dec === 'SKIP'    ? `⊘ SKIP #${t.id} ${t.direction}`
                 : dec === 'ESPERAR' ? `⏳ WAIT #${t.id} ${t.direction}`
                 : `◉ #${t.id} ${t.direction}`;
    markersSignals.push({
      time: t.entryTime as LightweightCharts.UTCTimestamp,
      position: isShort ? 'aboveBar' : 'belowBar',
      color, shape: 'circle', size: 0,
      text: label,
    });
  }

  // OB + CHoCH como estructura
  for (const ob of (data.orderBlocks ?? [])) {
    const color = ob.bias === 'BEARISH' ? 'rgba(251,146,60,0.8)' : 'rgba(129,140,248,0.8)';
    markersStruct.push({
      time: ob.ts as LightweightCharts.UTCTimestamp,
      position: ob.bias === 'BEARISH' ? 'aboveBar' : 'belowBar',
      color, shape: 'circle', size: 0,
      text: `OB ${ob.bias === 'BEARISH' ? '↓' : '↑'} $${ob.low.toFixed(2)}–$${ob.high.toFixed(2)}`,
    });
  }
  for (const sb of (data.structureBreaks ?? [])) {
    if (sb.type !== 'CHoCH') continue;
    markersStruct.push({
      time: sb.ts as LightweightCharts.UTCTimestamp,
      position: sb.direction === 'BEARISH' ? 'aboveBar' : 'belowBar',
      color: sb.direction === 'BEARISH' ? '#f97316' : '#818cf8',
      shape: 'square', size: 1,
      text: `CHoCH ${sb.direction === 'BEARISH' ? '↓' : '↑'} $${sb.price.toFixed(2)}`,
    });
  }

  // ── Bandas de ventana de actividad (Colibrí) ──────────────────────────────
  const haWindows = data.trades.some(t => t.windowId != null);
  if (haWindows) {
    // Agrupar trades por windowId
    const windowMap = new Map<number, { start: number; end: number; hasSL: boolean }>();
    for (const t of data.trades) {
      if (t.windowId == null) continue;
      const w = windowMap.get(t.windowId);
      const hasSL = t.result === 'SL';
      if (!w) {
        windowMap.set(t.windowId, { start: t.entryTime, end: t.exitTime, hasSL });
      } else {
        w.end = Math.max(w.end, t.exitTime);
        if (hasSL) w.hasSL = true;
      }
    }
    // Dibujar una línea vertical de apertura y una de cierre por ventana
    for (const [, w] of windowMap) {
      const borderColor = w.hasSL ? 'rgba(239,83,80,0.5)' : 'rgba(52,211,153,0.4)';
      // Lightweight Charts no tiene bandas nativas — usamos una línea de precio invisible
      // y pintamos con markers de apertura/cierre de ventana
      const openMarker: LightweightCharts.SeriesMarker<LightweightCharts.Time> = {
        time: w.start as LightweightCharts.UTCTimestamp,
        position: 'aboveBar',
        color: borderColor,
        shape: 'arrowDown',
        size: 0,
        text: `W${w.hasSL ? '✗' : '↓'}`,
      };
      markersStruct.push(openMarker);
    }
  }

  applyVisibility();
  chart.timeScale().fitContent();

  // Navigator — mostrar primer trade
  if (allTrades.length) {
    navStep = 0;
    document.getElementById('trade-nav')!.style.display = 'flex';
    document.getElementById('trade-nav')!.style.alignItems = 'center';
    showStep(0);
  }

  const ro = new ResizeObserver(entries => {
    if (!entries.length || !entries[0].contentRect.width) return;
    chart?.applyOptions({ width: entries[0].contentRect.width, height: entries[0].contentRect.height });
  });
  ro.observe(container);
}

// ─── Live data (Producción) ───────────────────────────────────────────────────

const MOTOR_URL = 'http://localhost:7331';
const BINANCE_FAPI = 'https://fapi.binance.com';

interface AnalyticsTrade {
  id: string; symbol: string; direction: 'LONG' | 'SHORT';
  entryTime: number; exitTime: number; entryPrice: number; exitPrice: number;
  tp: number; sl: number;
  result: 'TP' | 'SL' | 'TS' | 'PRESSURE' | 'MAX_TIME';
  pnl: number; pnlNet: number; fees: number; win: boolean; capitalUsed: number;
  score: number; conviction: string; rsi_entry: number; rsi_1h_entry: number;
  vol_entry: number; mecha_entry: number; btc_bias: string; hour_utc: number;
  funding_entry: number; bb_pct_entry: number;
  trade_id?: string; entry_trigger?: string; exit_source?: string; exit_class?: string;
}

interface AnalyticsResponse {
  source: 'live'; generatedAt: number;
  params: { capital: number; leverage: number; tp: number; sl: number };
  dateRange: { from: string; to: string };
  trades: AnalyticsTrade[];
  summary: {
    total: number; wins: number; losses: number; winRate: number;
    totalPnl: number; totalPnlNet: number;
    bySymbol: Record<string, { total: number; wins: number; pnl: number }>;
    byOutcome: Record<string, number>;
    byEntryTrigger: Record<string, { total: number; wins: number }>;
  };
}

async function fetchBinanceKlines(symbol: string, fromTs: number, toTs: number): Promise<Candle[]> {
  // Pide velas 15m entre los timestamps de los trades + margen
  const startTime = (fromTs - 3600) * 1000;
  const endTime   = (toTs   + 3600) * 1000;
  const candles: Candle[] = [];
  let cursor = startTime;
  while (cursor < endTime) {
    const url = `${BINANCE_FAPI}/fapi/v1/klines?symbol=${symbol}&interval=15m&startTime=${cursor}&endTime=${endTime}&limit=1000`;
    const res = await fetch(url);
    if (!res.ok) break;
    const rows = await res.json() as [number,string,string,string,string,string,...unknown[]][];
    if (!rows.length) break;
    for (const r of rows) {
      candles.push({
        timestamp: Math.floor(r[0] / 1000),
        open: +r[1], high: +r[2], low: +r[3], close: +r[4], volume: +r[5],
        bb4_upper: null, bb4_lower: null, bb20_upper: null, bb20_lower: null, vwap: null,
      });
    }
    const last = rows[rows.length - 1][0] as number;
    if (last <= cursor || rows.length < 1000) break;
    cursor = last + 1;
    await new Promise(r => setTimeout(r, 80));
  }
  return candles;
}

function n(v: number | null | undefined, dec = 2): string {
  return (v != null && isFinite(v)) ? v.toFixed(dec) : '—';
}

function mapResult(t: AnalyticsTrade): SmartTrade['result'] {
  if (t.result === 'TP')       return 'TP';
  if (t.result === 'SL')       return 'SL';
  if (t.result === 'TS')       return 'TS';
  if (t.result === 'PRESSURE') return (t.pnl ?? 0) > 0 ? 'TS' : 'SL';
  return 'MAX_TIME';
}

function analyticsToSmartTrade(t: AnalyticsTrade, idx: number): SmartTrade {
  const smcDetail = [
    `score=${t.score ?? '?'}  ${t.conviction ?? ''}`,
    `rsi15m=${n(t.rsi_entry, 1)}  rsi1h=${n(t.rsi_1h_entry, 1)}`,
    `btc_bias=${t.btc_bias ?? '?'}  bb_pct=${n(t.bb_pct_entry)}`,
    `vol=${t.vol_entry ?? '?'}x  mecha=${t.mecha_entry ?? '?'}%  fund=${n(t.funding_entry, 4)}%`,
    t.entry_trigger ? `trigger=${t.entry_trigger}` : '',
    t.exit_source   ? `exit=${t.exit_source}` + (t.exit_class ? `/${t.exit_class}` : '') + (t.result === 'PRESSURE' ? ((t.pnl ?? 0) > 0 ? ' ✅' : ' ❌') : '') : '',
    t.trade_id      ? `id=${t.trade_id}` : '',
  ].filter(Boolean).join('\n');

  const pnl    = t.pnl    ?? 0;
  const pnlNet = t.pnlNet ?? (pnl - (t.fees ?? 0));
  const fees   = t.fees   ?? 0;

  return {
    id: idx,
    direction: t.direction,
    smcDetail,
    entryTime:  t.entryTime,
    exitTime:   t.exitTime,
    entryPrice: t.entryPrice,
    exitPrice:  t.exitPrice,
    tpPrice:    t.tp,
    slPrice:    t.sl,
    result: mapResult(t),
    pnl,
    win:        t.win ?? pnl > 0,
    capitalUsed: t.capitalUsed ?? 0,
    detectorSnapshot: smcDetail,
    claudeResponse: `PnL bruto: $${n(pnl)}\nPnL neto:  $${n(pnlNet)}\nFees:      $${n(fees, 4)}`,
    claudeDecision: undefined,
  };
}

async function loadLiveData(symbol: string) {
  const detectorLabel = document.getElementById('detector-label')!;
  const detectorDot   = document.getElementById('detector-dot')!;
  detectorLabel.textContent = 'Cargando producción...';
  detectorDot.className = 'w-2 h-2 rounded-full bg-yellow-400 animate-pulse';

  try {
    const fromInput = (document.getElementById('date-from') as HTMLInputElement).value;
    const toInput   = (document.getElementById('date-to')   as HTMLInputElement).value;
    let url = `${MOTOR_URL}/colibri/analytics?symbol=${symbol}`;
    if (fromInput) url += `&from=${fromInput}`;
    if (toInput)   url += `&to=${toInput}`;

    const res = await fetch(url);
    if (!res.ok) throw new Error(`Motor respondió ${res.status}`);
    const data = (await res.json()) as AnalyticsResponse;

    const smartTrades = data.trades.map((t, i) => analyticsToSmartTrade(t, i + 1));

    // Klines: todas las velas del rango (1 fetch por símbolo)
    let candles: Candle[] = [];
    if (smartTrades.length) {
      const minTs = Math.min(...smartTrades.map(t => t.entryTime));
      const maxTs = Math.max(...smartTrades.map(t => t.exitTime));
      try { candles = await fetchBinanceKlines(symbol, minTs, maxTs); }
      catch { /* continúa sin velas */ }
    }

    const { summary } = data;
    const totalPnl    = summary.totalPnl    ?? 0;
    const totalPnlNet = summary.totalPnlNet ?? 0;
    const pnlSign = totalPnl >= 0 ? '+' : '';
    detectorLabel.textContent =
      `🟢 PRODUCCIÓN · ${summary.total} trades · WR ${summary.winRate}% · PnL ${pnlSign}$${totalPnl.toFixed(2)} · neto ${pnlSign}$${totalPnlNet.toFixed(2)}`;
    detectorDot.className = 'w-2 h-2 rounded-full ' + (summary.totalPnl >= 0 ? 'bg-emerald-400' : 'bg-yellow-400');

    // Panel resumen
    const claudeEl = document.getElementById('console-claude');
    if (claudeEl) {
      const byTrigger = summary.byEntryTrigger;
      const triggerLines = Object.entries(byTrigger).map(([k, v]) =>
        `  ${k.padEnd(8)}: ${v.total} trades · ${v.total ? (v.wins/v.total*100).toFixed(0) : 0}% WR`
      ).join('\n');
      const byOutcome = summary.byOutcome;
      const outLines = Object.entries(byOutcome).map(([k,v]) => `  ${k}: ${v}`).join('  ');
      claudeEl.textContent = [
        `🟢 PRODUCCIÓN — ${symbol}`,
        ``,
        `Total : ${summary.total} trades  WR ${summary.winRate}%`,
        `PnL   : $${summary.totalPnl.toFixed(2)} bruto · $${summary.totalPnlNet.toFixed(2)} neto`,
        `Rango : ${data.dateRange.from} → ${data.dateRange.to}`,
        ``,
        `Por outcome:  ${outLines}`,
        ``,
        `Por entry_trigger:`,
        triggerLines || '  (sin datos — trades anteriores a instrumentación)',
        ``,
        `Por símbolo:`,
        ...Object.entries(summary.bySymbol).map(([s,v]) =>
          `  ${s}: ${v.total} · ${v.total ? (v.wins/v.total*100).toFixed(0) : 0}% WR · $${v.pnl.toFixed(2)}`
        ),
      ].join('\n');
    }

    baseLeverage   = data.params.leverage;
    baseCapital    = data.params.capital;
    const savedLev = parseFloat(localStorage.getItem('colibri_leverage') ?? '');
    activeLeverage = savedLev > 0 ? savedLev : baseLeverage;

    const liveFile: SmartFile = {
      symbol,
      generatedAt: data.generatedAt,
      params: { tp: data.params.tp, sl: data.params.sl, leverage: data.params.leverage, capital: data.params.capital },
      trades: smartTrades,
      orderBlocks: [],
      structureBreaks: [],
    };

    lastCandles = candles;
    lastData    = liveFile;
    buildChart(candles, liveFile);

  } catch (err) {
    detectorLabel.textContent = '❌ Motor no disponible — ¿está corriendo en :7331?';
    detectorDot.className = 'w-2 h-2 rounded-full bg-red-500';
    console.error(err);
  }
}

// ─── Carga de datos ───────────────────────────────────────────────────────────

async function loadData(symbol: string, strategy = currentStrategy, colibriMode = currentColibriMode) {
  if (strategy === 'mantis') { return loadMantis(symbol); }
  if (strategy === 'colibri' && currentColibriSource === 'live') { return loadLiveData(symbol); }
  const detectorLabel = document.getElementById('detector-label')!;
  const detectorDot   = document.getElementById('detector-dot')!;
  detectorLabel.textContent = 'Cargando...';
  // colibri-smcbb → SMC+BB multi-símbolo v3 | colibri-simple → v2 mean reversion | colibri-multi → v1 multi
  const isColibriSmcBB = strategy === 'colibri' && colibriMode === 'smcbb';
  const isColibriV2    = strategy === 'colibri' && colibriMode === 'simple';
  const candleFile = isColibriSmcBB
    ? `/pilar2/colibri-smcbb-${symbol}-15m-candles.csv`
    : isColibriV2
    ? `/pilar2/colibri-v2-${symbol}-15m-candles.csv`
    : strategy === 'colibri'
    ? `/pilar2/smcbb-${symbol}-15m-candles.csv`
    : `/pilar2/smcbb-${symbol}-1h-candles.csv`;
  const tradesFile = isColibriSmcBB && currentColibriSource === 'sim'
    ? `/pilar2/colibri-smcbb-${symbol}-trades-sim.json`
    : isColibriSmcBB
    ? `/pilar2/colibri-smcbb-${symbol}-trades.json`
    : isColibriV2
    ? `/pilar2/colibri-v2-${symbol}-trades.json`
    : strategy === 'colibri'
    ? `/pilar2/smcbb-${symbol}-colibri-${colibriMode}-trades.json`
    : `/pilar2/smcbb-${symbol}-trades.json`;
  try {
    const [candleRes, tradesRes] = await Promise.all([
      fetch(candleFile),
      fetch(tradesFile),
    ]);
    if (!candleRes.ok || !tradesRes.ok) {
      detectorLabel.textContent = '⚠️ Datos no encontrados — ejecutar backtest con --export primero';
      detectorDot.className = 'w-2 h-2 rounded-full bg-yellow-500';
      return;
    }
    const [candleText, rawData] = await Promise.all([
      candleRes.text(),
      tradesRes.json(),
    ]);
    // Leverage base del export
    baseLeverage   = rawData.params?.leverage ?? 7;
    const savedLev = parseFloat(localStorage.getItem('colibri_leverage') ?? '');
    activeLeverage = savedLev > 0 ? savedLev : baseLeverage;
    baseCapital    = rawData.params?.capital  ?? 200;
    const savedCap = parseFloat(localStorage.getItem('colibri_capital') ?? '');
    activeCapPerOp = savedCap > 0 ? savedCap : baseCapital;
    const capInput = document.getElementById('capital-input') as HTMLInputElement;
    if (capInput) capInput.value = String(activeCapPerOp);
    // Sincronizar botón activo con el leverage guardado (o del JSON si no hay guardado)
    document.querySelectorAll<HTMLButtonElement>('.lev-btn').forEach(b => {
      const match = parseInt(b.dataset.lev!) === activeLeverage;
      b.classList.toggle('border-indigo-500', match);
      b.classList.toggle('text-indigo-300', match);
      b.classList.toggle('bg-indigo-900/40', match);
      b.classList.toggle('border-gray-700', !match);
      b.classList.toggle('text-gray-500', !match);
    });

    // En modo sim con datos live: filtrar por entry_trigger. Con datos de backtest (sin ese campo): pasar todos.
    const simEntries = new Set(['15M', '5M_A', '5M_B']);
    const rawTrades: any[] = (rawData.trades ?? rawData) as any[];
    const filteredRaw = currentColibriSource === 'sim'
      ? rawTrades.filter((t: any) => t.entry_trigger == null || simEntries.has(t.entry_trigger))
      : rawTrades;

    // Normalizar: agregar campos opcionales si no existen (compatibilidad con export V1)
    const tradesData: SmartFile = {
      ...rawData,
      trades: filteredRaw.map((t: any) => ({
        ...t,
        capitalUsed:      t.capitalUsed      ?? rawData.params?.capital ?? 200,
        detectorSnapshot: t.detectorSnapshot ?? '',
        claudeResponse:   t.claudeResponse   ?? '',
        claudeDecision:   t.claudeDecision   ?? undefined,
      })),
    };
    const candles = parseCandleCSV(candleText);
    const nShort  = tradesData.trades.filter(t => t.direction === 'SHORT').length;
    const nLong   = tradesData.trades.filter(t => t.direction === 'LONG').length;
    const nWins   = tradesData.trades.filter(t => t.pnl > 0).length;
    const wr      = tradesData.trades.length ? (nWins / tradesData.trades.length * 100).toFixed(1) : '0';
    const totalPnl = tradesData.trades.reduce((a, t) => a + t.pnl, 0);
    const pnlSign  = totalPnl >= 0 ? '+' : '';
    const isColibri = currentStrategy === 'colibri';
    detectorLabel.textContent =
      `${tradesData.trades.length} trades · WR ${wr}% · PnL ${pnlSign}$${totalPnl.toFixed(2)} / ` +
      `${nShort} SHORT · ${nLong} LONG · generado ${new Date(tradesData.generatedAt).toLocaleDateString('es-AR')}`;
    detectorDot.className = `w-2 h-2 rounded-full ${isColibri && totalPnl >= 0 ? 'bg-emerald-400' : isColibri ? 'bg-yellow-400' : 'bg-emerald-400'}`;
    lastCandles = candles;
    lastData    = tradesData;
    // Panel Claude inicial — resumen de la estrategia cargada
    const claudeEl = document.getElementById('console-claude');
    if (claudeEl && currentStrategy === 'colibri') {
      const avgWin  = nWins ? tradesData.trades.filter(t=>t.pnl>0).reduce((a,t)=>a+t.pnl,0)/nWins : 0;
      const nLoss   = tradesData.trades.length - nWins;
      const avgLoss = nLoss  ? Math.abs(tradesData.trades.filter(t=>t.pnl<=0).reduce((a,t)=>a+t.pnl,0)/nLoss) : 0;
      const exp     = tradesData.trades.length ? ((nWins/tradesData.trades.length*avgWin)-(nLoss/tradesData.trades.length*avgLoss)) : 0;
      claudeEl.textContent = [
        `🐦 Colibrí v3 — SMC+BB + Operador`,
        ``,
        `Backtest 365d | ${symbol}`,
        `  Trades    : ${tradesData.trades.length} (~${(tradesData.trades.length/12).toFixed(0)}/mes)`,
        `  WR        : ${wr}%  ${parseFloat(wr) >= 50 ? '✅' : '⚠️'}`,
        `  Avg win   : $${avgWin.toFixed(2)} | Avg loss: $${avgLoss.toFixed(2)}`,
        `  Expectancy: ${exp >= 0 ? '+' : ''}$${exp.toFixed(3)}/trade`,
        `  PnL total : ${pnlSign}$${totalPnl.toFixed(2)}`,
        ``,
        `Params: TP=1% · SL=1% · 5x · $20/trade`,
        `Operador: alerta a +0.4% → swap TP→TS(0.3%)`,
        ``,
        `Navegá trades con ← → para ver señales detector`,
      ].join('\n');
    } else if (claudeEl) {
      claudeEl.textContent = '— esperando decisión —';
    }
    buildChart(candles, tradesData);
  } catch (err) {
    detectorLabel.textContent = '❌ Error al cargar datos';
    detectorDot.className = 'w-2 h-2 rounded-full bg-red-500';
    console.error(err);
  }
}

// ─── Mantis ───────────────────────────────────────────────────────────────────

function buildMantisDetectorText(s: MantisSignal, sigNum: number): string {
  // ── v3 path ──────────────────────────────────────────────────────────────
  if (s.phase !== undefined) {
    const c1Active = (s.capa1_count ?? 0) > 0;
    const c1Conds  = [s.lower_highs && 'lower_highs', s.vol_balance && 'vol_balance',
                      s.weak_greens && 'weak_greens', s.tight_range && 'tight_range']
                      .filter(Boolean).join('+') || '—';
    const sl = s.dynamic_high ? (s.dynamic_high * 1.025).toFixed(4) : '?';
    const conf = [s.martillo && 'martillo', s.macd_neg && 'MACD↓', s.funding_hi && `fund_hi(${(s.funding * 100).toFixed(4)}%)`]
                  .filter(Boolean).join('  ') || 'ninguno';
    return [
      `MANTIS:DETECTOR v3  ${s.dt}`,
      `señal #${sigNum} — ${s.signal}  patrón=${s.pattern ?? '?'}  score_conf=${s.score_conf ?? 0}`,
      ``,
      `Capa 1: ${s.capa1_count}/4  [${c1Conds}]`,
      ``,
      `Capa 2 confirmación:`,
      `  ${s.martillo    ? '✓' : '✗'} martillo invertido`,
      `  ${s.macd_neg    ? '✓' : '✗'} MACD 1m negativo`,
      `  ${s.funding_hi  ? '✓' : '✗'} funding >0.13%  (${(s.funding * 100).toFixed(4)}%)`,
      ``,
      `dynamic_high : $${s.dynamic_high?.toFixed(4) ?? '?'}`,
      `SL sugerido  : $${sl}  (dynHigh × 1.025)`,
      ...(s.maxDown !== undefined ? [
        ``,
        `maxDown: ${s.maxDown?.toFixed(2)}%  maxUp: ${s.maxUp?.toFixed(2)}%  endPnl: ${((s.endPnl ?? 0) >= 0 ? '+' : '') + (s.endPnl ?? 0).toFixed(2)}%`,
      ] : []),
    ].join('\n');
  }

  // ── v2 path ──────────────────────────────────────────────────────────────
  const fundingMin = 0.03;
  const peakPts  = (s.peak_zone ?? 0) * 2;
  const fundPts  = s.funding < 0 ? -1 : s.funding > fundingMin ? 2 : 0;
  const volPts   = (s.vol_slope ?? 0) * 2;
  const redPts   = s.red2 ?? 0;

  const fundLine = fundPts === -1
    ? `[0/2] funding    VETO  ${(s.funding * 100).toFixed(4)}% ← negativo`
    : fundPts === 2
    ? `[2/2] funding    ✓  ${(s.funding * 100).toFixed(4)}% > 0.03%`
    : `[0/2] funding    ✗  ${(s.funding * 100).toFixed(4)}% < mín (0.03%)`;

  const divLine = s.divergence
    ? `[3/3] divergence ✓  Δrsi_1h=${s.rsi_delta != null ? s.rsi_delta.toFixed(1) : '?'}pts`
    : (s.rsi_15m ?? 0) > 72
    ? `[1/3] divergence ~  fallback RSI15m=${(s.rsi_15m ?? 0).toFixed(1)} > 72`
    : `[0/3] divergence ✗  RSI15m=${(s.rsi_15m ?? 0).toFixed(1)}, sin div`;

  return [
    `MANTIS:DETECTOR  ${s.dt}`,
    `señal #${sigNum} — ${s.signal}`,
    `score ${s.score}/10`,
    ``,
    `[${peakPts}/2] peak_zone  ${s.peak_zone ? '✓' : '✗'}  $${s.price.toFixed(4)} ${s.peak_zone ? '≥' : '<'} pump×0.92 ($${((s.pump_high ?? 0) * 0.92).toFixed(4)})`,
    fundLine,
    `[${volPts}/2] vol_slope  ${s.vol_slope ? '✓' : '✗'}  ${s.vol_slope ? 'volumen declinante' : 'sin declive'}`,
    `[${redPts}/1] red2       ${s.red2 ? '✓' : '✗'}  ${s.red2 ? '2 velas 15m rojas' : 'no hay 2 velas rojas'}`,
    divLine,
    ``,
    `RSI 1h: ${(s.rsi_1h ?? 0).toFixed(1)}  |  RSI 15m: ${(s.rsi_15m ?? 0).toFixed(1)}`,
    `pump_high: $${s.pump_high}  buf: ${s.buf_size}/20`,
  ].join('\n');
}

function buildMantisClaudeText(s: MantisSignal, sigNum: number): string {
  // ── v3 path ──────────────────────────────────────────────────────────────
  if (s.phase !== undefined) {
    if (s.signal === 'ENTRY_SIGNAL') {
      const sl   = s.dynamic_high ? (s.dynamic_high * 1.025).toFixed(4) : '?';
      const tp10 = (s.price * 0.90).toFixed(4);
      const tp20 = (s.price * 0.80).toFixed(4);
      const sym  = 'LABUSDT'; // TODO: parametrizar si se carga otro símbolo
      return [
        `ENTRY_SIGNAL v3 — patrón ${s.pattern}  score_conf=${s.score_conf}`,
        `✅ ENTRAR`,
        ``,
        `Dirección  : SHORT`,
        `Precio     : $${s.price.toFixed(4)}`,
        `SL estruct : $${sl}  (dynamic_high × 1.025)`,
        `TP 10%     : $${tp10}`,
        `TP 20%     : $${tp20}`,
        ``,
        `📋 Acciones Mantis:`,
        `→ pm2 delete mantis-${sym}`,
        `→ SHORT MARKET @ $${s.price.toFixed(4)}`,
        `→ AlgoOrder STOP_MARKET SL=$${sl}`,
        `→ pm2 start tp-watcher.cjs \\`,
        `     --name tp-watcher-${sym}`,
        ``,
        `⚠️  SL estructural = dynamic_high.`,
        `   Sizing por riesgo real, no % margen.`,
      ].join('\n');
    }
    // ALERT — evaluación manual
    return [
      `ALERT v3 — patrón ${s.pattern}  score_conf=${s.score_conf}`,
      `⚠️  EVALUAR (score_conf insuficiente para ENTRY_SIGNAL automático)`,
      ``,
      `Funding: ${(s.funding * 100).toFixed(4)}%`,
      `Capa 1:  ${s.capa1_count}/4`,
      ``,
      `→ Scanner continúa en PM2.`,
      `→ No entrar sin ENTRY_SIGNAL del scanner.`,
    ].join('\n');
  }

  // ── v2 path ──────────────────────────────────────────────────────────────
  if (s.signal === 'ENTRY_SIGNAL') {
    const sl   = ((s.pump_high ?? 0) * 1.025).toFixed(4);
    const tp10 = (s.price * 0.90).toFixed(4);
    const tp20 = (s.price * 0.80).toFixed(4);
    return [
      `ENTRY_SIGNAL — score ${s.score}/10`,
      `✅ ENTRAR`,
      ``,
      `Dirección  : SHORT`,
      `Precio     : $${s.price.toFixed(4)}`,
      `SL estruct : $${sl}  (pump_high × 1.025)`,
      `TP 10%     : $${tp10}`,
      `TP 20%     : $${tp20}`,
      ``,
      `📋 Acciones Mantis:`,
      `→ pm2 delete mantis-LABUSDT`,
      `→ SHORT MARKET @ $${s.price.toFixed(4)}`,
      `→ AlgoOrder STOP_MARKET SL=$${sl}`,
      `→ pm2 start tp-watcher.cjs \\`,
      `     --name tp-watcher-LABUSDT`,
      ``,
      `⚠️  SL estructural = pump real.`,
      `   Sizing por riesgo real, no % margen.`,
    ].join('\n');
  }
  const needed = 7 - (s.score ?? 0);
  const missing: string[] = [];
  if (!s.peak_zone) missing.push(`  ✗ peak_zone  (−2 pts)`);
  if (s.funding < 0) missing.push(`  ✗ funding    (VETADO)`);
  else if (s.funding <= 0.03) missing.push(`  ✗ funding    (−2 pts)`);
  if (!s.vol_slope) missing.push(`  ✗ vol_slope  (−2 pts)`);
  if (!s.red2) missing.push(`  ✗ red2       (−1 pt)`);
  if (!s.divergence && (s.rsi_15m ?? 0) <= 72) missing.push(`  ✗ divergence (−3 pts)`);
  return [
    `PARTIAL_SIGNAL — score ${s.score}/10`,
    `⚠️  ESPERAR (faltan ${needed} pt${needed !== 1 ? 's' : ''} para ≥7)`,
    ``,
    `Condiciones pendientes:`,
    ...missing,
    ``,
    `→ Scanner continúa en PM2.`,
    `→ No entrar con señal parcial.`,
    `   (Lección LABUSDT: entrada manual`,
    `    con score bajo → −$240)`,
  ].join('\n');
}

function showMantisSignal(idx: number) {
  if (!mantisSignals.length) return;
  mantisNavIdx = Math.max(0, Math.min(idx, mantisSignals.length - 1));
  const s      = mantisSignals[mantisNavIdx];
  const sigNum = mantisNavIdx + 1;
  const isEntry = s.signal === 'ENTRY_SIGNAL';

  const navLabel = document.getElementById('nav-label')!;
  const navDate  = document.getElementById('nav-date')!;
  const isAlert  = s.signal === 'ALERT';
  const scoreStr  = s.phase !== undefined
    ? `conf=${s.score_conf ?? 0}  pat=${s.pattern ?? '?'}`
    : `score=${s.score}/10`;
  const sigLabel  = isEntry ? '🔴 ENTRY' : isAlert ? '🟡 ALERT' : '🟡 PARTIAL';
  navLabel.innerHTML =
    `<span class="font-bold">#${sigNum}</span> ` +
    `<span class="${isEntry ? 'text-red-400' : 'text-yellow-400'}">${sigLabel}</span> ` +
    `<span class="text-gray-400">$${s.price.toFixed(4)}</span> ` +
    `<span class="text-gray-600">${scoreStr}</span>`;
  navDate.textContent = s.dt;

  const detectorHeader = document.getElementById('detector-header-label');
  if (detectorHeader) detectorHeader.textContent = 'MANTIS → DETECTOR → CLAUDE';
  document.getElementById('console-detector')!.textContent = buildMantisDetectorText(s, sigNum);
  document.getElementById('console-claude')!.textContent   = buildMantisClaudeText(s, sigNum);

  const dot    = document.getElementById('console-dot')!;
  const resDot = document.getElementById('response-dot')!;
  dot.className    = `w-2 h-2 rounded-full ${isEntry ? 'bg-red-400' : 'bg-yellow-400'}`;
  resDot.className = `w-2 h-2 rounded-full ${isEntry ? 'bg-red-400' : 'bg-yellow-400'}`;

  if (chart) {
    const from = (s.ts - 3600 * 4) as LightweightCharts.UTCTimestamp;
    const to   = (s.ts + 3600 * 4) as LightweightCharts.UTCTimestamp;
    chart.timeScale().setVisibleRange({ from, to });
  }
}

function buildMantisChart(candles: Candle[], signals: MantisSignal[]) {
  const container   = document.getElementById('chart-container')!;
  const placeholder = document.getElementById('chart-placeholder');
  if (placeholder) placeholder.remove();
  if (chart) { chart.remove(); chart = null; }
  mantisMarkersHandle = null;
  allTrades = [];

  const filteredSigs = signals.filter(s =>
    (!dateFrom || s.ts >= dateFrom) &&
    (!dateTo   || s.ts <= dateTo)
  );
  mantisSignals = filteredSigs;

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
      timeFormatter: (t: number) => new Date(t * 1000).toLocaleString('es-AR', { dateStyle: 'short', timeStyle: 'short' }),
      priceFormatter: (p: number) => `$${p.toLocaleString('de-DE', { minimumFractionDigits: 3, maximumFractionDigits: 5 })}`,
    },
    autoSize: true,
  });
  chart.priceScale('right').applyOptions({ scaleMargins: { top: 0.08, bottom: 0.16 } });

  const candleSeries = chart.addSeries(LightweightCharts.CandlestickSeries, {
    upColor: '#26a69a', downColor: '#ef5350',
    borderUpColor: '#26a69a', borderDownColor: '#ef5350',
    wickUpColor: '#26a69a', wickDownColor: '#ef5350',
  });
  candleSeriesRef = candleSeries;

  const chartCandles = candles.filter(c =>
    (!dateFrom || c.timestamp >= dateFrom) &&
    (!dateTo   || c.timestamp <= dateTo)
  );
  const displayCandles = chartCandles.length ? chartCandles : candles;
  candleSeries.setData(displayCandles.map(c => ({
    time: c.timestamp as LightweightCharts.UTCTimestamp,
    open: c.open, high: c.high, low: c.low, close: c.close,
  })));

  // reference line: pump_high (v2) or first dynamic_high (v3)
  const isV3Signals = signals.length > 0 && signals[0].phase !== undefined;
  if (!isV3Signals && signals.length && signals[0].pump_high) {
    const ph = signals[0].pump_high;
    const phLine = chart.addSeries(LightweightCharts.LineSeries, {
      color: 'rgba(239,68,68,0.45)', lineWidth: 1,
      lineStyle: LightweightCharts.LineStyle.Dashed,
      priceLineVisible: false, lastValueVisible: true,
      crosshairMarkerVisible: false, title: `pump $${ph}`,
    });
    phLine.setData(displayCandles.map(c => ({
      time: c.timestamp as LightweightCharts.UTCTimestamp, value: ph,
    })));
  }

  // Signal markers
  const markers: LightweightCharts.SeriesMarker<LightweightCharts.Time>[] = [];
  filteredSigs.forEach((s, i) => {
    const isEntry = s.signal === 'ENTRY_SIGNAL';
    const isAlert = s.signal === 'ALERT';
    const isV3    = s.phase !== undefined;
    const scoreLabel = isV3
      ? `pat=${s.pattern ?? '?'} conf=${s.score_conf ?? 0}`
      : `score=${s.score}/10`;
    markers.push({
      time: s.ts as LightweightCharts.UTCTimestamp,
      position: 'aboveBar',
      color: isEntry ? '#ef4444' : '#f59e0b',
      shape: isEntry ? 'arrowDown' : 'circle',
      size: (isEntry || isAlert) ? 1 : 0,
      text: isEntry
        ? `#${i + 1} SIGNAL $${s.price.toFixed(4)} ${scoreLabel}`
        : `#${i + 1} ${isAlert ? 'ALERT' : 'PARTIAL'} $${s.price.toFixed(4)} ${scoreLabel}`,
    });
  });
  if (markers.length && candleSeriesRef) {
    mantisMarkersHandle = LightweightCharts.createSeriesMarkers(candleSeriesRef, markers);
  }

  // Stats bar
  const statsBar = document.getElementById('stats-bar')!;
  const nEntry   = filteredSigs.filter(s => s.signal === 'ENTRY_SIGNAL').length;
  const nPartial = filteredSigs.filter(s => s.signal === 'PARTIAL_SIGNAL').length;
  if (filteredSigs.length) {
    statsBar.style.display = 'flex';
    const isV3Chart = signals.length > 0 && signals[0].phase !== undefined;
    const nAlert    = filteredSigs.filter(s => s.signal === 'ALERT').length;
    const rightInfo = isV3Chart
      ? `<span class="text-gray-500 text-xs">c0-min-funding: <b class="text-yellow-400">0.13%</b></span>`
      : `<span class="text-gray-500 text-xs">pump_high: <b class="text-red-400">$${signals[0]?.pump_high}</b></span>`;
    const countInfo = isV3Chart
      ? `<b class="text-red-400">${nEntry}</b> ENTRY · <b class="text-yellow-400">${nAlert}</b> ALERT`
      : `<b class="text-red-400">${nEntry}</b> ENTRY · <b class="text-yellow-400">${nPartial}</b> PARTIAL`;
    statsBar.innerHTML =
      `<span>🦗 <b>${filteredSigs.length}</b> señales · ${countInfo}</span>` +
      rightInfo +
      `<span class="text-gray-500 text-xs">← → teclado para navegar</span>`;
  } else {
    statsBar.style.display = 'none';
  }

  const navEl = document.getElementById('trade-nav')!;
  if (filteredSigs.length) {
    navEl.style.display = 'flex';
    navEl.style.alignItems = 'center';
    showMantisSignal(0);
  } else {
    navEl.style.display = 'none';
    document.getElementById('console-detector')!.textContent = '— sin señales en el rango —';
    document.getElementById('console-claude')!.textContent = '— sin decisiones —';
  }
  document.getElementById('operations-container')!.innerHTML = '';

  chart.timeScale().fitContent();
  const ro = new ResizeObserver(entries => {
    if (!entries.length || !entries[0].contentRect.width) return;
    chart?.applyOptions({ width: entries[0].contentRect.width, height: entries[0].contentRect.height });
  });
  ro.observe(container);
}

async function loadMantis(symbol: string) {
  const detectorLabel = document.getElementById('detector-label')!;
  const detectorDot   = document.getElementById('detector-dot')!;
  detectorLabel.textContent = 'Cargando Mantis...';
  const candleFile = `/pilar2/mantis-${symbol}-1m-candles.csv`;
  const signalFile = currentMantisType === 'B'
    ? `/pilar2/mantis-${symbol}-backtest-B.csv`
    : `/pilar2/mantis-${symbol}-v3-backtest.csv`;
  try {
    const [candleRes, signalRes] = await Promise.all([fetch(candleFile), fetch(signalFile)]);
    if (!candleRes.ok || !signalRes.ok) {
      detectorLabel.textContent = `⚠️ Sin datos para ${symbol} — ejecutar mantis-backtest-v3.cjs primero`;
      detectorDot.className = 'w-2 h-2 rounded-full bg-yellow-500';
      return;
    }
    const [candleText, signalText] = await Promise.all([candleRes.text(), signalRes.text()]);
    const candles = parseCandleCSV(candleText);
    const allRows = parseMantisCSV(signalText);
    // v3: mostrar solo ENTRY_SIGNAL y ALERT en la nav; v2: excluir TICK
    const isV3 = allRows.length > 0 && allRows[0].phase !== undefined;
    mantisAllSignals  = isV3
      ? allRows.filter(s => s.signal === 'ENTRY_SIGNAL' || s.signal === 'ALERT')
      : allRows.filter(s => s.signal !== 'TICK');
    lastMantisCandles = candles;
    const nEntry  = mantisAllSignals.filter(s => s.signal === 'ENTRY_SIGNAL').length;
    const nOther  = mantisAllSignals.filter(s => s.signal !== 'ENTRY_SIGNAL').length;
    const otherLabel = isV3 ? 'ALERT' : 'PARTIAL';
    detectorLabel.textContent = `🦗 ${symbol} · ${nEntry} ENTRY · ${nOther} ${otherLabel}`;
    detectorDot.className = 'w-2 h-2 rounded-full bg-red-400';
    buildMantisChart(candles, mantisAllSignals);
  } catch (err) {
    detectorLabel.textContent = '❌ Error al cargar datos Mantis';
    detectorDot.className = 'w-2 h-2 rounded-full bg-red-500';
    console.error(err);
  }
}

// ─── Init ─────────────────────────────────────────────────────────────────────

document.addEventListener('DOMContentLoaded', () => {
  // Capas
  document.querySelectorAll<HTMLButtonElement>('[data-layer]').forEach(btn => {
    btn.addEventListener('click', () => {
      const layer = btn.dataset.layer as LayerKey;
      vis[layer] = !vis[layer];
      applyVisibility();
    });
  });

  // Navigator < >
  document.getElementById('nav-prev')?.addEventListener('click', () => {
    if (currentStrategy === 'mantis') showMantisSignal(mantisNavIdx - 1);
    else showStep(navStep - 1);
  });
  document.getElementById('nav-next')?.addEventListener('click', () => {
    if (currentStrategy === 'mantis') showMantisSignal(mantisNavIdx + 1);
    else showStep(navStep + 1);
  });

  // Teclado: flecha izquierda / derecha
  document.addEventListener('keydown', e => {
    if (e.key === 'ArrowLeft')  currentStrategy === 'mantis' ? showMantisSignal(mantisNavIdx - 1) : showStep(navStep - 1);
    if (e.key === 'ArrowRight') currentStrategy === 'mantis' ? showMantisSignal(mantisNavIdx + 1) : showStep(navStep + 1);
  });

  // Leverage buttons
  document.querySelectorAll<HTMLButtonElement>('.lev-btn').forEach(btn => {
    btn.addEventListener('click', () => {
      activeLeverage = parseInt(btn.dataset.lev!);
      localStorage.setItem('colibri_leverage', String(activeLeverage));
      document.querySelectorAll<HTMLButtonElement>('.lev-btn').forEach(b => {
        const active = b === btn;
        b.classList.toggle('border-indigo-500', active);
        b.classList.toggle('text-indigo-300', active);
        b.classList.toggle('bg-indigo-900/40', active);
        b.classList.toggle('border-gray-700', !active);
        b.classList.toggle('text-gray-500', !active);
      });
      // Refrescar stats y navigator con nuevo leverage
      applyVisibility();
      if (navTrades.length) showStep(navStep);
    });
  });

  // Capital por operación (escala el PnL)
  const capInput = document.getElementById('capital-input') as HTMLInputElement;
  capInput?.addEventListener('change', () => {
    const val = parseFloat(capInput.value);
    if (val > 0) { activeCapPerOp = val; localStorage.setItem('colibri_capital', String(val)); applyVisibility(); if (navTrades.length) showStep(navStep); }
  });

  // ── Helpers de sincronización UI ────────────────────────────────────────────

  // Muestra/oculta botones de capa según la estrategia activa
  function syncLayerButtons(_strategy: 'halcon' | 'colibri') {
    // Colibrí SMC+BB: mostrar OB+CHoCH y TS, ocultar VWAP
    const vwapBtn = document.querySelector<HTMLElement>('[data-layer="vwap"]');
    if (vwapBtn) vwapBtn.style.display = 'none';
    vis.vwap = false;
    updateButtons();
  }

  function syncStrategyUI(strategy: 'halcon' | 'colibri' | 'mantis') {
    document.querySelectorAll<HTMLButtonElement>('.strategy-btn').forEach(b => {
      const active = b.dataset.strategy === strategy;
      b.classList.toggle('bg-indigo-800', active);
      b.classList.toggle('text-indigo-200', active);
      b.classList.toggle('bg-gray-800', !active);
      b.classList.toggle('text-gray-500', !active);
    });
    const colibriPanel = document.getElementById('colibri-modes');
    if (colibriPanel) colibriPanel.style.display = 'none'; // sin sub-modos
    const sourceToggle = document.getElementById('colibri-source-toggle');
    if (sourceToggle) sourceToggle.style.display = strategy === 'colibri' ? 'flex' : 'none';
    const mantisTypePanel = document.getElementById('mantis-types');
    if (mantisTypePanel) mantisTypePanel.style.display = strategy === 'mantis' ? 'flex' : 'none';
    // Colibrí: defaults 5x leverage, $20/trade, $100 total
    if (strategy === 'colibri') {
      const defaultLev = parseFloat(localStorage.getItem('colibri_leverage') ?? '5') || 5;
      activeLeverage = defaultLev;
      document.querySelectorAll<HTMLButtonElement>('.lev-btn').forEach(b => {
        const on = parseInt(b.dataset.lev!) === defaultLev;
        b.classList.toggle('border-indigo-500', on); b.classList.toggle('text-indigo-300', on); b.classList.toggle('bg-indigo-900/40', on);
        b.classList.toggle('border-gray-700', !on); b.classList.toggle('text-gray-500', !on); b.classList.toggle('bg-indigo-900/40', !on);
        b.dataset.active = on ? '1' : '0';
      });
      const capInput = document.getElementById('capital-input') as HTMLInputElement;
      if (capInput) { const saved = parseFloat(localStorage.getItem('colibri_capital') ?? '20') || 20; capInput.value = String(saved); activeCapPerOp = saved; }
    }
    const smartSub = document.getElementById('smart-sub');
    if (smartSub) smartSub.style.display = strategy === 'mantis' ? 'none' : '';
    const labelEl = document.querySelector<HTMLElement>('#strategy-label span');
    if (labelEl) {
      if (strategy === 'mantis') {
        labelEl.textContent = currentMantisType === 'B'
          ? '1m · SHORT · Tipo B funding exhaustion · backtest-B'
          : '1m · SHORT · Tipo A pump extremo · scanner v3';
      } else {
        labelEl.textContent = strategy === 'colibri'
          ? 'señal 15m · sim 1m · BB+SMC · score ≥6 · TP=1% SL=1% · 5x · Operador'
          : '1h · SHORT + LONG · Detector v2 + Claude en el loop';
      }
    }
    const tfBtn = document.querySelector<HTMLButtonElement>('.tf-btn');
    if (tfBtn) tfBtn.textContent = strategy === 'halcon' ? '1h' : '15m';
    if (strategy !== 'mantis') syncLayerButtons(strategy);
  }

  // Strategy sub-buttons
  document.querySelectorAll<HTMLButtonElement>('.strategy-btn').forEach(btn => {
    btn.addEventListener('click', () => {
      const strategy = btn.dataset.strategy as 'halcon' | 'colibri' | 'mantis';
      if (strategy === currentStrategy) return;
      currentStrategy = strategy;
      sessionStorage.setItem('smart-strategy', strategy);
      syncStrategyUI(strategy);
      if (strategy === 'mantis') {
        const symSelect = document.getElementById('symbol-select') as HTMLSelectElement;
        const symbol = symSelect?.value || 'LABUSDT';
        loadMantis(symbol);
      } else {
        const symbol = (document.getElementById('symbol-select') as HTMLSelectElement).value;
        loadData(symbol, strategy);
      }
    });
  });

  // Colibrí source toggle (Backtest / Producción)
  function syncSourceUI(source: 'backtest' | 'live' | 'sim') {
    document.querySelectorAll<HTMLButtonElement>('.source-btn').forEach(b => {
      const active = b.dataset.source === source;
      b.classList.toggle('bg-indigo-900',  active && source === 'backtest');
      b.classList.toggle('text-indigo-200', active && source === 'backtest');
      b.classList.toggle('bg-emerald-900',  active && source === 'live');
      b.classList.toggle('text-emerald-200', active && source === 'live');
      b.classList.toggle('bg-violet-900',   active && source === 'sim');
      b.classList.toggle('text-violet-200', active && source === 'sim');
      b.classList.toggle('bg-gray-800',   !active);
      b.classList.toggle('text-gray-500', !active);
    });
  }

  document.querySelectorAll<HTMLButtonElement>('.source-btn').forEach(btn => {
    btn.addEventListener('click', () => {
      const source = btn.dataset.source as 'backtest' | 'live' | 'sim';
      if (source === currentColibriSource) return;
      currentColibriSource = source;
      sessionStorage.setItem('colibri-source', source);
      syncSourceUI(source);
      const symbol = (document.getElementById('symbol-select') as HTMLSelectElement).value;
      loadData(symbol, 'colibri');
    });
  });
  syncSourceUI(currentColibriSource);

  // Colibrí mode sub-buttons — vacío, sin sub-modos activos
  document.querySelectorAll<HTMLButtonElement>('.colibri-mode-btn').forEach(btn => {
    btn.addEventListener('click', () => {
      const mode = btn.dataset.mode;
      if (!mode) return;
      syncStrategyUI(currentStrategy); // actualiza el label
      const symbol = (document.getElementById('symbol-select') as HTMLSelectElement).value;
      loadData(symbol, 'colibri', mode);
    });
  });

  // Mantis type sub-buttons (A / B)
  function syncMantisTypeUI(type: 'A' | 'B') {
    document.querySelectorAll<HTMLButtonElement>('.mantis-type-btn').forEach(b => {
      const active = b.dataset.mtype === type;
      b.classList.toggle('bg-red-900',  active);
      b.classList.toggle('text-red-200', active);
      b.classList.toggle('bg-gray-800', !active);
      b.classList.toggle('text-gray-500', !active);
    });
    const labelEl = document.querySelector<HTMLElement>('#strategy-label span');
    if (labelEl && currentStrategy === 'mantis') {
      labelEl.textContent = type === 'B'
        ? '1m · SHORT · Tipo B funding exhaustion · backtest-B'
        : '1m · SHORT · Tipo A pump extremo · scanner v3';
    }
  }

  document.querySelectorAll<HTMLButtonElement>('.mantis-type-btn').forEach(btn => {
    btn.addEventListener('click', () => {
      const type = btn.dataset.mtype as 'A' | 'B';
      if (type === currentMantisType) return;
      currentMantisType = type;
      sessionStorage.setItem('smart-mantis-type', type);
      syncMantisTypeUI(type);
      const symbol = (document.getElementById('symbol-select') as HTMLSelectElement).value;
      loadMantis(symbol);
    });
  });

  // Symbol select
  document.getElementById('symbol-select')?.addEventListener('change', e => {
    const symbol = (e.target as HTMLSelectElement).value;
    if (currentStrategy === 'mantis') {
      loadMantis(symbol);
    } else {
      loadData(symbol);
    }
  });

  // Date range filter
  function applyDateFilter() {
    const fromVal = (document.getElementById('date-from') as HTMLInputElement).value;
    const toVal   = (document.getElementById('date-to')   as HTMLInputElement).value;
    dateFrom = fromVal ? new Date(fromVal).getTime() / 1000 : null;
    dateTo   = toVal   ? (new Date(toVal).getTime() / 1000 + 86399) : null;
    if (currentStrategy === 'mantis') {
      if (lastMantisCandles.length) buildMantisChart(lastMantisCandles, mantisAllSignals);
    } else if (lastData && lastCandles.length) {
      buildChart(lastCandles, lastData);
    }
  }

  document.getElementById('date-apply')?.addEventListener('click', applyDateFilter);
  document.getElementById('date-reset')?.addEventListener('click', () => {
    (document.getElementById('date-from') as HTMLInputElement).value = '';
    (document.getElementById('date-to')   as HTMLInputElement).value = '';
    dateFrom = null; dateTo = null;
    if (currentStrategy === 'mantis') {
      if (lastMantisCandles.length) buildMantisChart(lastMantisCandles, mantisAllSignals);
    } else if (lastData && lastCandles.length) {
      buildChart(lastCandles, lastData);
    }
  });

  syncStrategyUI(currentStrategy);
  syncMantisTypeUI(currentMantisType);
  syncSourceUI(currentColibriSource);

  updateButtons();
  if (currentStrategy === 'mantis') {
    const symSelect = document.getElementById('symbol-select') as HTMLSelectElement;
    const symbol = symSelect?.value || 'LABUSDT';
    loadMantis(symbol);
  } else {
    loadData('SOLUSDT', currentStrategy, currentColibriMode);
  }
});

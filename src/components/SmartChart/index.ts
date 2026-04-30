import * as LightweightCharts from 'lightweight-charts';
import { createGrid, type GridOptions } from 'ag-grid-community';
import { AG_GRID_LOCALE_ES } from '@ag-grid-community/locale';

// ─── Tipos ────────────────────────────────────────────────────────────────────

interface Candle {
  timestamp: number; open: number; high: number; low: number; close: number; volume: number;
  bb4_upper: number | null; bb4_lower: number | null;
  bb20_upper: number | null; bb20_lower: number | null;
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
}

interface OrderBlock  { high: number; low: number; bias: 'BULLISH'|'BEARISH'; ts: number; invalidatedAt: number|null; }
interface StructureBreak { type: 'BOS'|'CHoCH'; direction: 'BULLISH'|'BEARISH'; price: number; ts: number; }

interface SmartFile {
  symbol: string; generatedAt: number;
  params: { tp: number; sl: number; leverage: number; capital: number };
  trades: SmartTrade[];
  orderBlocks: OrderBlock[];
  structureBreaks: StructureBreak[];
}

// ─── CSV parser ───────────────────────────────────────────────────────────────

function parseCandleCSV(text: string): Candle[] {
  return text.trim().split('\n').slice(1).map(line => {
    const [ts, o, h, l, c, v, bb4u, bb4l, bb20u, bb20l] = line.split(',');
    const num = (s: string) => s === '' || s == null ? null : Number(s);
    return {
      timestamp: Math.floor(Number(ts) / 1000),
      open: Number(o), high: Number(h), low: Number(l), close: Number(c), volume: Number(v),
      bb4_upper: num(bb4u), bb4_lower: num(bb4l),
      bb20_upper: num(bb20u), bb20_lower: num(bb20l),
    };
  });
}

function fmtDate(ts: number) {
  return new Date(ts * 1000).toLocaleString('es-AR', { dateStyle: 'short', timeStyle: 'short' });
}

// ─── Estado global ────────────────────────────────────────────────────────────

let chart: LightweightCharts.IChartApi | null = null;
let candleSeriesRef: LightweightCharts.ISeriesApi<'Candlestick'> | null = null;
let markersHandle: any = null;
let bbSeriesAll: LightweightCharts.ISeriesApi<any>[] = [];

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

type LayerKey = 'entries-short' | 'entries-long' | 'tp' | 'sl' | 'max' | 'ts' | 'structure' | 'bb' | 'signals';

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
};

let allTrades: SmartTrade[] = [];
let navTrades: SmartTrade[] = [];
let navStep       = 0;
let baseLeverage  = 7;
let activeLeverage = 7;
let baseCapital   = 200;  // capital por operación del backtest
let activeCapital = 1000; // capital total UI (informativo)
let activeCapPerOp = 100; // capital por operación UI (escala el PnL)
let dateFrom: number | null = null;
let dateTo:   number | null = null;
let lastCandles: Candle[] = [];
let lastData: SmartFile | null = null;
let currentStrategy: 'halcon' | 'colibri' =
  (sessionStorage.getItem('smart-strategy') as 'halcon' | 'colibri') ?? 'halcon';
let currentColibriMode: 'simple' | 'multi' =
  (sessionStorage.getItem('smart-colibri-mode') as 'simple' | 'multi') ?? 'simple';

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
  const capScale = currentColibriMode === 'multi' ? activeCapPerOp : activeCapital;
  return rawPnl * (activeLeverage / baseLeverage) * (capScale / baseCapital);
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
      ? `\nEl setup BB+SMC respondió según lo esperado.\nSL nunca fue amenazado.`
      : t.result === 'SL'
      ? `\nEl precio no respetó la estructura.\nSL ejecutado al toque del nivel.`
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
  const gridOptions: GridOptions = {
    theme: 'legacy', rowData: trades, localeText: AG_GRID_LOCALE_ES, domLayout: 'autoHeight',
    columnDefs: [
      { field: 'id', headerName: '#', width: 55, sortable: true },
      { field: 'direction', headerName: 'Lado', width: 80,
        cellStyle: (p: any) => ({ color: p.value === 'LONG' ? '#34d399' : '#22d3ee', fontWeight: '600' }) },
      { field: 'smcDetail', headerName: 'SMC', width: 150 },
      { field: 'entryTime', headerName: 'Entrada', valueFormatter: (p: any) => fmtDate(p.value), width: 135, sortable: true },
      { field: 'entryPrice', headerName: 'P. Entrada', valueFormatter: (p: any) => `$${p.value?.toFixed(3)}`, width: 110 },
      { field: 'tpPrice', headerName: 'TP', valueFormatter: (p: any) => p.value ? `$${p.value?.toFixed(3)}` : '—', width: 100 },
      { field: 'slPrice', headerName: 'SL', valueFormatter: (p: any) => `$${p.value?.toFixed(3)}`, width: 100 },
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

  // Señales — todas las notificaciones del detector (ENTRAR + SKIP + ESPERAR)
  for (const t of data.trades) {
    if (dateFrom && t.entryTime < dateFrom) continue;
    if (dateTo   && t.entryTime > dateTo)   continue;
    const dec = t.claudeDecision;
    const isShort = t.direction === 'SHORT';
    // ENTRAR: diamante blanco | SKIP: círculo gris | ESPERAR: círculo amarillo | sin decisión: círculo gris claro
    const color  = dec === 'ENTRAR'  ? '#facc15'
                 : dec === 'SKIP'    ? '#6b7280'
                 : dec === 'ESPERAR' ? '#f59e0b'
                 : '#9ca3af';
    const shape: LightweightCharts.SeriesMarkerShape =
      dec === 'ENTRAR' ? 'circle' : 'circle';
    const label  = dec === 'ENTRAR'  ? `✅ #${t.id} ${t.direction}`
                 : dec === 'SKIP'    ? `⊘ SKIP #${t.id} ${t.direction}`
                 : dec === 'ESPERAR' ? `⏳ WAIT #${t.id} ${t.direction}`
                 : `◉ #${t.id} ${t.direction}`;
    markersSignals.push({
      time: t.entryTime as LightweightCharts.UTCTimestamp,
      position: isShort ? 'aboveBar' : 'belowBar',
      color, shape, size: dec === 'ENTRAR' ? 1 : 0,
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

// ─── Carga de datos ───────────────────────────────────────────────────────────

async function loadData(symbol: string, strategy = currentStrategy, colibriMode = currentColibriMode) {
  const detectorLabel = document.getElementById('detector-label')!;
  const detectorDot   = document.getElementById('detector-dot')!;
  detectorLabel.textContent = 'Cargando...';
  const candleFile = strategy === 'colibri'
    ? `/pilar2/smcbb-${symbol}-15m-candles.csv`
    : `/pilar2/smcbb-${symbol}-1h-candles.csv`;
  const tradesFile = strategy === 'colibri'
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
    activeLeverage = baseLeverage;
    baseCapital    = rawData.params?.capital  ?? 200;
    // Capital por operación: inicializar desde el archivo si el usuario no lo cambió
    activeCapPerOp = baseCapital;
    const capPerOpEl = document.getElementById('capital-per-op') as HTMLInputElement;
    if (capPerOpEl) capPerOpEl.value = String(activeCapPerOp);
    // Sincronizar input de capital total con el valor activo
    const capInput = document.getElementById('capital-input') as HTMLInputElement;
    if (capInput) capInput.value = String(activeCapital);
    // Mostrar % inicial
    const pctEl = document.getElementById('cap-per-op-pct');
    if (pctEl && activeCapital > 0) pctEl.textContent = `(${(activeCapPerOp/activeCapital*100).toFixed(0)}%)`;
    // Sincronizar botón activo con el leverage del JSON
    document.querySelectorAll<HTMLButtonElement>('.lev-btn').forEach(b => {
      const match = parseInt(b.dataset.lev!) === baseLeverage;
      b.classList.toggle('border-indigo-500', match);
      b.classList.toggle('text-indigo-300', match);
      b.classList.toggle('bg-indigo-900/40', match);
      b.classList.toggle('border-gray-700', !match);
      b.classList.toggle('text-gray-500', !match);
    });

    // Normalizar: agregar campos opcionales si no existen (compatibilidad con export V1)
    const tradesData: SmartFile = {
      ...rawData,
      trades: (rawData.trades as any[]).map((t: any) => ({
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
    detectorLabel.textContent =
      `${tradesData.trades.length} trades · ${nShort} SHORT · ${nLong} LONG · ` +
      `generado ${new Date(tradesData.generatedAt).toLocaleDateString('es-AR')}`;
    detectorDot.className = 'w-2 h-2 rounded-full bg-emerald-400';
    lastCandles = candles;
    lastData    = tradesData;
    buildChart(candles, tradesData);
  } catch (err) {
    detectorLabel.textContent = '❌ Error al cargar datos';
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
  document.getElementById('nav-prev')?.addEventListener('click', () => showStep(navStep - 1));
  document.getElementById('nav-next')?.addEventListener('click', () => showStep(navStep + 1));

  // Teclado: flecha izquierda / derecha
  document.addEventListener('keydown', e => {
    if (e.key === 'ArrowLeft')  showStep(navStep - 1);
    if (e.key === 'ArrowRight') showStep(navStep + 1);
  });

  // Leverage buttons
  document.querySelectorAll<HTMLButtonElement>('.lev-btn').forEach(btn => {
    btn.addEventListener('click', () => {
      activeLeverage = parseInt(btn.dataset.lev!);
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

  function updateCapPct() {
    const pctEl = document.getElementById('cap-per-op-pct');
    if (pctEl && activeCapital > 0) {
      const pct = (activeCapPerOp / activeCapital * 100).toFixed(0);
      pctEl.textContent = `(${pct}%)`;
    }
  }

  // Capital total (informativo, actualiza el %)
  const capInput = document.getElementById('capital-input') as HTMLInputElement;
  capInput?.addEventListener('change', () => {
    const val = parseFloat(capInput.value);
    if (val > 0) { activeCapital = val; updateCapPct(); applyVisibility(); if (navTrades.length) showStep(navStep); }
  });

  // Capital por operación (escala el PnL)
  const capPerOpInput = document.getElementById('capital-per-op') as HTMLInputElement;
  capPerOpInput?.addEventListener('change', () => {
    const val = parseFloat(capPerOpInput.value);
    if (val > 0) { activeCapPerOp = val; updateCapPct(); applyVisibility(); if (navTrades.length) showStep(navStep); }
  });

  // ── Helpers de sincronización UI ────────────────────────────────────────────
  function syncStrategyUI(strategy: 'halcon' | 'colibri') {
    document.querySelectorAll<HTMLButtonElement>('.strategy-btn').forEach(b => {
      const active = b.dataset.strategy === strategy;
      b.classList.toggle('bg-indigo-800', active);
      b.classList.toggle('text-indigo-200', active);
      b.classList.toggle('bg-gray-800', !active);
      b.classList.toggle('text-gray-500', !active);
    });
    const colibriPanel = document.getElementById('colibri-modes')!;
    colibriPanel.style.display = strategy === 'colibri' ? 'flex' : 'none';
    const capPerOpWrap = document.getElementById('cap-per-op-wrap');
    if (capPerOpWrap) capPerOpWrap.style.display = (strategy === 'colibri' && currentColibriMode === 'multi') ? 'flex' : 'none';
    const labelEl = document.querySelector<HTMLElement>('#strategy-label span');
    if (labelEl) {
      labelEl.textContent = strategy === 'colibri'
        ? (currentColibriMode === 'multi'
            ? '15m · SHORT · Múltiple · Detector v2 + Claude en el loop'
            : '15m · SHORT · Simple · Detector v2 + Claude en el loop')
        : '1h · SHORT + LONG · Detector v2 + Claude en el loop';
    }
    const tfBtn = document.querySelector<HTMLButtonElement>('.tf-btn');
    if (tfBtn) tfBtn.textContent = strategy === 'colibri' ? '15m' : '1h';
  }

  function syncColibriModeUI(mode: 'simple' | 'multi') {
    document.querySelectorAll<HTMLButtonElement>('.colibri-mode-btn').forEach(b => {
      const active = b.dataset.mode === mode;
      b.classList.toggle('bg-teal-800',   active);
      b.classList.toggle('text-teal-200', active);
      b.classList.toggle('bg-gray-800',   !active);
      b.classList.toggle('text-gray-500', !active);
    });
    const capPerOpWrap = document.getElementById('cap-per-op-wrap');
    if (capPerOpWrap) capPerOpWrap.style.display = (mode === 'multi' && currentStrategy === 'colibri') ? 'flex' : 'none';
  }

  // Strategy sub-buttons
  document.querySelectorAll<HTMLButtonElement>('.strategy-btn').forEach(btn => {
    btn.addEventListener('click', () => {
      const strategy = btn.dataset.strategy as 'halcon' | 'colibri';
      if (strategy === currentStrategy) return;
      currentStrategy = strategy;
      sessionStorage.setItem('smart-strategy', strategy);
      syncStrategyUI(strategy);
      const symbol = (document.getElementById('symbol-select') as HTMLSelectElement).value;
      loadData(symbol, strategy);
    });
  });

  // Colibrí mode sub-buttons (Simple / Múltiple)
  document.querySelectorAll<HTMLButtonElement>('.colibri-mode-btn').forEach(btn => {
    btn.addEventListener('click', () => {
      const mode = btn.dataset.mode as 'simple' | 'multi';
      if (mode === currentColibriMode) return;
      currentColibriMode = mode;
      sessionStorage.setItem('smart-colibri-mode', mode);
      syncColibriModeUI(mode);
      syncStrategyUI(currentStrategy); // actualiza el label
      const symbol = (document.getElementById('symbol-select') as HTMLSelectElement).value;
      loadData(symbol, 'colibri', mode);
    });
  });

  // Symbol select
  document.getElementById('symbol-select')?.addEventListener('change', e => {
    const symbol = (e.target as HTMLSelectElement).value;
    loadData(symbol);
  });

  // Date range filter
  function applyDateFilter() {
    const fromVal = (document.getElementById('date-from') as HTMLInputElement).value;
    const toVal   = (document.getElementById('date-to')   as HTMLInputElement).value;
    dateFrom = fromVal ? new Date(fromVal).getTime() / 1000 : null;
    dateTo   = toVal   ? (new Date(toVal).getTime() / 1000 + 86399) : null;
    if (lastData && lastCandles.length) buildChart(lastCandles, lastData);
  }

  document.getElementById('date-apply')?.addEventListener('click', applyDateFilter);
  document.getElementById('date-reset')?.addEventListener('click', () => {
    (document.getElementById('date-from') as HTMLInputElement).value = '';
    (document.getElementById('date-to')   as HTMLInputElement).value = '';
    dateFrom = null; dateTo = null;
    if (lastData && lastCandles.length) buildChart(lastCandles, lastData);
  });

  syncStrategyUI(currentStrategy);
  syncColibriModeUI(currentColibriMode);

  updateButtons();
  loadData('SOLUSDT', currentStrategy, currentColibriMode);
});

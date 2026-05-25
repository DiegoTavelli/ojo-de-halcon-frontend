import * as LightweightCharts from 'lightweight-charts';
import { createGrid, type GridOptions } from 'ag-grid-community';
import { AG_GRID_LOCALE_ES } from '@ag-grid-community/locale';

// ─── Tipos ────────────────────────────────────────────────────────────────────

interface Candle {
  timestamp: number; open: number; high: number; low: number; close: number; volume: number;
  bb4_upper: number | null; bb4_lower: number | null;
  bb20_upper: number | null; bb20_lower: number | null;
}

interface Trade {
  id: number; direction: 'SHORT' | 'LONG'; bias: string; smcDetail: string;
  entryTime: number; entryPrice: number; exitTime: number; exitPrice: number;
  tpPrice: number; slPrice: number; result: 'TP' | 'SL' | 'TS' | 'MAX_TIME';
  pnl: number; win: boolean;
}

interface OrderBlock {
  high: number; low: number; bias: 'BULLISH' | 'BEARISH';
  ts: number; invalidatedAt: number | null;
}

interface StructureBreak {
  type: 'BOS' | 'CHoCH'; direction: 'BULLISH' | 'BEARISH'; price: number; ts: number;
}

interface TradesFile {
  symbol: string; generatedAt: number;
  params: { tp: number; sl: number; leverage: number; capital: number };
  trades: Trade[];
  orderBlocks: OrderBlock[];
  structureBreaks: StructureBreak[];
}

// ─── CSV parser ───────────────────────────────────────────────────────────────

function parseCandleCSV(text: string): Candle[] {
  const lines = text.trim().split('\n');
  return lines.slice(1).map(line => {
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

// ─── Tabla AG-Grid ────────────────────────────────────────────────────────────

function buildTable(trades: Trade[]) {
  const gridDiv = document.getElementById('operations-container')!;
  gridDiv.innerHTML = '';
  if (!trades.length) return;
  const gridOptions: GridOptions = {
    theme: 'legacy', rowData: trades, localeText: AG_GRID_LOCALE_ES, domLayout: 'autoHeight',
    columnDefs: [
      { field: 'id', headerName: '#', width: 55, sortable: true },
      { field: 'direction', headerName: 'Lado', width: 75,
        cellStyle: (p) => ({ color: p.value === 'LONG' ? '#34d399' : '#f87171', fontWeight: '600' }) },
      { field: 'smcDetail', headerName: 'SMC', width: 140 },
      { field: 'entryTime', headerName: 'Entrada', valueFormatter: (p) => fmtDate(p.value), width: 135, sortable: true },
      { field: 'entryPrice', headerName: 'P. Entrada', valueFormatter: (p) => `$${p.value?.toFixed(3)}`, width: 110 },
      { field: 'tpPrice', headerName: 'TP', valueFormatter: (p) => `$${p.value?.toFixed(3)}`, width: 100 },
      { field: 'slPrice', headerName: 'SL', valueFormatter: (p) => `$${p.value?.toFixed(3)}`, width: 100 },
      { field: 'exitTime', headerName: 'Salida', valueFormatter: (p) => fmtDate(p.value), width: 135, sortable: true },
      { field: 'exitPrice', headerName: 'P. Salida', valueFormatter: (p) => `$${p.value?.toFixed(3)}`, width: 110 },
      { field: 'result', headerName: 'Motivo', width: 90, filter: true,
        cellStyle: (p) => ({ color: p.value === 'TP' ? '#34d399' : p.value === 'SL' ? '#f87171' : '#9ca3af' }) },
      { field: 'pnl', headerName: 'PnL (USD)', width: 110, sortable: true,
        valueFormatter: (p) => p.value >= 0 ? `+$${p.value}` : `-$${Math.abs(p.value)}`,
        cellStyle: (p) => ({ color: p.value >= 0 ? '#34d399' : '#f87171' }) },
    ],
  };
  createGrid(gridDiv, gridOptions);
}

// ─── Estado global ────────────────────────────────────────────────────────────

let chart: LightweightCharts.IChartApi | null = null;
let candleSeriesRef: LightweightCharts.ISeriesApi<'Candlestick'> | null = null;
let markersHandle: any = null;
let bbSeries: LightweightCharts.ISeriesApi<any>[] = [];
let allTrades: Trade[] = [];

let markersEntries: LightweightCharts.SeriesMarker<LightweightCharts.Time>[] = [];
let markersTP:      LightweightCharts.SeriesMarker<LightweightCharts.Time>[] = [];
let markersSL:      LightweightCharts.SeriesMarker<LightweightCharts.Time>[] = [];
let markersMAX:     LightweightCharts.SeriesMarker<LightweightCharts.Time>[] = [];
let markersOB:      LightweightCharts.SeriesMarker<LightweightCharts.Time>[] = [];
let markersCHoCH:   LightweightCharts.SeriesMarker<LightweightCharts.Time>[] = [];

type LayerKey = 'entries' | 'tp' | 'sl' | 'max' | 'obs' | 'choch' | 'bb';

const vis = {
  direction: '' as 'short' | 'long' | '',
  smcbb:   false,
  // capas — todas OFF por default
  entries: false,
  tp:      false,
  sl:      false,
  max:     false,
  obs:     false,
  choch:   false,
  bb:      false,
};

// ─── Visibilidad ──────────────────────────────────────────────────────────────

function show(el: HTMLElement | null, asDisplay = 'flex') {
  if (!el) return;
  el.style.display = asDisplay;
}
function hide(el: HTMLElement | null) {
  if (!el) return;
  el.style.display = 'none';
}

function applyVisibility() {
  if (!candleSeriesRef) return;

  // BB bands
  bbSeries.forEach(s => s.applyOptions({ visible: vis.smcbb && vis.bb }));

  // Markers
  const active: LightweightCharts.SeriesMarker<LightweightCharts.Time>[] = [];
  if (vis.smcbb) {
    if (vis.entries) active.push(...markersEntries);
    if (vis.tp)      active.push(...markersTP);
    if (vis.sl)      active.push(...markersSL);
    if (vis.max)     active.push(...markersMAX);
    if (vis.obs)     active.push(...markersOB);
    if (vis.choch)   active.push(...markersCHoCH);
  }
  active.sort((a, b) => (a.time as number) - (b.time as number));

  if (markersHandle) {
    markersHandle.setMarkers(active);
  } else if (active.length) {
    markersHandle = LightweightCharts.createSeriesMarkers(candleSeriesRef, active);
  }

  // Tabla y stats solo si hay algo activo
  const showData = vis.smcbb && (vis.entries || vis.tp || vis.sl || vis.max);
  buildTable(showData ? allTrades : []);

  const statsBar = document.getElementById('stats-bar')!;
  if (vis.smcbb && allTrades.length) {
    statsBar.style.display = 'flex';
    const wins     = allTrades.filter(t => t.pnl > 0).length;
    const totalPnl = allTrades.reduce((a, t) => a + t.pnl, 0);
    const wr       = (wins / allTrades.length * 100).toFixed(1);
    statsBar.innerHTML = `
      <span>📊 <b>${allTrades.length}</b> trades</span>
      <span>WR: <b class="${+wr >= 40 ? 'text-emerald-400' : 'text-red-400'}">${wr}%</b></span>
      <span>PnL: <b class="${totalPnl >= 0 ? 'text-emerald-400' : 'text-red-400'}">${totalPnl >= 0 ? '+' : ''}$${totalPnl.toFixed(2)}</b></span>
      <span>TP: <b class="text-emerald-400">${allTrades.filter(t => t.result === 'TP').length}</b></span>
      <span>SL: <b class="text-red-400">${allTrades.filter(t => t.result === 'SL').length}</b></span>
      <span>MAX: <b class="text-gray-400">${allTrades.filter(t => t.result === 'MAX_TIME').length}</b></span>
    `;
  } else {
    statsBar.style.display = 'none';
  }

  updateAllButtons();
}

function updatePanels() {
  const strategiesPanel = document.getElementById('strategies-panel')!;
  const shortPanel      = document.getElementById('short-strategies')!;
  const longPanel       = document.getElementById('long-strategies')!;
  const smcbbSub        = document.getElementById('smcbb-sub')!;

  if (vis.direction) {
    show(strategiesPanel);
    if (vis.direction === 'short') { show(shortPanel); hide(longPanel); }
    else                           { show(longPanel);  hide(shortPanel); }
  } else {
    hide(strategiesPanel);
    hide(shortPanel);
    hide(longPanel);
  }

  if (vis.smcbb && vis.direction) show(smcbbSub);
  else hide(smcbbSub);
}

// ─── Botones ──────────────────────────────────────────────────────────────────

function setActive(btn: HTMLElement, active: boolean) {
  btn.dataset.active = active ? '1' : '0';
}

function updateAllButtons() {
  // Dirección
  document.querySelectorAll<HTMLButtonElement>('[data-direction]').forEach(btn => {
    setActive(btn, btn.dataset.direction === vis.direction);
  });
  // Estrategia
  document.querySelectorAll<HTMLButtonElement>('[data-strategy]').forEach(btn => {
    setActive(btn, btn.dataset.strategy === 'smcbb' && vis.smcbb);
  });
  // Capas
  document.querySelectorAll<HTMLButtonElement>('[data-layer]').forEach(btn => {
    setActive(btn, vis[btn.dataset.layer as LayerKey]);
  });

  updatePanels();
}

// ─── Construcción del gráfico ─────────────────────────────────────────────────

function buildChart(candles: Candle[], data: TradesFile) {
  const container   = document.getElementById('chart-container')!;
  const placeholder = document.getElementById('chart-placeholder');
  if (placeholder) placeholder.remove();
  if (chart) { chart.remove(); chart = null; }

  markersHandle  = null;
  bbSeries       = [];
  markersEntries = [];
  markersTP      = [];
  markersSL      = [];
  markersMAX     = [];
  markersOB      = [];
  markersCHoCH   = [];
  allTrades      = data.trades;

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
  bbSeries.push(bb4u, bb4l, bb20u, bb20l);

  // Markers de trades
  for (const t of data.trades) {
    const isShort = t.direction === 'SHORT';
    markersEntries.push({
      time: t.entryTime as LightweightCharts.UTCTimestamp,
      position: isShort ? 'aboveBar' : 'belowBar',
      color: isShort ? '#22d3ee' : '#34d399',
      shape: isShort ? 'arrowDown' : 'arrowUp',
      text: `#${t.id} ${t.direction} $${t.entryPrice.toFixed(2)} [${t.smcDetail}]`,
    });
    const exitColor = t.result === 'TP' ? '#34d399' : t.result === 'SL' ? '#ef5350' : '#9ca3af';
    const exitMarker: LightweightCharts.SeriesMarker<LightweightCharts.Time> = {
      time: t.exitTime as LightweightCharts.UTCTimestamp,
      position: isShort ? 'belowBar' : 'aboveBar',
      color: exitColor, shape: 'circle',
      text: `#${t.id} ${t.result} $${t.exitPrice.toFixed(2)} ${t.pnl >= 0 ? '+' : ''}$${t.pnl}`,
    };
    if (t.result === 'TP') markersTP.push(exitMarker);
    else if (t.result === 'SL') markersSL.push(exitMarker);
    else markersMAX.push(exitMarker);
  }

  // Order Blocks
  for (const ob of (data.orderBlocks ?? [])) {
    const color = ob.bias === 'BEARISH' ? 'rgba(255,100,100,0.8)' : 'rgba(100,255,150,0.6)';
    markersOB.push({
      time: ob.ts as LightweightCharts.UTCTimestamp,
      position: ob.bias === 'BEARISH' ? 'aboveBar' : 'belowBar',
      color, shape: 'circle', size: 0,
      text: ob.bias === 'BEARISH' ? `OB Bajista $${ob.high.toFixed(2)}–$${ob.low.toFixed(2)}` : `OB Alcista $${ob.high.toFixed(2)}–$${ob.low.toFixed(2)}`,
    });
    if (ob.invalidatedAt) {
      markersOB.push({
        time: ob.invalidatedAt as LightweightCharts.UTCTimestamp,
        position: ob.bias === 'BEARISH' ? 'aboveBar' : 'belowBar',
        color: 'rgba(150,150,150,0.5)', shape: 'circle', size: 0, text: 'OB invalidado',
      });
    }
  }

  // CHoCH
  for (const sb of (data.structureBreaks ?? [])) {
    if (sb.type !== 'CHoCH') continue;
    markersCHoCH.push({
      time: sb.ts as LightweightCharts.UTCTimestamp,
      position: sb.direction === 'BEARISH' ? 'aboveBar' : 'belowBar',
      color: sb.direction === 'BEARISH' ? '#f97316' : '#818cf8',
      shape: 'square', size: 1,
      text: `CHoCH ${sb.direction === 'BEARISH' ? '↓' : '↑'} $${sb.price.toFixed(2)}`,
    });
  }

  applyVisibility();
  chart.timeScale().fitContent();

  const ro = new ResizeObserver(entries => {
    if (!entries.length || !entries[0].contentRect.width) return;
    chart?.applyOptions({ width: entries[0].contentRect.width, height: entries[0].contentRect.height });
  });
  ro.observe(container);
}

// ─── Carga de datos ───────────────────────────────────────────────────────────

async function loadData(symbol: string) {
  const status = document.getElementById('status-msg')!;
  status.textContent = 'Cargando...';
  try {
    // Intentar formato Colibrí (15m) primero, fallback al genérico (1h)
    const colibriCheck = await fetch(`/pilar2/colibri-smcbb-${symbol}-15m-candles.csv`, { method: 'HEAD' });
    const prefix = colibriCheck.ok ? `colibri-smcbb-${symbol}-15m` : `smcbb-${symbol}-1h`;
    const tradesFile = colibriCheck.ok
      ? `/pilar2/colibri-smcbb-${symbol}-trades-sim.json`
      : `/pilar2/smcbb-${symbol}-trades.json`;
    const [candleRes, tradesRes] = await Promise.all([
      fetch(`/pilar2/${prefix}-candles.csv`),
      fetch(tradesFile),
    ]);
    if (!candleRes.ok || !tradesRes.ok) {
      status.textContent = '⚠️ Datos no encontrados. Ejecutá el backtest con --export primero.';
      return;
    }
    const [candleText, tradesData] = await Promise.all([
      candleRes.text(),
      tradesRes.json() as Promise<TradesFile>,
    ]);
    const candles = parseCandleCSV(candleText);
    const nOBs    = tradesData.orderBlocks?.length ?? 0;
    const nCHoCH  = tradesData.structureBreaks?.filter(s => s.type === 'CHoCH').length ?? 0;
    status.textContent = `${tradesData.trades.length} trades · ${nOBs} OBs · ${nCHoCH} CHoCH · generado ${new Date(tradesData.generatedAt).toLocaleDateString('es-AR')}`;
    buildChart(candles, tradesData);
  } catch (err) {
    status.textContent = '❌ Error al cargar los datos.';
    console.error(err);
  }
}

// ─── Init ─────────────────────────────────────────────────────────────────────

const LS_SYMBOL_KEY = 'smcbb_symbol';
let activeSymbol = localStorage.getItem(LS_SYMBOL_KEY) ?? 'SOLUSDT';
console.log('[SmcBbChart] activeSymbol al init:', activeSymbol, '| localStorage raw:', localStorage.getItem(LS_SYMBOL_KEY));

function updateSymbolButtons() {
  document.querySelectorAll<HTMLButtonElement>('.symbol-btn').forEach(btn => {
    const active = btn.dataset.symbol === activeSymbol;
    btn.classList.toggle('bg-teal-600',   active);
    btn.classList.toggle('text-white',     active);
    btn.classList.toggle('border-teal-500', active);
    btn.classList.toggle('bg-gray-800',   !active);
    btn.classList.toggle('text-gray-400', !active);
    btn.classList.toggle('border-gray-600', !active);
  });
}

document.addEventListener('DOMContentLoaded', () => {
  // Symbol
  document.querySelectorAll<HTMLButtonElement>('.symbol-btn').forEach(btn => {
    btn.addEventListener('click', () => {
      if (btn.dataset.symbol && btn.dataset.symbol !== activeSymbol) {
        activeSymbol = btn.dataset.symbol;
        localStorage.setItem(LS_SYMBOL_KEY, activeSymbol);
        updateSymbolButtons();
        loadData(activeSymbol);
      }
    });
  });

  // Nivel 1: dirección SHORT / LONG
  document.querySelectorAll<HTMLButtonElement>('[data-direction]').forEach(btn => {
    btn.addEventListener('click', () => {
      const dir = btn.dataset.direction as 'short' | 'long';
      if (vis.direction === dir) {
        // Desactivar: colapsar todo
        vis.direction = '';
        vis.smcbb = false;
      } else {
        vis.direction = dir;
        vis.smcbb = false; // resetear estrategia al cambiar dirección
      }
      updateAllButtons();
    });
  });

  // Nivel 2: estrategia SMC+BB
  document.querySelector<HTMLButtonElement>('[data-strategy="smcbb"]')?.addEventListener('click', () => {
    vis.smcbb = !vis.smcbb;
    applyVisibility();
  });

  // Nivel 3: capas individuales
  document.querySelectorAll<HTMLButtonElement>('[data-layer]').forEach(btn => {
    btn.addEventListener('click', () => {
      const layer = btn.dataset.layer as LayerKey;
      vis[layer] = !vis[layer];
      applyVisibility();
    });
  });

  updateAllButtons();
  updateSymbolButtons();
  loadData(activeSymbol);
});

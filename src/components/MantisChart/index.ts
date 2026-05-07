import * as LightweightCharts from 'lightweight-charts';
import { createGrid, type GridOptions } from 'ag-grid-community';
import { AG_GRID_LOCALE_ES } from '@ag-grid-community/locale';

// ─── Tipos ────────────────────────────────────────────────────────────────────

interface Candle {
  timestamp: number;
  open: number; high: number; low: number; close: number; volume: number;
  bb4_upper: number | null; bb4_lower: number | null;
  bb20_upper: number | null; bb20_lower: number | null;
}

interface Trade {
  id: number;
  direction: 'SHORT' | 'LONG';
  bias: string;
  smcDetail: string;  // "P:A|C1:3|cf:2"
  entryTime: number;
  entryPrice: number;
  exitTime: number;
  exitPrice: number;
  tpPrice: number;
  slPrice: number;
  result: 'TP' | 'SL' | 'TS' | 'MAX_TIME';
  pnl: number;
  win: boolean;
}

interface TradesFile {
  symbol: string;
  generatedAt: number;
  params: Record<string, number>;
  trades: Trade[];
  orderBlocks: [];
  structureBreaks: [];
}

// ─── CSV parser ───────────────────────────────────────────────────────────────

function parseCandleCSV(text: string): Candle[] {
  const lines = text.trim().split('\n');
  return lines.slice(1).map(line => {
    const [ts, o, h, l, c, v] = line.split(',');
    return {
      timestamp: Math.floor(Number(ts) / 1000),
      open: Number(o), high: Number(h), low: Number(l), close: Number(c), volume: Number(v),
      bb4_upper: null, bb4_lower: null, bb20_upper: null, bb20_lower: null,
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
      { field: 'id',         headerName: '#',         width: 55,  sortable: true },
      { field: 'smcDetail',  headerName: 'Patrón',    width: 140,
        cellStyle: () => ({ fontFamily: 'monospace', fontSize: '11px' }) },
      { field: 'entryTime',  headerName: 'Entrada',   valueFormatter: (p) => fmtDate(p.value), width: 130, sortable: true },
      { field: 'entryPrice', headerName: 'P. Entrada',valueFormatter: (p) => `$${p.value?.toFixed(4)}`, width: 115 },
      { field: 'tpPrice',    headerName: 'TP',        valueFormatter: (p) => `$${p.value?.toFixed(4)}`, width: 105 },
      { field: 'slPrice',    headerName: 'SL',        valueFormatter: (p) => `$${p.value?.toFixed(4)}`, width: 105 },
      { field: 'exitTime',   headerName: 'Salida',    valueFormatter: (p) => fmtDate(p.value), width: 130, sortable: true },
      { field: 'exitPrice',  headerName: 'P. Salida', valueFormatter: (p) => `$${p.value?.toFixed(4)}`, width: 115 },
      { field: 'result',     headerName: 'Motivo',    width: 90,  filter: true,
        cellStyle: (p) => ({
          color: p.value === 'TP' ? '#34d399' : p.value === 'SL' ? '#f87171' : p.value === 'TS' ? '#fb923c' : '#9ca3af',
          fontWeight: '600',
        }) },
      { field: 'pnl',        headerName: 'PnL (USD)', width: 115, sortable: true,
        valueFormatter: (p) => p.value >= 0 ? `+$${p.value.toFixed(2)}` : `-$${Math.abs(p.value).toFixed(2)}`,
        cellStyle: (p) => ({ color: p.value >= 0 ? '#34d399' : '#f87171' }) },
    ],
  };
  createGrid(gridDiv, gridOptions);
}

// ─── Estado global ────────────────────────────────────────────────────────────

let chart: LightweightCharts.IChartApi | null = null;
let candleSeriesRef: LightweightCharts.ISeriesApi<'Candlestick'> | null = null;
let markersHandle: any = null;
let allTrades: Trade[] = [];

let markersEntries: LightweightCharts.SeriesMarker<LightweightCharts.Time>[] = [];
let markersTP:      LightweightCharts.SeriesMarker<LightweightCharts.Time>[] = [];
let markersSL:      LightweightCharts.SeriesMarker<LightweightCharts.Time>[] = [];
let markersTS:      LightweightCharts.SeriesMarker<LightweightCharts.Time>[] = [];
let markersTimeout: LightweightCharts.SeriesMarker<LightweightCharts.Time>[] = [];

type LayerKey = 'entries' | 'tp' | 'sl' | 'ts' | 'timeout';

const vis: Record<LayerKey, boolean> = {
  entries: false,
  tp:      false,
  sl:      false,
  ts:      false,
  timeout: false,
};

// ─── Visibilidad ──────────────────────────────────────────────────────────────

function applyVisibility() {
  if (!candleSeriesRef) return;

  const active: LightweightCharts.SeriesMarker<LightweightCharts.Time>[] = [];
  if (vis.entries) active.push(...markersEntries);
  if (vis.tp)      active.push(...markersTP);
  if (vis.sl)      active.push(...markersSL);
  if (vis.ts)      active.push(...markersTS);
  if (vis.timeout) active.push(...markersTimeout);

  active.sort((a, b) => (a.time as number) - (b.time as number));

  if (markersHandle) {
    markersHandle.setMarkers(active);
  } else if (active.length) {
    markersHandle = LightweightCharts.createSeriesMarkers(candleSeriesRef, active);
  }

  // Tabla solo si hay alguna capa de exits activa
  const showData = vis.entries || vis.tp || vis.sl || vis.ts || vis.timeout;
  buildTable(showData ? allTrades : []);

  // Stats bar
  const statsBar = document.getElementById('stats-bar')!;
  if (showData && allTrades.length) {
    statsBar.style.display = 'flex';
    const wins     = allTrades.filter(t => t.pnl > 0).length;
    const totalPnl = allTrades.reduce((a, t) => a + t.pnl, 0);
    const wr       = (wins / allTrades.length * 100).toFixed(1);
    const byResult = { TP: 0, SL: 0, TS: 0, MAX_TIME: 0 } as Record<string, number>;
    allTrades.forEach(t => { byResult[t.result] = (byResult[t.result] || 0) + 1; });
    const lpsCount = allTrades.filter(t => t.smcDetail.startsWith('P:D')).length;
    statsBar.innerHTML = `
      <span>📊 <b>${allTrades.length}</b> trades</span>
      <span>WR: <b class="${+wr >= 40 ? 'text-emerald-400' : 'text-red-400'}">${wr}%</b></span>
      <span>PnL: <b class="${totalPnl >= 0 ? 'text-emerald-400' : 'text-red-400'}">${totalPnl >= 0 ? '+' : ''}$${totalPnl.toFixed(2)}</b></span>
      <span>TP: <b class="text-emerald-400">${byResult.TP}</b></span>
      <span>SL: <b class="text-red-400">${byResult.SL}</b></span>
      <span>TS: <b class="text-orange-400">${byResult.TS}</b></span>
      <span>MAX: <b class="text-gray-400">${byResult.MAX_TIME}</b></span>
      ${lpsCount > 0 ? `<span>LPS(D): <b class="text-violet-400">${lpsCount}</b></span>` : ''}
    `;
  } else {
    statsBar.style.display = 'none';
  }

  updateButtons();
}

function updateButtons() {
  document.querySelectorAll<HTMLButtonElement>('[data-layer]').forEach(btn => {
    btn.dataset.active = vis[btn.dataset.layer as LayerKey] ? '1' : '0';
  });
}

// ─── Construcción del gráfico ──────────────────────────────────────────────────

function buildChart(candles: Candle[], data: TradesFile) {
  const container   = document.getElementById('chart-container')!;
  const placeholder = document.getElementById('chart-placeholder');
  if (placeholder) placeholder.remove();
  if (chart) { chart.remove(); chart = null; }

  markersHandle  = null;
  markersEntries = [];
  markersTP      = [];
  markersSL      = [];
  markersTS      = [];
  markersTimeout = [];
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
      timeFormatter: (t: number) =>
        new Date(t * 1000).toLocaleString('es-AR', { dateStyle: 'short', timeStyle: 'short' }),
      priceFormatter: (p: number) =>
        `$${p.toLocaleString('de-DE', { minimumFractionDigits: 2, maximumFractionDigits: 4 })}`,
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

  // Construir markers para cada trade
  for (const t of data.trades) {
    // Patrón desde smcDetail ("P:A|..." → 'A', "P:D|..." → 'D')
    const pattern    = t.smcDetail.match(/P:(\w+)/)?.[1] ?? 'A';
    const entryColor = pattern === 'D' ? '#a78bfa' : '#22d3ee'; // violeta para LPS, cyan para A/B/C

    // Entrada
    markersEntries.push({
      time: t.entryTime as LightweightCharts.UTCTimestamp,
      position: 'aboveBar',
      color: entryColor,
      shape: 'arrowDown',
      text: `#${t.id} SHORT $${t.entryPrice.toFixed(4)} [${t.smcDetail}]`,
    });

    // Salida por tipo
    const exitBase: Omit<LightweightCharts.SeriesMarker<LightweightCharts.Time>, 'color' | 'shape' | 'text'> = {
      time: t.exitTime as LightweightCharts.UTCTimestamp,
      position: 'belowBar',
    };

    if (t.result === 'TP') {
      markersTP.push({ ...exitBase, color: '#34d399', shape: 'circle',
        text: `#${t.id} TP $${t.exitPrice.toFixed(4)} +$${t.pnl.toFixed(2)}` });
    } else if (t.result === 'SL') {
      markersSL.push({ ...exitBase, color: '#ef5350', shape: 'circle',
        text: `#${t.id} SL $${t.exitPrice.toFixed(4)} $${t.pnl.toFixed(2)}` });
    } else if (t.result === 'TS') {
      markersTS.push({ ...exitBase, color: '#fb923c', shape: 'circle',
        text: `#${t.id} TS $${t.exitPrice.toFixed(4)} ${t.pnl >= 0 ? '+' : ''}$${t.pnl.toFixed(2)}` });
    } else {
      markersTimeout.push({ ...exitBase, color: '#9ca3af', shape: 'circle',
        text: `#${t.id} MAX $${t.exitPrice.toFixed(4)} ${t.pnl >= 0 ? '+' : ''}$${t.pnl.toFixed(2)}` });
    }
  }

  // Auto-activar entries y exits
  vis.entries = true;
  vis.tp      = true;
  vis.sl      = true;
  vis.ts      = true;
  vis.timeout = false;
  applyVisibility();
  chart.timeScale().fitContent();

  const ro = new ResizeObserver(entries => {
    if (!entries.length || !entries[0].contentRect.width) return;
    chart?.applyOptions({ width: entries[0].contentRect.width, height: entries[0].contentRect.height });
  });
  ro.observe(container);
}

// ─── Carga de datos ────────────────────────────────────────────────────────────

async function loadData(symbol: string) {
  const status = document.getElementById('status-msg')!;
  status.textContent = 'Cargando...';

  // Actualizar botón de símbolo activo
  document.querySelectorAll<HTMLButtonElement>('.symbol-btn').forEach(btn => {
    btn.dataset.active = btn.dataset.symbol === symbol ? '1' : '0';
    if (btn.dataset.symbol === symbol) {
      btn.classList.add('bg-teal-600', 'text-white');
      btn.classList.remove('bg-gray-800', 'border', 'border-gray-600', 'text-gray-500');
    } else {
      btn.classList.remove('bg-teal-600', 'text-white');
      btn.classList.add('bg-gray-800', 'border', 'border-gray-600', 'text-gray-500');
    }
  });

  try {
    const [candleRes, tradesRes] = await Promise.all([
      fetch(`/mantis/mantis-${symbol}-1m-candles.csv`),
      fetch(`/mantis/mantis-${symbol}-full-trades.json`),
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
    const p       = tradesData.params;
    const genDate = new Date(tradesData.generatedAt).toLocaleDateString('es-AR');
    status.textContent = `${tradesData.trades.length} trades · TP=${p.tp_pct}% SL=×${p.sl_mult} TS=${p.ts1_callback}% · $${p.capital}×${p.leverage}x · ${genDate}`;
    buildChart(candles, tradesData);
  } catch (err) {
    status.textContent = '❌ Error al cargar los datos.';
    console.error(err);
  }
}

// ─── Init ──────────────────────────────────────────────────────────────────────

document.addEventListener('DOMContentLoaded', () => {
  // Symbol buttons
  document.querySelectorAll<HTMLButtonElement>('.symbol-btn').forEach(btn => {
    btn.addEventListener('click', () => { if (btn.dataset.symbol) loadData(btn.dataset.symbol); });
  });

  // Layer toggles
  document.querySelectorAll<HTMLButtonElement>('[data-layer]').forEach(btn => {
    btn.addEventListener('click', () => {
      const layer = btn.dataset.layer as LayerKey;
      vis[layer] = !vis[layer];
      applyVisibility();
    });
  });

  // Auto-cargar LABUSDT al inicio
  loadData('LABUSDT');
});

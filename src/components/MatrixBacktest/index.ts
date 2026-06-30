import * as LightweightCharts from 'lightweight-charts';
import { createGrid, type GridOptions } from 'ag-grid-community';
import { AG_GRID_LOCALE_ES } from '@ag-grid-community/locale';

// ─── Tipos ────────────────────────────────────────────────────────────────────

interface MatrixTrade {
  id: number;
  isOos: 'IS' | 'OOS';
  direction: 'SHORT' | 'LONG';
  mechanism?: 'M1A' | 'CIMA';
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

let markersShortEntry: LightweightCharts.SeriesMarker<LightweightCharts.Time>[] = [];
let markersLongEntry:  LightweightCharts.SeriesMarker<LightweightCharts.Time>[] = [];
let markersTP:         LightweightCharts.SeriesMarker<LightweightCharts.Time>[] = [];
let markersSL:         LightweightCharts.SeriesMarker<LightweightCharts.Time>[] = [];

type LayerKey = 'entries-short' | 'entries-long' | 'tp' | 'sl';
type FilterKey = 'ALL' | 'IS' | 'OOS' | 'SHORT' | 'LONG' | 'MECH_A' | 'MECH_B';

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

  if (chart) {
    const entryS = Math.floor(t.entryTs / 1000);
    const exitS  = Math.floor(t.exitTs  / 1000);
    const pad    = 3600 * 6;
    chart.timeScale().setVisibleRange({
      from: (entryS - pad) as LightweightCharts.UTCTimestamp,
      to:   (exitS  + pad) as LightweightCharts.UTCTimestamp,
    });
  }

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
  if (!candleSeriesRef) return;

  filteredTrades = applyFilter();
  buildMarkers(filteredTrades);
  buildTable(filteredTrades);
  updateStatsBar(filteredTrades);

  const active: LightweightCharts.SeriesMarker<LightweightCharts.Time>[] = [];
  if (vis['entries-short']) active.push(...markersShortEntry);
  if (vis['entries-long'])  active.push(...markersLongEntry);
  if (vis.tp) active.push(...markersTP);
  if (vis.sl) active.push(...markersSL);
  active.sort((a, b) => (a.time as number) - (b.time as number));

  if (markersHandle) markersHandle.setMarkers(active);
  else if (active.length) markersHandle = LightweightCharts.createSeriesMarkers(candleSeriesRef, active);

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
  const container   = document.getElementById('chart-container')!;
  const placeholder = document.getElementById('chart-placeholder');
  if (placeholder) placeholder.remove();
  if (chart) { chart.remove(); chart = null; }

  markersHandle = null;
  allTrades = data.trades;
  lastData  = data;

  const candles = csvText.trim().split('\n').slice(1).map(line => {
    const [ts, o, h, l, c] = line.split(',');
    return {
      time: Math.floor(Number(ts) / 1000) as LightweightCharts.UTCTimestamp,
      open: +o, high: +h, low: +l, close: +c,
    };
  });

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
      timeFormatter: (t: number) => new Date(t * 1000).toLocaleString('es-AR', {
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
  candleSeries.setData(candles);

  // IS/OOS boundary marker
  if (candles.length) {
    const isEndS = Math.floor(data.isEndTs / 1000) as LightweightCharts.UTCTimestamp;
    LightweightCharts.createSeriesMarkers(candleSeries, [{
      time: isEndS,
      position: 'aboveBar',
      color: 'rgba(129,140,248,0.7)',
      shape: 'square',
      size: 0,
      text: '── IS / OOS ──',
    }]);
  }

  filteredTrades = applyFilter();
  buildMarkers(filteredTrades);

  const active: LightweightCharts.SeriesMarker<LightweightCharts.Time>[] = [];
  if (vis['entries-short']) active.push(...markersShortEntry);
  if (vis['entries-long'])  active.push(...markersLongEntry);
  if (vis.tp) active.push(...markersTP);
  if (vis.sl) active.push(...markersSL);
  active.sort((a, b) => (a.time as number) - (b.time as number));
  markersHandle = LightweightCharts.createSeriesMarkers(candleSeries, active);

  buildTable(filteredTrades);
  updateStatsBar(filteredTrades);
  chart.timeScale().fitContent();
  updateLayerButtons();
  updateFilterButtons();

  const navEl = document.getElementById('trade-nav')!;
  navEl.style.display = 'flex';
  navEl.style.alignItems = 'center';
  navIdx = 0;
  if (filteredTrades.length) showTrade(0);

  const ro = new ResizeObserver(entries => {
    if (!entries.length || !entries[0].contentRect.width) return;
    chart?.applyOptions({ width: entries[0].contentRect.width, height: entries[0].contentRect.height });
  });
  ro.observe(container);
}

// ─── Load data ────────────────────────────────────────────────────────────────

async function loadSymbol(symbol: string) {
  const dot   = document.getElementById('status-dot')!;
  const label = document.getElementById('status-label')!;
  dot.className   = 'w-2 h-2 rounded-full bg-yellow-400 animate-pulse';
  label.textContent = `Cargando ${symbol}...`;

  try {
    const [tradesRes, candlesRes] = await Promise.all([
      fetch(`/matrix/matrix-backtest-${symbol}.json`),
      fetch(`/matrix/matrix-candles-${symbol}.csv`),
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

  loadSymbol('SOLUSDT');
});

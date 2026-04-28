import * as LightweightCharts from "lightweight-charts";
import {
  createGrid, type GridOptions, ModuleRegistry,
  AllCommunityModule, colorSchemeDarkBlue, themeQuartz,
} from "ag-grid-community";
import { AG_GRID_LOCALE_ES } from "@ag-grid-community/locale";

ModuleRegistry.registerModules([AllCommunityModule]);

// ─── Parsers ──────────────────────────────────────────────────────────────────

function parseCandleCSV(text: string) {
  const lines   = text.trim().split("\n");
  const headers = lines[0].split(",").map(h => h.trim());
  return lines.slice(1).map((line) => {
    const values = line.split(",");
    const row: Record<string, any> = {};
    headers.forEach((h, i) => {
      const v = values[i];
      if (h === "timestamp") row[h] = parseInt(v, 10) / 1000;
      else if (v && v !== "") row[h] = parseFloat(v);
      else row[h] = null;
    });
    return row;
  });
}

function parseOpsCSV(text: string): any[] {
  const lines = text.trim().split("\n");
  if (lines.length < 2) return [];
  const headers = lines[0].split(",").map(h => h.trim());
  return lines.slice(1).map((line) => {
    const values: string[] = [];
    let cur = "", inQ = false;
    for (const ch of line) {
      if (ch === '"') { inQ = !inQ; }
      else if (ch === "," && !inQ) { values.push(cur); cur = ""; }
      else { cur += ch; }
    }
    values.push(cur);

    const row: Record<string, any> = {};
    headers.forEach((h, i) => {
      const header = h.trim(), v = (values[i] || "").trim();
      if (["entry_timestamp", "exit_timestamp", "extreme_timestamp"].includes(header))
        row[header] = parseInt(v, 10) / 1000;
      else if (["type", "exit_reason"].includes(header))
        row[header] = v;
      else if (v !== "")
        row[header] = parseFloat(v);
      else
        row[header] = null;
    });
    return row;
  });
}

// ─── Tabla ────────────────────────────────────────────────────────────────────

function buildTable(ops: any[]) {
  const container = document.getElementById("operations-container");
  if (!container) return;
  container.innerHTML = "";
  if (!ops.length) return;

  const title = document.createElement("h2");
  title.className  = "text-lg font-bold mb-3 text-white";
  title.textContent = "Pilar 1 — Operaciones";
  const gridDiv = document.createElement("div");
  gridDiv.className = "ag-theme-alpine-dark w-full";
  container.appendChild(title);
  container.appendChild(gridDiv);

  const fmtDate = (v: number) =>
    new Date(v * 1000).toLocaleDateString("es-AR", { day: "2-digit", month: "short", year: "numeric" });

  const gridOptions: GridOptions = {
    rowData: ops,
    theme:   themeQuartz.withPart(colorSchemeDarkBlue),
    localeText: AG_GRID_LOCALE_ES,
    domLayout: "autoHeight",
    columnDefs: [
      { field: "operation_id", headerName: "#", width: 55, sortable: true },
      {
        field: "type", headerName: "Tipo", width: 80,
        cellStyle: (p) => ({ color: p.value === "LONG" ? "#34d399" : "#f87171", fontWeight: "600" }),
      },
      { field: "entry_timestamp",  headerName: "Entrada", valueFormatter: (p) => fmtDate(p.value), width: 125, sortable: true },
      { field: "entry_price",      headerName: "P. Entrada", valueFormatter: (p) => `$${p.value?.toFixed(3)}`, width: 115 },
      { field: "extreme_price",    headerName: "Extremo",    valueFormatter: (p) => `$${p.value?.toFixed(3)}`, width: 110 },
      {
        field: "extreme_pct", headerName: "Extr. %", width: 90,
        valueFormatter: (p) => p.data?.type === "LONG" ? `+${p.value}%` : `-${p.value}%`,
        cellStyle: (p) => ({ color: p.data?.type === "LONG" ? "#34d399" : "#f87171" }),
      },
      { field: "exit_timestamp",   headerName: "Salida",    valueFormatter: (p) => fmtDate(p.value), width: 125, sortable: true },
      { field: "exit_price",       headerName: "P. Salida", valueFormatter: (p) => `$${p.value?.toFixed(3)}`, width: 115 },
      { field: "days",             headerName: "Días", width: 65 },
      {
        field: "pnl", headerName: "PnL (USD)", width: 110, sortable: true,
        valueFormatter: (p) => p.value >= 0 ? `+$${p.value}` : `-$${Math.abs(p.value)}`,
        cellStyle: (p) => ({ color: p.value >= 0 ? "#34d399" : "#f87171" }),
      },
      { field: "accumulated_pnl",  headerName: "Acum.",     valueFormatter: (p) => `$${p.value?.toFixed(0)}`, width: 90 },
      { field: "exit_reason",      headerName: "Motivo", flex: 1, filter: true },
    ],
  };
  createGrid(gridDiv, gridOptions);
}

// ─── Estado global del gráfico ────────────────────────────────────────────────

let chart: LightweightCharts.IChartApi | null = null;
let candleSeriesRef: LightweightCharts.ISeriesApi<"Candlestick"> | null = null;
let gridSeriesRefs: LightweightCharts.ISeriesApi<"Line">[] = [];
let longMarkersAll:  LightweightCharts.SeriesMarker<LightweightCharts.Time>[] = [];
let shortMarkersAll: LightweightCharts.SeriesMarker<LightweightCharts.Time>[] = [];
let longOpsAll:  any[] = [];
let shortOpsAll: any[] = [];
let markersHandle: any = null;
let currentSymbol = "SOLUSDT";
let currentTf: "1h" | "4h" = "1h";

const vis = { neutral: true, long: true, short: true };

type Strategy = keyof typeof vis;

// ─── Aplicar visibilidad ──────────────────────────────────────────────────────

function applyVisibility() {
  // Bandas de grid
  gridSeriesRefs.forEach(s => s.applyOptions({ visible: vis.neutral }));

  // Markers — usa setMarkers() para actualizar sin acumular instancias
  if (candleSeriesRef) {
    const active = [
      ...(vis.long  ? longMarkersAll  : []),
      ...(vis.short ? shortMarkersAll : []),
    ].sort((a, b) => (a.time as number) - (b.time as number));
    if (markersHandle) {
      markersHandle.setMarkers(active);
    } else {
      markersHandle = LightweightCharts.createSeriesMarkers(candleSeriesRef, active);
    }
  }

  // Tabla
  const tableOps = [
    ...(vis.long  ? longOpsAll  : []),
    ...(vis.short ? shortOpsAll : []),
  ].sort((a, b) => a.entry_timestamp - b.entry_timestamp);
  buildTable(tableOps);
}

// ─── Construcción del gráfico ─────────────────────────────────────────────────

function buildChart(candleText: string, longText: string, shortText: string) {
  const container  = document.getElementById("chart-container")!;
  const placeholder = document.getElementById("chart-placeholder");
  if (placeholder) placeholder.remove();
  if (chart) { chart.remove(); chart = null; }

  gridSeriesRefs  = [];
  longMarkersAll  = [];
  shortMarkersAll = [];
  markersHandle   = null;

  chart = LightweightCharts.createChart(container, {
    layout: {
      textColor: "rgba(255,255,255,0.9)",
      background: { type: LightweightCharts.ColorType.Solid, color: "#1a1e26" },
    },
    grid: {
      vertLines: { color: "rgba(197,203,206,0.10)" },
      horzLines: { color: "rgba(197,203,206,0.10)" },
    },
    crosshair: { mode: LightweightCharts.CrosshairMode.Normal },
    timeScale: { borderColor: "rgba(197,203,206,0.5)", timeVisible: true, secondsVisible: false },
    localization: {
      timeFormatter: (t: number) => new Date(t * 1000).toLocaleDateString("es-AR"),
      priceFormatter: (p: number) => `$${p.toLocaleString("de-DE", { minimumFractionDigits: 2, maximumFractionDigits: 3 })}`,
    },
    autoSize: true,
  });

  chart.priceScale("right").applyOptions({ scaleMargins: { top: 0.1, bottom: 0.15 } });

  // ── Series de precio ──────────────────────────────────────────────────
  const candleSeries = chart.addSeries(LightweightCharts.CandlestickSeries, {
    upColor: "#26a69a", downColor: "#ef5350",
    borderUpColor: "#26a69a", borderDownColor: "#ef5350",
    wickUpColor:   "#26a69a", wickDownColor:   "#ef5350",
  });
  candleSeriesRef = candleSeries;

  const lineOpts = (color: string) => ({
    color, lineWidth: 1 as const, priceLineVisible: false, lastValueVisible: false,
  });
  const ema7  = chart.addSeries(LightweightCharts.LineSeries, lineOpts("rgba(255,215,0,0.6)"));
  const ema25 = chart.addSeries(LightweightCharts.LineSeries, lineOpts("rgba(100,150,255,0.6)"));
  const ema99 = chart.addSeries(LightweightCharts.LineSeries, lineOpts("rgba(225,100,255,0.6)"));

  // ── Datos ─────────────────────────────────────────────────────────────
  const candleData = parseCandleCSV(candleText);
  longOpsAll  = parseOpsCSV(longText);
  shortOpsAll = parseOpsCSV(shortText);

  candleSeries.setData(candleData.map(r => ({
    time: r.timestamp as LightweightCharts.UTCTimestamp,
    open: r.open, high: r.high, low: r.low, close: r.close,
  })));

  const emaData = (key: string) =>
    candleData.filter(r => r[key] !== null)
      .map(r => ({ time: r.timestamp as LightweightCharts.UTCTimestamp, value: r[key] }));

  ema7.setData(emaData("ema7"));
  ema25.setData(emaData("ema25"));
  ema99.setData(emaData("ema99"));

  // ── Bandas de grid (una serie por segmento contiguo) ─────────────────
  const bandOpts = {
    color: "rgba(80,200,255,0.55)", lineWidth: 1 as const,
    lineStyle: LightweightCharts.LineStyle.Dashed,
    priceLineVisible: false, lastValueVisible: false, crosshairMarkerVisible: false,
    visible: vis.neutral,
  };

  type BandPt = LightweightCharts.LineData<LightweightCharts.UTCTimestamp>;
  let segLow: BandPt[] = [], segUp: BandPt[] = [];

  const flushSeg = () => {
    if (!segLow.length) return;

    const lo = chart!.addSeries(LightweightCharts.LineSeries, { ...bandOpts, lastValueVisible: false });
    const hi = chart!.addSeries(LightweightCharts.LineSeries, { ...bandOpts, lastValueVisible: false });
    lo.setData(segLow);
    hi.setData(segUp);

    // Label inline dentro de la banda — aparece en el gráfico, no en el eje
    const rMin0 = segLow[0].value;
    const rMax0 = segUp[0].value;
    const pct   = ((rMax0 / rMin0 - 1) * 100).toFixed(1);
    const labelIdx = Math.min(Math.max(1, Math.floor(segUp.length * 0.12)), segUp.length - 1);
    LightweightCharts.createSeriesMarkers(hi, [{
      time:     segUp[labelIdx].time,
      position: "belowBar",
      color:    "rgba(80,200,255,0.0)",
      shape:    "circle",
      text:     `[${pct}%]  $${rMin0.toFixed(2)} – $${rMax0.toFixed(2)}`,
      size:     0,
    }]);

    gridSeriesRefs.push(lo, hi);
    segLow = []; segUp = [];
  };

  for (const r of candleData) {
    if (r.range_min != null) {
      segLow.push({ time: r.timestamp as LightweightCharts.UTCTimestamp, value: r.range_min });
      segUp.push({  time: r.timestamp as LightweightCharts.UTCTimestamp, value: r.range_max });
    } else {
      flushSeg();
    }
  }
  flushSeg();

  // ── Markers LONG ──────────────────────────────────────────────────────
  longOpsAll.forEach(op => {
    longMarkersAll.push({
      time: op.entry_timestamp as LightweightCharts.UTCTimestamp,
      position: "belowBar", color: "#26a69a", shape: "arrowUp",
      text: `#${op.operation_id} LONG @ $${op.entry_price?.toFixed(2)}`,
    });
    if (op.extreme_timestamp && op.extreme_price) {
      longMarkersAll.push({
        time: op.extreme_timestamp as LightweightCharts.UTCTimestamp,
        position: "aboveBar", color: "#f59e0b", shape: "circle",
        text: `Pico $${op.extreme_price?.toFixed(2)} (+${op.extreme_pct}%)`,
      });
    }
    const r = (op.exit_reason || "").toLowerCase();
    const c = r.includes("trail") ? "#9ca3af" : r.includes("emergencia") ? "#f97316" : "#ef5350";
    longMarkersAll.push({
      time: op.exit_timestamp as LightweightCharts.UTCTimestamp,
      position: "aboveBar", color: c, shape: "arrowDown",
      text: `#${op.operation_id} Exit LONG @ $${op.exit_price?.toFixed(2)} — ${op.exit_reason}`,
    });
  });

  // ── Markers SHORT ─────────────────────────────────────────────────────
  shortOpsAll.forEach(op => {
    shortMarkersAll.push({
      time: op.entry_timestamp as LightweightCharts.UTCTimestamp,
      position: "aboveBar", color: "#ef5350", shape: "arrowDown",
      text: `#${op.operation_id} SHORT @ $${op.entry_price?.toFixed(2)}`,
    });
    if (op.extreme_timestamp && op.extreme_price) {
      shortMarkersAll.push({
        time: op.extreme_timestamp as LightweightCharts.UTCTimestamp,
        position: "belowBar", color: "#f59e0b", shape: "circle",
        text: `Mínimo $${op.extreme_price?.toFixed(2)} (-${op.extreme_pct}%)`,
      });
    }
    const r = (op.exit_reason || "").toLowerCase();
    const c = r.includes("emergencia") ? "#f97316" : r.includes("trail") ? "#9ca3af" : "#34d399";
    shortMarkersAll.push({
      time: op.exit_timestamp as LightweightCharts.UTCTimestamp,
      position: "belowBar", color: c, shape: "arrowUp",
      text: `#${op.operation_id} Exit SHORT @ $${op.exit_price?.toFixed(2)} — ${op.exit_reason}`,
    });
  });

  applyVisibility();
  chart.timeScale().fitContent();

  const ro = new ResizeObserver(entries => {
    if (!entries.length || !entries[0].contentRect.width) return;
    chart?.applyOptions({ width: entries[0].contentRect.width, height: entries[0].contentRect.height });
  });
  ro.observe(container);
}

// ─── Botones de estrategia ────────────────────────────────────────────────────

const STRATEGY_ACTIVE: Record<Strategy, string> = {
  neutral: "bg-blue-900 border-blue-500 text-blue-200",
  long:    "bg-emerald-900 border-emerald-500 text-emerald-200",
  short:   "bg-rose-900 border-rose-500 text-rose-200",
};
const STRATEGY_INACTIVE = "bg-gray-800 border-gray-600 text-gray-500";

function updateStrategyButtons() {
  document.querySelectorAll<HTMLButtonElement>(".strategy-btn").forEach(btn => {
    const s = btn.dataset.strategy as Strategy;
    if (!s) return;
    btn.className = btn.className
      .replace(/bg-\S+|border-\S+|text-\S+/g, "")
      .trim()
      + " " + (vis[s] ? STRATEGY_ACTIVE[s] : STRATEGY_INACTIVE);
  });
}

// ─── Carga de datos ───────────────────────────────────────────────────────────

function updateTfButtons() {
  document.querySelectorAll<HTMLButtonElement>(".tf-btn").forEach(btn => {
    const active = btn.dataset.tf === currentTf;
    btn.className = active
      ? "tf-btn px-3 py-1 bg-indigo-800 text-indigo-200"
      : "tf-btn px-3 py-1 bg-gray-800 text-gray-500";
  });
}

async function loadSymbol(symbol: string, tf?: "1h" | "4h") {
  if (tf) currentTf = tf;
  currentSymbol = symbol;

  const status = document.getElementById("status-msg")!;
  status.textContent = "Cargando...";

  document.querySelectorAll<HTMLButtonElement>(".symbol-btn").forEach(btn => {
    const active = btn.dataset.symbol === symbol;
    btn.className = active
      ? "symbol-btn px-5 py-2 rounded-lg font-semibold text-sm transition-all bg-teal-600 text-white"
      : "symbol-btn px-5 py-2 rounded-lg font-semibold text-sm transition-all bg-gray-700 text-gray-300 hover:bg-gray-600";
  });
  updateTfButtons();

  try {
    const [candleRes, longRes, shortRes] = await Promise.all([
      fetch(`/pilar1/${symbol}-${currentTf}-candles.csv`),
      fetch(`/pilar1/${symbol}-long-ops.csv`),
      fetch(`/pilar1/${symbol}-short-ops.csv`),
    ]);

    if (!candleRes.ok) {
      status.textContent = `⚠️ CSV no encontrado para ${symbol}. Ejecutá el script viz primero.`;
      return;
    }

    const [candleText, longText, shortText] = await Promise.all([
      candleRes.text(),
      longRes.ok  ? longRes.text()  : Promise.resolve("operation_id,type,entry_timestamp,entry_price,extreme_timestamp,extreme_price,extreme_pct,exit_timestamp,exit_price,pnl,accumulated_pnl,exit_reason,days"),
      shortRes.ok ? shortRes.text() : Promise.resolve("operation_id,type,entry_timestamp,entry_price,extreme_timestamp,extreme_price,extreme_pct,exit_timestamp,exit_price,pnl,accumulated_pnl,exit_reason,days"),
    ]);

    status.textContent = "";
    buildChart(candleText, longText, shortText);
  } catch (err) {
    status.textContent = "❌ Error al cargar los datos.";
    console.error(err);
  }
}

// ─── Init ─────────────────────────────────────────────────────────────────────

document.addEventListener("DOMContentLoaded", () => {
  document.querySelectorAll<HTMLButtonElement>(".symbol-btn").forEach(btn => {
    btn.addEventListener("click", () => {
      const sym = btn.dataset.symbol;
      if (sym) loadSymbol(sym);
    });
  });

  document.querySelectorAll<HTMLButtonElement>(".strategy-btn").forEach(btn => {
    btn.addEventListener("click", () => {
      const s = btn.dataset.strategy as Strategy;
      if (!s) return;
      vis[s] = !vis[s];
      updateStrategyButtons();
      applyVisibility();
    });
  });

  document.querySelectorAll<HTMLButtonElement>(".tf-btn").forEach(btn => {
    btn.addEventListener("click", () => {
      const tf = btn.dataset.tf as "1h" | "4h";
      if (!tf || tf === currentTf) return;
      loadSymbol(currentSymbol, tf);
    });
  });

  loadSymbol("SOLUSDT");
});

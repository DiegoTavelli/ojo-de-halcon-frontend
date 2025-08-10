import * as LightweightCharts from "lightweight-charts";
import { createGrid, type GridOptions, ModuleRegistry, AllCommunityModule, CellStyleModule, InfiniteRowModelModule, ValidationModule, colorSchemeDarkBlue, themeQuartz } from "ag-grid-community";
import { AG_GRID_LOCALE_ES } from "@ag-grid-community/locale";
// import "ag-grid-community/styles/ag-grid.css";
// import "ag-grid-community/styles/ag-theme-alpine-dark.css";

ModuleRegistry.registerModules([
  AllCommunityModule,
  // CellStyleModule,
  // InfiniteRowModelModule,
  // ValidationModule,
]);

// Function to parse candle CSV data
function parseCandleCSV(csvText: string) {
  const lines = csvText.trim().split("\n");
  const headers = lines[0].split(",");
  return lines.slice(1).map((line) => {
    const values = line.split(",");
    const row: { [key: string]: any } = {};
    headers.forEach((header, i) => {
      const value = values[i];
      if (header === "timestamp") {
        row[header] = parseInt(value, 10) / 1000; // Convert to seconds
      } else if (value) {
        row[header] = parseFloat(value);
      } else {
        row[header] = null;
      }
    });
    return row;
  });
}

// Function to parse summary CSV data
function parseSummaryCSV(csvText: string) {
  const lines = csvText.trim().split("\n");
  const headers = lines[0].split(",");
  return lines.slice(1).map((line) => {
    const values = line.split(",");
    const row: { [key: string]: any } = {};
    headers.forEach((header, i) => {
      const value = values[i];
      const headerName = header.trim();
      if (["entry_timestamp", "exit_timestamp"].includes(headerName)) {
        row[headerName] = parseInt(value, 10) / 1000; // Convert to seconds
      } else if (["type", "exit_reason"].includes(headerName)) {
        row[headerName] = value;
      } else if (value) {
        row[headerName] = parseFloat(value);
      } else {
        row[headerName] = null;
      }
    });
    return row;
  });
}

function createStatsCard(title: string, value: string) {
  const card = document.createElement("div");
  card.className = "bg-gray-800 p-4 rounded-lg shadow-md text-center";
  const titleEl = document.createElement("h2");
  titleEl.className = "text-lg font-semibold text-gray-400";
  titleEl.textContent = title;
  const valueEl = document.createElement("p");
  valueEl.className = "text-2xl font-bold";
  valueEl.textContent = value;
  card.appendChild(titleEl);
  card.appendChild(valueEl);
  return card;
}

function createOperationsTable(summaryData: any[]) {
  const operationsContainer = document.getElementById("operations-container");
  if (!operationsContainer) return;

  if (summaryData.length === 0) {
    operationsContainer.innerHTML =
      '<p class="text-white">No operations found.</p>';
    return;
  }

  const title = document.createElement("h2");
  title.className = "text-xl font-bold mb-4 text-white";
  title.textContent = "Operations History";

  const gridDiv = document.createElement("div");
  gridDiv.className = "ag-theme-alpine-dark h-96 w-full";

  operationsContainer.innerHTML = ""; // Clear previous content
  operationsContainer.appendChild(title);
  operationsContainer.appendChild(gridDiv);

  const dateFilterParams = {
    comparator: (filterLocalDateAtMidnight: Date, cellValue: number) => {
      const cellDate = new Date(cellValue * 1000);
      cellDate.setHours(0, 0, 0, 0);
      const filterTime = filterLocalDateAtMidnight.getTime();
      const cellTime = cellDate.getTime();
      if (cellTime < filterTime) {
        return -1;
      } else if (cellTime > filterTime) {
        return 1;
      }
      return 0;
    },
  };

  const gridOptions: GridOptions = {
    rowData: summaryData,
    theme: themeQuartz.withPart(colorSchemeDarkBlue),
    localeText: AG_GRID_LOCALE_ES,
    columnDefs: [
      { field: "operation_id", headerName: "ID", filter: true, sortable: true },
      { field: "type", filter: true, sortable: true },
      {
        field: "entry_timestamp",
        headerName: "Entry Time",
        valueFormatter: (params) =>
          new Date(params.value * 1000).toLocaleString(),
        filter: "agDateColumnFilter",
        filterParams: dateFilterParams,
        sortable: true,
      },
      {
        field: "entry_price",
        headerName: "Entry Price",
        valueFormatter: (params) => params.value.toFixed(2),
        filter: true,
        sortable: true,
      },
      {
        field: "exit_timestamp",
        headerName: "Exit Time",
        valueFormatter: (params) =>
          new Date(params.value * 1000).toLocaleString(),
        filter: "agDateColumnFilter",
        filterParams: dateFilterParams,
        sortable: true,
      },
      {
        field: "exit_price",
        headerName: "Exit Price",
        valueFormatter: (params) => params.value.toFixed(2),
        filter: true,
        sortable: true,
      },
      {
        field: "pnl",
        headerName: "PnL",
        valueFormatter: (params) => params.value.toFixed(2),
        cellStyle: (params) =>
          params.value > 0 ? { color: "green" } : { color: "red" },
        filter: true,
        sortable: true,
      },
      {
        field: "accumulated_pnl",
        headerName: "Accum. PnL",
        valueFormatter: (params) => params.value.toFixed(2),
        filter: true,
        sortable: true,
      },
      { field: "exit_reason", headerName: "Exit Reason", filter: true, sortable: true },
    ],
    domLayout: "autoHeight",
  };

  createGrid(gridDiv, gridOptions);
}

document.addEventListener("DOMContentLoaded", async () => {
  const container = document.getElementById("chart-container")!;
  const statsContainer = document.getElementById("stats-container")!;

  const chartOptions: LightweightCharts.DeepPartial<LightweightCharts.ChartOptions> =
    {
      layout: {
        textColor: "rgba(255, 255, 255, 0.9)",
        background: {
          type: LightweightCharts.ColorType.Solid,
          color: "#1a1e26",
        },
      },
      grid: {
        vertLines: {
          color: "rgba(197, 203, 206, 0.2)",
        },
        horzLines: {
          color: "rgba(197, 203, 206, 0.2)",
        },
      },
      crosshair: {
        mode: LightweightCharts.CrosshairMode.Normal,
      },
      localization: {
        timeFormatter: (time: number) => {
          return new Date(time * 1000).toLocaleString();
        },
        priceFormatter: (price: number) => {
          const formattedPrice = price.toLocaleString("de-DE", {
            minimumFractionDigits: 2,
            maximumFractionDigits: 2,
          });
          return `${formattedPrice}`;
        },
      },
      timeScale: {
        borderColor: "rgba(197, 203, 206, 0.8)",
        timeVisible: true,
        secondsVisible: false,
      },
      autoSize: true,
    };

  const chart = LightweightCharts.createChart(container, chartOptions);

  const candlestickSeries = chart.addSeries(
    LightweightCharts.CandlestickSeries,
    {
      upColor: "#26a69a",
    downColor: "#ef5350",
    borderDownColor: "#ef5350",
    borderUpColor: "#26a69a",
    wickDownColor: "#ef5350",
    wickUpColor: "#26a69a",
  });

  const ema7Series = chart.addSeries(LightweightCharts.LineSeries, {
    color: "rgba(255, 215, 0, 0.8)",
    lineWidth: 2,
  });
  const ema25Series = chart.addSeries(LightweightCharts.LineSeries, {
    color: "rgba(100, 150, 255, 0.8)",
    lineWidth: 2,
  });
  const ema99Series = chart.addSeries(LightweightCharts.LineSeries, {
    color: "rgba(225, 100, 255, 0.8)",
    lineWidth: 2,
  });
  const pnlSeries = chart.addSeries(LightweightCharts.LineSeries, {
    color: "rgba(76, 175, 80, 0.8)",
    lineWidth: 2,
    priceScaleId: "pnl-scale",
  });

  chart.priceScale("right").applyOptions({
    scaleMargins: {
      top: 0.1,
      bottom: 0.4,
    },
  });

  chart.priceScale("pnl-scale").applyOptions({
    scaleMargins: {
      top: 0.6,
      bottom: 0,
    },
  });

  try {
    const [candleResponse, summaryResponse] = await Promise.all([
      fetch("/enriched-candles.csv"),
      fetch("/sumary.csv"),
    ]);

    const candleCsvText = await candleResponse.text();
    const summaryCsvText = await summaryResponse.text();

    const candleData = parseCandleCSV(candleCsvText);
    const summaryData = parseSummaryCSV(summaryCsvText);

    const candlestickData = candleData.map((row) => ({
      time: row.timestamp as LightweightCharts.UTCTimestamp,
      open: row.open,
      high: row.high,
      low: row.low,
      close: row.close,
    }));

    const ema7Data = candleData
      .filter((row) => row.ema7 !== null)
      .map((row) => ({
        time: row.timestamp as LightweightCharts.UTCTimestamp,
        value: row.ema7,
      }));

    const ema25Data = candleData
      .filter((row) => row.ema25 !== null)
      .map((row) => ({
        time: row.timestamp as LightweightCharts.UTCTimestamp,
        value: row.ema25,
      }));

    const ema99Data = candleData
      .filter((row) => row.ema99 !== null)
      .map((row) => ({
        time: row.timestamp as LightweightCharts.UTCTimestamp,
        value: row.ema99,
      }));

    const pnlData = summaryData.map((op) => ({
      time: op.exit_timestamp as LightweightCharts.UTCTimestamp,
      value: op.accumulated_pnl,
    }));

    const tradeMarkers = summaryData.flatMap((op) => [
      {
        time: op.entry_timestamp as LightweightCharts.UTCTimestamp,
        position: op.type === "long" ? "belowBar" : "aboveBar",
        color: op.type === "long" ? "#26a69a" : "#ef5350",
        shape: op.type === "long" ? "arrowUp" : "arrowDown",
        text: `${op.operation_id} Enter ${op.type} @ ${op.entry_price.toFixed(2)}`,
      },
      {
        time: op.exit_timestamp as LightweightCharts.UTCTimestamp,
        position: op.type === "long" ? "aboveBar" : "belowBar",
        color: "#555",
        shape: "square",
        text: `${op.operation_id} Exit ${op.type} @ ${op.exit_price.toFixed(2)}`,
      },
    ]);

    candlestickSeries.setData(candlestickData);
    // candlestickSeries.setMarkers(tradeMarkers);
    LightweightCharts.createSeriesMarkers(candlestickSeries, tradeMarkers);

    ema7Series.setData(ema7Data);
    ema25Series.setData(ema25Data);
    ema99Series.setData(ema99Data);
    // pnlSeries.setData(pnlData);

    // Calculate and display stats
    const lastPnl =
      summaryData.length > 0
        ? summaryData[summaryData.length - 1].accumulated_pnl
        : 0;
    const totalOperations = summaryData.length;

    // statsContainer.innerHTML = ""; // Clear existing stats
    // statsContainer.appendChild(
    //   createStatsCard("Total Realized PnL", `${lastPnl.toFixed(2)}`)
    // );
    // statsContainer.appendChild(
    //   createStatsCard("Total Operations", totalOperations.toString())
    // );
    createOperationsTable(summaryData);
  } catch (error) {
    console.error("Error fetching or parsing CSV data:", error);
  }

  // Use ResizeObserver for robust resizing.
  const resizeObserver = new ResizeObserver((entries) => {
    if (
      entries.length === 0 ||
      entries[0].contentRect.width === 0 ||
      entries[0].contentRect.height === 0
    ) {
      return;
    }
    const { width, height } = entries[0].contentRect;
    chart.applyOptions({ width, height });
  });

  resizeObserver.observe(container);

  chart.timeScale().fitContent();
});

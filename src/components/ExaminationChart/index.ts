import * as LightweightCharts from "lightweight-charts";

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

function createOperationsTable(summaryData: any[]) {
  const operationsContainer = document.getElementById("operations-container");
  if (!operationsContainer) return;

  if (summaryData.length === 0) {
    operationsContainer.innerHTML =
      '<p class="text-white">No operations found.</p>';
    return;
  }

  const table = document.createElement("table");
  table.className = "min-w-full bg-gray-800 text-white rounded-lg shadow-md rounded-[8px]";
  table.innerHTML = `
    <thead class="bg-gray-700">
      <tr>
        <th class="py-2 px-4 text-left">ID</th>
        <th class="py-2 px-4 text-left">Type</th>
        <th class="py-2 px-4 text-left">Entry Time</th>
        <th class="py-2 px-4 text-left">Entry Price</th>
        <th class="py-2 px-4 text-left">Exit Time</th>
        <th class="py-2 px-4 text-left">Exit Price</th>
        <th class="py-2 px-4 text-left">PnL</th>
        <th class="py-2 px-4 text-left">Accum. PnL</th>
        <th class="py-2 px-4 text-left">Exit Reason</th>
      </tr>
    </thead>
    <tbody>
    </tbody>
  `;
  const tbody = table.querySelector("tbody")!;

  summaryData.forEach((op) => {
    const row = document.createElement("tr");
    row.className = "border-b border-gray-700";

    const pnlColor = op.pnl > 0 ? "text-green-500" : "text-red-500";

    row.innerHTML = `
      <td class="py-2 px-4">${op.operation_id}</td>
      <td class="py-2 px-4">${op.type}</td>
      <td class="py-2 px-4">${new Date(
        op.entry_timestamp * 1000
      ).toLocaleString()}</td>
      <td class="py-2 px-4">${op.entry_price.toFixed(2)}</td>
      <td class="py-2 px-4">${new Date(
        op.exit_timestamp * 1000
      ).toLocaleString()}</td>
      <td class="py-2 px-4">${op.exit_price.toFixed(2)}</td>
      <td class="py-2 px-4 ${pnlColor}">${op.pnl.toFixed(2)}</td>
      <td class="py-2 px-4">${op.accumulated_pnl.toFixed(2)}</td>
      <td class="py-2 px-4">${op.exit_reason}</td>
    `;
    tbody.appendChild(row);
  });

  operationsContainer.innerHTML = ""; // Clear previous content
  operationsContainer.appendChild(table);
}

document.addEventListener("DOMContentLoaded", async () => {
  const container = document.getElementById("chart-container")!;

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
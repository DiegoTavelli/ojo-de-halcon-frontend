import * as LightweightCharts from "lightweight-charts";
import { EMA, RSI, MACD } from "technicalindicators";

document.addEventListener("DOMContentLoaded", () => {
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

  let candlestickSeries = chart.addSeries(
    LightweightCharts.CandlestickSeries,{
    upColor: "#26a69a",
    downColor: "#ef5350",
    borderDownColor: "#ef5350",
    borderUpColor: "#26a69a",
    wickDownColor: "#ef5350",
    wickUpColor: "#26a69a",
  });

  // Indicator Series
  let emaSeries = chart.addSeries(LightweightCharts.LineSeries,{
    color: "rgba(255, 215, 0, 0.8)",
    lineWidth: 2,
    visible: false,
  });

  let rsiSeries = chart.addSeries(LightweightCharts.LineSeries, {
    color: "rgba(225, 100, 255, 0.8)",
    lineWidth: 2,
    priceScaleId: "rsi-scale", // Use a separate price scale for RSI
    visible: false,
  });

  let macdSeries = chart.addSeries(LightweightCharts.HistogramSeries, {
    color: "rgba(100, 150, 255, 0.8)",
    // pane: 2, // MACD in a separate pane
    visible: false,
  });

  chart.priceScale("right").applyOptions({
    scaleMargins: {
      top: 0.1, // 10% margin at the top
      bottom: 0.4, // 40% margin at the bottom
    },
  });

  // Create a series markers primitive
  // let seriesMarkers = 
  //     LightweightCharts.createSeriesMarkers(candlestickSeries);
  // candlestickSeries.createPriceLine();

  let historicalData: {
    closes: number[];
    klines: any[];
  } = {
    closes: [],
    klines: [],
  };

  // Listen for kline updates from the parent page
  document.addEventListener("kline-update", (e) => {
    const kline = (e as CustomEvent).detail;
    candlestickSeries.update(kline);

    // Store data for indicator calculation
    const existingKlineIndex = historicalData.klines.findIndex(
      (k) => k.time === kline.time
    );
    if (existingKlineIndex !== -1) {
      historicalData.klines[existingKlineIndex] = kline;
      historicalData.closes[existingKlineIndex] = kline.close;
    } else {
      historicalData.klines.push(kline);
      historicalData.closes.push(kline.close);
    }

    // Calculate and update indicators
    updateIndicators();
  });

  document.addEventListener("kline-reset", (e) => {
    const { klines } = (e as CustomEvent).detail;
    historicalData = {
      klines: [...klines],
      closes: klines.map((k: any) => k.close),
    };
    candlestickSeries.setData(historicalData.klines);
    updateAllIndicators();
  });

  function updateAllIndicators() {
    const closes = historicalData.closes;
    if (closes.length < 1) return;

    // EMA
    if (closes.length >= 20) {
      const emaResult = EMA.calculate({ period: 20, values: closes });
      const emaData = historicalData.klines
        .slice(historicalData.klines.length - emaResult.length)
        .map((k, i) => ({ time: k.time, value: emaResult[i] }));
      emaSeries.setData(emaData);
    }

    // RSI
    if (closes.length >= 14) {
      const rsiResult = RSI.calculate({ period: 14, values: closes });
      const rsiData = historicalData.klines
        .slice(historicalData.klines.length - rsiResult.length)
        .map((k, i) => ({ time: k.time, value: rsiResult[i] }));
      rsiSeries.setData(rsiData);
    }

    // MACD
    if (closes.length >= 26) {
      const macdResult = MACD.calculate({
        values: closes,
        fastPeriod: 12,
        slowPeriod: 26,
        signalPeriod: 9,
        SimpleMAOscillator: false,
        SimpleMASignal: false,
      });
      const macdData = historicalData.klines
        .slice(historicalData.klines.length - macdResult.length)
        .map((k, i) => ({
          time: k.time,
          value: macdResult[i].histogram,
        }));
      macdSeries.setData(macdData as any);
    }
  }

  function updateIndicators() {
    const closes = historicalData.closes;
    const lastKline = historicalData.klines[historicalData.klines.length - 1];

    if (!lastKline) return;

    // EMA Calculation
    if (closes.length >= 20) {
      const emaResult = EMA.calculate({ period: 20, values: closes });
      const lastEma = emaResult[emaResult.length - 1];
      emaSeries.update({ time: lastKline.time, value: lastEma });
    }

    // RSI Calculation
    if (closes.length >= 14) {
      const rsiResult = RSI.calculate({ period: 14, values: closes });
      const lastRsi = rsiResult[rsiResult.length - 1];
      rsiSeries.update({ time: lastKline.time, value: lastRsi });
    }

    // MACD Calculation
    if (closes.length >= 26) {
      const macdResult = MACD.calculate({
        values: closes,
        fastPeriod: 12,
        slowPeriod: 26,
        signalPeriod: 9,
        SimpleMAOscillator: false,
        SimpleMASignal: false,
      });
      const lastMacd = macdResult[macdResult.length - 1];
      if (lastMacd) {
        macdSeries.update({
          time: lastKline.time,
          value: lastMacd.histogram,
        });
      }
    }
  }

  // Listen for trade updates to draw markers
  document.addEventListener("trade-update", (e) => {
    const trade = (e as CustomEvent).detail;

    const newMarker: LightweightCharts.SeriesMarker<LightweightCharts.Time> = {
      time: (trade.entryTime / 1000) as LightweightCharts.UTCTimestamp,
      position: trade.side === "LONG" ? "belowBar" : "aboveBar",
      color: trade.side === "LONG" ? "#26a69a" : "#ef5350",
      shape: trade.side === "LONG" ? "arrowUp" : "arrowDown",
      text:
        trade.side === "LONG"
          ? `Buy @ ${trade.entryPrice}`
          : `Sell @ ${trade.entryPrice}`,
    };
    // This is a workaround as the original seriesMarkers is not available
    // candlestickSeries.setMarkers([...candlestickSeries.markers(), newMarker]);
    console.log('Trade marker to add:', newMarker);
  });

  // --- Listen for indicator toggles from the parent page ---
  document.addEventListener("toggle-indicator", (e) => {
    const { indicator, visible } = (e as CustomEvent).detail;

    switch (indicator) {
      case "ema":
        emaSeries.applyOptions({ visible });
        break;
      case "rsi":
        rsiSeries.applyOptions({ visible });
        break;
      case "macd":
        macdSeries.applyOptions({ visible });
        break;
    }
  });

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

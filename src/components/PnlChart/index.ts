import { Chart, registerables } from 'chart.js';
import 'chartjs-adapter-date-fns';
import { es } from 'date-fns/locale';

Chart.register(...registerables);

let pnlChart: Chart | null = null;
let rawPnlData: { x: number; y: number }[] = [];
let currentAggregation: 'daily' | 'monthly' = 'daily';

// Function to parse summary CSV data
function parseSummaryCSV(csvText: string): { x: number; y: number }[] {
  const lines = csvText.trim().split("\n");
  if (lines.length < 2) return [];
  const headers = lines[0].split(",");
  const exitTimestampIndex = headers.indexOf("exit_timestamp");
  const accumulatedPnlIndex = headers.indexOf("accumulated_pnl");

  if (exitTimestampIndex === -1 || accumulatedPnlIndex === -1) {
    console.error("CSV must have 'exit_timestamp' and 'accumulated_pnl' columns.");
    return [];
  }

  return lines.slice(1).map((line) => {
    const values = line.split(",");
    const time = parseInt(values[exitTimestampIndex], 10);
    const value = parseFloat(values[accumulatedPnlIndex]);
    return { x: time, y: value };
  }).sort((a, b) => a.x - b.x);
}

function aggregatePnlByMonth(data: { x: number; y: number }[]): { x: number; y: number }[] {
    if (data.length === 0) return [];
    const monthlyData = new Map<string, { x: number; y: number }>();
    data.forEach(point => {
        const date = new Date(point.x);
        const monthKey = `${date.getFullYear()}-${date.getMonth()}`;
        monthlyData.set(monthKey, point);
    });
    return Array.from(monthlyData.values()).sort((a, b) => a.x - b.x);
}

function updateChartData() {
    if (!pnlChart) return;
    const data = currentAggregation === 'monthly' ? aggregatePnlByMonth(rawPnlData) : rawPnlData;
    pnlChart.data.datasets[0].data = data;
    
    pnlChart.options.scales!.x!.time!.unit = currentAggregation === 'monthly' ? 'month' : 'day';
    
    pnlChart.update();
}

function setTimeRange(range: string) {
    if (!pnlChart || rawPnlData.length === 0) return;

    const lastDataPoint = rawPnlData[rawPnlData.length - 1];
    if (!lastDataPoint) return;

    let min: number;
    const max = lastDataPoint.x;

    if (range === 'all') {
        min = rawPnlData[0].x;
    } else {
        const fromDate = new Date(max);
        switch (range) {
            case '1m': fromDate.setMonth(fromDate.getMonth() - 1); break;
            case '3m': fromDate.setMonth(fromDate.getMonth() - 3); break;
            case '6m': fromDate.setMonth(fromDate.getMonth() - 6); break;
            case '1y': fromDate.setFullYear(fromDate.getFullYear() - 1); break;
            default: min = rawPnlData[0].x; break;
        }
        min = fromDate.getTime();
    }

    pnlChart.options.scales!.x!.min = min;
    pnlChart.options.scales!.x!.max = max;
    pnlChart.update();
}

function setup(summaryCsvText: string) {
    const canvas = document.getElementById("pnl-canvas") as HTMLCanvasElement;
    if (!canvas) return;

    if (pnlChart) {
        pnlChart.destroy();
    }

    rawPnlData = parseSummaryCSV(summaryCsvText);

    pnlChart = new Chart(canvas, {
        type: 'line',
        data: {
            datasets: [{
                label: 'Accumulated PnL',
                data: rawPnlData,
                borderColor: '#6366f1',
                backgroundColor: 'rgba(99, 102, 241, 0.5)',
                borderWidth: 2,
                pointRadius: 0,
                tension: 0.1,
            }]
        },
        options: {
            responsive: true,
            maintainAspectRatio: false,
            scales: {
                x: {
                    type: 'time',
                    time: {
                        unit: 'day',
                        tooltipFormat: 'dd MMM yyyy',
                        displayFormats: {
                            day: 'dd MMM',
                            month: 'MMM yyyy'
                        }
                    },
                    adapters: {
                        date: {
                            locale: es
                        }
                    },
                    ticks: { color: '#94a3b8' },
                    grid: { color: 'rgba(255, 255, 255, 0.1)' }
                },
                y: {
                    ticks: { 
                        color: '#94a3b8',
                        callback: (value) => `$${Number(value).toLocaleString()}`
                    },
                    grid: { color: 'rgba(255, 255, 255, 0.1)' }
                }
            },
            plugins: {
                legend: { display: false },
                tooltip: {
                    mode: 'index',
                    intersect: false,
                    callbacks: {
                        label: (context) => `PnL: $${context.parsed.y.toLocaleString()}`
                    }
                }
            }
        }
    });
    updateChartData();
}

document.addEventListener("DOMContentLoaded", () => {
    const dropZone = document.getElementById("drop-zone")!;
    const fileInput = document.getElementById("file-input") as HTMLInputElement;
    const chartContent = document.getElementById("chart-content")!;
    const timeRangeControls = document.getElementById("time-range-controls")!;
    const aggregationControls = document.getElementById("aggregation-controls")!;

    const handleFiles = (files: FileList) => {
        if (files.length !== 1) return;
        const summaryFile = files[0];
        if (!summaryFile.name.includes("summary")) return;
        
        const reader = new FileReader();
        reader.onload = (e) => {
            const csvText = e.target?.result as string;
            dropZone.classList.add("hidden");
            chartContent.classList.remove("hidden");
            setup(csvText);
        };
        reader.readAsText(summaryFile);
    };

    dropZone.addEventListener("click", () => fileInput.click());
    fileInput.addEventListener("change", () => {
        if (fileInput.files) handleFiles(fileInput.files);
    });

    dropZone.addEventListener("dragover", (e) => { e.preventDefault(); dropZone.classList.add("border-primary"); });
    dropZone.addEventListener("dragleave", (e) => { e.preventDefault(); dropZone.classList.remove("border-primary"); });
    dropZone.addEventListener("drop", (e) => {
        e.preventDefault();
        dropZone.classList.remove("border-primary");
        if (e.dataTransfer?.files) handleFiles(e.dataTransfer.files);
    });

    timeRangeControls.addEventListener('click', (e) => {
        const target = e.target as HTMLButtonElement;
        const range = target.dataset.range;
        if (range) {
            setTimeRange(range);
            timeRangeControls.querySelectorAll('button').forEach(btn => btn.classList.remove('bg-primary/80'));
            target.classList.add('bg-primary/80');
        }
    });

    aggregationControls.addEventListener('click', (e) => {
        const target = e.target as HTMLButtonElement;
        const aggregation = target.dataset.aggregation as 'daily' | 'monthly';
        if (aggregation && aggregation !== currentAggregation) {
            currentAggregation = aggregation;
            updateChartData();
            aggregationControls.querySelectorAll('button').forEach(btn => btn.classList.remove('bg-primary'));
            target.classList.add('bg-primary');
        }
    });
});
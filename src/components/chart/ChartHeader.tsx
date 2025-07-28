// src/components/chart/ChartHeader.tsx
import React, { useState, useEffect } from 'react';
import { chartStore } from '../../logic/chartStore';
import type { Timeframe } from '../../types';
import IndicatorControls from './IndicatorControls';
import PlaybackControls from './PlaybackControls';
import { match } from 'ts-pattern';

const TimeframeControl: React.FC<{
  currentTimeframe: Timeframe;
  onChange: (tf: Timeframe) => void;
}> = ({ currentTimeframe, onChange }) => {
  const timeframes: Timeframe[] = ['1m', '5m', '15m', '1h', '4h'];
  return (
    <div className="flex items-center bg-gray-700 rounded-md p-1">
      {timeframes.map((tf) => (
        <button
          key={tf}
          onClick={() => onChange(tf)}
          className={`px-3 py-1 text-sm font-bold rounded-md transition-colors duration-200 ${
            currentTimeframe === tf
              ? 'bg-indigo-600 text-white'
              : 'text-gray-300 hover:bg-gray-600'
          }`}
        >
          {tf}
        </button>
      ))}
    </div>
  );
};

export const ChartHeader: React.FC = () => {
  const [state, setState] = useState(chartStore.getState());

  useEffect(() => {
    const unsubscribe = chartStore.subscribe(setState);
    return unsubscribe;
  }, []);

  return (
    <header className="flex-shrink-0 bg-gray-800 border-b border-gray-700 p-2 flex items-center justify-between shadow-md z-20">
      <div className="flex items-center gap-4">
        <h1 className="text-xl font-bold text-white px-2">Simulador</h1>
        <button
          id="start-backtest-btn"
          onClick={chartStore.start}
          disabled={state.isStarting || !state.isConnected}
          className="px-6 py-2 text-sm font-bold text-white rounded-md bg-gradient-to-r from-purple-600 to-blue-500 hover:from-purple-700 hover:to-blue-600 focus:outline-none focus:ring-2 focus:ring-offset-2 focus:ring-offset-gray-800 focus:ring-purple-500 disabled:opacity-50 disabled:cursor-not-allowed transition-all duration-300 ease-in-out transform hover:scale-105"
        >
          {match(state)
            .with({ isStarting: true }, () => (
              <span className="flex items-center justify-center">
                <svg
                  className="animate-spin -ml-1 mr-3 h-5 w-5 text-white"
                  xmlns="http://www.w3.org/2000/svg"
                  fill="none"
                  viewBox="0 0 24 24"
                >
                  <circle
                    className="opacity-25"
                    cx="12"
                    cy="12"
                    r="10"
                    stroke="currentColor"
                    strokeWidth="4"
                  ></circle>
                  <path
                    className="opacity-75"
                    fill="currentColor"
                    d="M4 12a8 8 0 018-8V0C5.373 0 0 5.373 0 12h4zm2 5.291A7.962 7.962 0 014 12H0c0 3.042 1.135 5.824 3 7.938l3-2.647z"
                  ></path>
                </svg>
                En Progreso...
              </span>
            ))
            .with({ isConnected: false }, () => 'Conectando...')
            .otherwise(() => 'Iniciar')}
        </button>
        <TimeframeControl
          currentTimeframe={state.currentTimeframe}
          onChange={chartStore.changeTimeframe}
        />
      </div>

      <IndicatorControls />

      <PlaybackControls
        speed={state.speed}
        onChangeSpeed={chartStore.changeSpeed}
      />
    </header>
  );
};

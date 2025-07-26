// src/components/chart/IndicatorControls.tsx
import React, { useState } from 'react';

type Indicator = 'ema' | 'rsi' | 'macd';

const IndicatorControls: React.FC = () => {
  const [activeIndicators, setActiveIndicators] = useState<Record<Indicator, boolean>>({
    ema: false,
    rsi: false,
    macd: false,
  });

  const toggleIndicator = (indicator: Indicator) => {
    const newActiveState = !activeIndicators[indicator];
    setActiveIndicators(prev => ({ ...prev, [indicator]: newActiveState }));
    document.dispatchEvent(new CustomEvent('toggle-indicator', {
      detail: { indicator, visible: newActiveState }
    }));
  };

  const getButtonClasses = (indicator: Indicator) => {
    return `px-3 py-1.5 text-xs font-medium text-white rounded-md transition-all ${
      activeIndicators[indicator]
        ? 'bg-indigo-600'
        : 'bg-gray-700 hover:bg-gray-600'
    } focus:outline-none focus:ring-2 focus:ring-offset-2 focus:ring-offset-gray-800 focus:ring-indigo-500`;
  };

  return (
    <div id="indicator-controls" className="flex items-center gap-2">
      <button
        onClick={() => toggleIndicator('ema')}
        className={getButtonClasses('ema')}
      >
        EMA
      </button>
      <button
        onClick={() => toggleIndicator('rsi')}
        className={getButtonClasses('rsi')}
      >
        RSI
      </button>
      <button
        onClick={() => toggleIndicator('macd')}
        className={getButtonClasses('macd')}
      >
        MACD
      </button>
    </div>
  );
};

export default IndicatorControls;

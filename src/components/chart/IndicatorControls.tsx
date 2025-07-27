// src/components/chart/IndicatorControls.tsx
import React, { useState } from 'react';
import { match } from 'ts-pattern';

type Indicator = 'ema' | 'rsi' | 'macd';
const indicators: Indicator[] = ['ema', 'rsi', 'macd'];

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

  const getButtonClasses = (isActive: boolean) => {
    const activeClass = match(isActive)
      .with(true, () => 'bg-indigo-600')
      .otherwise(() => 'bg-gray-700 hover:bg-gray-600');

    return `px-3 py-1.5 text-xs font-medium text-white rounded-md transition-all ${activeClass} focus:outline-none focus:ring-2 focus:ring-offset-2 focus:ring-offset-gray-800 focus:ring-indigo-500`;
  };

  return (
    <div id="indicator-controls" className="flex items-center gap-2">
      {indicators.map((indicator) => (
        <button
          key={indicator}
          onClick={() => toggleIndicator(indicator)}
          className={getButtonClasses(activeIndicators[indicator])}
        >
          {indicator.toUpperCase()}
        </button>
      ))}
    </div>
  );
};

export default IndicatorControls;
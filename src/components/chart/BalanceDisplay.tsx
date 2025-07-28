// src/components/chart/BalanceDisplay.tsx
import React, { useState, useEffect } from 'react';
import { chartStore } from '../../logic/chartStore';

export const BalanceDisplay: React.FC = () => {
  const [balance, setBalance] = useState(chartStore.getState().balance);
  const [equity, setEquity] = useState(chartStore.getState().equity);
  const [unrealizedPnL, setUnrealizedPnL] = useState(
    chartStore.getState().unrealizedPnL,
  );

  useEffect(() => {
    const unsubscribe = chartStore.subscribe((state) => {
      setBalance(state.balance);
      setEquity(state.equity);
      setUnrealizedPnL(state.unrealizedPnL);
    });
    return unsubscribe;
  }, []);

  const pnlColor =
    unrealizedPnL > 0
      ? 'text-green-400'
      : unrealizedPnL < 0
        ? 'text-red-400'
        : 'text-gray-400';

  return (
    <div className="bg-gray-800 rounded-lg shadow-xl p-4 grid grid-cols-3 gap-4 text-center">
      <div>
        <h2 className="text-sm font-semibold text-gray-400 uppercase tracking-wider">
          Balance
        </h2>
        <p className="text-2xl font-bold text-blue-400 mt-2">
          $
          {balance.toLocaleString('en-US', {
            minimumFractionDigits: 2,
            maximumFractionDigits: 2,
          })}
        </p>
      </div>
      <div>
        <h2 className="text-sm font-semibold text-gray-400 uppercase tracking-wider">
          Equity
        </h2>
        <p className="text-2xl font-bold text-white mt-2">
          $
          {equity.toLocaleString('en-US', {
            minimumFractionDigits: 2,
            maximumFractionDigits: 2,
          })}
        </p>
      </div>
      <div>
        <h2 className="text-sm font-semibold text-gray-400 uppercase tracking-wider">
          Unrealized P/L
        </h2>
        <p className={`text-2xl font-bold ${pnlColor} mt-2`}>
          $
          {unrealizedPnL.toLocaleString('en-US', {
            minimumFractionDigits: 2,
            maximumFractionDigits: 2,
          })}
        </p>
      </div>
    </div>
  );
};

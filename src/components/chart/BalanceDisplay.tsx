// src/components/chart/BalanceDisplay.tsx
import React, { useState, useEffect } from 'react';
import { chartStore } from '../../logic/chartStore';

export const BalanceDisplay: React.FC = () => {
  const [balance, setBalance] = useState(chartStore.getState().balance);

  useEffect(() => {
    const unsubscribe = chartStore.subscribe(state => {
      setBalance(state.balance);
    });
    return unsubscribe;
  }, []);

  return (
    <div className="bg-gray-800 rounded-lg shadow-xl p-4 flex flex-col justify-center items-center">
      <h2 className="text-sm font-semibold text-gray-400 uppercase tracking-wider">Balance de la Cuenta</h2>
      <p className="text-3xl font-bold text-green-400 mt-2">
        ${balance.toLocaleString('en-US', { minimumFractionDigits: 2, maximumFractionDigits: 2 })}
      </p>
    </div>
  );
};

// src/components/chart/PositionsTable.tsx
import React, { useState, useEffect } from 'react';
import { chartStore } from '../../logic/chartStore';
import type { Trade } from '../../types';

export const PositionsTable: React.FC = () => {
  const [trades, setTrades] = useState<Trade[]>(chartStore.getState().trades);

  useEffect(() => {
    const unsubscribe = chartStore.subscribe(state => {
      setTrades(state.trades);
    });
    return unsubscribe;
  }, []);

  return (
    <div className="bg-gray-800 rounded-lg shadow-xl flex-grow overflow-hidden">
      <div className="h-full overflow-y-auto">
        <table className="w-full text-sm text-left text-gray-300">
          <thead className="text-xs text-gray-400 uppercase bg-gray-700 sticky top-0 z-10">
            <tr>
              <th scope="col" className="px-4 py-2">ID</th>
              <th scope="col" className="px-4 py-2">Tipo</th>
              <th scope="col" className="px-4 py-2">Entrada</th>
              <th scope="col" className="px-4 py-2">Salida</th>
              <th scope="col" className="px-4 py-2">Estado</th>
              <th scope="col" className="px-4 py-2">PnL</th>
            </tr>
          </thead>
          <tbody className="divide-y divide-gray-700">
            {trades.map((trade) => (
              <tr key={trade.id} id={`trade-${trade.id}`} className="bg-gray-800 hover:bg-gray-700 transition-colors duration-200">
                <td className="px-4 py-2 font-medium text-gray-50 whitespace-nowrap">{trade.id}</td>
                <td className={`px-4 py-2 font-semibold ${trade.side === 'LONG' ? 'text-green-400' : 'text-red-400'}`}>{trade.side}</td>
                <td className="px-4 py-2">{trade.entryPrice.toFixed(2)}</td>
                <td className="px-4 py-2">{trade.exitPrice ? trade.exitPrice.toFixed(2) : '-'}</td>
                <td className="px-4 py-2">
                  {trade.status === 'OPEN' ? (
                    <span className="px-2 inline-flex text-xs leading-5 font-semibold rounded-full bg-blue-500 text-blue-100">ABIERTA</span>
                  ) : (
                    <span className="px-2 inline-flex text-xs leading-5 font-semibold rounded-full bg-gray-500 text-gray-100">CERRADA</span>
                  )}
                </td>
                <td className={`px-4 py-2 font-bold ${trade.pnl && trade.pnl >= 0 ? 'text-green-400' : 'text-red-400'}`}>
                  {trade.pnl ? trade.pnl.toFixed(2) : '-'}
                </td>
              </tr>
            ))}
          </tbody>
        </table>
      </div>
    </div>
  );
};

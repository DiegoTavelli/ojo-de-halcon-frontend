// src/components/chart/PositionsTable.tsx
import React, { useState, useEffect } from 'react';
import { chartStore } from '../../logic/chartStore';
import type { Trade } from '../../types';
import { match, P } from 'ts-pattern';

const StatusBadge: React.FC<{ status: Trade['status'] }> = ({ status }) =>
  match(status)
    .with('OPEN', () => (
      <span className="px-2 inline-flex text-xs leading-5 font-semibold rounded-full bg-blue-500 text-blue-100">
        ABIERTA
      </span>
    ))
    .with('CLOSED', () => (
      <span className="px-2 inline-flex text-xs leading-5 font-semibold rounded-full bg-gray-500 text-gray-100">
        CERRADA
      </span>
    ))
    .exhaustive();

export const PositionsTable: React.FC = () => {
  const [trades, setTrades] = useState<Trade[]>(chartStore.getState().trades);

  useEffect(() => {
    const unsubscribe = chartStore.subscribe(state => {
      setTrades(state.trades);
    });
    return unsubscribe;
  }, []);

  const getSideClass = (side: Trade['side']) =>
    match(side)
      .with('LONG', () => 'text-green-400')
      .otherwise(() => 'text-red-400');

  const getPnlClass = (pnl: Trade['pnl']) =>
    match(pnl)
      .with(P.when(p => p != null && p > 0), () => 'text-green-400')
      .with(P.when(p => p != null && p < 0), () => 'text-red-400')
      .otherwise(() => 'text-gray-400');

  const formatOptionalNumber = (value: number | null | undefined) =>
    match(value)
      .with(P.number, v => v.toFixed(2))
      .otherwise(() => '-');

  return (
    <div className="bg-gray-800 rounded-lg shadow-xl flex-grow overflow-hidden">
      <div className="h-full overflow-y-auto">
        <table className="w-full text-sm text-left text-gray-300">
          <thead className="text-xs text-gray-400 uppercase bg-gray-700 sticky top-0 z-10">
            <tr>
              <th scope="col" className="px-4 py-2">ID</th>
              <th scope="col" className="px-4 py-2">Tipo</th>
              <th scope="col" className="px-4 py-2">Cantidad</th>
              <th scope="col" className="px-4 py-2">Inversión (USDT)</th>
              <th scope="col" className="px-4 py-2">Entrada</th>
              <th scope="col" className="px-4 py-2">Salida</th>
              <th scope="col" className="px-4 py-2">Estado</th>
              <th scope="col" className="px-4 py-2">PnL</th>
            </tr>
          </thead>
          <tbody className="divide-y divide-gray-700">
            {trades.map((trade) => {
              const investment = trade.quantity * trade.entryPrice;
              const assetName = trade.symbol.replace('USDT', '');
              return (
                <tr key={`${trade.id}-${trade.pnl}`} id={`trade-${trade.id}`} className="bg-gray-800 hover:bg-gray-700 transition-colors duration-200">
                  <td className="px-4 py-2 font-medium text-gray-50 whitespace-nowrap">{trade.id}</td>
                  <td className={`px-4 py-2 font-semibold ${getSideClass(trade.side)}`}>{trade.side}</td>
                  <td className="px-4 py-2">{`${trade.quantity.toFixed(3)} ${assetName}`}</td>
                  <td className="px-4 py-2">{`${investment.toFixed(2)}`}</td>
                  <td className="px-4 py-2">{trade.entryPrice.toFixed(2)}</td>
                  <td className="px-4 py-2">
                    {trade.status === 'OPEN' && trade.takeProfitPrice ? (
                      <span
                        className="text-yellow-400"
                        title="Take Profit Target"
                      >
                        {`→ ${trade.takeProfitPrice.toFixed(2)}`}
                      </span>
                    ) : (
                      formatOptionalNumber(trade.exitPrice)
                    )}
                  </td>
                  <td className="px-4 py-2">
                    <StatusBadge status={trade.status} />
                  </td>
                  <td className={`px-4 py-2 font-bold ${getPnlClass(trade.pnl)}`}>
                    {formatOptionalNumber(trade.pnl)}
                  </td>
                </tr>
              );
            })}
          </tbody>
        </table>
      </div>
    </div>
  );
};
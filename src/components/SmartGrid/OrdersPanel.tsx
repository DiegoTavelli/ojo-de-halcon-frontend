// React importado por JSX transform automático
import type { SymbolState, OrderLevel } from './types';

interface Props {
  state: SymbolState | null;
}

export default function OrdersPanel({ state }: Props) {
  if (!state || state.state === 'IDLE' || !state.config) {
    return (
      <div style={{ padding: 32, textAlign: 'center', color: '#334155', fontFamily: 'monospace', fontSize: 13 }}>
        Seleccioná un grid activo para ver sus órdenes
      </div>
    );
  }

  const cfg = state.config;
  const levels = [...state.levels].sort((a, b) => b.price - a.price);
  const currentPrice = cfg.centerPrice; // aproximación visual

  return (
    <div style={{ padding: 16 }}>
      {/* Header del grid */}
      <div style={{ marginBottom: 16, padding: 12, background: '#0f1117', border: '1px solid #1e293b', borderRadius: 8 }}>
        <div style={{ display: 'flex', gap: 24, flexWrap: 'wrap' }}>
          <div>
            <div style={{ fontSize: 8, color: '#475569', textTransform: 'uppercase', marginBottom: 3 }}>Símbolo</div>
            <div style={{ fontSize: 14, fontWeight: 700, fontFamily: 'monospace', color: '#e2e8f0' }}>{state.symbol}</div>
          </div>
          <div>
            <div style={{ fontSize: 8, color: '#475569', textTransform: 'uppercase', marginBottom: 3 }}>Tipo</div>
            <div style={{ fontSize: 12, fontFamily: 'monospace', color: cfg.type === 'SHORT' ? '#f87171' : cfg.type === 'LONG' ? '#4ade80' : '#60a5fa' }}>
              {cfg.type}
            </div>
          </div>
          <div>
            <div style={{ fontSize: 8, color: '#475569', textTransform: 'uppercase', marginBottom: 3 }}>Centro</div>
            <div style={{ fontSize: 12, fontFamily: 'monospace', color: '#94a3b8' }}>${cfg.centerPrice.toFixed(4)}</div>
          </div>
          <div>
            <div style={{ fontSize: 8, color: '#475569', textTransform: 'uppercase', marginBottom: 3 }}>Límites</div>
            <div style={{ fontSize: 12, fontFamily: 'monospace', color: '#94a3b8' }}>
              ${cfg.lowerLimit.toFixed(3)} — ${cfg.upperLimit.toFixed(3)}
            </div>
          </div>
          <div>
            <div style={{ fontSize: 8, color: '#475569', textTransform: 'uppercase', marginBottom: 3 }}>Spacing</div>
            <div style={{ fontSize: 12, fontFamily: 'monospace', color: '#94a3b8' }}>{(cfg.spacingPct * 100).toFixed(1)}%</div>
          </div>
          {state.stopPrice != null && (
            <div>
              <div style={{ fontSize: 8, color: '#fbbf24', textTransform: 'uppercase', marginBottom: 3 }}>Stop dinámico</div>
              <div style={{ fontSize: 12, fontFamily: 'monospace', color: '#fbbf24' }}>${state.stopPrice.toFixed(4)}</div>
            </div>
          )}
        </div>
      </div>

      {/* Lista de órdenes */}
      {levels.length === 0 ? (
        <div style={{ textAlign: 'center', color: '#334155', fontFamily: 'monospace', fontSize: 12, padding: 24 }}>
          Sin niveles registrados
        </div>
      ) : (
        <div>
          <div style={{ display: 'grid', gridTemplateColumns: '80px 60px 70px 70px 1fr', gap: 8, padding: '4px 8px', marginBottom: 4 }}>
            {['Precio', 'Lado', 'Qty', 'Estado', 'Order ID'].map((h) => (
              <div key={h} style={{ fontSize: 8, color: '#475569', textTransform: 'uppercase', letterSpacing: '0.06em' }}>{h}</div>
            ))}
          </div>
          {levels.map((lv, i) => (
            <LevelRow key={i} lv={lv} centerPrice={currentPrice} />
          ))}
        </div>
      )}
    </div>
  );
}

function LevelRow({ lv, centerPrice }: { lv: OrderLevel; centerPrice: number }) {
  const isNearCenter = Math.abs(lv.price / centerPrice - 1) < 0.005;
  const rowBg = lv.filled
    ? lv.side === 'BUY' ? 'rgba(96,165,250,0.06)' : 'rgba(248,113,113,0.04)'
    : 'transparent';

  return (
    <div style={{
      display: 'grid', gridTemplateColumns: '80px 60px 70px 70px 1fr',
      gap: 8, padding: '6px 8px', background: rowBg,
      borderRadius: 4, borderLeft: isNearCenter ? '2px solid #334155' : '2px solid transparent',
      marginBottom: 1,
    }}>
      <div style={{ fontSize: 11, fontFamily: 'monospace', color: '#94a3b8' }}>
        ${lv.price.toFixed(4)}
      </div>
      <div style={{
        fontSize: 10, fontFamily: 'monospace', fontWeight: 600,
        color: lv.side === 'BUY' ? '#60a5fa' : '#f87171',
      }}>
        {lv.side}
      </div>
      <div style={{ fontSize: 10, fontFamily: 'monospace', color: '#64748b' }}>
        {lv.qty.toFixed(4)}
      </div>
      <div>
        {lv.filled ? (
          <span style={{ fontSize: 9, padding: '1px 6px', borderRadius: 99, background: 'rgba(74,222,128,0.1)', color: '#4ade80', border: '1px solid rgba(74,222,128,0.2)' }}>
            FILLED
          </span>
        ) : lv.orderId ? (
          <span style={{ fontSize: 9, padding: '1px 6px', borderRadius: 99, background: 'rgba(96,165,250,0.08)', color: '#60a5fa', border: '1px solid rgba(96,165,250,0.2)' }}>
            ABIERTA
          </span>
        ) : (
          <span style={{ fontSize: 9, padding: '1px 6px', borderRadius: 99, background: 'rgba(71,85,105,0.1)', color: '#475569', border: '1px solid rgba(71,85,105,0.15)' }}>
            PENDIENTE
          </span>
        )}
      </div>
      <div style={{ fontSize: 9, fontFamily: 'monospace', color: '#334155', overflow: 'hidden', textOverflow: 'ellipsis', whiteSpace: 'nowrap' }}>
        {lv.orderId ?? '—'}
      </div>
    </div>
  );
}

import type { PoolState, EpisodeRecord } from './types';

interface Props {
  pool: PoolState;
  episodes: EpisodeRecord[];
}

export default function PoolPanel({ pool, episodes }: Props) {
  const deployed = pool.totalUSD - pool.availableUSD;
  const deployedPct = pool.totalUSD > 0 ? (deployed / pool.totalUSD) * 100 : 0;
  const allocated = Object.entries(pool.allocated).sort((a, b) => b[1] - a[1]);

  return (
    <div style={{ display: 'grid', gridTemplateColumns: '280px 1fr', gap: 16, padding: 16, height: '100%' }}>

      {/* Panel izquierdo — Pool */}
      <div style={{ display: 'flex', flexDirection: 'column', gap: 12 }}>
        <div style={{ padding: 14, background: '#0f1117', border: '1px solid #1e293b', borderRadius: 8 }}>
          <div style={{ fontSize: 10, color: '#475569', textTransform: 'uppercase', letterSpacing: '0.06em', marginBottom: 10 }}>Capital Pool</div>

          {/* Barra de utilización */}
          <div style={{ marginBottom: 12 }}>
            <div style={{ display: 'flex', justifyContent: 'space-between', marginBottom: 4 }}>
              <span style={{ fontSize: 11, color: '#64748b', fontFamily: 'monospace' }}>Desplegado</span>
              <span style={{ fontSize: 11, fontFamily: 'monospace', color: deployedPct > 80 ? '#fbbf24' : '#64748b' }}>
                {deployedPct.toFixed(0)}%
              </span>
            </div>
            <div style={{ height: 6, background: '#1e293b', borderRadius: 99, overflow: 'hidden' }}>
              <div style={{
                height: '100%', borderRadius: 99,
                width: `${Math.min(100, deployedPct)}%`,
                background: deployedPct > 85 ? '#f87171' : deployedPct > 65 ? '#fbbf24' : '#4ade80',
                transition: 'width 0.3s',
              }} />
            </div>
          </div>

          <div style={{ display: 'grid', gridTemplateColumns: '1fr 1fr', gap: 8 }}>
            <div>
              <div style={{ fontSize: 8, color: '#475569', marginBottom: 2 }}>Disponible</div>
              <div style={{ fontSize: 16, fontWeight: 700, fontFamily: 'monospace', color: '#4ade80' }}>${pool.availableUSD.toFixed(0)}</div>
            </div>
            <div>
              <div style={{ fontSize: 8, color: '#475569', marginBottom: 2 }}>Desplegado</div>
              <div style={{ fontSize: 16, fontWeight: 700, fontFamily: 'monospace', color: '#e2e8f0' }}>${deployed.toFixed(0)}</div>
            </div>
            <div>
              <div style={{ fontSize: 8, color: '#475569', marginBottom: 2 }}>Total</div>
              <div style={{ fontSize: 13, fontFamily: 'monospace', color: '#94a3b8' }}>${pool.totalUSD.toFixed(0)}</div>
            </div>
            <div>
              <div style={{ fontSize: 8, color: '#475569', marginBottom: 2 }}>Grids activos</div>
              <div style={{ fontSize: 13, fontFamily: 'monospace', color: '#94a3b8' }}>{allocated.length}</div>
            </div>
          </div>
        </div>

        {/* Desglose por símbolo */}
        {allocated.length > 0 && (
          <div style={{ padding: 12, background: '#0f1117', border: '1px solid #1e293b', borderRadius: 8, flex: 1, overflowY: 'auto' }}>
            <div style={{ fontSize: 9, color: '#475569', textTransform: 'uppercase', letterSpacing: '0.06em', marginBottom: 8 }}>Asignación</div>
            {allocated.map(([sym, amount]) => (
              <div key={sym} style={{ display: 'flex', justifyContent: 'space-between', alignItems: 'center', marginBottom: 6 }}>
                <span style={{ fontSize: 11, fontFamily: 'monospace', color: '#94a3b8' }}>{sym.replace('USDT', '')}</span>
                <span style={{ fontSize: 11, fontFamily: 'monospace', color: '#60a5fa' }}>${amount}</span>
              </div>
            ))}
          </div>
        )}
      </div>

      {/* Panel derecho — Historial episodios */}
      <div style={{ padding: 14, background: '#0f1117', border: '1px solid #1e293b', borderRadius: 8, overflowY: 'auto' }}>
        <div style={{ fontSize: 10, color: '#475569', textTransform: 'uppercase', letterSpacing: '0.06em', marginBottom: 12 }}>
          Episodios cerrados ({episodes.length})
        </div>

        {episodes.length === 0 ? (
          <div style={{ color: '#334155', fontFamily: 'monospace', fontSize: 12, textAlign: 'center', paddingTop: 24 }}>
            Sin episodios aún
          </div>
        ) : (
          <div>
            {/* Header */}
            <div style={{ display: 'grid', gridTemplateColumns: '90px 70px 60px 50px 60px 80px', gap: 8, padding: '0 4px', marginBottom: 6 }}>
              {['Símbolo', 'Tipo', 'PnL', 'RTs', 'Días', 'Cierre'].map((h) => (
                <div key={h} style={{ fontSize: 8, color: '#475569', textTransform: 'uppercase', letterSpacing: '0.06em' }}>{h}</div>
              ))}
            </div>
            {episodes.map((ep) => (
              <EpisodeRow key={ep.tradeId} ep={ep} />
            ))}
          </div>
        )}
      </div>
    </div>
  );
}

function EpisodeRow({ ep }: { ep: EpisodeRecord }) {
  const pnlColor = ep.pnlUSD > 0 ? '#4ade80' : ep.pnlUSD < 0 ? '#f87171' : '#64748b';
  const typeColor = ep.type === 'SHORT' ? '#f87171' : ep.type === 'LONG' ? '#4ade80' : '#60a5fa';
  const closeDate = new Date(ep.closedAt).toLocaleDateString('es', { day: '2-digit', month: '2-digit' });

  return (
    <div style={{ display: 'grid', gridTemplateColumns: '90px 70px 60px 50px 60px 80px', gap: 8, padding: '5px 4px', borderBottom: '1px solid rgba(30,41,59,0.4)' }}>
      <div style={{ fontSize: 11, fontFamily: 'monospace', color: '#94a3b8' }}>{ep.symbol.replace('USDT', '')}</div>
      <div style={{ fontSize: 10, fontFamily: 'monospace', color: typeColor }}>{ep.type}</div>
      <div style={{ fontSize: 11, fontFamily: 'monospace', fontWeight: 600, color: pnlColor }}>
        {ep.pnlUSD >= 0 ? '+' : ''}${ep.pnlUSD.toFixed(2)}
      </div>
      <div style={{ fontSize: 11, fontFamily: 'monospace', color: '#64748b' }}>{ep.roundTrips}</div>
      <div style={{ fontSize: 11, fontFamily: 'monospace', color: '#64748b' }}>{ep.daysActive}d</div>
      <div style={{ fontSize: 9, fontFamily: 'monospace', color: '#475569' }}>{closeDate}</div>
    </div>
  );
}

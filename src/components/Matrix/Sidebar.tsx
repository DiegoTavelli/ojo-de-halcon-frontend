import React from 'react';
import type { NavSection, CapitalState } from './types';
import CapitalPanel from './CapitalPanel';

interface Props {
  active: NavSection;
  onNav: (s: NavSection) => void;
  capital: CapitalState;
  motorOnline: boolean;
}

export default function Sidebar({ active, onNav, capital, motorOnline }: Props) {
  return (
    <aside style={{ width: 256, flexShrink: 0, display: 'flex', flexDirection: 'column', height: '100vh', background: '#080b10', borderRight: '1px solid rgba(51,65,85,0.5)' }}>
      {/* Logo / título */}
      <div style={{ display: 'flex', alignItems: 'center', gap: 12, padding: '20px', borderBottom: '1px solid rgba(51,65,85,0.4)' }}>
        <a href="/" style={{ display: 'flex', alignItems: 'center', gap: 8, textDecoration: 'none' }}>
          <svg style={{ width: 18, height: 18, color: '#818cf8' }} fill="none" viewBox="0 0 24 24" strokeWidth="1.5" stroke="currentColor">
            <path strokeLinecap="round" strokeLinejoin="round" d="M9 15 3 9m0 0 6-6M3 9h12a6 6 0 0 1 0 12h-3" />
          </svg>
          <span style={{ fontSize: 11, color: '#475569' }}>Inicio</span>
        </a>
        <div style={{ flex: 1 }} />
        <div style={{ display: 'flex', alignItems: 'center', gap: 6 }}>
          <div style={{
            width: 7, height: 7, borderRadius: '50%',
            background: motorOnline ? '#4ade80' : '#ef4444',
          }} />
          <span style={{ fontSize: 10, fontFamily: 'monospace', color: motorOnline ? '#4ade80' : '#ef4444' }}>
            {motorOnline ? 'online' : 'offline'}
          </span>
        </div>
      </div>

      {/* Nav */}
      <nav style={{ padding: '12px', display: 'flex', flexDirection: 'column', gap: 4 }}>
        <NavBtn
          label="Capital"
          active={active === 'capital'}
          onClick={() => onNav('capital')}
          icon={
            <svg style={{ width: 16, height: 16 }} fill="none" viewBox="0 0 24 24" strokeWidth="1.5" stroke="currentColor">
              <path strokeLinecap="round" strokeLinejoin="round" d="M2.25 18.75a60.07 60.07 0 0 1 15.797 2.101c.727.198 1.453-.342 1.453-1.096V18.75M3.75 4.5v.75A.75.75 0 0 1 3 6h-.75m0 0v-.375c0-.621.504-1.125 1.125-1.125H20.25M2.25 6v9m18-10.5v.75c0 .414.336.75.75.75h.75m-1.5-1.5h.375c.621 0 1.125.504 1.125 1.125v9.75c0 .621-.504 1.125-1.125 1.125h-.375m1.5-1.5H21a.75.75 0 0 0-.75.75v.75m0 0H3.75m0 0h-.375a1.125 1.125 0 0 1-1.125-1.125V15m1.5 1.5v-.75A.75.75 0 0 0 3 15h-.75" />
            </svg>
          }
        />
        <NavBtn
          label="Live Operations"
          active={active === 'operations'}
          onClick={() => onNav('operations')}
          icon={
            <svg style={{ width: 16, height: 16 }} fill="none" viewBox="0 0 24 24" strokeWidth="1.5" stroke="currentColor">
              <path strokeLinecap="round" strokeLinejoin="round" d="M3.75 13.5l10.5-11.25L12 10.5h8.25L9.75 21.75 12 13.5H3.75z" />
            </svg>
          }
        />
        <NavBtn
          label="History"
          active={active === 'history'}
          onClick={() => onNav('history')}
          icon={
            <svg style={{ width: 16, height: 16 }} fill="none" viewBox="0 0 24 24" strokeWidth="1.5" stroke="currentColor">
              <path strokeLinecap="round" strokeLinejoin="round" d="M12 6v6h4.5m4.5 0a9 9 0 1 1-18 0 9 9 0 0 1 18 0Z" />
            </svg>
          }
        />
      </nav>

      {/* Capital panel */}
      <div style={{ padding: '0 12px', flex: 1, overflowY: 'auto' }}>
        <CapitalPanel capital={capital} />
      </div>

      {/* Footer */}
      <div style={{ padding: '16px 20px', borderTop: '1px solid rgba(51,65,85,0.4)' }}>
        <div style={{ fontSize: 10, color: '#334155', fontFamily: 'monospace' }}>IC Matrix Motor</div>
        <div style={{ fontSize: 10, color: '#334155', fontFamily: 'monospace' }}>localhost:7331</div>
      </div>
    </aside>
  );
}

function NavBtn({ label, active, onClick, icon }: {
  label: string;
  active: boolean;
  onClick: () => void;
  icon: React.ReactNode;
}) {
  return (
    <button
      onClick={onClick}
      style={{
        width: '100%',
        display: 'flex',
        alignItems: 'center',
        gap: 10,
        padding: '10px 12px',
        borderRadius: 8,
        border: active ? '1px solid rgba(99,102,241,0.25)' : '1px solid transparent',
        background: active ? 'rgba(99,102,241,0.12)' : 'transparent',
        color: active ? '#a5b4fc' : '#64748b',
        fontSize: 13,
        cursor: 'pointer',
        textAlign: 'left',
        transition: 'all 0.15s',
      }}
    >
      {icon}
      {label}
    </button>
  );
}

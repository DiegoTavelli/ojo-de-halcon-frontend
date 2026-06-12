import React, { useState, useEffect, useRef } from 'react';
import type { SymbolState, CardSlide, SlideIcSignal, SlideFailureSwing, SlideVeto, MecCDisplay } from './types';

// ─── Phase theme ─────────────────────────────────────────────────────────────

const PHASE_LABEL: Record<string, string> = {
  WAITING_M1:              'Hacia M1',
  M1_DETECTED:             'M1 detectado',
  WAITING_M1_CONFIRMATION: 'Lupa activa',
  TRIGGER_ACTIVE:          'Trigger 1m',
  POSITION_OPEN:           'Posición abierta',
  CANCELLED:               'Cancelada',
};

type PhaseTheme = { badge: React.CSSProperties; border: string; glow?: string };

const PHASE_THEME: Record<string, PhaseTheme> = {
  WAITING_M1:              { badge: { color: '#fbbf24', background: 'rgba(251,191,36,0.1)',  border: '1px solid rgba(251,191,36,0.2)'  }, border: 'rgba(251,191,36,0.2)' },
  M1_DETECTED:             { badge: { color: '#fb923c', background: 'rgba(251,146,60,0.1)',  border: '1px solid rgba(251,146,60,0.25)' }, border: 'rgba(251,146,60,0.3)' },
  WAITING_M1_CONFIRMATION: { badge: { color: '#fde047', background: 'rgba(253,224,71,0.1)',  border: '1px solid rgba(253,224,71,0.25)' }, border: 'rgba(253,224,71,0.35)' },
  TRIGGER_ACTIVE:          { badge: { color: '#22d3ee', background: 'rgba(34,211,238,0.1)',  border: '1px solid rgba(34,211,238,0.25)' }, border: 'rgba(34,211,238,0.45)', glow: 'rgba(34,211,238,0.06)' },
  POSITION_OPEN:           { badge: { color: '#4ade80', background: 'rgba(74,222,128,0.1)',  border: '1px solid rgba(74,222,128,0.25)' }, border: 'rgba(74,222,128,0.5)',  glow: 'rgba(74,222,128,0.07)' },
  CANCELLED:               { badge: { color: '#f87171', background: 'rgba(248,113,113,0.08)', border: '1px solid rgba(248,113,113,0.2)' }, border: 'rgba(248,113,113,0.25)' },
};

// ─── Helpers ─────────────────────────────────────────────────────────────────

function ago(ms: number): string {
  const s = Math.floor((Date.now() - ms) / 1000);
  if (s < 60) return `${s}s`;
  return `${Math.floor(s / 60)}m`;
}

function Bar({ value, max, color }: { value: number; max: number; color: string }) {
  const pct = Math.min(Math.max(value / max, 0), 1) * 100;
  return (
    <div style={{ height: 4, background: '#1e293b', borderRadius: 99, overflow: 'hidden' }}>
      <div style={{ height: '100%', width: `${pct}%`, background: color, borderRadius: 99, transition: 'width 0.4s' }} />
    </div>
  );
}

function Label({ children }: { children: React.ReactNode }) {
  return (
    <div style={{ fontSize: 9, color: '#475569', textTransform: 'uppercase', letterSpacing: '0.07em', marginBottom: 3 }}>
      {children}
    </div>
  );
}

function Val({ children, color }: { children: React.ReactNode; color?: string }) {
  return (
    <div style={{ fontSize: 13, fontFamily: 'monospace', fontWeight: 600, color: color ?? '#e2e8f0' }}>
      {children}
    </div>
  );
}

function Divider({ label }: { label: string }) {
  return (
    <div style={{ display: 'flex', alignItems: 'center', gap: 8, margin: '14px 0 10px' }}>
      <div style={{ flex: 1, height: 1, background: '#1e293b' }} />
      <span style={{ fontSize: 9, color: '#334155', textTransform: 'uppercase', letterSpacing: '0.08em' }}>{label}</span>
      <div style={{ flex: 1, height: 1, background: '#1e293b' }} />
    </div>
  );
}

// ─── Slide renders ────────────────────────────────────────────────────────────

function Ic4hBar({ value }: { value: number }) {
  const isNeg = value < 0;
  const pct = Math.min(Math.abs(value), 1) * 100;
  const color = isNeg ? '#f87171' : '#38bdf8';
  return (
    <div style={{ height: 4, background: '#1e293b', borderRadius: 99, overflow: 'hidden' }}>
      <div style={{ height: '100%', width: `${pct}%`, background: color, borderRadius: 99, transition: 'width 0.4s' }} />
    </div>
  );
}

function SlideSignal({ slide, direction }: { slide: SlideIcSignal; direction?: string }) {
  const s1Color = slide.s1 === 'BEAR' ? '#f87171' : slide.s1 === 'BULL' ? '#4ade80' : '#94a3b8';
  const s2Color = '#94a3b8';

  return (
    <div>
      {/* S1 + S2 + N */}
      <div style={{ display: 'flex', alignItems: 'center', gap: 6, marginBottom: 10, flexWrap: 'wrap' }}>
        <span style={{
          fontSize: 11, fontWeight: 700, fontFamily: 'monospace', padding: '2px 8px', borderRadius: 4,
          color: s1Color, background: `${s1Color}14`, border: `1px solid ${s1Color}30`,
        }}>
          S1 {slide.s1}
        </span>
        {slide.s2 && (
          <span style={{
            fontSize: 10, fontFamily: 'monospace', padding: '2px 6px', borderRadius: 4,
            color: s2Color, background: 'rgba(148,163,184,0.08)', border: '1px solid rgba(148,163,184,0.2)',
          }}>
            {slide.s2}
          </span>
        )}
        <span style={{ fontSize: 9, color: '#334155', fontFamily: 'monospace', marginLeft: 'auto' }}>n={slide.n}</span>
        {slide.freshGateBlocked && <span style={{ fontSize: 9, color: '#60a5fa' }}>🚪 FG</span>}
      </div>

      {/* Mecanismo B — badge destacado, sin barras IC */}
      {slide.mechanism === 'MECHANISM_B' ? (
        <div style={{ marginBottom: 14 }}>
          <div style={{
            display: 'flex', alignItems: 'center', gap: 8,
            padding: '8px 12px', borderRadius: 6,
            background: 'rgba(139,92,246,0.08)', border: '1px solid rgba(139,92,246,0.25)',
          }}>
            <span style={{ fontSize: 13 }}>⚡</span>
            <div>
              <div style={{ fontSize: 11, fontWeight: 700, fontFamily: 'monospace', color: '#a78bfa', letterSpacing: '0.05em' }}>
                MECANISMO B
              </div>
              <div style={{ fontSize: 9, color: '#6d28d9', fontFamily: 'monospace', marginTop: 2 }}>
                pico simultáneo RSI 1h live + RSI 15m
              </div>
            </div>
          </div>
        </div>
      ) : slide.mechanism === 'WEAK_RECOVERY' ? (
        <div style={{ marginBottom: 14 }}>
          <div style={{
            display: 'flex', alignItems: 'center', gap: 8,
            padding: '8px 12px', borderRadius: 6,
            background: 'rgba(20,184,166,0.08)', border: '1px solid rgba(20,184,166,0.25)',
          }}>
            <span style={{ fontSize: 13 }}>🔄</span>
            <div>
              <div style={{ fontSize: 11, fontWeight: 700, fontFamily: 'monospace', color: '#2dd4bf', letterSpacing: '0.05em' }}>
                WEAK RECOVERY
              </div>
              <div style={{ fontSize: 9, color: '#0d9488', fontFamily: 'monospace', marginTop: 2 }}>
                Cardwell — recuperación débil post-M1
              </div>
            </div>
          </div>
        </div>
      ) : (
        <>
          {/* Mechanism badge (antes de Lupa) — solo para señales A */}
          {slide.mechanism && !slide.lupa && (
            <div style={{ marginBottom: 10 }}>
              <span style={{ fontSize: 9, fontFamily: 'monospace', color: '#fbbf24', padding: '1px 6px', borderRadius: 3, background: 'rgba(251,191,36,0.08)', border: '1px solid rgba(251,191,36,0.2)' }}>
                ⚡ {slide.mechanism}
              </span>
            </div>
          )}

          {/* Two IC bars */}
          <div style={{ display: 'flex', flexDirection: 'column', gap: 10, marginBottom: 14 }}>
            <div>
              <div style={{ display: 'flex', justifyContent: 'space-between', marginBottom: 4 }}>
                <Label>ic4h {slide.ic4h < 0 ? '(negativo)' : ''}</Label>
                <span style={{ fontSize: 10, fontFamily: 'monospace', color: slide.ic4h < 0 ? '#f87171' : '#94a3b8' }}>
                  {slide.ic4h.toFixed(2)}
                </span>
              </div>
              <Ic4hBar value={slide.ic4h} />
            </div>
            <div>
              <div style={{ display: 'flex', justifyContent: 'space-between', marginBottom: 4 }}>
                <Label>icir</Label>
                <span style={{ fontSize: 10, fontFamily: 'monospace', color: slide.icir >= 2 ? '#4ade80' : '#94a3b8' }}>{slide.icir.toFixed(2)}</span>
              </div>
              <Bar value={slide.icir} max={4} color="#818cf8" />
            </div>
          </div>
        </>
      )}

      {/* RSI 1h */}
      {slide.rsi1h != null && (
        <div style={{ display: 'flex', alignItems: 'center', gap: 8, marginBottom: 4 }}>
          <Label>RSI 1h</Label>
          <span style={{ fontSize: 14, fontFamily: 'monospace', fontWeight: 700, color: direction === 'SHORT' ? '#fb923c' : '#4ade80' }}>
            {slide.rsi1h.toFixed(1)}
          </span>
          {direction === 'SHORT' && slide.rsi1h >= 60 && (
            <span style={{ fontSize: 9, color: '#fb923c', fontFamily: 'monospace' }}>zona SHORT ✓</span>
          )}
          {direction === 'SHORT' && slide.rsi1h < 60 && (
            <span style={{ fontSize: 9, color: '#475569', fontFamily: 'monospace' }}>faltan {(60 - slide.rsi1h).toFixed(1)}pp</span>
          )}
          {direction === 'LONG' && slide.rsi1h <= 40 && (
            <span style={{ fontSize: 9, color: '#4ade80', fontFamily: 'monospace' }}>zona LONG ✓</span>
          )}
          {direction === 'LONG' && slide.rsi1h > 40 && (
            <span style={{ fontSize: 9, color: '#475569', fontFamily: 'monospace' }}>faltan {(slide.rsi1h - 40).toFixed(1)}pp</span>
          )}
        </div>
      )}

      {/* Lupa section */}
      {slide.lupa && (
        <>
          <Divider label="Lupa" />
          <div>
            <div style={{ display: 'flex', justifyContent: 'space-between', marginBottom: 5 }}>
              <Label>Score</Label>
              <span style={{ fontSize: 10, fontFamily: 'monospace', color: '#94a3b8' }}>
                {slide.lupa.score}<span style={{ color: '#334155' }}>/{slide.lupa.scoreMax}</span>
              </span>
            </div>
            <Bar
              value={slide.lupa.score}
              max={slide.lupa.scoreMax}
              color={slide.lupa.score >= 6 ? '#4ade80' : slide.lupa.score >= 4 ? '#facc15' : '#f87171'}
            />
            <div style={{ display: 'flex', justifyContent: 'space-between', marginTop: 6 }}>
              <span style={{ fontSize: 9, color: '#475569', fontFamily: 'monospace' }}>
                {slide.lupa.mechanism}
              </span>
              <span style={{ fontSize: 9, color: '#475569', fontFamily: 'monospace' }}>
                Kelly {Math.round(slide.lupa.capitalRatio * 100)}%
              </span>
            </div>
          </div>
        </>
      )}
    </div>
  );
}

function fmtMs(ms: number): string {
  const h = Math.floor(ms / 3_600_000);
  const m = Math.floor((ms % 3_600_000) / 60_000);
  if (h > 0) return `${h}h${m > 0 ? `${m}m` : ''}`;
  return `${m}m`;
}

function MecCBadge({ mecC }: { mecC: MecCDisplay }) {
  const timeLeft = mecC.expiresAt - Date.now();
  if (timeLeft <= 0) return null;
  return (
    <div style={{
      marginTop: 8, padding: '6px 10px', borderRadius: 6,
      background: mecC.dropValidated ? 'rgba(20,184,166,0.1)' : 'rgba(251,191,36,0.07)',
      border: `1px solid ${mecC.dropValidated ? 'rgba(20,184,166,0.3)' : 'rgba(251,191,36,0.2)'}`,
    }}>
      <div style={{ display: 'flex', alignItems: 'center', gap: 6, marginBottom: 3 }}>
        <span style={{ fontSize: 10 }}>🔄</span>
        <span style={{ fontSize: 10, fontWeight: 700, fontFamily: 'monospace', color: mecC.dropValidated ? '#2dd4bf' : '#fbbf24' }}>
          Mec C {mecC.dropValidated ? '— drop ✓' : '— esperando drop'}
        </span>
        <span style={{ fontSize: 9, color: '#475569', fontFamily: 'monospace', marginLeft: 'auto' }}>
          vence {fmtMs(timeLeft)}
        </span>
      </div>
      <div style={{ display: 'flex', gap: 12 }}>
        <span style={{ fontSize: 9, color: '#64748b', fontFamily: 'monospace' }}>
          Peak1: <span style={{ color: '#94a3b8' }}>{mecC.peakRsi.toFixed(1)}</span>
        </span>
        <span style={{ fontSize: 9, color: '#64748b', fontFamily: 'monospace' }}>
          drop min: <span style={{ color: mecC.dropValidated ? '#2dd4bf' : '#f87171' }}>{mecC.dropMin.toFixed(1)}</span>
        </span>
        <span style={{ fontSize: 9, color: '#64748b', fontFamily: 'monospace' }}>
          hace {fmtMs(mecC.ageMs)}
        </span>
      </div>
    </div>
  );
}

function RsiProgress({ slide, direction }: { slide: SlideFailureSwing; direction?: string }) {
  const rsi = slide.currentRsi!;
  const prev = slide.prevRsi;
  const isShort = direction !== 'LONG';
  // Thresholds from motor context (passed via rsi1hAtSignal + s1AtSignal)
  const rsi1h = slide.rsi1hAtSignal;
  const s1 = slide.s1AtSignal;
  const thresholdA = isShort ? 60 : 40;
  const thresholdB = isShort ? 55 : 45;
  const rsi1hGateOk = rsi1h != null && (isShort ? rsi1h <= 55 : rsi1h >= 45);
  const s1GateOk = s1 != null && (isShort ? (s1 === 'BEAR' || s1 === 'NEUTRAL') : (s1 === 'BULL' || s1 === 'NEUTRAL'));
  const mecBEligible = rsi1hGateOk && s1GateOk;
  // Bar uses the lower threshold if B is possible, else A
  const barThreshold = mecBEligible ? thresholdB : thresholdA;
  const delta = prev != null ? rsi - prev : null;
  const rising = delta != null ? delta > 0 : null;
  const pct = isShort
    ? Math.min(rsi / barThreshold, 1) * 100
    : Math.min((100 - rsi) / (100 - barThreshold), 1) * 100;
  const inZoneA = isShort ? rsi >= thresholdA : rsi <= thresholdA;
  const inZoneB = mecBEligible && (isShort ? (rsi >= thresholdB && rsi < thresholdA) : (rsi <= thresholdB && rsi > thresholdA));
  const inZone = inZoneA || inZoneB;
  const distA = isShort ? thresholdA - rsi : rsi - thresholdA;
  const distB = isShort ? thresholdB - rsi : rsi - thresholdB;

  // Gate failure reason for M1-B
  const mecBGateReason = !rsi1hGateOk
    ? `rsi1h ${rsi1h != null ? rsi1h.toFixed(0) : '?'} ${isShort ? '>55' : '<45'}`
    : !s1GateOk
      ? `S1 ${s1 ?? '?'}`
      : null;

  return (
    <div style={{ marginBottom: 8 }}>
      <div style={{ display: 'flex', alignItems: 'baseline', gap: 8, marginBottom: 6 }}>
        <span style={{ fontSize: 22, fontFamily: 'monospace', fontWeight: 700, color: '#e2e8f0' }}>
          {rsi.toFixed(1)}
        </span>
        {delta != null && Math.abs(delta) > 0.01 && (
          <span style={{ fontSize: 11, fontFamily: 'monospace', color: rising ? '#4ade80' : '#f87171' }}>
            {rising ? '▲' : '▼'} {Math.abs(delta).toFixed(1)}pp
          </span>
        )}
      </div>
      <div style={{ height: 4, background: '#1e293b', borderRadius: 99, overflow: 'hidden', marginBottom: 5 }}>
        <div style={{ height: '100%', width: `${pct}%`, background: inZone ? '#4ade80' : '#fbbf24', borderRadius: 99, transition: 'width 0.4s' }} />
      </div>
      {/* Mechanism distance rows */}
      <div style={{ display: 'flex', flexDirection: 'column', gap: 4, marginTop: 2 }}>
        {/* M1-A */}
        <div style={{ display: 'flex', justifyContent: 'space-between', alignItems: 'center' }}>
          <span style={{ fontSize: 9, color: '#334155', fontFamily: 'monospace' }}>RSI 15m</span>
          {inZoneA ? (
            <span style={{ fontSize: 11, fontWeight: 700, color: '#4ade80', fontFamily: 'monospace' }}>zona M1-A ✓</span>
          ) : (
            <span style={{ fontSize: 11, fontFamily: 'monospace', color: '#94a3b8' }}>
              <span style={{ fontWeight: 700 }}>{distA.toFixed(1)}pp</span>
              {' → '}
              <span style={{ color: '#e2e8f0', fontWeight: 700 }}>M1-A</span>
            </span>
          )}
        </div>
        {/* M1-B — eligible o bloqueado */}
        {mecBEligible && !inZoneA ? (
          <div style={{ display: 'flex', justifyContent: 'flex-end', alignItems: 'center' }}>
            {inZoneB ? (
              <span style={{ fontSize: 11, fontWeight: 700, color: '#4ade80', fontFamily: 'monospace' }}>zona M1-B ✓</span>
            ) : (
              <span style={{ fontSize: 11, fontFamily: 'monospace', color: '#a78bfa' }}>
                <span style={{ fontWeight: 700 }}>{distB.toFixed(1)}pp</span>
                {' → '}
                <span style={{ color: '#c4b5fd', fontWeight: 700 }}>M1-B</span>
              </span>
            )}
          </div>
        ) : mecBGateReason ? (
          <div style={{ display: 'flex', justifyContent: 'flex-end' }}>
            <span style={{ fontSize: 9, color: '#374151', fontFamily: 'monospace' }}>
              M1-B bloq: {mecBGateReason}
            </span>
          </div>
        ) : null}
      </div>
    </div>
  );
}

function SlideSwing({ slide, direction }: { slide: SlideFailureSwing; direction?: string }) {
  const swingPhaseColor: Record<string, string> = {
    WAITING_M1: '#fbbf24',
    WAITING_M1_CONFIRMATION: '#fde047',
    WAITING_PULLBACK: '#fb923c',
    WAITING_M2: '#f97316',
    WAITING_BREAK: '#22d3ee',
  };
  const phaseColor = swingPhaseColor[slide.swingPhase] ?? '#94a3b8';
  const hasM1 = slide.m1Rsi != null && slide.m1Rsi > 0;

  return (
    <div>
      {/* Phase badge */}
      <div style={{ marginBottom: 14 }}>
        <span style={{
          fontSize: 10, fontFamily: 'monospace', fontWeight: 700,
          padding: '2px 8px', borderRadius: 4,
          color: phaseColor, background: `${phaseColor}14`, border: `1px solid ${phaseColor}30`,
        }}>
          {slide.swingPhase.replace(/_/g, ' ')}
        </span>
      </div>

      {hasM1 || slide.rsi15m != null ? (
        <div style={{ display: 'grid', gridTemplateColumns: '1fr 1fr', gap: 12 }}>
          {hasM1 && (
            <div>
              <Label>RSI M1</Label>
              <Val color="#fb923c">{slide.m1Rsi!.toFixed(1)}</Val>
            </div>
          )}
          {slide.rsi15m != null && (
            <div>
              <Label>RSI 15m</Label>
              <Val>{slide.rsi15m.toFixed(1)}</Val>
            </div>
          )}
        </div>
      ) : slide.currentRsi != null ? (
        <RsiProgress slide={slide} direction={direction} />
      ) : (
        <div style={{ fontSize: 10, color: '#475569', fontFamily: 'monospace', marginBottom: 10 }}>
          Esperando M1…
        </div>
      )}

      {/* Mec C — PeakMemory activo */}
      {slide.mecC && <MecCBadge mecC={slide.mecC} />}

      {/* Entry mechanism section */}
      {slide.entry && (
        <>
          <Divider label={slide.entry.mechanism} />
          {slide.entry.scoreTotal != null ? (
            <>
              <div style={{ display: 'flex', gap: 8, marginBottom: 10 }}>
                <div style={{ flex: 1, textAlign: 'center', background: '#0f1117', borderRadius: 6, padding: '6px 4px' }}>
                  <div style={{ fontSize: 8, color: '#475569', marginBottom: 2 }}>A</div>
                  <div style={{ fontSize: 14, fontFamily: 'monospace', fontWeight: 700, color: '#38bdf8' }}>
                    {slide.entry.scoreA ?? '—'}
                  </div>
                </div>
                <div style={{ flex: 1, textAlign: 'center', background: '#0f1117', borderRadius: 6, padding: '6px 4px' }}>
                  <div style={{ fontSize: 8, color: '#475569', marginBottom: 2 }}>B</div>
                  <div style={{ fontSize: 14, fontFamily: 'monospace', fontWeight: 700, color: '#818cf8' }}>
                    {slide.entry.scoreB ?? '—'}
                  </div>
                </div>
                <div style={{ flex: 1, textAlign: 'center', background: '#0f1117', borderRadius: 6, padding: '6px 4px', border: '1px solid rgba(34,211,238,0.2)' }}>
                  <div style={{ fontSize: 8, color: '#475569', marginBottom: 2 }}>TOTAL</div>
                  <div style={{ fontSize: 14, fontFamily: 'monospace', fontWeight: 700, color: slide.entry.scoreTotal >= 7 ? '#22d3ee' : '#fbbf24' }}>
                    {slide.entry.scoreTotal}<span style={{ fontSize: 9, color: '#334155' }}>/9</span>
                  </div>
                </div>
              </div>
              <div style={{ display: 'grid', gridTemplateColumns: '1fr 1fr 1fr', gap: 8, marginTop: 4 }}>
                {slide.entry.rsi1m != null && (
                  <div>
                    <Label>RSI 1m</Label>
                    <Val>{slide.entry.rsi1m.toFixed(1)}</Val>
                  </div>
                )}
                {slide.entry.obAvg != null && (
                  <div>
                    <Label>OB</Label>
                    <Val>{slide.entry.obAvg.toFixed(2)}</Val>
                  </div>
                )}
                {slide.entry.ttlLeft != null && (
                  <div>
                    <Label>TTL</Label>
                    <Val color={slide.entry.ttlLeft < 60 ? '#f87171' : '#94a3b8'}>{slide.entry.ttlLeft}s</Val>
                  </div>
                )}
              </div>
            </>
          ) : (
            <div style={{ fontSize: 10, color: '#475569', fontFamily: 'monospace' }}>
              Buscando entrada…
            </div>
          )}
        </>
      )}
    </div>
  );
}

function SlideVetoContent({ slide }: { slide: SlideVeto }) {
  return (
    <div style={{ display: 'flex', flexDirection: 'column', gap: 10 }}>
      <div style={{ display: 'flex', alignItems: 'center', gap: 8 }}>
        <span style={{ fontSize: 16 }}>⊗</span>
        <span style={{ fontSize: 12, fontWeight: 700, color: '#f87171', fontFamily: 'monospace' }}>
          VETADA
        </span>
      </div>
      <div>
        <Label>Razón</Label>
        <div style={{ fontSize: 11, fontFamily: 'monospace', color: '#fca5a5', marginBottom: 4 }}>
          {slide.reason}
        </div>
        {slide.detail && (
          <div style={{ fontSize: 10, color: '#475569', fontFamily: 'monospace', lineHeight: 1.5 }}>
            {slide.detail}
          </div>
        )}
      </div>
      <div style={{ fontSize: 9, color: '#334155', fontFamily: 'monospace' }}>
        {ago(slide.ts)} atrás
      </div>
    </div>
  );
}

// ─── Main component ───────────────────────────────────────────────────────────

interface Props { state: SymbolState; globalStep?: 1 | 2 | 3 | null; }

export default function SlideCard({ state, globalStep }: Props) {
  const slides = state.slides ?? [];
  const [activeIdx, setActiveIdx] = useState(slides.length > 0 ? slides.length - 1 : 0);
  const prevLenRef = useRef(slides.length);

  // Auto-advance to last when a new slide is added
  useEffect(() => {
    if (slides.length > prevLenRef.current) {
      setActiveIdx(slides.length - 1);
    }
    prevLenRef.current = slides.length;
  }, [slides.length]);

  const phase = state.phase;
  const theme = PHASE_THEME[phase] ?? PHASE_THEME.WAITING_M1;

  // Global step override: clamp to last available if card doesn't have that step
  const effectiveIdx = globalStep != null
    ? Math.min(globalStep - 1, slides.length - 1)
    : activeIdx;

  const currentSlide = slides[effectiveIdx];

  const cardStyle: React.CSSProperties = {
    position: 'relative',
    background: theme.glow
      ? `radial-gradient(ellipse at top, ${theme.glow}, #0f1117 60%)`
      : '#0f1117',
    border: `1px solid ${theme.border}`,
    borderRadius: 12,
    overflow: 'hidden',
    display: 'flex',
    flexDirection: 'column',
    transition: 'border-color 0.3s',
  };

  return (
    <div style={cardStyle}>
      {/* Top accent bar */}
      {(phase === 'POSITION_OPEN' || phase === 'TRIGGER_ACTIVE') && (
        <div style={{
          position: 'absolute', top: 0, left: 0, right: 0, height: 2,
          background: phase === 'POSITION_OPEN'
            ? 'linear-gradient(90deg, transparent, #4ade80, transparent)'
            : 'linear-gradient(90deg, transparent, #22d3ee, transparent)',
        }} />
      )}

      {/* Header */}
      <div style={{ padding: '14px 16px 10px', display: 'flex', alignItems: 'flex-start', justifyContent: 'space-between' }}>
        <div>
          <span style={{ fontSize: 14, fontWeight: 700, fontFamily: 'monospace', color: '#e2e8f0' }}>
            {state.symbol.replace('USDT', '')}
            <span style={{ color: '#334155', fontWeight: 400 }}>/USDT</span>
          </span>
          {state.direction && (
            <span style={{
              marginLeft: 8, fontSize: 12, fontWeight: 700,
              color: state.direction === 'SHORT' ? '#f87171' : '#4ade80',
            }}>
              {state.direction === 'SHORT' ? '▼' : '▲'} {state.direction}
            </span>
          )}
        </div>
        {/* Phase badge — bigger */}
        <span style={{
          fontSize: 11, fontWeight: 600, fontFamily: 'monospace',
          padding: '3px 10px', borderRadius: 99,
          ...theme.badge,
        }}>
          {PHASE_LABEL[phase] ?? phase}
        </span>
      </div>

      {/* Position bar (POSITION_OPEN) */}
      {phase === 'POSITION_OPEN' && state.position && (
        <div style={{ margin: '0 16px 10px', padding: '8px 12px', background: 'rgba(74,222,128,0.05)', border: '1px solid rgba(74,222,128,0.15)', borderRadius: 8 }}>
          <div style={{ display: 'grid', gridTemplateColumns: '1fr 1fr 1fr', gap: 6, textAlign: 'center', marginBottom: state.position.pnlUsd != null ? 6 : 0 }}>
            <div>
              <div style={{ fontSize: 8, color: '#475569' }}>Entry</div>
              <div style={{ fontSize: 11, fontFamily: 'monospace', color: '#e2e8f0' }}>${state.position.entryPrice}</div>
            </div>
            <div>
              <div style={{ fontSize: 8, color: '#f87171' }}>SL</div>
              <div style={{ fontSize: 11, fontFamily: 'monospace', color: '#f87171' }}>${state.position.slPrice}</div>
            </div>
            <div>
              <div style={{ fontSize: 8, color: '#4ade80' }}>TP</div>
              <div style={{ fontSize: 11, fontFamily: 'monospace', color: '#4ade80' }}>${state.position.tpPrice}</div>
            </div>
          </div>
          {state.position.pnlUsd != null && (
            <div style={{ textAlign: 'center', fontSize: 15, fontWeight: 700, fontFamily: 'monospace', color: state.position.pnlUsd >= 0 ? '#4ade80' : '#f87171' }}>
              {state.position.pnlUsd >= 0 ? '+' : ''}${state.position.pnlUsd.toFixed(2)}
            </div>
          )}
        </div>
      )}

      {/* Slide content */}
      <div style={{ flex: 1, padding: '4px 16px 12px', minHeight: 140 }}>
        {currentSlide?.type === 'IC_SIGNAL' && (
          <SlideSignal slide={currentSlide} direction={state.direction} />
        )}
        {currentSlide?.type === 'FAILURE_SWING' && (() => {
          const ic = slides.find(s => s.type === 'IC_SIGNAL') as SlideIcSignal | undefined;
          return <SlideSwing slide={currentSlide} direction={state.direction} />;
        })()}
        {currentSlide?.type === 'VETO' && (
          <SlideVetoContent slide={currentSlide} />
        )}
        {!currentSlide && (
          <div style={{ color: '#334155', fontSize: 10, fontFamily: 'monospace' }}>sin datos</div>
        )}
      </div>

      {/* Footer: dots + timestamp */}
      <div style={{ padding: '8px 16px 12px', display: 'flex', alignItems: 'center', justifyContent: 'space-between', borderTop: '1px solid rgba(30,41,59,0.5)' }}>
        {/* Dots */}
        <div style={{ display: 'flex', gap: 5 }}>
          {slides.map((s, i) => {
            const isActive = i === effectiveIdx;
            const dotColor = s.type === 'VETO' ? '#f87171' : s.type === 'IC_SIGNAL' ? '#38bdf8' : '#818cf8';
            return (
              <button
                key={i}
                onClick={() => setActiveIdx(i)}
                style={{
                  width: isActive ? 18 : 6,
                  height: 6,
                  borderRadius: 99,
                  border: 'none',
                  cursor: 'pointer',
                  background: isActive ? dotColor : '#1e293b',
                  transition: 'all 0.2s',
                  padding: 0,
                }}
              />
            );
          })}
        </div>
        {/* Slide label + timestamp */}
        <div style={{ display: 'flex', gap: 8, alignItems: 'center' }}>
          {currentSlide && (
            <span style={{ fontSize: 8, color: '#334155', fontFamily: 'monospace', textTransform: 'uppercase' }}>
              {currentSlide.type === 'IC_SIGNAL' ? 'IC Signal' : currentSlide.type === 'FAILURE_SWING' ? 'F.Swing' : 'Veto'}
            </span>
          )}
          <span style={{ fontSize: 9, color: '#1e293b', fontFamily: 'monospace' }}>{ago(state.updatedAt)}</span>
        </div>
      </div>
    </div>
  );
}

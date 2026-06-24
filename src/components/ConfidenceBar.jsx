import React from 'react';

/**
 * Horizontal confidence bar with percentage label
 */
export default function ConfidenceBar({ value }) {
  const pct = Math.min(100, Math.max(0, value));
  const color = pct >= 75 ? 'var(--buy)' : pct >= 60 ? 'var(--warn)' : 'var(--text-dim)';

  return (
    <div style={{ display: 'flex', alignItems: 'center', gap: 8 }}>
      <div style={{
        flex: 1,
        height: 3,
        background: 'var(--surface-3)',
        borderRadius: 2,
        overflow: 'hidden',
      }}>
        <div style={{
          width: `${pct}%`,
          height: '100%',
          background: color,
          borderRadius: 2,
          transition: 'width 0.6s ease',
        }} />
      </div>
      <span style={{
        fontSize: 11,
        fontFamily: 'var(--font)',
        fontWeight: 700,
        color,
        minWidth: 36,
        textAlign: 'right',
      }}>
        {pct}%
      </span>
    </div>
  );
}

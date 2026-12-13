import React, { useState, useRef } from 'react';
import ConfidenceBar from './ConfidenceBar';
import HeadlineLink from './HeadlineLink';
import { formatLevel, formatChange } from '../services/format';

/**
 * Single swipeable trade call card.
 * Swipe right / tap CONFIRM → confirm
 * Swipe left  / tap SKIP    → skip
 */
export default function TradeCard({ trade, onConfirm, onSkip }) {
  const [animClass, setAnimClass] = useState('card-enter');
  const [dragX, setDragX] = useState(0);
  const startXRef = useRef(null);
  const isDragging = useRef(false);

  const isBuy = trade.action?.toUpperCase() === 'BUY';
  const actionColor = isBuy ? 'var(--buy)' : 'var(--sell)';

  const triggerConfirm = () => {
    setAnimClass('swipe-right');
    setTimeout(() => onConfirm(trade.id), 340);
  };

  const triggerSkip = () => {
    setAnimClass('swipe-left');
    setTimeout(() => onSkip(trade.id), 340);
  };

  // Drag handlers
  const getClientX = (e) => e.touches ? e.touches[0].clientX : e.clientX;

  const handleDragStart = (e) => {
    startXRef.current = getClientX(e);
    isDragging.current = true;
  };

  const handleDragMove = (e) => {
    if (!isDragging.current) return;
    const delta = getClientX(e) - startXRef.current;
    setDragX(delta);
  };

  const handleDragEnd = () => {
    if (!isDragging.current) return;
    isDragging.current = false;
    if (dragX > 90) triggerConfirm();
    else if (dragX < -90) triggerSkip();
    setDragX(0);
  };

  const dragStyle = dragX !== 0 ? {
    transform: `translateX(${dragX}px) rotate(${dragX * 0.04}deg)`,
    transition: 'none',
  } : {};

  // Overlay color hint while dragging
  const dragOverlay = dragX > 40
    ? `rgba(0,200,83,${Math.min(0.35, dragX / 300)})`
    : dragX < -40
    ? `rgba(255,23,68,${Math.min(0.35, -dragX / 300)})`
    : 'transparent';

  return (
    <div
      className={animClass}
      style={{
        position: 'relative',
        userSelect: 'none',
        cursor: isDragging.current ? 'grabbing' : 'grab',
        ...dragStyle,
      }}
      onMouseDown={handleDragStart}
      onMouseMove={handleDragMove}
      onMouseUp={handleDragEnd}
      onMouseLeave={handleDragEnd}
      onTouchStart={handleDragStart}
      onTouchMove={handleDragMove}
      onTouchEnd={handleDragEnd}
    >
      {/* Drag color overlay */}
      <div style={{
        position: 'absolute', inset: 0,
        background: dragOverlay,
        borderRadius: 'var(--card-radius)',
        pointerEvents: 'none',
        transition: 'background 100ms',
        zIndex: 1,
        display: 'flex',
        alignItems: 'center',
        justifyContent: dragX > 40 ? 'flex-start' : dragX < -40 ? 'flex-end' : 'center',
        padding: '0 24px',
      }}>
        {dragX > 40 && <span style={{ fontSize: 28, opacity: Math.min(1, dragX / 100) }}>✓</span>}
        {dragX < -40 && <span style={{ fontSize: 28, opacity: Math.min(1, -dragX / 100) }}>✕</span>}
      </div>

      <div style={{
        background: 'var(--surface)',
        border: `1px solid ${actionColor}33`,
        borderLeft: `3px solid ${actionColor}`,
        borderRadius: 'var(--card-radius)',
        padding: '20px',
        position: 'relative',
        overflow: 'hidden',
      }}>
        {/* Top row: stock + action badge */}
        <div style={{ display: 'flex', alignItems: 'center', justifyContent: 'space-between', marginBottom: 14 }}>
          <div>
            <div style={{ fontSize: 22, fontWeight: 800, letterSpacing: '-0.03em', color: 'var(--text)' }}>
              {trade.stock}
            </div>
            <div style={{ fontSize: 10, color: 'var(--text-muted)', marginTop: 2, letterSpacing: '0.08em' }}>
              NSE · INTRADAY
              {trade.price != null && (
                <span style={{ color: 'var(--text-dim)' }}> · ₹{trade.price} {formatChange(trade.price, trade.prevClose)}</span>
              )}
            </div>
          </div>
          <span className={`badge badge-${isBuy ? 'buy' : 'sell'}`} style={{ fontSize: 13, padding: '4px 12px' }}>
            {trade.action}
          </span>
        </div>

        {/* Price grid */}
        <div style={{
          display: 'grid',
          gridTemplateColumns: '1fr 1fr 1fr',
          gap: '1px',
          background: 'var(--border)',
          border: '1px solid var(--border)',
          borderRadius: 4,
          overflow: 'hidden',
          marginBottom: 14,
        }}>
          {[
            { label: 'ENTRY', value: formatLevel(trade.entryZone), color: 'var(--text)' },
            { label: 'TARGET', value: formatLevel(trade.target), color: 'var(--buy)' },
            { label: 'STOP', value: formatLevel(trade.stopLoss), color: 'var(--sell)' },
          ].map(({ label, value, color }) => (
            <div key={label} style={{ background: 'var(--surface-2)', padding: '10px 12px', textAlign: 'center' }}>
              <div style={{ fontSize: 9, color: 'var(--text-muted)', letterSpacing: '0.12em', marginBottom: 4 }}>{label}</div>
              <div style={{ fontSize: 13, fontWeight: 700, color }}>{value}</div>
            </div>
          ))}
        </div>
        {trade.entryZone == null && (
          <div style={{ fontSize: 10, color: 'var(--text-muted)', marginTop: -8, marginBottom: 14, textAlign: 'center' }}>
            {trade.price != null ? 'levels failed check — set your own' : 'no live price — set your own levels'}
          </div>
        )}

        {/* Confidence */}
        <div style={{ marginBottom: 14 }}>
          <div style={{ fontSize: 9, color: 'var(--text-muted)', letterSpacing: '0.12em', marginBottom: 6, textTransform: 'uppercase' }}>
            Confidence
          </div>
          <ConfidenceBar value={trade.confidence} />
        </div>

        {/* Trigger headline */}
        <div style={{
          background: 'var(--surface-2)',
          border: '1px solid var(--border)',
          borderLeft: '2px solid var(--accent)',
          borderRadius: 3,
          padding: '8px 10px',
          marginBottom: 14,
        }}>
          <div style={{ fontSize: 9, color: 'var(--accent)', letterSpacing: '0.12em', marginBottom: 3, textTransform: 'uppercase' }}>
            Trigger
          </div>
          <div style={{ fontSize: 11, color: 'var(--text-dim)', lineHeight: 1.5 }}>
            <HeadlineLink trade={trade} />
          </div>
        </div>

        {/* Reason */}
        <div style={{ marginBottom: 20 }}>
          <div style={{ fontSize: 9, color: 'var(--text-muted)', letterSpacing: '0.12em', marginBottom: 4, textTransform: 'uppercase' }}>
            Rationale
          </div>
          <div style={{ fontSize: 12, color: 'var(--text)', lineHeight: 1.6 }}>
            {trade.reason}
          </div>
        </div>

        {/* Action buttons */}
        <div style={{ display: 'grid', gridTemplateColumns: '1fr 1fr', gap: 10 }}>
          <button
            id={`skip-${trade.id}`}
            className="btn btn-skip"
            onClick={triggerSkip}
            style={{ padding: '12px' }}
          >
            ✕ SKIP
          </button>
          <button
            id={`confirm-${trade.id}`}
            className="btn btn-confirm"
            onClick={triggerConfirm}
            style={{ padding: '12px' }}
          >
            ✓ CONFIRM
          </button>
        </div>
      </div>
    </div>
  );
}

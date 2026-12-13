import React, { useState } from 'react';
import { useApp } from '../context/AppContext';
import HeadlineLink from '../components/HeadlineLink';
import { formatLevel } from '../services/format';

const RESULTS = ['open', 'won', 'lost'];

function ResultPicker({ trade, onUpdate }) {
  const [pnlInput, setPnlInput] = useState(trade.pnl !== null ? String(trade.pnl) : '');
  const [editing, setEditing] = useState(false);

  const handleResultClick = (result) => {
    const pnl = pnlInput !== '' ? parseFloat(pnlInput) : null;
    onUpdate(trade.id, result, pnl);
  };

  const handlePnlSave = () => {
    const pnl = pnlInput !== '' ? parseFloat(pnlInput) : null;
    if (trade.result !== 'open') {
      onUpdate(trade.id, trade.result, pnl);
    }
    setEditing(false);
  };

  return (
    <div>
      {/* Result buttons */}
      <div style={{ display: 'flex', gap: 6, marginBottom: 8 }}>
        {RESULTS.map(r => (
          <button
            key={r}
            id={`result-${r}-${trade.id}`}
            onClick={() => handleResultClick(r)}
            style={{
              flex: 1,
              padding: '7px',
              fontFamily: 'var(--font)',
              fontSize: 10,
              fontWeight: 700,
              letterSpacing: '0.1em',
              textTransform: 'uppercase',
              border: '1px solid',
              borderRadius: 3,
              cursor: 'pointer',
              transition: '150ms',
              background: trade.result === r ? (
                r === 'won' ? 'rgba(0,200,83,0.2)' :
                r === 'lost' ? 'rgba(255,23,68,0.2)' :
                'rgba(255,145,0,0.15)'
              ) : 'transparent',
              borderColor: r === 'won' ? 'var(--buy)' : r === 'lost' ? 'var(--sell)' : 'var(--warn)',
              color: r === 'won' ? 'var(--buy)' : r === 'lost' ? 'var(--sell)' : 'var(--warn)',
            }}
          >
            {r === 'open' ? '◉ OPEN' : r === 'won' ? '▲ WON' : '▼ LOST'}
          </button>
        ))}
      </div>

      {/* P&L input */}
      {trade.result !== 'open' && (
        <div style={{ display: 'flex', gap: 6, alignItems: 'center' }}>
          <div style={{ fontSize: 10, color: 'var(--text-muted)', letterSpacing: '0.1em', whiteSpace: 'nowrap' }}>
            P&L ₹
          </div>
          <input
            type="number"
            className="input"
            placeholder="0"
            value={pnlInput}
            onChange={e => { setPnlInput(e.target.value); setEditing(true); }}
            onBlur={handlePnlSave}
            onKeyDown={e => e.key === 'Enter' && handlePnlSave()}
            style={{ fontSize: 12, padding: '6px 10px' }}
          />
          {editing && (
            <button
              className="btn"
              onClick={handlePnlSave}
              style={{ padding: '6px 12px', fontSize: 10, whiteSpace: 'nowrap' }}
            >
              SAVE
            </button>
          )}
        </div>
      )}
    </div>
  );
}

export default function TodayLogScreen() {
  const { confirmedTrades, today, updateTradeResult } = useApp();

  const todayTrades = confirmedTrades.filter(t => t.date === today);

  return (
    <div className="screen">
      {/* Header */}
      <div style={{
        padding: '20px 16px 12px',
        borderBottom: '1px solid var(--border)',
        display: 'flex',
        alignItems: 'center',
        justifyContent: 'space-between',
      }}>
        <div>
          <div style={{ fontSize: 10, color: 'var(--text-muted)', letterSpacing: '0.15em', marginBottom: 4 }}>◉ TODAY</div>
          <h1 style={{ fontSize: 16, fontWeight: 700 }}>TRADE LOG</h1>
        </div>
        <div style={{ fontSize: 11, color: 'var(--text-muted)' }}>
          {new Date().toLocaleDateString('en-IN', { day: 'numeric', month: 'short' })}
        </div>
      </div>

      {/* Summary row */}
      {todayTrades.length > 0 && (
        <div style={{
          display: 'grid',
          gridTemplateColumns: 'repeat(3, 1fr)',
          gap: '1px',
          background: 'var(--border)',
          borderBottom: '1px solid var(--border)',
        }}>
          {[
            {
              label: 'CONFIRMED',
              value: todayTrades.length,
              color: 'var(--text)',
            },
            {
              label: 'OPEN',
              value: todayTrades.filter(t => t.result === 'open').length,
              color: 'var(--warn)',
            },
            {
              label: 'CLOSED',
              value: todayTrades.filter(t => t.result !== 'open').length,
              color: 'var(--accent)',
            },
          ].map(({ label, value, color }) => (
            <div key={label} style={{
              background: 'var(--surface)',
              padding: '12px 16px',
              textAlign: 'center',
            }}>
              <div style={{ fontSize: 9, color: 'var(--text-muted)', letterSpacing: '0.12em', marginBottom: 4 }}>{label}</div>
              <div style={{ fontSize: 20, fontWeight: 800, color }}>{value}</div>
            </div>
          ))}
        </div>
      )}

      {/* Trade list */}
      <div style={{ flex: 1, overflowY: 'auto' }}>
        {todayTrades.length === 0 ? (
          <div className="empty-state">
            <div className="empty-state-icon">◉</div>
            <div style={{ fontSize: 13, color: 'var(--text-dim)', fontWeight: 600 }}>No trades confirmed today</div>
            <div style={{ fontSize: 11, color: 'var(--text-muted)' }}>
              Go to Signals to review today's calls
            </div>
          </div>
        ) : (
          <div style={{ padding: '12px 16px', display: 'flex', flexDirection: 'column', gap: 12 }}>
            {todayTrades.map(trade => {
              const isBuy = trade.action?.toUpperCase() === 'BUY';
              return (
                <div
                  key={trade.id}
                  style={{
                    background: 'var(--surface)',
                    border: '1px solid var(--border)',
                    borderLeft: `3px solid ${isBuy ? 'var(--buy)' : 'var(--sell)'}`,
                    borderRadius: 'var(--card-radius)',
                    padding: '14px 16px',
                  }}
                >
                  {/* Stock + action */}
                  <div style={{ display: 'flex', alignItems: 'center', justifyContent: 'space-between', marginBottom: 10 }}>
                    <div>
                      <span style={{ fontSize: 16, fontWeight: 800 }}>{trade.stock}</span>
                      <span className={`badge badge-${isBuy ? 'buy' : 'sell'}`} style={{ marginLeft: 10, fontSize: 10 }}>
                        {trade.action}
                      </span>
                    </div>
                    <span className={`badge badge-${trade.result}`}>
                      {trade.result === 'open' ? '◉ OPEN' : trade.result === 'won' ? '▲ WON' : '▼ LOST'}
                    </span>
                  </div>

                  {/* Price row */}
                  <div style={{
                    display: 'flex',
                    gap: 16,
                    marginBottom: 10,
                    fontSize: 11,
                    fontFamily: 'var(--font)',
                  }}>
                    <span style={{ color: 'var(--text-dim)' }}>
                      Entry <span style={{ color: 'var(--text)' }}>{formatLevel(trade.entryZone)}</span>
                    </span>
                    <span style={{ color: 'var(--text-dim)' }}>
                      Tgt <span style={{ color: 'var(--buy)' }}>{formatLevel(trade.target)}</span>
                    </span>
                    <span style={{ color: 'var(--text-dim)' }}>
                      SL <span style={{ color: 'var(--sell)' }}>{formatLevel(trade.stopLoss)}</span>
                    </span>
                  </div>

                  {/* Trigger */}
                  <div style={{
                    fontSize: 11,
                    color: 'var(--text-muted)',
                    marginBottom: 12,
                    lineHeight: 1.5,
                    borderLeft: '2px solid var(--accent)',
                    paddingLeft: 8,
                  }}>
                    <HeadlineLink trade={trade} />
                  </div>

                  {/* P&L if set */}
                  {trade.pnl !== null && trade.pnl !== undefined && (
                    <div style={{
                      fontSize: 13,
                      fontWeight: 700,
                      color: trade.pnl >= 0 ? 'var(--buy)' : 'var(--sell)',
                      marginBottom: 10,
                    }}>
                      {trade.pnl >= 0 ? '+' : ''}₹{trade.pnl}
                    </div>
                  )}

                  {/* Result picker */}
                  <ResultPicker trade={trade} onUpdate={updateTradeResult} />
                </div>
              );
            })}
          </div>
        )}
      </div>
    </div>
  );
}

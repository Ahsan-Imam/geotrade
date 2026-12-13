import React, { useMemo } from 'react';
import { useApp } from '../context/AppContext';
import ConfidenceBar from '../components/ConfidenceBar';
import HeadlineLink from '../components/HeadlineLink';
import { formatLevel } from '../services/format';

export default function HistoryScreen() {
  const { history, confirmedTrades } = useApp();

  // Merge all confirmed trades (open + closed)
  const allTrades = useMemo(() => {
    const closedIds = new Set(history.map(h => h.id));
    const openTrades = confirmedTrades.filter(t => !closedIds.has(t.id));
    return [...history, ...openTrades].sort((a, b) =>
      new Date(b.confirmedAt) - new Date(a.confirmedAt)
    );
  }, [history, confirmedTrades]);

  const closedTrades = allTrades.filter(t => t.result !== 'open');
  const wonTrades = closedTrades.filter(t => t.result === 'won');
  const winRate = closedTrades.length > 0
    ? Math.round((wonTrades.length / closedTrades.length) * 100)
    : 0;

  const totalPnL = allTrades.reduce((sum, t) => {
    return sum + (t.pnl !== null && t.pnl !== undefined ? Number(t.pnl) : 0);
  }, 0);

  // Group by date
  const byDate = useMemo(() => {
    const groups = {};
    allTrades.forEach(t => {
      const date = t.date || t.confirmedAt?.split('T')[0] || 'Unknown';
      if (!groups[date]) groups[date] = [];
      groups[date].push(t);
    });
    return Object.entries(groups).sort(([a], [b]) => b.localeCompare(a));
  }, [allTrades]);

  return (
    <div className="screen">
      {/* Header */}
      <div style={{
        padding: '20px 16px 12px',
        borderBottom: '1px solid var(--border)',
      }}>
        <div style={{ fontSize: 10, color: 'var(--text-muted)', letterSpacing: '0.15em', marginBottom: 4 }}>▦ HISTORY</div>
        <h1 style={{ fontSize: 16, fontWeight: 700 }}>TRADE HISTORY</h1>
      </div>

      {/* Stats */}
      <div style={{
        display: 'grid',
        gridTemplateColumns: '1fr 1fr',
        gap: '1px',
        background: 'var(--border)',
        borderBottom: '1px solid var(--border)',
      }}>
        {[
          {
            label: 'WIN RATE',
            value: closedTrades.length > 0 ? `${winRate}%` : '—',
            color: winRate >= 60 ? 'var(--buy)' : winRate >= 40 ? 'var(--warn)' : 'var(--sell)',
          },
          {
            label: 'TOTAL P&L',
            value: totalPnL !== 0 ? `${totalPnL >= 0 ? '+' : ''}₹${totalPnL}` : '—',
            color: totalPnL >= 0 ? 'var(--buy)' : 'var(--sell)',
          },
          {
            label: 'TOTAL TRADES',
            value: allTrades.length,
            color: 'var(--text)',
          },
          {
            label: 'WON / LOST',
            value: `${wonTrades.length} / ${closedTrades.length - wonTrades.length}`,
            color: 'var(--text)',
          },
        ].map(({ label, value, color }) => (
          <div key={label} style={{
            background: 'var(--surface)',
            padding: '14px 16px',
          }}>
            <div style={{ fontSize: 9, color: 'var(--text-muted)', letterSpacing: '0.12em', marginBottom: 6 }}>{label}</div>
            <div style={{ fontSize: 22, fontWeight: 800, color }}>{value}</div>
          </div>
        ))}
      </div>

      {/* Win rate bar */}
      {closedTrades.length > 0 && (
        <div style={{ padding: '12px 16px', borderBottom: '1px solid var(--border)' }}>
          <div style={{ fontSize: 9, color: 'var(--text-muted)', letterSpacing: '0.12em', marginBottom: 6 }}>
            WIN RATE OVERVIEW
          </div>
          <div style={{ display: 'flex', height: 6, borderRadius: 3, overflow: 'hidden', gap: 1 }}>
            <div style={{
              flex: wonTrades.length,
              background: 'var(--buy)',
              transition: 'flex 0.6s ease',
            }} />
            <div style={{
              flex: closedTrades.length - wonTrades.length,
              background: 'var(--sell)',
              transition: 'flex 0.6s ease',
            }} />
          </div>
          <div style={{ display: 'flex', justifyContent: 'space-between', marginTop: 4, fontSize: 9, color: 'var(--text-muted)' }}>
            <span style={{ color: 'var(--buy)' }}>▲ {wonTrades.length} WON</span>
            <span style={{ color: 'var(--sell)' }}>▼ {closedTrades.length - wonTrades.length} LOST</span>
          </div>
        </div>
      )}

      {/* Trade list grouped by date */}
      <div style={{ flex: 1, overflowY: 'auto' }}>
        {allTrades.length === 0 ? (
          <div className="empty-state">
            <div className="empty-state-icon">▦</div>
            <div style={{ fontSize: 13, color: 'var(--text-dim)', fontWeight: 600 }}>No history yet</div>
            <div style={{ fontSize: 11, color: 'var(--text-muted)' }}>
              Confirmed trades will appear here
            </div>
          </div>
        ) : (
          byDate.map(([date, trades]) => (
            <div key={date}>
              {/* Date header */}
              <div style={{
                padding: '10px 16px',
                background: 'var(--surface-2)',
                borderTop: '1px solid var(--border)',
                borderBottom: '1px solid var(--border)',
                display: 'flex',
                justifyContent: 'space-between',
                alignItems: 'center',
              }}>
                <span style={{ fontSize: 10, color: 'var(--text-muted)', letterSpacing: '0.12em' }}>
                  {new Date(date).toLocaleDateString('en-IN', {
                    weekday: 'short', day: 'numeric', month: 'short', year: 'numeric'
                  }).toUpperCase()}
                </span>
                <span style={{ fontSize: 10, color: 'var(--text-muted)' }}>
                  {trades.length} trade{trades.length !== 1 ? 's' : ''}
                </span>
              </div>

              {/* Trades for this date */}
              {trades.map(trade => {
                const isBuy = trade.action?.toUpperCase() === 'BUY';
                const hasPnL = trade.pnl !== null && trade.pnl !== undefined;
                return (
                  <div
                    key={trade.id}
                    style={{
                      display: 'flex',
                      alignItems: 'stretch',
                      borderBottom: '1px solid var(--border)',
                      padding: '12px 16px',
                      gap: 12,
                    }}
                  >
                    {/* Side indicator */}
                    <div style={{
                      width: 3,
                      borderRadius: 2,
                      background: isBuy ? 'var(--buy)' : 'var(--sell)',
                      flexShrink: 0,
                    }} />

                    <div style={{ flex: 1, minWidth: 0 }}>
                      {/* Top row */}
                      <div style={{ display: 'flex', alignItems: 'center', justifyContent: 'space-between', marginBottom: 4 }}>
                        <div style={{ display: 'flex', alignItems: 'center', gap: 8 }}>
                          <span style={{ fontSize: 14, fontWeight: 800 }}>{trade.stock}</span>
                          <span className={`badge badge-${isBuy ? 'buy' : 'sell'}`} style={{ fontSize: 9 }}>
                            {trade.action}
                          </span>
                        </div>
                        <div style={{ display: 'flex', alignItems: 'center', gap: 8 }}>
                          {hasPnL && (
                            <span style={{
                              fontSize: 12,
                              fontWeight: 700,
                              color: trade.pnl >= 0 ? 'var(--buy)' : 'var(--sell)',
                            }}>
                              {trade.pnl >= 0 ? '+' : ''}₹{trade.pnl}
                            </span>
                          )}
                          <span className={`badge badge-${trade.result}`} style={{ fontSize: 9 }}>
                            {trade.result === 'open' ? 'OPEN' : trade.result === 'won' ? 'WON' : 'LOST'}
                          </span>
                        </div>
                      </div>

                      {/* Price row */}
                      <div style={{ fontSize: 11, color: 'var(--text-dim)', marginBottom: 4 }}>
                        Entry {formatLevel(trade.entryZone)} · Tgt{' '}
                        <span style={{ color: 'var(--buy)' }}>{formatLevel(trade.target)}</span> · SL{' '}
                        <span style={{ color: 'var(--sell)' }}>{formatLevel(trade.stopLoss)}</span>
                      </div>

                      {/* Confidence */}
                      <ConfidenceBar value={trade.confidence} />

                      {/* Headline */}
                      <div style={{
                        fontSize: 10,
                        color: 'var(--text-muted)',
                        marginTop: 6,
                        lineHeight: 1.4,
                      }}>
                        <HeadlineLink trade={trade} />
                      </div>
                    </div>
                  </div>
                );
              })}
            </div>
          ))
        )}
      </div>
    </div>
  );
}

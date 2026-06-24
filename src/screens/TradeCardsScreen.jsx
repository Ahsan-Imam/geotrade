import React, { useState } from 'react';
import { useApp } from '../context/AppContext';
import TradeCard from '../components/TradeCard';

export default function TradeCardsScreen() {
  const { todayCards, confirmTrade, skipTrade, setScreen } = useApp();
  const [currentIndex, setCurrentIndex] = useState(0);

  const pendingCards = todayCards.filter(c => c.status === 'pending');
  const totalCards = todayCards.length;
  const processedCount = todayCards.filter(c => c.status !== 'pending').length;

  const handleConfirm = (id) => {
    confirmTrade(id);
    advanceCard();
  };

  const handleSkip = (id) => {
    skipTrade(id);
    advanceCard();
  };

  const advanceCard = () => {
    if (pendingCards.length <= 1) {
      // All done
      setTimeout(() => setScreen('log'), 400);
    }
  };

  // All done
  if (pendingCards.length === 0) {
    const confirmedCount = todayCards.filter(c => c.status === 'confirmed').length;
    return (
      <div className="screen">
        <div style={{
          padding: '20px 16px 12px',
          borderBottom: '1px solid var(--border)',
        }}>
          <div style={{ fontSize: 10, color: 'var(--text-muted)', letterSpacing: '0.15em', marginBottom: 4 }}>◈ SIGNALS</div>
          <h1 style={{ fontSize: 16, fontWeight: 700 }}>TRADE CALLS</h1>
        </div>

        <div className="empty-state" style={{ flex: 1 }}>
          <div style={{ fontSize: 40 }}>◉</div>
          <div style={{ fontSize: 14, fontWeight: 700, color: 'var(--text)', marginTop: 4 }}>
            All signals reviewed
          </div>
          <div style={{ fontSize: 12, color: 'var(--text-muted)', marginTop: 4 }}>
            {confirmedCount} trade{confirmedCount !== 1 ? 's' : ''} confirmed today
          </div>
          <button
            id="view-log-btn"
            className="btn btn-primary"
            style={{ marginTop: 20 }}
            onClick={() => setScreen('log')}
          >
            VIEW TODAY'S LOG →
          </button>
        </div>
      </div>
    );
  }

  const currentCard = pendingCards[0];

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
          <div style={{ fontSize: 10, color: 'var(--text-muted)', letterSpacing: '0.15em', marginBottom: 4 }}>◈ SIGNALS</div>
          <h1 style={{ fontSize: 16, fontWeight: 700 }}>TRADE CALLS</h1>
        </div>
        <div style={{
          background: 'var(--surface-2)',
          border: '1px solid var(--border)',
          borderRadius: 4,
          padding: '6px 12px',
          fontSize: 12,
          fontWeight: 700,
          color: 'var(--accent)',
        }}>
          {processedCount + 1} / {totalCards}
        </div>
      </div>

      {/* Progress bar */}
      <div style={{
        height: 2,
        background: 'var(--border)',
      }}>
        <div style={{
          height: '100%',
          background: 'var(--accent)',
          width: `${((processedCount) / totalCards) * 100}%`,
          transition: 'width 0.4s ease',
        }} />
      </div>

      {/* Swipe hint */}
      <div style={{
        display: 'flex',
        justifyContent: 'space-between',
        padding: '10px 20px',
        fontSize: 10,
        color: 'var(--text-muted)',
        letterSpacing: '0.08em',
      }}>
        <span>← SWIPE LEFT TO SKIP</span>
        <span>SWIPE RIGHT TO CONFIRM →</span>
      </div>

      {/* Card */}
      <div style={{ padding: '0 16px 16px', flex: 1 }}>
        <TradeCard
          key={currentCard.id}
          trade={currentCard}
          onConfirm={handleConfirm}
          onSkip={handleSkip}
        />
      </div>

      {/* Remaining pills */}
      {pendingCards.length > 1 && (
        <div style={{
          padding: '0 16px 16px',
          display: 'flex',
          gap: 6,
          justifyContent: 'center',
        }}>
          {pendingCards.map((_, i) => (
            <div key={i} style={{
              width: i === 0 ? 20 : 6,
              height: 4,
              borderRadius: 2,
              background: i === 0 ? 'var(--accent)' : 'var(--border-bright)',
              transition: 'all 0.3s',
            }} />
          ))}
        </div>
      )}
    </div>
  );
}

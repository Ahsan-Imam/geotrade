import React from 'react';
import { useApp } from '../context/AppContext';

const NAV_ITEMS = [
  { key: 'scan',    label: 'SCAN',    icon: '⟳' },
  { key: 'cards',   label: 'SIGNALS', icon: '◈' },
  { key: 'log',     label: 'TODAY',   icon: '◉' },
  { key: 'history', label: 'HISTORY', icon: '▦' },
];

export default function NavBar() {
  const { screen, setScreen, todayCards } = useApp();

  // Only show nav after setup
  if (screen === 'setup') return null;

  const pendingCount = todayCards.filter(c => c.status === 'pending').length;

  return (
    <nav style={{
      position: 'fixed',
      bottom: 0,
      left: '50%',
      transform: 'translateX(-50%)',
      width: '100%',
      maxWidth: 480,
      background: '#0D0D0D',
      borderTop: '1px solid var(--border)',
      display: 'flex',
      zIndex: 100,
    }}>
      {NAV_ITEMS.map(item => {
        const isActive = screen === item.key;
        const showBadge = item.key === 'cards' && pendingCount > 0;
        return (
          <button
            key={item.key}
            id={`nav-${item.key}`}
            onClick={() => setScreen(item.key)}
            style={{
              flex: 1,
              display: 'flex',
              flexDirection: 'column',
              alignItems: 'center',
              justifyContent: 'center',
              gap: 3,
              padding: '10px 0 12px',
              background: 'transparent',
              border: 'none',
              borderTop: isActive ? '2px solid var(--accent)' : '2px solid transparent',
              cursor: 'pointer',
              transition: 'all 150ms ease',
              position: 'relative',
            }}
          >
            <span style={{
              fontSize: 16,
              color: isActive ? 'var(--accent)' : 'var(--text-muted)',
              transition: 'color 150ms',
            }}>
              {item.icon}
            </span>
            <span style={{
              fontSize: 9,
              fontFamily: 'var(--font)',
              fontWeight: 700,
              letterSpacing: '0.12em',
              color: isActive ? 'var(--accent)' : 'var(--text-muted)',
              transition: 'color 150ms',
            }}>
              {item.label}
            </span>
            {showBadge && (
              <span style={{
                position: 'absolute',
                top: 8,
                right: '50%',
                marginRight: -16,
                background: 'var(--sell)',
                color: '#fff',
                fontSize: 9,
                fontFamily: 'var(--font)',
                fontWeight: 700,
                borderRadius: 10,
                padding: '1px 5px',
                minWidth: 16,
                textAlign: 'center',
              }}>
                {pendingCount}
              </span>
            )}
          </button>
        );
      })}
    </nav>
  );
}

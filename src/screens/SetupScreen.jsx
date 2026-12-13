import React, { useState } from 'react';
import { useApp } from '../context/AppContext';

export default function SetupScreen() {
  const { saveApiKey, scanError, apiKey, setScreen } = useApp();
  const [key, setKey] = useState('');
  const [error, setError] = useState('');
  // Show redirect reason if bounced from failed auth
  const authBanner = scanError || null;

  const handleSave = () => {
    const trimmed = key.trim();
    if (!trimmed || trimmed.length < 20) {
      setError('Enter a valid Gemini API key.');
      return;
    }
    saveApiKey(trimmed);
  };

  return (
    <div style={{
      minHeight: '100dvh',
      display: 'flex',
      flexDirection: 'column',
      alignItems: 'center',
      justifyContent: 'center',
      padding: '32px 24px',
      background: 'var(--bg)',
    }}>
      {/* Logo / header */}
      <div style={{ textAlign: 'center', marginBottom: 48 }}>
        <div style={{
          fontSize: 11,
          letterSpacing: '0.3em',
          color: 'var(--accent)',
          textTransform: 'uppercase',
          marginBottom: 12,
        }}>
          ◈ SYSTEM INIT
        </div>
        <h1 style={{
          fontSize: 36,
          fontWeight: 800,
          letterSpacing: '-0.04em',
          color: 'var(--text)',
          lineHeight: 1,
        }}>
          GEO<span style={{ color: 'var(--accent)' }}>TRADE</span>
        </h1>
        <div style={{
          fontSize: 11,
          color: 'var(--text-muted)',
          marginTop: 10,
          letterSpacing: '0.08em',
        }}>
          GEOPOLITICAL INTRADAY SIGNALS · NSE
        </div>
      </div>

      {/* Setup card */}
      <div style={{
        width: '100%',
        maxWidth: 400,
        background: 'var(--surface)',
        border: '1px solid var(--border)',
        borderRadius: 'var(--card-radius)',
        padding: 24,
      }}>
        <div style={{
          fontSize: 10,
          color: 'var(--text-muted)',
          letterSpacing: '0.15em',
          textTransform: 'uppercase',
          marginBottom: 20,
          borderBottom: '1px solid var(--border)',
          paddingBottom: 12,
        }}>
          API Configuration
        </div>

        {/* Auth failure banner */}
        {authBanner && (
          <div style={{
            background: 'rgba(255,23,68,0.08)',
            border: '1px solid var(--sell)',
            borderRadius: 3,
            padding: '10px 12px',
            marginBottom: 16,
            display: 'flex',
            alignItems: 'flex-start',
            gap: 8,
            fontSize: 11,
            color: 'var(--sell)',
            lineHeight: 1.5,
          }}>
            <span style={{ flexShrink: 0 }}>⚠</span>
            <span>API key was rejected by Gemini. Enter a new valid key below.</span>
          </div>
        )}

        <div style={{ marginBottom: 20 }}>
          <label style={{
            display: 'block',
            fontSize: 10,
            color: 'var(--text-muted)',
            letterSpacing: '0.12em',
            textTransform: 'uppercase',
            marginBottom: 8,
          }}>
            Gemini API Key
          </label>
          <input
            id="api-key-input"
            type="password"
            className="input"
            placeholder="AIza..."
            value={key}
            onChange={e => { setKey(e.target.value); setError(''); }}
            onKeyDown={e => e.key === 'Enter' && handleSave()}
            autoFocus
          />
          {error && (
            <div style={{ fontSize: 11, color: 'var(--sell)', marginTop: 6 }}>
              ⚠ {error}
            </div>
          )}
        </div>

        <div style={{
          background: 'var(--surface-2)',
          border: '1px solid var(--border)',
          borderLeft: '2px solid var(--accent)',
          borderRadius: 3,
          padding: '10px 12px',
          marginBottom: 20,
          fontSize: 11,
          color: 'var(--text-dim)',
          lineHeight: 1.6,
        }}>
          Key is stored only in your browser's localStorage.
          Requires Gemini Flash (latest) with Google Search grounding.
          Get your key at{' '}
          <a
            href="https://aistudio.google.com/apikey"
            target="_blank"
            rel="noopener noreferrer"
            style={{ color: 'var(--accent)', textDecoration: 'none' }}
          >
            aistudio.google.com
          </a>
        </div>

        <button
          id="save-api-key-btn"
          className="btn btn-primary btn-full"
          onClick={handleSave}
          style={{ padding: '13px' }}
        >
          INITIALIZE SYSTEM →
        </button>
        {apiKey && (
          <button
            id="cancel-key-change-btn"
            className="btn btn-full"
            onClick={() => setScreen('log')} // not 'scan': opening Scan auto-fires a request
            style={{ marginTop: 10 }}
          >
            ← BACK (keep current key)
          </button>
        )}
      </div>

      {/* Feature list */}
      <div style={{
        marginTop: 40,
        display: 'flex',
        flexDirection: 'column',
        gap: 10,
        width: '100%',
        maxWidth: 400,
      }}>
        {[
          ['◈', 'Live geopolitical news scan via Gemini AI'],
          ['◉', 'Crude oil & Middle East tension analysis'],
          ['▦', 'Win rate tracking & P&L history'],
        ].map(([icon, text]) => (
          <div key={text} style={{
            display: 'flex',
            alignItems: 'center',
            gap: 12,
            fontSize: 11,
            color: 'var(--text-muted)',
          }}>
            <span style={{ color: 'var(--accent)', fontSize: 12 }}>{icon}</span>
            {text}
          </div>
        ))}
      </div>
    </div>
  );
}

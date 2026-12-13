import React, { useEffect, useState, useRef } from 'react';
import { useApp } from '../context/AppContext';
import { fetchTradeSignals } from '../services/geminiService';
import { MODEL, WATCHLIST } from '../../api/_lib/config.js';

const SCAN_STEPS = [
  { delay: 0,    text: "> Fetching today's news (Google News, India)...", color: 'var(--accent)' },
  { delay: 600,  text: '> Fetching live NSE prices...', color: 'var(--accent)' },
  { delay: 1500, text: '> Analyzing with Gemini Flash (latest)...', color: 'var(--warn)' },
];

export default function ScanScreen() {
  const { todayCards, scannedToday, isScanning, scanError, startScan, scanSuccess, setScanError: dispatchError, rescan, setScreen } = useApp();
  const [logLines, setLogLines] = useState([]);
  const [hasStarted, setHasStarted] = useState(false);
  // Guard lives in a ref: state is stale inside the retry timer and StrictMode's double effect run
  const startedRef = useRef(false);
  const [countdown, setCountdown] = useState(null);
  const logRef = useRef(null);
  const timersRef = useRef([]);

  // Auto-scroll log
  useEffect(() => {
    if (logRef.current) {
      logRef.current.scrollTop = logRef.current.scrollHeight;
    }
  }, [logLines]);

  // Auto-start scan on mount only if today hasn't been scanned yet
  useEffect(() => {
    if (!isScanning && !scannedToday) {
      runScan();
    } else if (scannedToday && todayCards.length === 0) {
      setLogLines([
        { text: "> Today's scan found no trade calls.", color: 'var(--text-dim)' },
        { text: '> Use FORCE RESCAN to try again.', color: 'var(--text-muted)' },
      ]);
    } else if (todayCards.length > 0) {
      setLogLines([
        { text: '> Cached scan found for today.', color: 'var(--buy)' },
        { text: `> ${todayCards.length} trade calls loaded.`, color: 'var(--buy)' },
        { text: '> Redirecting to signals...', color: 'var(--text-dim)' },
      ]);
      setTimeout(() => setScreen('cards'), 1200);
    }
  }, []);

  // Countdown timer for quota retries
  useEffect(() => {
    if (countdown === null) return;
    if (countdown <= 0) {
      setCountdown(null);
      handleRescan();
      return;
    }
    const t = setTimeout(() => setCountdown(c => c - 1), 1000);
    return () => clearTimeout(t);
  }, [countdown]);

  const runScan = async () => {
    if (startedRef.current) return;
    startedRef.current = true;
    setHasStarted(true);
    setLogLines([]);
    startScan();

    // Schedule log lines
    SCAN_STEPS.forEach(step => {
      const t = setTimeout(() => {
        setLogLines(prev => [...prev, { text: step.text, color: step.color }]);
      }, step.delay);
      timersRef.current.push(t);
    });

    try {
      const { calls, headlineCount, pricesFetched, pricesTotal } = await fetchTradeSignals();
      // Clear any pending log timers
      timersRef.current.forEach(clearTimeout);

      setLogLines(prev => [
        ...prev,
        { text: `> ✓ ${headlineCount} headlines · prices ${pricesFetched}/${pricesTotal} · ${calls.length} calls`, color: 'var(--buy)' },
        { text: '> Analysis complete. Opening signals...', color: 'var(--buy)' },
      ]);
      // Leave the summary (headlines · prices x/14) readable before the screen switches
      timersRef.current.push(setTimeout(() => scanSuccess(calls), 1500));
    } catch (err) {
      timersRef.current.forEach(clearTimeout);

      if (err.isQuotaError) {
        let waitTime = 25; // default 25s
        const match = err.message.match(/retry in ([\d.]+)s/i);
        if (match) waitTime = Math.ceil(parseFloat(match[1]));

        // Show Google's own text: it names the exact quota (metric, limit, model) that was hit
        const detail = err.message.match(/Quota exceeded for metric:[^\n]*/gi)?.join(' | ') || err.message;
        // limit: 0 = this plan has no allowance for the model/feature, so retrying can never succeed
        const noQuota = /limit: 0\b/.test(err.message);

        setLogLines(prev => [
          ...prev,
          { text: `> ✗ QUOTA: ${detail}`, color: 'var(--warn)' },
          noQuota
            ? { text: '> Your plan has no quota for this (limit: 0). Not retrying.', color: 'var(--sell)' }
            : { text: `> Will auto-retry in ${waitTime}s...`, color: 'var(--text-dim)' },
        ]);

        if (!noQuota) setCountdown(waitTime);
        dispatchError(detail);
      } else {
        setLogLines(prev => [
          ...prev,
          { text: `> ✗ Error: ${err.message}`, color: 'var(--sell)' },
          ...(err.isAuthError ? [] : [{ text: '> Check your connection and try again.', color: 'var(--text-muted)' }]),
        ]);
        dispatchError(err.message);
      }
    }
  };

  const handleRescan = () => {
    timersRef.current.forEach(clearTimeout);
    setCountdown(null);
    startedRef.current = false;
    setHasStarted(false);
    setLogLines([]);
    rescan();
    setTimeout(runScan, 100);
  };

  return (
    <div className="screen" style={{ padding: '0 0 80px 0' }}>
      {/* Header */}
      <div style={{
        padding: '20px 16px 12px',
        borderBottom: '1px solid var(--border)',
        display: 'flex',
        alignItems: 'center',
        justifyContent: 'space-between',
      }}>
        <div>
          <div style={{ fontSize: 10, color: 'var(--text-muted)', letterSpacing: '0.15em', marginBottom: 4 }}>
            ◈ GEOTRADE
          </div>
          <h1 style={{ fontSize: 16, fontWeight: 700, letterSpacing: '-0.02em' }}>
            MARKET SCAN
          </h1>
        </div>
        <div style={{ display: 'flex', alignItems: 'center', gap: 8 }}>
          {isScanning && <div className="spinner" />}
          {isScanning && (
            <span style={{ fontSize: 10, color: 'var(--accent)', letterSpacing: '0.1em' }}>
              SCANNING
            </span>
          )}
        </div>
      </div>

      {/* Date bar */}
      <div style={{
        padding: '8px 16px',
        borderBottom: '1px solid var(--border)',
        display: 'flex',
        alignItems: 'center',
        gap: 8,
        fontSize: 10,
        color: 'var(--text-muted)',
      }}>
        <span className="pulse-dot" />
        <span>
          {new Date().toLocaleDateString('en-IN', {
            weekday: 'long', day: 'numeric', month: 'short', year: 'numeric'
          }).toUpperCase()}
        </span>
      </div>

      {/* Terminal log */}
      <div
        ref={logRef}
        style={{
          flex: 1,
          margin: 16,
          background: 'var(--surface)',
          border: '1px solid var(--border)',
          borderRadius: 'var(--card-radius)',
          padding: '16px',
          minHeight: 300,
          maxHeight: 420,
          overflowY: 'auto',
          fontFamily: 'var(--font)',
          fontSize: 12,
          lineHeight: 1.8,
        }}
      >
        <div style={{ color: 'var(--text-muted)', marginBottom: 8, fontSize: 10, letterSpacing: '0.1em' }}>
          // GEMINI SCAN LOG — {new Date().toLocaleTimeString('en-IN')}
        </div>
        {logLines.map((line, i) => (
          <div
            key={i}
            className="log-line"
            style={{ color: line.color, marginBottom: 2 }}
          >
            {line.text}
          </div>
        ))}
        {isScanning && (
          <div style={{ display: 'flex', alignItems: 'center', gap: 6, color: 'var(--text-dim)', marginTop: 4 }}>
            <span>{'>'}</span>
            <div className="cursor" />
          </div>
        )}
        {!isScanning && logLines.length === 0 && (
          <div style={{ color: 'var(--text-muted)' }}>{'> Waiting to initialize...'}</div>
        )}
      </div>

      {/* Info cards */}
      <div style={{ padding: '0 16px', display: 'grid', gridTemplateColumns: '1fr 1fr', gap: 8, marginBottom: 16 }}>
        {[
          { label: 'MODEL', value: MODEL },
          { label: 'WATCHLIST', value: `${WATCHLIST.length} stocks` },
          { label: 'SCAN TYPE', value: 'Geopolitical' },
          { label: 'CACHE', value: '1 per day' },
        ].map(({ label, value }) => (
          <div key={label} style={{
            background: 'var(--surface)',
            border: '1px solid var(--border)',
            borderRadius: 4,
            padding: '10px 12px',
          }}>
            <div style={{ fontSize: 9, color: 'var(--text-muted)', letterSpacing: '0.12em', marginBottom: 3 }}>{label}</div>
            <div style={{ fontSize: 11, color: 'var(--text)', fontWeight: 600 }}>{value}</div>
          </div>
        ))}
      </div>

      {/* Error state */}
      {scanError && (
        <div style={{
          margin: '0 16px 16px',
          background: 'rgba(255,23,68,0.08)',
          border: '1px solid var(--sell)',
          borderRadius: 4,
          padding: '12px 16px',
          fontSize: 12,
          color: 'var(--sell)',
          overflowWrap: 'anywhere',
        }}>
          ⚠ {scanError}
        </div>
      )}

      {/* Action buttons */}
      <div style={{ padding: '0 16px', display: 'flex', gap: 10 }}>
        {scanError && (
          <button
            id="retry-scan-btn"
            className="btn btn-danger btn-full"
            onClick={handleRescan}
            disabled={countdown !== null}
            style={countdown !== null ? { opacity: 0.7, cursor: 'not-allowed' } : {}}
          >
            {countdown !== null ? `↺ RETRYING IN ${countdown}S` : '↺ RETRY SCAN'}
          </button>
        )}
        {countdown !== null && (
          <button
            id="stop-retry-btn"
            className="btn btn-full"
            onClick={() => {
              setCountdown(null);
              setLogLines(prev => [...prev, { text: '> Auto-retry stopped.', color: 'var(--text-dim)' }]);
            }}
          >
            ■ STOP
          </button>
        )}
        {!isScanning && !scanError && !scannedToday && todayCards.length === 0 && !hasStarted && (
          <button
            id="start-scan-btn"
            className="btn btn-primary btn-full"
            onClick={runScan}
          >
            ▶ START SCAN
          </button>
        )}
        {!isScanning && (todayCards.length > 0 || scannedToday) && (
          <button
            id="rescan-btn"
            className="btn btn-full"
            onClick={handleRescan}
            style={{ borderColor: 'var(--border-bright)', color: 'var(--text-dim)' }}
          >
            ↺ FORCE RESCAN (clears cache)
          </button>
        )}
      </div>
    </div>
  );
}

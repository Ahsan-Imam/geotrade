import React, { useEffect, useState } from 'react';
import { groupByWeek } from '../services/weekly';
import { getTodayKey } from '../services/geminiService';

const price = (v) => (v == null ? '—' : `₹${+Number(v).toFixed(2)}`);
const shortDate = (date, opts) => new Date(`${date}T00:00:00Z`).toLocaleDateString('en-IN', { timeZone: 'UTC', ...opts });
const VERDICT = {
  right: { mark: '✓', color: 'var(--buy)' },
  wrong: { mark: '✗', color: 'var(--sell)' },
  'not judged': { mark: '—', color: 'var(--text-muted)' },
};

export default function WeeklyScreen() {
  const [state, setState] = useState({ loading: true, error: null, results: [] });

  useEffect(() => {
    let alive = true;
    fetch('/api/results')
      .then(async (res) => {
        const body = await res.json().catch(() => ({ error: `Results unavailable (HTTP ${res.status})` }));
        if (!res.ok) throw new Error(body.error || `HTTP ${res.status}`);
        return body.results;
      })
      .then((results) => alive && setState({ loading: false, error: null, results }))
      .catch((err) => alive && setState({ loading: false, error: err.message, results: [] }));
    return () => { alive = false; };
  }, []);

  const weeks = groupByWeek(state.results);
  const today = getTodayKey();
  const todayJudged = state.results.some(r => r.date === today);

  return (
    <div className="screen">
      <div style={{ padding: '20px 16px 12px', borderBottom: '1px solid var(--border)' }}>
        <div style={{ fontSize: 10, color: 'var(--text-muted)', letterSpacing: '0.15em', marginBottom: 4 }}>▤ WEEKLY</div>
        <h1 style={{ fontSize: 16, fontWeight: 700 }}>SUGGESTION ACCURACY</h1>
        <div style={{ fontSize: 10, color: 'var(--text-muted)', marginTop: 4 }}>
          Right = day's high (BUY) or low (SELL) within 10% of the predicted move from the target
        </div>
      </div>

      <div style={{ flex: 1, overflowY: 'auto' }}>
        {state.loading && <div style={{ padding: 16, fontSize: 11, color: 'var(--text-muted)' }}>Loading…</div>}

        {state.error && (
          <div style={{ margin: 16, padding: 12, border: '1px solid var(--sell)', fontSize: 11, color: 'var(--sell)', overflowWrap: 'anywhere' }}>
            {state.error}
          </div>
        )}

        {!state.loading && !state.error && !todayJudged && (
          <div style={{ padding: '10px 16px', fontSize: 11, color: 'var(--text-muted)', borderBottom: '1px solid var(--border)' }}>
            Today: Checked after 4:30 PM IST
          </div>
        )}

        {!state.loading && !state.error && weeks.length === 0 && (
          <div className="empty-state">
            <div className="empty-state-icon">▤</div>
            <div style={{ fontSize: 13, color: 'var(--text-dim)', fontWeight: 600 }}>No judged suggestions yet</div>
            <div style={{ fontSize: 11, color: 'var(--text-muted)' }}>Each weekday's scan is checked after the market closes</div>
          </div>
        )}

        {weeks.map(week => (
          <div key={week.weekStart}>
            <div style={{
              padding: '12px 16px',
              background: 'var(--surface)',
              borderTop: '1px solid var(--border)',
              borderBottom: '1px solid var(--border)',
              display: 'flex',
              justifyContent: 'space-between',
              alignItems: 'baseline',
            }}>
              <span style={{ fontSize: 12, fontWeight: 700 }}>
                Week of {shortDate(week.weekStart, { day: 'numeric', month: 'short' })}
              </span>
              <span style={{ fontSize: 12, fontWeight: 800, color: week.judged && week.right / week.judged >= 0.5 ? 'var(--buy)' : 'var(--text)' }}>
                {week.right} of {week.judged} right{week.judged > 0 ? ` (${Math.round((week.right / week.judged) * 100)}%)` : ''}
              </span>
            </div>

            {week.days.map(day => (
              <div key={day.date}>
                <div style={{ padding: '8px 16px', background: 'var(--surface-2)', borderBottom: '1px solid var(--border)', fontSize: 10, color: 'var(--text-muted)', letterSpacing: '0.12em' }}>
                  {shortDate(day.date, { weekday: 'short', day: 'numeric', month: 'short' }).toUpperCase()}
                </div>
                {day.items.length === 0 && (
                  <div style={{ padding: '10px 16px', fontSize: 11, color: 'var(--text-muted)', borderBottom: '1px solid var(--border)' }}>No suggestions that day</div>
                )}
                {day.items.map(item => {
                  const v = VERDICT[item.verdict] || VERDICT['not judged'];
                  const isBuy = item.action === 'BUY';
                  return (
                    <div key={item.id} style={{ display: 'flex', alignItems: 'center', gap: 12, padding: '10px 16px', borderBottom: '1px solid var(--border)' }}>
                      <span style={{ fontSize: 16, fontWeight: 800, color: v.color, width: 14, textAlign: 'center' }} aria-label={item.verdict}>{v.mark}</span>
                      <div style={{ flex: 1, minWidth: 0 }}>
                        <div style={{ display: 'flex', alignItems: 'center', gap: 8 }}>
                          <span style={{ fontSize: 13, fontWeight: 800 }}>{item.stock}</span>
                          <span className={`badge badge-${isBuy ? 'buy' : 'sell'}`} style={{ fontSize: 9 }}>{item.action}</span>
                        </div>
                        <div style={{ fontSize: 11, color: 'var(--text-dim)', marginTop: 2 }}>
                          Target {price(item.target)} · {isBuy ? 'High' : 'Low'} {price(item.real)}
                          {item.reason && <span style={{ color: 'var(--text-muted)' }}> · {item.reason}</span>}
                        </div>
                      </div>
                    </div>
                  );
                })}
              </div>
            ))}
          </div>
        ))}
      </div>
    </div>
  );
}

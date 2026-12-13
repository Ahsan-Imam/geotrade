import React, { createContext, useContext, useReducer, useCallback } from 'react';
import { getTodayKey } from '../services/geminiService';

// ============================================================
// Storage keys
// ============================================================
const KEYS = {
  SCAN: (date) => `geotrade_scan_${date}`,
  CONFIRMED: 'geotrade_confirmed_trades',
  HISTORY: 'geotrade_history',
};

// ============================================================
// Initial state
// ============================================================
function loadInitialState() {
  const today = getTodayKey();
  localStorage.removeItem('geotrade_api_key'); // key now lives on the server; drop any old browser copy
  const scanRaw = localStorage.getItem(KEYS.SCAN(today));
  const confirmedRaw = localStorage.getItem(KEYS.CONFIRMED);
  const historyRaw = localStorage.getItem(KEYS.HISTORY);

  let todayScan = null;
  let todayCards = [];

  if (scanRaw) {
    try {
      const parsed = JSON.parse(scanRaw);
      todayScan = parsed;
      todayCards = parsed;
    } catch {}
  }

  let confirmedTrades = [];
  try { confirmedTrades = JSON.parse(confirmedRaw) || []; } catch {}

  let history = [];
  try { history = JSON.parse(historyRaw) || []; } catch {}

  // Determine which screen to start on
  let screen = 'scan';
  if (todayScan && todayScan.length > 0) {
    // Check if all today's cards are processed
    const pending = todayScan.filter(c => c.status === 'pending');
    screen = pending.length > 0 ? 'cards' : 'log';
  }

  return {
    screen,              // scan | cards | log | history | weekly
    today,
    todayCards,          // all trade calls for today
    confirmedTrades,     // trades marked confirmed today
    history,             // all history
    scanError: null,
    isScanning: false,
    scannedToday: scanRaw !== null, // a saved scan, even with 0 calls, counts as today's one scan
  };
}

// ============================================================
// Reducer
// ============================================================
function reducer(state, action) {
  switch (action.type) {
    case 'SET_SCREEN':
      return { ...state, screen: action.screen };

    case 'SCAN_START':
      return { ...state, isScanning: true, scanError: null };

    case 'SCAN_SUCCESS': {
      const cards = action.calls;
      localStorage.setItem(KEYS.SCAN(state.today), JSON.stringify(cards));
      return { ...state, isScanning: false, todayCards: cards, scannedToday: true, screen: 'cards' };
    }

    case 'SCAN_ERROR':
      return { ...state, isScanning: false, scanError: action.error };

    case 'RESCAN':
      localStorage.removeItem(KEYS.SCAN(state.today));
      return { ...state, todayCards: [], scannedToday: false, screen: 'scan', scanError: null };

    case 'CONFIRM_TRADE': {
      const updatedCards = state.todayCards.map(c =>
        c.id === action.id ? { ...c, status: 'confirmed' } : c
      );
      const confirmedTrade = updatedCards.find(c => c.id === action.id);
      const newConfirmed = [...state.confirmedTrades, {
        ...confirmedTrade,
        confirmedAt: new Date().toISOString(),
        result: 'open',
        pnl: null,
        date: state.today,
      }];
      localStorage.setItem(KEYS.SCAN(state.today), JSON.stringify(updatedCards));
      localStorage.setItem(KEYS.CONFIRMED, JSON.stringify(newConfirmed));
      return { ...state, todayCards: updatedCards, confirmedTrades: newConfirmed };
    }

    case 'SKIP_TRADE': {
      const updatedCards = state.todayCards.map(c =>
        c.id === action.id ? { ...c, status: 'skipped' } : c
      );
      localStorage.setItem(KEYS.SCAN(state.today), JSON.stringify(updatedCards));
      return { ...state, todayCards: updatedCards };
    }

    case 'UPDATE_TRADE_RESULT': {
      // Update in confirmedTrades and also move to history if closed
      const updatedConfirmed = state.confirmedTrades.map(t =>
        t.id === action.id ? { ...t, result: action.result, pnl: action.pnl } : t
      );

      // Archive closed trades to history
      const closedTrades = updatedConfirmed.filter(t => t.result !== 'open');
      const openTrades = updatedConfirmed.filter(t => t.result === 'open');

      // Merge closed into history (avoid duplicates)
      const existingHistoryIds = new Set(state.history.map(h => h.id));
      const newHistoryItems = closedTrades.filter(t => !existingHistoryIds.has(t.id));
      // A trade set back to open leaves history
      const reopenedIds = new Set(openTrades.map(t => t.id));
      const updatedHistory = [...state.history, ...newHistoryItems].filter(h => !reopenedIds.has(h.id)).map(h => {
        const updated = closedTrades.find(t => t.id === h.id);
        return updated || h;
      });

      localStorage.setItem(KEYS.CONFIRMED, JSON.stringify(updatedConfirmed));
      localStorage.setItem(KEYS.HISTORY, JSON.stringify(updatedHistory));

      return {
        ...state,
        confirmedTrades: updatedConfirmed,
        history: updatedHistory,
      };
    }

    default:
      return state;
  }
}

// ============================================================
// Context
// ============================================================
const AppContext = createContext(null);

export function AppProvider({ children }) {
  const [state, dispatch] = useReducer(reducer, null, loadInitialState);

  const startScan = useCallback(() => {
    dispatch({ type: 'SCAN_START' });
  }, []);

  const scanSuccess = useCallback((calls) => {
    dispatch({ type: 'SCAN_SUCCESS', calls });
  }, []);

  const setScanError = useCallback((error) => {
    dispatch({ type: 'SCAN_ERROR', error });
  }, []);

  const rescan = useCallback(() => {
    dispatch({ type: 'RESCAN' });
  }, []);

  const confirmTrade = useCallback((id) => {
    dispatch({ type: 'CONFIRM_TRADE', id });
  }, []);

  const skipTrade = useCallback((id) => {
    dispatch({ type: 'SKIP_TRADE', id });
  }, []);

  const setScreen = useCallback((screen) => {
    dispatch({ type: 'SET_SCREEN', screen });
  }, []);

  const updateTradeResult = useCallback((id, result, pnl) => {
    dispatch({ type: 'UPDATE_TRADE_RESULT', id, result, pnl });
  }, []);

  return (
    <AppContext.Provider value={{
      ...state,
      startScan,
      scanSuccess,
      setScanError, // not `scanError`: that name would overwrite state.scanError spread above
      rescan,
      confirmTrade,
      skipTrade,
      setScreen,
      updateTradeResult,
    }}>
      {children}
    </AppContext.Provider>
  );
}

export function useApp() {
  return useContext(AppContext);
}

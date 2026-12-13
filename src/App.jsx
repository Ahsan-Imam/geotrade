import React from 'react';
import { AppProvider, useApp } from './context/AppContext';
import NavBar from './components/NavBar';
import ScanScreen from './screens/ScanScreen';
import TradeCardsScreen from './screens/TradeCardsScreen';
import TodayLogScreen from './screens/TodayLogScreen';
import HistoryScreen from './screens/HistoryScreen';
import WeeklyScreen from './screens/WeeklyScreen';

function AppContent() {
  const { screen } = useApp();

  const renderScreen = () => {
    switch (screen) {
      case 'scan':    return <ScanScreen />;
      case 'cards':   return <TradeCardsScreen />;
      case 'log':     return <TodayLogScreen />;
      case 'history': return <HistoryScreen />;
      case 'weekly':  return <WeeklyScreen />;
      default:        return <ScanScreen />;
    }
  };

  return (
    <div style={{
      minHeight: '100dvh',
      background: 'var(--bg)',
      display: 'flex',
      flexDirection: 'column',
    }}>
      {renderScreen()}
      <NavBar />
    </div>
  );
}

export default function App() {
  return (
    <AppProvider>
      <AppContent />
    </AppProvider>
  );
}

// App.jsx — root router + WhatsApp IncomingCallOverlay

import React, { useEffect } from 'react';
import { StoreProvider, useStore } from './store/appStore';
import HomeScreen from './screens/HomeScreen';
import LoginScreen from './screens/LoginScreen';
import CallScreen from './screens/CallScreen';
import WorkerProfileCard from './screens/WorkerProfileCard';
import BrowseWorkersScreen from './screens/BrowseWorkersScreen';
import AgreementScreen from './screens/AgreementScreen';
import PaymentScreen from './screens/PaymentScreen';
import ReputationScreen from './screens/ReputationScreen';
import MediatorScreen from './screens/MediatorScreen';
import IncomingCallOverlay from './components/IncomingCallOverlay';
import BottomNav from './components/BottomNav';
import { initVoices } from './utils/voiceEngine';

if (typeof window !== 'undefined') {
  initVoices();
}

function AppRouter() {
  const { state, dispatch } = useStore();
  const screen = state.screen;

  // Sync state -> URL hash route so browser navigation & reloads preserve route context
  useEffect(() => {
    const hash = screen === 'call' && state.callState
      ? `#/call/${state.currentRole || 'worker'}/${state.callState}`
      : `#/${screen}`;
    if (window.location.hash !== hash) {
      window.history.replaceState(null, '', hash);
    }
  }, [screen, state.callState, state.currentRole]);

  // Handle browser back/forward hashchange
  useEffect(() => {
    const onHashChange = () => {
      const raw = window.location.hash.replace(/^#\/?/, '');
      if (!raw) return;
      const parts = raw.split('/');
      if (parts[0] === 'call' && parts[1] && parts[2]) {
        dispatch({ type: 'SET_ROLE', role: parts[1], screen: 'call', callState: parts[2] });
      } else if (parts[0]) {
        dispatch({ type: 'SET_SCREEN', screen: parts[0] });
      }
    };
    window.addEventListener('hashchange', onHashChange);
    return () => window.removeEventListener('hashchange', onHashChange);
  }, [dispatch]);

  const resolvedScreen = state.currentRole === 'mediator' && screen === 'call'
    ? 'mediator'
    : screen;

  switch (resolvedScreen) {
    case 'home': return <HomeScreen />;
    case 'login': return <LoginScreen />;
    case 'call': return <CallScreen />;
    case 'profile': return <WorkerProfileCard />;
    case 'browse_workers': return <BrowseWorkersScreen />;
    case 'agreement': return <AgreementScreen />;
    case 'payment': return <PaymentScreen />;
    case 'reputation': return <ReputationScreen />;
    case 'mediator': return <MediatorScreen />;
    default: return <HomeScreen />;
  }
}

export default function App() {
  return (
    <StoreProvider>
      <div className="min-h-screen bg-gray-900 flex items-start justify-center">
        <div className="w-full max-w-[420px] min-h-screen bg-white shadow-2xl relative overflow-x-hidden flex flex-col">
          <div className="flex-1 flex flex-col">
            <AppRouter />
          </div>
          <BottomNav />
          <IncomingCallOverlay />
        </div>
      </div>
    </StoreProvider>
  );
}

// BottomNav — App-style bottom tab bar tailored strictly to Worker or Customer role

import React from 'react';
import { useStore } from '../store/appStore';

export default function BottomNav() {
  const { state, dispatch } = useStore();
  const role = state.authUser?.role || state.currentRole;
  const screen = state.screen;

  // Hide bottom nav on onboarding/login, active voice call, or mediator panel
  if (!state.authUser || ['login', 'call', 'mediator'].includes(screen)) {
    return null;
  }

  const lang = state.language;
  const lbl = (en, hi, hinglish) => (lang === 'en' ? en : lang === 'hinglish' ? hinglish : hi);

  const workerTabs = [
    {
      id: 'home',
      icon: '🏠',
      label: lbl('Home', 'होम', 'Home'),
      onClick: () => dispatch({ type: 'SET_SCREEN', screen: 'home' }),
    },
    {
      id: 'call',
      icon: '📞',
      label: lbl('Call', 'कॉल', 'Call'),
      onClick: () => dispatch({ type: 'SET_ROLE', role: 'worker', screen: 'call', callState: state.currentWorkerId ? 'W5' : 'W0' }),
    },
    {
      id: 'reputation',
      icon: '⭐',
      label: lbl('Reviews', 'प्रतिष्ठा', 'Reviews'),
      onClick: () => dispatch({ type: 'SET_SCREEN', screen: 'reputation' }),
    },
    {
      id: 'profile',
      icon: '👤',
      label: lbl('Profile', 'प्रोफ़ाइल', 'Profile'),
      onClick: () => dispatch({ type: 'SET_SCREEN', screen: 'profile' }),
    },
  ];

  const employerTabs = [
    {
      id: 'home',
      icon: '🏠',
      label: lbl('Home', 'होम', 'Home'),
      onClick: () => dispatch({ type: 'SET_SCREEN', screen: 'home' }),
    },
    {
      id: 'browse_workers',
      icon: '👥',
      label: lbl('Workers', 'कामगार', 'Workers'),
      onClick: () => dispatch({ type: 'SET_SCREEN', screen: 'browse_workers' }),
    },
    {
      id: 'call',
      icon: '📞',
      label: lbl('Book Call', 'बुक कॉल', 'Book Call'),
      onClick: () => dispatch({ type: 'SET_ROLE', role: 'employer', screen: 'call', callState: 'E0' }),
    },
    {
      id: 'profile',
      icon: '👤',
      label: lbl('Profile', 'प्रोफ़ाइल', 'Profile'),
      onClick: () => dispatch({ type: 'SET_SCREEN', screen: 'profile' }),
    },
  ];

  const tabs = role === 'worker' ? workerTabs : role === 'employer' ? employerTabs : [];
  if (tabs.length === 0) return null;

  return (
    <nav className="sticky bottom-0 z-30 bg-white border-t border-gray-200 px-2 py-1.5 flex items-center justify-around shadow-[0_-4px_12px_rgba(0,0,0,0.06)]">
      {tabs.map(tab => {
        const active = screen === tab.id;
        return (
          <button
            key={tab.id}
            onClick={tab.onClick}
            className={`flex flex-col items-center justify-center px-3 py-1 rounded-xl transition-all ${
              active ? 'text-[#075e54] bg-emerald-50 font-bold' : 'text-gray-500 hover:text-gray-800'
            }`}
          >
            <span className="text-xl leading-none mb-0.5">{tab.icon}</span>
            <span className="text-[11px] leading-tight">{tab.label}</span>
          </button>
        );
      })}
    </nav>
  );
}

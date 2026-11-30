// BrowseWorkersScreen — Customers/Employers can see all worker profiles who are willing to work & hire/pay them

import React, { useState } from 'react';
import { useStore, generateId } from '../store/appStore';
import { speak } from '../utils/voiceEngine';
import { useT, getTradeLabel, getCityLabel, getWorkerName, getWorkerVoiceProfile, getSpeechLang } from '../utils/i18n';

const TRADE_KEYS = ['ALL', 'Painter', 'Plumber', 'Mason', 'Electrician', 'Helper', 'Domestic Worker', 'Driver'];
const TRADE_EMOJI = {
  ALL: '✨', Painter: '🎨', Plumber: '🔧', Mason: '🧱',
  Electrician: '⚡', Helper: '💪', 'Domestic Worker': '🏠', Driver: '🚗',
};

export default function BrowseWorkersScreen() {
  const { state, dispatch } = useStore();
  const T = useT(state.language);
  const L = T.browse;
  const [filter, setFilter] = useState('ALL');

  const availableWorkers = state.workers.filter(w => {
    if (!w.available_today) return false;
    if (filter !== 'ALL' && w.trade !== filter) return false;
    return true;
  });

  const handleHireAndPay = (w) => {
    const jobId = generateId('job');
    const tradeLabel = getTradeLabel(w.trade, state.language);
    const cityLabel = getCityLabel(w.city, state.language);
    const newJob = {
      id: jobId,
      employer_id: state.currentEmployerId || 'e1',
      trade: w.trade,
      date_time: new Date().toISOString(),
      place: `${w.area ? w.area + ', ' : ''}${cityLabel}`,
      pay: w.daily_rate,
      workers_needed: 1,
      status: 'agreed',
      description: tradeLabel,
    };
    const agreement = {
      id: generateId('agr'),
      job_id: jobId,
      worker_id: w.id,
      terms: {
        work: tradeLabel,
        place: newJob.place,
        time: state.language === 'en' ? 'Tomorrow 9 AM' : state.language === 'hinglish' ? 'Kal subah 9 baje' : 'कल सुबह 9 बजे',
        rate: w.daily_rate,
      },
      worker_confirmed_at: new Date().toISOString(),
      employer_confirmed_at: new Date().toISOString(),
      recording_consent: true,
      recording_transcript: getWorkerVoiceProfile(w, state.language),
    };

    dispatch({ type: 'POST_JOB', job: newJob });
    dispatch({ type: 'SAVE_AGREEMENT', agreement });
    dispatch({ type: 'SET_ACTIVE_JOB', jobId });
    dispatch({ type: 'SET_ROLE', role: 'employer', screen: 'payment', callState: null });
  };

  return (
    <div className="flex flex-col min-h-screen bg-gray-50">
      <div className="bg-[#075e54] text-white px-4 py-4 flex items-center gap-3 shadow">
        <button onClick={() => dispatch({ type: 'GO_HOME' })} className="text-white text-2xl">←</button>
        <div className="flex-1">
          <h1 className="text-lg font-bold">{L.title(availableWorkers.length)}</h1>
          <p className="text-xs text-emerald-200">{L.sub}</p>
        </div>
        <button
          onClick={() => dispatch({ type: 'SET_ROLE', role: 'employer', screen: 'call', callState: 'E0' })}
          className="bg-emerald-500 text-white text-xs font-bold px-3 py-2 rounded-full"
        >
          {L.callBtn}
        </button>
      </div>

      <div className="flex gap-2 overflow-x-auto px-4 py-3 bg-white border-b border-gray-200">
        {TRADE_KEYS.map(key => (
          <button
            key={key}
            onClick={() => setFilter(key)}
            className={`shrink-0 px-3 py-1.5 rounded-full text-sm font-bold border transition-all ${
              filter === key
                ? 'bg-[#075e54] text-white border-[#075e54]'
                : 'bg-gray-100 text-gray-700 border-gray-200'
            }`}
          >
            {TRADE_EMOJI[key]} {key === 'ALL' ? L.all : getTradeLabel(key, state.language)}
          </button>
        ))}
      </div>

      <div className="flex flex-col gap-3 p-4">
        {availableWorkers.length === 0 ? (
          <div className="bg-white rounded-2xl p-8 text-center text-gray-500 border border-gray-200">
            <div className="text-4xl mb-2">👷</div>
            <p className="font-bold">{L.empty}</p>
          </div>
        ) : (
          availableWorkers.map(w => (
            <div key={w.id} className="bg-white rounded-2xl border border-gray-200 shadow-sm p-4 space-y-3">
              <div className="flex items-start gap-3">
                <div className="w-14 h-14 bg-emerald-100 rounded-full flex items-center justify-center text-3xl shrink-0">
                  {TRADE_EMOJI[w.trade] || '👷'}
                </div>
                <div className="flex-1 min-w-0">
                  <div className="flex items-center justify-between">
                    <h2 className="font-bold text-lg text-gray-900 truncate">{getWorkerName(w, state.language)}</h2>
                    <span className="bg-emerald-100 text-emerald-800 text-xs font-bold px-2.5 py-1 rounded-full">
                      ₹{w.daily_rate}{T.perDay}
                    </span>
                  </div>
                  <p className="text-sm text-gray-600">
                    {getTradeLabel(w.trade, state.language)} • 📍 {w.area ? `${w.area}, ` : ''}{getCityLabel(w.city, state.language)}
                  </p>
                  <p className="text-xs text-gray-500 mt-1">
                    ✅ {w.jobs_done} {L.jobs} • ⏱️ {w.jobs_on_time} {L.onTime}
                  </p>
                </div>
              </div>

              <div className="grid grid-cols-3 gap-2 pt-1">
                <button
                  onClick={() => speak(getWorkerVoiceProfile(w, state.language), { lang: getSpeechLang(state.language) })}
                  className="bg-orange-50 hover:bg-orange-100 text-orange-700 border border-orange-200 rounded-xl py-2.5 text-xs font-bold"
                >
                  🔊 {T.listen}
                </button>
                <button
                  onClick={() => dispatch({ type: 'VIEW_WORKER_PROFILE', workerId: w.id })}
                  className="bg-gray-100 hover:bg-gray-200 text-gray-800 rounded-xl py-2.5 text-xs font-bold"
                >
                  {L.profileBtn}
                </button>
                <button
                  onClick={() => handleHireAndPay(w)}
                  className="bg-[#075e54] hover:bg-[#064e46] text-white rounded-xl py-2.5 text-xs font-bold shadow"
                >
                  {L.bookBtn}
                </button>
              </div>
            </div>
          ))
        )}
      </div>
    </div>
  );
}

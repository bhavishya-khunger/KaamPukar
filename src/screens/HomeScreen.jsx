// HomeScreen — Onboarding (Profile Creation First) + Role-Separated App Home (Worker vs Customer)

import React from 'react';
import { useStore, useCurrentWorker, generateId } from '../store/appStore';
import { useT, getTradeLabel, getCityLabel, getWorkerName, getWorkerVoiceProfile, getSpeechLang } from '../utils/i18n';
import { speak } from '../utils/voiceEngine';

const LANG_OPTIONS = [
  { key: 'hi', label: 'हिंदी' },
  { key: 'hinglish', label: 'Hinglish' },
  { key: 'en', label: 'English' },
];

const QUICK_CATEGORIES = [
  { trade: 'Painter', emoji: '🎨' },
  { trade: 'Plumber', emoji: '🔧' },
  { trade: 'Mason', emoji: '🧱' },
  { trade: 'Electrician', emoji: '⚡' },
  { trade: 'Helper', emoji: '💪' },
  { trade: 'Domestic Worker', emoji: '🏠' },
  { trade: 'Driver', emoji: '🚗' },
];

export default function HomeScreen() {
  const { state, dispatch } = useStore();
  const T = useT(state.language);
  const L = T.home;
  const lang = state.language;
  const worker = useCurrentWorker();

  const lbl = (en, hi, hinglish) => (lang === 'en' ? en : lang === 'hinglish' ? hinglish : hi);

  const startOnboarding = (role) => {
    dispatch({ type: 'SET_ROLE', role, screen: 'login', callState: null });
  };

  // ── 1. ONBOARDING / NOT LOGGED IN ──────────────────────────────────────────
  if (!state.authUser) {
    return (
      <div className="flex flex-col flex-1 min-h-screen bg-gradient-to-b from-[#075e54]/10 via-orange-50/40 to-amber-50">
        <div className="flex items-center justify-between px-4 pt-4 pb-2">
          <div className="flex items-center gap-2">
            <div className="w-10 h-10 bg-[#075e54] rounded-full flex items-center justify-center text-white font-bold text-lg shadow">
              क
            </div>
            <div>
              <span className="text-[#075e54] font-bold text-lg block leading-none">{T.brand}</span>
              <span className="text-[10px] text-gray-500">
                {state.dbConnected ? T.dbConnected : T.localMode}
              </span>
            </div>
          </div>
          <div className="flex gap-1 bg-white rounded-full p-1 shadow-sm border border-gray-200">
            {LANG_OPTIONS.map(opt => (
              <button
                key={opt.key}
                onClick={() => dispatch({ type: 'SET_LANGUAGE', language: opt.key })}
                className={`px-2 py-1 rounded-full text-xs font-medium transition-all ${
                  lang === opt.key ? 'bg-[#075e54] text-white' : 'text-gray-700 hover:bg-gray-100'
                }`}
              >
                {opt.label}
              </button>
            ))}
          </div>
        </div>

        <div className="text-center px-6 pt-6 pb-4">
          <div className="w-16 h-16 mx-auto bg-emerald-100 rounded-2xl flex items-center justify-center text-4xl shadow-sm mb-3">
            📞
          </div>
          <h1 className="text-2xl font-bold text-gray-900 leading-tight">{L.tagline}</h1>
          <p className="text-[#075e54] mt-1.5 text-sm font-medium">
            {lbl(
              'Step 1: Create your profile to get started',
              'पहला कदम: शुरू करने के लिए अपनी प्रोफ़ाइल बनाएँ',
              'Step 1: Shuru karne ke liye apni profile banaayein'
            )}
          </p>
        </div>

        <div className="flex flex-col gap-3.5 px-5 pt-2">
          <button
            onClick={() => startOnboarding('worker')}
            className="bg-orange-500 hover:bg-orange-600 active:scale-95 text-white rounded-2xl p-5 shadow-lg flex items-center gap-4 transition-all text-left"
          >
            <span className="text-4xl bg-white/20 w-14 h-14 rounded-2xl flex items-center justify-center shrink-0">👷</span>
            <div className="flex-1">
              <div className="text-xl font-bold">{L.worker}</div>
              <div className="text-xs opacity-90 mt-0.5">{L.workerSub}</div>
              <span className="inline-block mt-2 text-[11px] font-bold bg-black/20 px-2.5 py-0.5 rounded-full">
                {lbl('Register with Phone + OTP →', 'फ़ोन + OTP से शुरू करें →', 'Phone + OTP se shuru karein →')}
              </span>
            </div>
          </button>

          <button
            onClick={() => startOnboarding('employer')}
            className="bg-[#075e54] hover:bg-[#064e46] active:scale-95 text-white rounded-2xl p-5 shadow-lg flex items-center gap-4 transition-all text-left"
          >
            <span className="text-4xl bg-white/20 w-14 h-14 rounded-2xl flex items-center justify-center shrink-0">🏪</span>
            <div className="flex-1">
              <div className="text-xl font-bold">{L.employer}</div>
              <div className="text-xs opacity-90 mt-0.5">{L.employerSub}</div>
              <span className="inline-block mt-2 text-[11px] font-bold bg-black/20 px-2.5 py-0.5 rounded-full">
                {lbl('Register with Phone + OTP →', 'फ़ोन + OTP से शुरू करें →', 'Phone + OTP se shuru karein →')}
              </span>
            </div>
          </button>
        </div>

        <div className="mt-auto px-6 pb-6 pt-6 space-y-3 text-center">
          <button
            onClick={() => dispatch({ type: 'SET_ROLE', role: 'mediator', screen: 'mediator', callState: null })}
            className="text-xs text-gray-600 hover:text-gray-900 underline font-medium"
          >
            ⚖️ {L.mediator} — {L.mediatorSub}
          </button>
          <p className="text-[11px] text-gray-400">{L.footer}</p>
        </div>
      </div>
    );
  }

  // ── 2. WORKER APP HOME (Strictly Work-Taking Only) ─────────────────────────
  if (state.authUser.role === 'worker') {
    const displayName = worker ? getWorkerName(worker, lang) : (state.authUser.name || lbl('Worker', 'कामगार', 'Kaamgaar'));
    const openJobs = state.jobs.filter(j => j.status === 'open');
    const matchingJobs = worker?.trade ? openJobs.filter(j => j.trade === worker.trade) : openJobs;
    const feedJobs = matchingJobs.length > 0 ? matchingJobs : openJobs;

    return (
      <div className="flex flex-col flex-1 bg-gray-50 pb-4">
        {/* Top App Header */}
        <div className="bg-[#075e54] text-white px-4 pt-4 pb-5 rounded-b-3xl shadow-md space-y-3">
          <div className="flex items-center justify-between">
            <div className="flex items-center gap-2">
              <div className="w-9 h-9 bg-white/15 rounded-full flex items-center justify-center font-bold">क</div>
              <div>
                <p className="font-bold text-sm leading-none">{T.brand}</p>
                <p className="text-[10px] text-emerald-200">{lbl('Worker Mode', 'कामगार मोड', 'Worker Mode')}</p>
              </div>
            </div>
            <div className="flex items-center gap-1.5">
              <div className="flex gap-0.5 bg-black/20 rounded-full p-0.5">
                {LANG_OPTIONS.map(opt => (
                  <button
                    key={opt.key}
                    onClick={() => dispatch({ type: 'SET_LANGUAGE', language: opt.key })}
                    className={`px-2 py-0.5 rounded-full text-[10px] font-bold ${
                      lang === opt.key ? 'bg-white text-[#075e54]' : 'text-emerald-100'
                    }`}
                  >
                    {opt.label}
                  </button>
                ))}
              </div>
              <button
                onClick={() => dispatch({ type: 'LOGOUT' })}
                title={L.logout}
                className="bg-white/15 hover:bg-white/25 text-xs px-2 py-1 rounded-full font-bold"
              >
                ↪
              </button>
            </div>
          </div>

          <div className="flex items-center justify-between pt-1">
            <div>
              <p className="text-emerald-200 text-xs">{lbl('Welcome back,', 'नमस्ते,', 'Namaste,')}</p>
              <h1 className="text-xl font-bold">{displayName} 👷</h1>
            </div>
            {worker && (
              <button
                onClick={() => dispatch({
                  type: 'UPDATE_WORKER_AVAILABILITY',
                  workerId: worker.id,
                  available: !worker.available_today,
                })}
                className={`px-3 py-1.5 rounded-full text-xs font-bold border transition-all ${
                  worker.available_today
                    ? 'bg-emerald-400 text-emerald-950 border-emerald-200'
                    : 'bg-white/10 text-gray-200 border-white/20'
                }`}
              >
                {worker.available_today
                  ? lbl('● Online for Work', '● काम के लिए उपलब्ध', '● Online')
                  : lbl('○ Offline', '○ उपलब्ध नहीं', '○ Offline')}
              </button>
            )}
          </div>

          {/* Quick Stats */}
          {worker && (
            <div className="grid grid-cols-3 gap-2 pt-1">
              <div className="bg-white/10 rounded-xl p-2 text-center">
                <p className="text-base font-bold">₹{worker.daily_rate}</p>
                <p className="text-[10px] text-emerald-200">{lbl('Daily Rate', 'रोज़ाना दर', 'Daily Rate')}</p>
              </div>
              <div className="bg-white/10 rounded-xl p-2 text-center">
                <p className="text-base font-bold">{worker.jobs_done}</p>
                <p className="text-[10px] text-emerald-200">{T.jobsDoneLabel}</p>
              </div>
              <div className="bg-white/10 rounded-xl p-2 text-center">
                <p className="text-base font-bold">{worker.jobs_on_time}</p>
                <p className="text-[10px] text-emerald-200">{T.onTimeLabel}</p>
              </div>
            </div>
          )}
        </div>

        {/* Body Content */}
        <div className="px-4 pt-4 space-y-4">
          {/* Voice Profile / Call Banner */}
          {!worker ? (
            <div className="bg-orange-50 border-2 border-orange-300 rounded-2xl p-4 space-y-2 shadow-sm">
              <p className="font-bold text-orange-900 text-base">
                🎙️ {lbl('Complete your voice profile', 'अपनी आवाज़ प्रोफ़ाइल पूरी करें', 'Apni voice profile poori karein')}
              </p>
              <p className="text-xs text-orange-700">
                {lbl('Tell us your trade, city, and daily rate in a 30-second call.', '30 सेकंड की कॉल में अपना काम, शहर और दर बताएँ।', '30 second ki call mein apna kaam, shehar aur rate bataayein.')}
              </p>
              <button
                onClick={() => dispatch({ type: 'SET_ROLE', role: 'worker', screen: 'call', callState: 'W0' })}
                className="w-full bg-orange-500 text-white font-bold py-3 rounded-xl shadow active:scale-95 transition-all"
              >
                📞 {lbl('Start Voice Setup Call', 'वॉइस कॉल शुरू करें', 'Voice Call Shuru Karein')}
              </button>
            </div>
          ) : (
            <div className="bg-gradient-to-r from-orange-500 to-amber-500 text-white rounded-2xl p-4 shadow flex items-center justify-between gap-3">
              <div>
                <p className="font-bold text-sm">{lbl('7 AM Check-in & Profile Call', 'सुबह 7 बजे कॉल / प्रोफ़ाइल अपडेट', 'Check-in & Profile Call')}</p>
                <p className="text-[11px] opacity-90">{getTradeLabel(worker.trade, lang)} • {getCityLabel(worker.city, lang)}</p>
              </div>
              <button
                onClick={() => dispatch({ type: 'SET_ROLE', role: 'worker', screen: 'call', callState: 'W5' })}
                className="bg-white text-orange-600 font-bold text-xs px-3.5 py-2.5 rounded-xl shadow shrink-0"
              >
                📞 {lbl('Call Now', 'कॉल करें', 'Call Karein')}
              </button>
            </div>
          )}

          {/* Open Jobs Feed */}
          <div className="space-y-2.5">
            <div className="flex items-center justify-between">
              <h2 className="font-bold text-gray-800 text-base">
                💼 {lbl('Jobs Available for You', 'आपके लिए उपलब्ध काम', 'Aapke Liye Kaam')}
              </h2>
              <span className="text-xs bg-emerald-100 text-emerald-800 font-bold px-2 py-0.5 rounded-full">
                {feedJobs.length}
              </span>
            </div>

            {feedJobs.length === 0 ? (
              <div className="bg-white border border-gray-200 rounded-2xl p-5 text-center text-gray-500 text-sm">
                {lbl('No open jobs right now. Keep your status Online!', 'अभी कोई नया काम नहीं है। अपना स्टेटस चालू रखें!', 'Abhi koi naya kaam nahi hai. Status Online rakhein!')}
              </div>
            ) : (
              feedJobs.map(j => (
                <div key={j.id} className="bg-white border border-gray-200 rounded-2xl p-4 shadow-sm flex items-center justify-between gap-3">
                  <div>
                    <p className="font-bold text-gray-900 text-base">
                      {getTradeLabel(j.trade, lang)} • <span className="text-emerald-700">₹{j.pay}</span>
                    </p>
                    <p className="text-xs text-gray-500 mt-0.5">📍 {j.place}</p>
                    <span className="inline-block mt-1.5 text-[10px] bg-blue-50 text-blue-700 font-bold px-2 py-0.5 rounded-full">
                      🔒 {lbl('Escrow Protected', 'सुरक्षित भुगतान', 'Safe Payment')}
                    </span>
                  </div>
                  <button
                    onClick={() => {
                      dispatch({ type: 'SET_ACTIVE_JOB', jobId: j.id });
                      dispatch({ type: 'SET_ROLE', role: 'worker', screen: 'call', callState: 'W6' });
                    }}
                    className="bg-[#075e54] hover:bg-[#064e46] text-white text-xs font-bold px-3.5 py-2.5 rounded-xl shrink-0"
                  >
                    {lbl('Accept →', 'काम लें →', 'Kaam Lein →')}
                  </button>
                </div>
              ))
            )}
          </div>
        </div>
      </div>
    );
  }

  // ── 3. CUSTOMER / EMPLOYER APP HOME (Strictly Hiring & Booking Only) ───────
  const empName = state.authUser.name || lbl('Customer', 'ग्राहक', 'Customer');
  const availableWorkers = state.workers.filter(w => w.available_today);
  const myJobs = state.jobs.filter(j => j.employer_id === (state.currentEmployerId || 'e1'));
  const holdCount = state.payments.filter(p => p.state === 'hold').length;
  const paidCount = state.payments.filter(p => p.state === 'released').length;

  const quickBookWorker = (w) => {
    const jobId = generateId('job');
    const tradeLabel = getTradeLabel(w.trade, lang);
    const cityLabel = getCityLabel(w.city, lang);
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
        time: lang === 'en' ? 'Tomorrow 9 AM' : lang === 'hinglish' ? 'Kal subah 9 baje' : 'कल सुबह 9 बजे',
        rate: w.daily_rate,
      },
      worker_confirmed_at: new Date().toISOString(),
      employer_confirmed_at: new Date().toISOString(),
      recording_consent: true,
      recording_transcript: getWorkerVoiceProfile(w, lang),
    };
    dispatch({ type: 'POST_JOB', job: newJob });
    dispatch({ type: 'SAVE_AGREEMENT', agreement });
    dispatch({ type: 'SET_ACTIVE_JOB', jobId });
    dispatch({ type: 'SET_SCREEN', screen: 'payment' });
  };

  return (
    <div className="flex flex-col flex-1 bg-gray-50 pb-4">
      {/* Top App Header */}
      <div className="bg-[#075e54] text-white px-4 pt-4 pb-5 rounded-b-3xl shadow-md space-y-3">
        <div className="flex items-center justify-between">
          <div className="flex items-center gap-2">
            <div className="w-9 h-9 bg-white/15 rounded-full flex items-center justify-center font-bold">क</div>
            <div>
              <p className="font-bold text-sm leading-none">{T.brand}</p>
              <p className="text-[10px] text-emerald-200">{lbl('Customer Mode', 'ग्राहक मोड', 'Customer Mode')}</p>
            </div>
          </div>
          <div className="flex items-center gap-1.5">
            <div className="flex gap-0.5 bg-black/20 rounded-full p-0.5">
              {LANG_OPTIONS.map(opt => (
                <button
                  key={opt.key}
                  onClick={() => dispatch({ type: 'SET_LANGUAGE', language: opt.key })}
                  className={`px-2 py-0.5 rounded-full text-[10px] font-bold ${
                    lang === opt.key ? 'bg-white text-[#075e54]' : 'text-emerald-100'
                  }`}
                >
                  {opt.label}
                </button>
              ))}
            </div>
            <button
              onClick={() => dispatch({ type: 'LOGOUT' })}
              title={L.logout}
              className="bg-white/15 hover:bg-white/25 text-xs px-2 py-1 rounded-full font-bold"
            >
              ↪
            </button>
          </div>
        </div>

        <div>
          <p className="text-emerald-200 text-xs">{lbl('Hello,', 'नमस्ते,', 'Namaste,')}</p>
          <h1 className="text-xl font-bold">{empName} 🏪</h1>
        </div>

        <div className="grid grid-cols-3 gap-2">
          <div className="bg-white/10 rounded-xl p-2 text-center">
            <p className="text-base font-bold">{myJobs.length}</p>
            <p className="text-[10px] text-emerald-200">{lbl('Posted', 'पोस्ट किए', 'Posted')}</p>
          </div>
          <div className="bg-white/10 rounded-xl p-2 text-center">
            <p className="text-base font-bold">{holdCount}</p>
            <p className="text-[10px] text-emerald-200">{lbl('In Hold', 'होल्ड में', 'In Hold')}</p>
          </div>
          <div className="bg-white/10 rounded-xl p-2 text-center">
            <p className="text-base font-bold">{paidCount}</p>
            <p className="text-[10px] text-emerald-200">{lbl('Paid', 'भुगतान', 'Paid')}</p>
          </div>
        </div>
      </div>

      {/* Body Content */}
      <div className="px-4 pt-4 space-y-4">
        {/* Voice Book Banner */}
        <div className="bg-gradient-to-r from-[#075e54] to-emerald-700 text-white rounded-2xl p-4 shadow flex items-center justify-between gap-3">
          <div>
            <p className="font-bold text-sm">{lbl('Need a worker tomorrow?', 'कल कामगार चाहिए?', 'Kal worker chahiye?')}</p>
            <p className="text-[11px] text-emerald-100">{lbl('Describe the job in a 20s voice call', '20 सेकंड की कॉल में काम बताएँ', '20s ki call mein kaam bataayein')}</p>
          </div>
          <button
            onClick={() => dispatch({ type: 'SET_ROLE', role: 'employer', screen: 'call', callState: 'E0' })}
            className="bg-white text-[#075e54] font-bold text-xs px-3.5 py-2.5 rounded-xl shadow shrink-0"
          >
            📞 {lbl('Voice Book', 'कॉल करें', 'Voice Call')}
          </button>
        </div>

        {/* Quick Categories */}
        <div>
          <h2 className="font-bold text-gray-800 text-sm mb-2">
            {lbl('Browse by Service', 'सेवा चुनें', 'Service Chunein')}
          </h2>
          <div className="flex gap-2 overflow-x-auto pb-1">
            {QUICK_CATEGORIES.map(cat => (
              <button
                key={cat.trade}
                onClick={() => dispatch({ type: 'SET_SCREEN', screen: 'browse_workers' })}
                className="flex flex-col items-center justify-center bg-white border border-gray-200 rounded-2xl px-3.5 py-2.5 shadow-sm shrink-0 hover:border-[#075e54] transition-all"
              >
                <span className="text-2xl">{cat.emoji}</span>
                <span className="text-[11px] font-semibold text-gray-700 mt-1">{getTradeLabel(cat.trade, lang)}</span>
              </button>
            ))}
          </div>
        </div>

        {/* Available Workers Feed */}
        <div className="space-y-2.5">
          <div className="flex items-center justify-between">
            <h2 className="font-bold text-gray-800 text-base">
              👷 {lbl('Available Workers Nearby', 'पास के उपलब्ध कामगार', 'Available Workers')}
            </h2>
            <button
              onClick={() => dispatch({ type: 'SET_SCREEN', screen: 'browse_workers' })}
              className="text-xs text-[#075e54] font-bold underline"
            >
              {lbl('See All', 'सभी देखें', 'Sabhi Dekhen')} ({availableWorkers.length})
            </button>
          </div>

          {availableWorkers.slice(0, 4).map(w => (
            <div key={w.id} className="bg-white border border-gray-200 rounded-2xl p-3.5 shadow-sm space-y-2.5">
              <div className="flex items-center gap-3">
                <div className="w-12 h-12 bg-emerald-100 rounded-full flex items-center justify-center text-2xl shrink-0">
                  {w.trade === 'Painter' ? '🎨' : w.trade === 'Plumber' ? '🔧' : w.trade === 'Electrician' ? '⚡' : '👷'}
                </div>
                <div className="flex-1 min-w-0">
                  <div className="flex items-center justify-between gap-2">
                    <p className="font-bold text-gray-900 truncate">{getWorkerName(w, lang)}</p>
                    <span className="bg-emerald-100 text-emerald-800 text-xs font-bold px-2 py-0.5 rounded-full shrink-0">
                      ₹{w.daily_rate}{T.perDay}
                    </span>
                  </div>
                  <p className="text-xs text-gray-500">
                    {getTradeLabel(w.trade, lang)} • {getCityLabel(w.city, lang)} • ✅ {w.jobs_done}
                  </p>
                </div>
              </div>
              <div className="grid grid-cols-3 gap-2">
                <button
                  onClick={() => speak(getWorkerVoiceProfile(w, lang), { lang: getSpeechLang(lang) })}
                  className="bg-orange-50 text-orange-700 border border-orange-200 py-1.5 rounded-xl text-xs font-bold"
                >
                  🔊 {T.listen}
                </button>
                <button
                  onClick={() => dispatch({ type: 'VIEW_WORKER_PROFILE', workerId: w.id })}
                  className="bg-gray-100 text-gray-800 py-1.5 rounded-xl text-xs font-bold"
                >
                  {T.browse.profileBtn}
                </button>
                <button
                  onClick={() => quickBookWorker(w)}
                  className="bg-[#075e54] text-white py-1.5 rounded-xl text-xs font-bold"
                >
                  {T.browse.bookBtn}
                </button>
              </div>
            </div>
          ))}
        </div>
      </div>
    </div>
  );
}

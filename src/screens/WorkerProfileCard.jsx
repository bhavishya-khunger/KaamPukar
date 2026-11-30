// WorkerProfileCard — viewable by worker (own profile) OR customer/employer (hire & pay)

import React from 'react';
import { useStore, useCurrentWorker, useCurrentEmployer, generateId } from '../store/appStore';
import { speak } from '../utils/voiceEngine';
import { useT, getTradeLabel, getCityLabel, getWorkerName, getWorkerVoiceProfile, getSpeechLang } from '../utils/i18n';

export default function WorkerProfileCard() {
  const { state, dispatch } = useStore();
  const T = useT(state.language);
  const L = T.profile;
  const worker = useCurrentWorker();
  const employer = useCurrentEmployer();
  const isEmployerOwnProfile = state.currentRole === 'employer' && !state.viewedWorkerId;
  const isCustomerViewing = Boolean(state.viewedWorkerId && state.viewedWorkerId !== state.currentWorkerId) || state.currentRole === 'employer';

  // ── Employer Profile & Bookings Dashboard ─────────────────────────────────
  if (isEmployerOwnProfile) {
    const empId = employer?.id || state.currentEmployerId || 'e1';
    const empName = employer?.name || state.authUser?.name || (state.language === 'en' ? 'Employer' : state.language === 'hinglish' ? 'Employer' : 'नियोक्ता');
    const empPhone = employer?.phone || state.authUser?.phone;
    const myJobs = state.jobs.filter(j => j.employer_id === empId || (state.authUser && j.employer_id === state.authUser.id));
    const myJobIds = new Set(myJobs.map(j => j.id));
    const myPayments = state.payments.filter(p => myJobIds.has(p.job_id));
    const paidCount = myPayments.filter(p => p.state === 'released').length;
    const holdCount = myPayments.filter(p => p.state === 'hold').length;

    const labels = {
      title: state.language === 'en' ? 'My Employer Profile' : state.language === 'hinglish' ? 'Meri Employer Profile' : 'मेरी नियोक्ता प्रोफ़ाइल',
      posted: state.language === 'en' ? 'Jobs Posted' : state.language === 'hinglish' ? 'Jobs Posted' : 'पोस्ट किए काम',
      booked: state.language === 'en' ? 'Completed / Paid' : state.language === 'hinglish' ? 'Poore / Paid' : 'पूरे / भुगतान',
      inHold: state.language === 'en' ? 'In Hold' : state.language === 'hinglish' ? 'Hold Mein' : 'होल्ड में',
      postCall: T.login.callPostJob,
      browse: T.login.browseWorkers,
      myJobsTitle: state.language === 'en' ? 'My Jobs & Bookings' : state.language === 'hinglish' ? 'Mere Kaam & Bookings' : 'मेरे काम और बुकिंग',
      noJobs: state.language === 'en' ? 'No jobs posted yet. Post a job or browse workers!' : state.language === 'hinglish' ? 'Abhi koi kaam post nahi kiya. Kaam post karein ya worker chunein!' : 'अभी कोई काम पोस्ट नहीं किया है। काम पोस्ट करें या कामगार चुनें!',
      openPay: state.language === 'en' ? '💳 Open Payment' : state.language === 'hinglish' ? '💳 Payment Dekhen' : '💳 भुगतान देखें',
    };

    return (
      <div className="flex flex-col min-h-screen bg-gradient-to-b from-emerald-50 to-white">
        <div className="bg-[#075e54] text-white px-4 py-4 flex items-center gap-3 shadow">
          <button onClick={() => dispatch({ type: 'GO_HOME' })} className="text-white text-2xl">←</button>
          <span className="text-lg font-bold">{labels.title}</span>
        </div>

        <div className="flex flex-col items-center px-4 py-6 gap-4">
          <div className="w-24 h-24 bg-emerald-100 rounded-full flex items-center justify-center text-5xl shadow-lg border-4 border-emerald-400">
            🏪
          </div>
          <div className="text-center">
            <h1 className="text-2xl font-bold text-gray-900">{empName}</h1>
            <p className="text-emerald-700 font-semibold text-sm">
              {state.language === 'en' ? 'Employer / Customer' : state.language === 'hinglish' ? 'Customer / Employer' : 'नियोक्ता / ग्राहक'}
            </p>
            {empPhone && <p className="text-xs text-gray-400 mt-0.5">📱 +91 {empPhone}</p>}
          </div>

          <div className="grid grid-cols-3 gap-2 w-full">
            <div className="bg-blue-50 border border-blue-200 rounded-2xl p-3 text-center">
              <p className="text-blue-800 text-2xl font-bold">{myJobs.length}</p>
              <p className="text-blue-600 text-xs">{labels.posted}</p>
            </div>
            <div className="bg-green-50 border border-green-200 rounded-2xl p-3 text-center">
              <p className="text-green-800 text-2xl font-bold">{paidCount}</p>
              <p className="text-green-600 text-xs">{labels.booked}</p>
            </div>
            <div className="bg-amber-50 border border-amber-200 rounded-2xl p-3 text-center">
              <p className="text-amber-800 text-2xl font-bold">{holdCount}</p>
              <p className="text-amber-600 text-xs">{labels.inHold}</p>
            </div>
          </div>

          <div className="w-full grid grid-cols-1 gap-2.5">
            <button
              onClick={() => dispatch({ type: 'SET_ROLE', role: 'employer', screen: 'call', callState: 'E0' })}
              className="w-full bg-[#075e54] hover:bg-[#064e46] text-white rounded-2xl py-4 font-bold text-base shadow-lg active:scale-95 transition-all"
            >
              {labels.postCall}
            </button>
            <button
              onClick={() => dispatch({ type: 'SET_SCREEN', screen: 'browse_workers' })}
              className="w-full bg-white border-2 border-[#075e54] text-[#075e54] rounded-2xl py-3.5 font-bold text-base active:scale-95 transition-all"
            >
              {labels.browse}
            </button>
          </div>

          <div className="w-full space-y-2.5 pt-2">
            <h2 className="text-gray-800 font-bold text-base">{labels.myJobsTitle}</h2>
            {myJobs.length === 0 ? (
              <div className="bg-gray-50 border border-gray-200 rounded-2xl p-4 text-center text-gray-500 text-sm">
                {labels.noJobs}
              </div>
            ) : (
              myJobs.map(j => {
                const agr = state.agreements.find(a => a.job_id === j.id);
                const bookedWorker = agr ? state.workers.find(w => w.id === agr.worker_id) : null;
                return (
                  <div key={j.id} className="bg-white border border-gray-200 rounded-2xl p-3.5 shadow-sm flex items-center justify-between gap-2">
                    <div>
                      <p className="font-bold text-gray-900">
                        {getTradeLabel(j.trade, state.language)} • ₹{j.pay}
                      </p>
                      <p className="text-xs text-gray-500">
                        📍 {j.place} {bookedWorker ? `• 👷 ${getWorkerName(bookedWorker, state.language)}` : ''}
                      </p>
                      <span className="inline-block mt-1 text-[11px] font-bold px-2 py-0.5 rounded-full bg-emerald-100 text-emerald-800">
                        {j.status}
                      </span>
                    </div>
                    <button
                      onClick={() => {
                        dispatch({ type: 'SET_ACTIVE_JOB', jobId: j.id });
                        dispatch({ type: 'SET_SCREEN', screen: agr ? 'payment' : 'browse_workers' });
                      }}
                      className="bg-emerald-600 text-white text-xs font-bold px-3 py-2 rounded-xl shrink-0"
                    >
                      {agr ? labels.openPay : T.browse.bookBtn}
                    </button>
                  </div>
                );
              })
            )}
          </div>

          <button
            onClick={() => dispatch({ type: 'LOGOUT' })}
            className="text-red-600 underline text-sm mt-2 font-bold"
          >
            🚪 {T.home.logout}
          </button>
        </div>
      </div>
    );
  }

  if (!worker) {
    return (
      <div className="flex flex-col items-center justify-center min-h-screen bg-orange-50 p-6">
        <div className="text-6xl mb-4">👷</div>
        <p className="text-orange-700 text-xl font-bold">{L.notFound}</p>
        <button
          onClick={() => dispatch({ type: 'GO_HOME' })}
          className="mt-6 bg-orange-500 text-white px-6 py-3 rounded-xl font-bold"
        >
          {T.backHome}
        </button>
      </div>
    );
  }

  const reviews = state.reviews.filter(r => r.worker_id === worker.id);

  const playVoiceProfile = () => {
    speak(getWorkerVoiceProfile(worker, state.language), { lang: getSpeechLang(state.language) });
  };

  const trigger7AMCall = () => {
    const name = getWorkerName(worker, state.language);
    dispatch({
      type: 'TRIGGER_INCOMING_CALL',
      payload: {
        callerName: L.sim7amTitle,
        callerSubtitle: L.sim7amSub,
        targetRole: 'worker',
        targetCallState: 'W5',
        ringSpeech: T.call.prompts.W5(name),
      },
    });
  };

  const handleHireAndPay = () => {
    const jobId = generateId('job');
    const tradeLabel = getTradeLabel(worker.trade, state.language);
    const cityLabel = getCityLabel(worker.city, state.language);
    const newJob = {
      id: jobId,
      employer_id: state.currentEmployerId || 'e1',
      trade: worker.trade,
      date_time: new Date().toISOString(),
      place: `${worker.area ? worker.area + ', ' : ''}${cityLabel}`,
      pay: worker.daily_rate,
      workers_needed: 1,
      status: 'agreed',
      description: tradeLabel,
    };
    const agreement = {
      id: generateId('agr'),
      job_id: jobId,
      worker_id: worker.id,
      terms: {
        work: tradeLabel,
        place: newJob.place,
        time: state.language === 'en' ? 'Tomorrow 9 AM' : state.language === 'hinglish' ? 'Kal subah 9 baje' : 'कल सुबह 9 बजे',
        rate: worker.daily_rate,
      },
      worker_confirmed_at: new Date().toISOString(),
      employer_confirmed_at: new Date().toISOString(),
      recording_consent: true,
      recording_transcript: getWorkerVoiceProfile(worker, state.language),
    };

    dispatch({ type: 'POST_JOB', job: newJob });
    dispatch({ type: 'SAVE_AGREEMENT', agreement });
    dispatch({ type: 'SET_ACTIVE_JOB', jobId });
    dispatch({ type: 'SET_ROLE', role: 'employer', screen: 'payment', callState: null });
  };

  return (
    <div className="flex flex-col min-h-screen bg-gradient-to-b from-emerald-50 to-white">
      <div className="bg-[#075e54] text-white px-4 py-4 flex items-center gap-3 shadow">
        <button
          onClick={() => {
            if (state.viewedWorkerId) dispatch({ type: 'SET_SCREEN', screen: 'browse_workers' });
            else dispatch({ type: 'GO_HOME' });
          }}
          className="text-white text-2xl"
        >
          ←
        </button>
        <span className="text-lg font-bold">
          {isCustomerViewing ? L.workerProfile : L.myProfile}
        </span>
      </div>

      <div className="flex flex-col items-center px-4 py-6 gap-4">
        <div className="w-28 h-28 bg-emerald-100 rounded-full flex items-center justify-center text-5xl shadow-lg border-4 border-emerald-400">
          {worker.trade === 'Painter' ? '🎨' :
           worker.trade === 'Plumber' ? '🔧' :
           worker.trade === 'Electrician' ? '⚡' :
           worker.trade === 'Mason' ? '🧱' :
           worker.trade === 'Driver' ? '🚗' :
           worker.trade === 'Domestic Worker' ? '🏠' : '👷'}
        </div>

        <div className="text-center">
          <h1 className="text-3xl font-bold text-gray-900">{getWorkerName(worker, state.language)}</h1>
          <p className="text-emerald-700 font-semibold text-lg">{getTradeLabel(worker.trade, state.language)}</p>
          <p className="text-gray-500 text-sm mt-1">
            📍 {worker.area ? `${worker.area}, ` : ''}{getCityLabel(worker.city, state.language)}
          </p>
          {worker.phone && <p className="text-xs text-gray-400 mt-0.5">📱 +91 {worker.phone}</p>}
        </div>

        <div className="bg-emerald-100 border border-emerald-300 rounded-2xl px-6 py-3 text-center shadow-sm">
          <p className="text-emerald-700 text-sm">{L.dailyRate}</p>
          <p className="text-emerald-900 text-3xl font-bold">₹{worker.daily_rate}</p>
        </div>

        <button
          onClick={playVoiceProfile}
          className="bg-orange-50 border-2 border-orange-300 text-orange-700 rounded-2xl px-6 py-3 flex items-center gap-3 w-full justify-center font-bold text-lg active:scale-95 transition-all"
        >
          <span className="text-2xl">🔊</span> {L.playVoice}
        </button>

        <div className="grid grid-cols-2 gap-3 w-full">
          <div className="bg-blue-50 border border-blue-200 rounded-2xl p-4 text-center">
            <p className="text-blue-800 text-3xl font-bold">{worker.jobs_done}</p>
            <p className="text-blue-600 text-sm">{T.jobsDoneLabel}</p>
          </div>
          <div className="bg-green-50 border border-green-200 rounded-2xl p-4 text-center">
            <p className="text-green-800 text-3xl font-bold">{worker.jobs_on_time}</p>
            <p className="text-green-600 text-sm">{T.onTimeLabel}</p>
          </div>
        </div>

        {isCustomerViewing ? (
          <button
            onClick={handleHireAndPay}
            className="w-full bg-[#075e54] hover:bg-[#064e46] text-white rounded-2xl py-5 font-bold text-xl shadow-lg active:scale-95 transition-all"
          >
            {L.hireAndPay(worker.daily_rate)}
          </button>
        ) : (
          <button
            onClick={() => dispatch({
              type: 'UPDATE_WORKER_AVAILABILITY',
              workerId: worker.id,
              available: !worker.available_today,
            })}
            className={`w-full rounded-2xl px-4 py-3 text-center font-bold text-lg border-2 transition-all ${
              worker.available_today
                ? 'bg-green-100 border-green-400 text-green-700'
                : 'bg-gray-100 border-gray-300 text-gray-500'
            }`}
          >
            {worker.available_today ? L.availableOn : L.availableOff}
          </button>
        )}

        {!isCustomerViewing && (() => {
          const matchingJobs = state.jobs.filter(j => j.status === 'open' && (!worker.trade || j.trade === worker.trade));
          return (
            <div className="w-full space-y-2">
              <h2 className="text-gray-800 font-bold text-base">
                💼 {state.language === 'en' ? `Open Jobs (${matchingJobs.length})` : state.language === 'hinglish' ? `Available Kaam (${matchingJobs.length})` : `उपलब्ध काम (${matchingJobs.length})`}
              </h2>
              {matchingJobs.length === 0 ? (
                <p className="text-xs text-gray-500 bg-gray-50 rounded-xl p-3 border border-gray-200">
                  {state.language === 'en' ? 'No open jobs matching your trade yet.' : state.language === 'hinglish' ? 'Abhi aapke kaam ka koi open job nahi hai.' : 'अभी आपके काम का कोई खुला काम नहीं है।'}
                </p>
              ) : (
                matchingJobs.slice(0, 5).map(j => (
                  <div key={j.id} className="bg-white border border-emerald-200 rounded-2xl p-3 shadow-sm flex items-center justify-between gap-2">
                    <div>
                      <p className="font-bold text-gray-900 text-sm">{getTradeLabel(j.trade, state.language)} • ₹{j.pay}</p>
                      <p className="text-xs text-gray-500">📍 {j.place}</p>
                    </div>
                    <button
                      onClick={() => {
                        dispatch({ type: 'SET_ACTIVE_JOB', jobId: j.id });
                        dispatch({ type: 'SET_ROLE', role: 'worker', screen: 'call', callState: 'W6' });
                      }}
                      className="bg-[#075e54] text-white text-xs font-bold px-3 py-2 rounded-xl shrink-0"
                    >
                      {state.language === 'en' ? '📞 Accept' : state.language === 'hinglish' ? '📞 Kaam Lein' : '📞 काम लें'}
                    </button>
                  </div>
                ))
              )}
            </div>
          );
        })()}

        {reviews.length > 0 && (
          <div className="w-full">
            <h2 className="text-gray-700 font-bold text-lg mb-2">{L.reviewsTitle}</h2>
            {reviews.slice(0, 3).map(r => (
              <div key={r.id} className="bg-yellow-50 border border-yellow-200 rounded-xl p-3 mb-2">
                <p className="text-gray-700 text-sm">"{r.text}"</p>
              </div>
            ))}
          </div>
        )}

        {!isCustomerViewing && (
          <div className="w-full bg-gray-100 border border-dashed border-gray-400 rounded-2xl p-4 space-y-2">
            <p className="text-gray-500 text-xs text-center mb-2 font-mono">{L.demoControls}</p>
            <button
              onClick={trigger7AMCall}
              className="w-full bg-[#075e54] text-white rounded-xl py-3 font-bold text-sm"
            >
              {L.sim7am}
            </button>
            <button
              onClick={() => dispatch({ type: 'SET_SCREEN', screen: 'reputation' })}
              className="w-full bg-blue-500 text-white rounded-xl py-3 font-bold text-sm"
            >
              {L.viewReputation}
            </button>
            <button
              onClick={() => dispatch({ type: 'LOGOUT' })}
              className="w-full bg-red-50 text-red-600 border border-red-200 rounded-xl py-2.5 font-bold text-sm"
            >
              🚪 {T.home.logout}
            </button>
          </div>
        )}

        <button
          onClick={() => dispatch({ type: 'GO_HOME' })}
          className="text-[#075e54] underline text-sm mt-2"
        >
          {T.backHome}
        </button>
      </div>
    </div>
  );
}

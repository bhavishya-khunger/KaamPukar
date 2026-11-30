// ReputationScreen — voice reviews + summary

import React from 'react';
import { useStore, useCurrentWorker } from '../store/appStore';
import { speak } from '../utils/voiceEngine';
import { useT, getWorkerName, getSpeechLang } from '../utils/i18n';

export default function ReputationScreen() {
  const { state, dispatch } = useStore();
  const T = useT(state.language);
  const L = T.reputation;
  const worker = useCurrentWorker();
  const reviews = worker
    ? state.reviews.filter(r => r.worker_id === worker.id)
    : state.reviews;

  const playReview = (text) => speak(text, { lang: getSpeechLang(state.language) });

  const onTimePercent = worker && worker.jobs_done > 0
    ? Math.round((worker.jobs_on_time / worker.jobs_done) * 100)
    : 0;

  const playSummary = () => {
    if (!worker) return;
    const name = getWorkerName(worker, state.language);
    const msg = state.language === 'en'
      ? `${name} has completed ${worker.jobs_done} jobs, with ${worker.jobs_on_time} on time. ${onTimePercent} percent punctuality.`
      : state.language === 'hinglish'
      ? `${name} ji ne ${worker.jobs_done} kaam kiye hain. ${worker.jobs_on_time} samay par poore kiye. ${onTimePercent} percent punctuality.`
      : `${name} जी ने ${worker.jobs_done} काम किए हैं। ${worker.jobs_on_time} समय पर पूरे किए। ${onTimePercent} प्रतिशत समयबद्धता।`;
    speak(msg, { lang: getSpeechLang(state.language) });
  };

  return (
    <div className="flex flex-col min-h-screen bg-gradient-to-b from-yellow-50 to-white">
      <div className="bg-yellow-500 text-white px-4 py-4 flex items-center gap-3">
        <button onClick={() => dispatch({ type: 'SET_SCREEN', screen: 'profile' })} className="text-white text-2xl">←</button>
        <span className="text-lg font-bold">{L.header}</span>
      </div>

      <div className="flex flex-col px-4 py-6 gap-4">
        {worker && (
          <div className="bg-yellow-100 border border-yellow-400 rounded-2xl p-4">
            <div className="grid grid-cols-3 gap-2 text-center">
              <div>
                <p className="text-3xl font-bold text-yellow-800">{worker.jobs_done}</p>
                <p className="text-xs text-yellow-600">{T.jobsDoneLabel}</p>
              </div>
              <div>
                <p className="text-3xl font-bold text-green-700">{worker.jobs_on_time}</p>
                <p className="text-xs text-green-600">{T.onTimeLabel}</p>
              </div>
              <div>
                <p className="text-3xl font-bold text-blue-700">{onTimePercent}%</p>
                <p className="text-xs text-blue-600">{L.punctuality}</p>
              </div>
            </div>
          </div>
        )}

        {worker && (
          <button
            onClick={playSummary}
            className="bg-yellow-100 border-2 border-yellow-400 text-yellow-700 rounded-2xl px-6 py-3 flex items-center gap-3 w-full justify-center font-bold text-base active:scale-95 transition-all"
          >
            <span className="text-2xl">🔊</span> {L.playSummary}
          </button>
        )}

        <h2 className="text-orange-700 font-bold text-lg">{L.reviewsCount(reviews.length)}</h2>

        {reviews.length === 0 ? (
          <div className="bg-gray-50 rounded-2xl p-6 text-center text-gray-400">
            <p className="text-4xl mb-2">💬</p>
            <p>{L.empty}</p>
          </div>
        ) : (
          reviews.slice().reverse().map((r) => (
            <div key={r.id} className="bg-white border border-yellow-200 rounded-2xl p-4 shadow-sm flex items-start gap-3">
              <span className="text-2xl mt-1">⭐</span>
              <div className="flex-1">
                <p className="text-gray-700 text-base">"{r.text}"</p>
                <p className="text-gray-400 text-xs mt-1">
                  {new Date(r.created_at).toLocaleDateString(state.language === 'en' ? 'en-IN' : 'hi-IN')}
                </p>
              </div>
              <button
                onClick={() => playReview(r.text)}
                className="text-yellow-500 text-xl active:scale-90 transition-all"
                title={T.listen}
              >
                🔊
              </button>
            </div>
          ))
        )}

        <button
          onClick={() => dispatch({ type: 'SET_SCREEN', screen: 'profile' })}
          className="text-orange-600 underline text-sm text-center mt-4"
        >
          {L.backProfile}
        </button>
      </div>
    </div>
  );
}

// AgreementScreen — shows 4-field spoken agreement + consent

import React, { useEffect } from 'react';
import { useStore, useActiveJob } from '../store/appStore';
import { speak } from '../utils/voiceEngine';
import { useT, getSpeechLang } from '../utils/i18n';

export default function AgreementScreen() {
  const { state, dispatch } = useStore();
  const T = useT(state.language);
  const L = T.agreement;
  const job = useActiveJob();

  const agreement = job ? state.agreements.find(a => a.job_id === job.id) : null;
  const payment = job ? state.payments.find(p => p.job_id === job.id) : null;

  useEffect(() => {
    if (agreement) {
      const text = `${L.work}: ${agreement.terms.work}. ${L.place}: ${agreement.terms.place}. ${L.time}: ${agreement.terms.time}. ${L.rate}: ${agreement.terms.rate}.`;
      speak(text, { lang: getSpeechLang(state.language) });
    }
  }, []);

  if (!job || !agreement) {
    return (
      <div className="flex flex-col items-center justify-center min-h-screen bg-green-50 p-6">
        <div className="text-6xl mb-4">📋</div>
        <p className="text-green-700 text-xl font-bold">{L.notFound}</p>
        <button
          onClick={() => dispatch({ type: 'GO_HOME' })}
          className="mt-6 bg-orange-500 text-white px-6 py-3 rounded-xl font-bold"
        >
          {T.backHome}
        </button>
      </div>
    );
  }

  const playAgreement = () => {
    const text = `${L.work}: ${agreement.terms.work}. ${L.place}: ${agreement.terms.place}. ${L.time}: ${agreement.terms.time}. ${L.rate}: ${agreement.terms.rate}.`;
    speak(text, { lang: getSpeechLang(state.language) });
  };

  const formatDate = (iso) => {
    if (!iso) return '';
    return new Date(iso).toLocaleString(state.language === 'en' ? 'en-IN' : 'hi-IN', {
      dateStyle: 'medium',
      timeStyle: 'short',
    });
  };

  return (
    <div className="flex flex-col min-h-screen bg-gradient-to-b from-green-50 to-white">
      <div className="bg-green-600 text-white px-4 py-4 flex items-center gap-3">
        <button onClick={() => dispatch({ type: 'SET_SCREEN', screen: 'call' })} className="text-white text-2xl">←</button>
        <span className="text-lg font-bold">{L.header}</span>
      </div>

      <div className="flex flex-col px-4 py-6 gap-4">
        <div className="bg-green-100 border border-green-400 rounded-2xl px-4 py-3 flex items-center gap-3">
          <span className="text-3xl">✅</span>
          <div>
            <p className="text-green-800 font-bold">{L.doneTitle}</p>
            <p className="text-green-600 text-sm">{L.doneSub}</p>
          </div>
        </div>

        <div className="bg-white rounded-2xl shadow-md border border-green-200 overflow-hidden">
          {[
            { icon: '🔨', label: L.work, value: agreement.terms.work },
            { icon: '📍', label: L.place, value: agreement.terms.place },
            { icon: '⏰', label: L.time, value: agreement.terms.time },
            { icon: '💰', label: L.rate, value: `₹${agreement.terms.rate}` },
          ].map((term, i) => (
            <div key={i} className={`flex items-center gap-4 px-4 py-4 ${i < 3 ? 'border-b border-gray-100' : ''}`}>
              <span className="text-3xl w-10 text-center">{term.icon}</span>
              <div>
                <p className="text-gray-400 text-xs">{term.label}</p>
                <p className="text-gray-800 text-lg font-bold">{term.value}</p>
              </div>
            </div>
          ))}
        </div>

        <button
          onClick={playAgreement}
          className="bg-green-100 border-2 border-green-400 text-green-700 rounded-2xl px-6 py-3 flex items-center gap-3 w-full justify-center font-bold text-lg active:scale-95 transition-all"
        >
          <span className="text-2xl">▶️</span> {L.playBtn}
        </button>

        <div className={`rounded-2xl px-4 py-3 text-sm flex items-center gap-2 ${
          agreement.recording_consent
            ? 'bg-blue-50 border border-blue-200 text-blue-700'
            : 'bg-gray-50 border border-gray-200 text-gray-500'
        }`}>
          {agreement.recording_consent ? '🎙️' : '📝'}
          <span>{agreement.recording_consent ? L.consentSaved : L.consentTextOnly}</span>
        </div>

        <div className="bg-gray-50 rounded-2xl p-4 text-xs text-gray-500 space-y-1">
          <p>{L.workerLabel}: {formatDate(agreement.worker_confirmed_at)}</p>
          <p>{L.employerLabel}: {formatDate(agreement.employer_confirmed_at)}</p>
        </div>

        {payment && (
          <div className={`rounded-2xl px-4 py-3 font-bold text-lg flex items-center gap-3 ${
            payment.state === 'released'
              ? 'bg-green-100 border border-green-400 text-green-700'
              : payment.state === 'refunded'
              ? 'bg-red-100 border border-red-400 text-red-700'
              : 'bg-yellow-100 border border-yellow-400 text-yellow-700'
          }`}>
            {payment.state === 'released' ? '✅' : payment.state === 'refunded' ? '↩️' : '🔒'}
            <div>
              <p>₹{payment.amount}</p>
              <p className="text-sm font-normal">
                {payment.state === 'hold' ? L.holdText :
                 payment.state === 'released' ? L.releasedText : L.refundedText}
              </p>
            </div>
          </div>
        )}

        {!payment && state.currentRole === 'employer' && (
          <button
            onClick={() => dispatch({ type: 'SET_SCREEN', screen: 'payment' })}
            className="bg-blue-600 text-white rounded-2xl py-4 font-bold text-lg active:scale-95 transition-all shadow"
          >
            {L.payBtn}
          </button>
        )}

        <button
          onClick={() => dispatch({ type: 'GO_HOME' })}
          className="text-orange-600 underline text-sm text-center mt-2"
        >
          {T.backHome}
        </button>
      </div>
    </div>
  );
}

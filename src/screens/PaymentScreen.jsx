// PaymentScreen — DEMO UPI hold/release flow

import React, { useState } from 'react';
import { useStore, useActiveJob, generateId } from '../store/appStore';
import { speak } from '../utils/voiceEngine';
import { useT, getSpeechLang } from '../utils/i18n';

export default function PaymentScreen() {
  const { state, dispatch } = useStore();
  const T = useT(state.language);
  const L = T.payment;
  const job = useActiveJob();
  const [phase, setPhase] = useState('hold');
  const [payAnimating, setPayAnimating] = useState(false);

  const payment = job ? state.payments.find(p => p.job_id === job.id) : null;
  const agreement = job ? state.agreements.find(a => a.job_id === job.id) : null;
  const amount = job?.pay || agreement?.terms?.rate || 0;

  const handlePay = () => {
    setPayAnimating(true);
    setTimeout(() => {
      const pmtId = generateId('pmt');
      dispatch({
        type: 'SAVE_PAYMENT',
        payment: { id: pmtId, job_id: job.id, amount, state: 'hold' },
      });
      dispatch({
        type: 'UPDATE_JOB',
        job: { ...job, status: 'in_progress' },
      });
      setPayAnimating(false);
      setPhase('confirm');
      speak(L.holdInfo, { lang: getSpeechLang(state.language) });
    }, 1500);
  };

  const handleRelease = () => {
    if (!payment) return;
    dispatch({
      type: 'SAVE_PAYMENT',
      payment: { ...payment, state: 'released' },
    });
    dispatch({
      type: 'UPDATE_JOB',
      job: { ...job, status: 'paid' },
    });
    const agr = state.agreements.find(a => a.job_id === job.id);
    if (agr) {
      const w = state.workers.find(wk => wk.id === agr.worker_id);
      if (w) {
        dispatch({
          type: 'SAVE_WORKER',
          isSelf: false,
          worker: {
            ...w,
            jobs_done: w.jobs_done + 1,
            jobs_on_time: w.jobs_on_time + 1,
          },
        });
      }
    }
    setPhase('released');
    speak(L.releasedTitle(amount), { lang: getSpeechLang(state.language) });
  };

  const handleDispute = () => {
    const dispute = {
      id: generateId('disp'),
      job_id: job.id,
      employer_note: state.language === 'en' ? 'Work was not satisfactory.' : state.language === 'hinglish' ? 'Kaam santoshjanak nahi tha.' : 'काम संतोषजनक नहीं था।',
      status: 'open',
      resolution: null,
    };
    dispatch({ type: 'ADD_DISPUTE', dispute });
    dispatch({ type: 'UPDATE_JOB', job: { ...job, status: 'disputed' } });
    setPhase('disputed');
    speak(L.disputedSub, { lang: getSpeechLang(state.language) });
  };

  const currentPayment = payment || (phase === 'hold' ? null : { state: 'hold', amount });

  return (
    <div className="flex flex-col min-h-screen bg-gradient-to-b from-blue-50 to-white">
      <div className="bg-blue-600 text-white px-4 py-4 flex items-center gap-3">
        <button onClick={() => dispatch({ type: 'SET_SCREEN', screen: 'agreement' })} className="text-white text-2xl">←</button>
        <span className="text-lg font-bold">{L.header}</span>
        <span className="ml-auto text-xs bg-blue-800 px-2 py-1 rounded-full">DEMO UPI</span>
      </div>

      <div className="flex flex-col items-center px-4 py-6 gap-5">
        <div className={`w-full rounded-3xl p-6 text-center shadow-lg border-2 transition-all ${
          phase === 'released' ? 'bg-green-100 border-green-400'
            : phase === 'disputed' ? 'bg-red-100 border-red-400'
            : 'bg-blue-100 border-blue-400'
        }`}>
          <p className="text-4xl font-bold text-blue-800">₹{amount}</p>
          <p className="text-blue-600 mt-1">
            {phase === 'hold' && currentPayment ? L.held
              : phase === 'released' ? L.released
              : phase === 'disputed' ? L.disputed
              : L.payable}
          </p>
        </div>

        {phase === 'hold' && !payment && (
          <div className="w-full flex flex-col gap-3">
            <p className="text-gray-600 text-center text-sm">{L.holdInfo}</p>
            <button
              onClick={handlePay}
              disabled={payAnimating}
              className={`w-full text-white rounded-2xl py-5 font-bold text-xl shadow-lg transition-all active:scale-95 ${
                payAnimating ? 'bg-gray-400 animate-pulse' : 'bg-blue-600 hover:bg-blue-700'
              }`}
            >
              {payAnimating ? L.processing : L.payBtn(amount)}
            </button>
            <p className="text-xs text-center text-gray-400">{L.demoNote}</p>
          </div>
        )}

        {(phase === 'confirm' || (phase === 'hold' && payment)) && (
          <div className="w-full flex flex-col gap-3">
            <div className="bg-yellow-50 border border-yellow-300 rounded-2xl p-4 text-center">
              <p className="text-yellow-800 font-bold text-lg">{L.inHoldTitle}</p>
              <p className="text-yellow-600 text-sm mt-1">{L.inHoldSub}</p>
            </div>
            <button
              onClick={handleRelease}
              className="w-full bg-green-600 hover:bg-green-700 text-white rounded-2xl py-5 font-bold text-xl shadow-lg active:scale-95 transition-all"
            >
              {L.releaseBtn}
            </button>
            <button
              onClick={handleDispute}
              className="w-full bg-red-500 hover:bg-red-600 text-white rounded-2xl py-4 font-bold text-lg active:scale-95 transition-all"
            >
              {L.disputeBtn}
            </button>
          </div>
        )}

        {phase === 'released' && (
          <div className="w-full flex flex-col gap-4">
            <div className="bg-green-50 border-2 border-green-400 rounded-2xl p-6 text-center">
              <div className="text-5xl mb-3">🎉</div>
              <p className="text-green-800 font-bold text-xl">{L.releasedTitle(amount)}</p>
              <p className="text-green-600 text-sm mt-2">{L.releasedSub}</p>
            </div>
            <button
              onClick={() => {
                dispatch({ type: 'SET_CALL_STATE', callState: 'W9' });
                dispatch({ type: 'SET_SCREEN', screen: 'call' });
              }}
              className="w-full bg-orange-500 text-white rounded-2xl py-4 font-bold text-lg"
            >
              {L.giveReview}
            </button>
            <button onClick={() => dispatch({ type: 'GO_HOME' })} className="text-orange-600 underline text-sm text-center">
              {T.backHome}
            </button>
          </div>
        )}

        {phase === 'disputed' && (
          <div className="w-full flex flex-col gap-4">
            <div className="bg-red-50 border-2 border-red-400 rounded-2xl p-6 text-center">
              <div className="text-5xl mb-3">⚖️</div>
              <p className="text-red-800 font-bold text-xl">{L.disputedTitle}</p>
              <p className="text-red-600 text-sm mt-2">{L.disputedSub}</p>
            </div>
            <button
              onClick={() => {
                dispatch({ type: 'SET_ROLE', role: 'mediator', screen: 'mediator', callState: null });
              }}
              className="w-full bg-gray-700 text-white rounded-2xl py-4 font-bold text-lg"
            >
              {L.goMediator}
            </button>
            <button onClick={() => dispatch({ type: 'GO_HOME' })} className="text-orange-600 underline text-sm text-center">
              {T.backHome}
            </button>
          </div>
        )}

        <div className="w-full bg-gray-50 rounded-2xl p-4 text-xs text-gray-500 border border-gray-200">
          <p className="font-bold mb-1">{L.howTitle}</p>
          <p>{L.how1}</p>
          <p>{L.how2}</p>
          <p>{L.how3}</p>
        </div>
      </div>
    </div>
  );
}

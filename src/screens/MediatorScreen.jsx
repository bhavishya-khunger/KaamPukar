// MediatorScreen — list disputed jobs, play recording, resolve

import React, { useState } from 'react';
import { useStore } from '../store/appStore';
import { speak } from '../utils/voiceEngine';
import { useT, getTradeLabel, getSpeechLang } from '../utils/i18n';

export default function MediatorScreen() {
  const { state, dispatch } = useStore();
  const T = useT(state.language);
  const L = T.mediator;
  const [selectedDisputeId, setSelectedDisputeId] = useState(null);

  const disputes = state.disputes;
  const selectedDispute = disputes.find(d => d.id === selectedDisputeId);
  const selectedJob = selectedDispute ? state.jobs.find(j => j.id === selectedDispute.job_id) : null;
  const selectedAgreement = selectedJob ? state.agreements.find(a => a.job_id === selectedJob.id) : null;

  const resolve = (resolution) => {
    dispatch({
      type: 'UPDATE_DISPUTE',
      dispute: { ...selectedDispute, status: 'resolved', resolution },
    });
    const payment = state.payments.find(p => p.job_id === selectedDispute.job_id);
    if (payment) {
      dispatch({
        type: 'SAVE_PAYMENT',
        payment: { ...payment, state: resolution === 'released' ? 'released' : 'refunded' },
      });
    }
    if (selectedJob) {
      dispatch({
        type: 'UPDATE_JOB',
        job: { ...selectedJob, status: resolution === 'released' ? 'paid' : 'cancelled' },
      });
    }
    speak(
      resolution === 'released' ? L.resolvedReleased : L.resolvedRefunded,
      { lang: getSpeechLang(state.language) }
    );
    setSelectedDisputeId(null);
  };

  const playRecording = () => {
    if (selectedAgreement?.recording_transcript && state.language === 'hi') {
      speak(selectedAgreement.recording_transcript, { lang: getSpeechLang(state.language) });
    } else if (selectedAgreement?.terms) {
      const { work, place, time, rate } = selectedAgreement.terms;
      speak(`${T.agreement.work}: ${work}. ${T.agreement.place}: ${place}. ${T.agreement.time}: ${time}. ${T.agreement.rate}: ${rate}.`, {
        lang: getSpeechLang(state.language),
      });
    }
  };

  return (
    <div className="flex flex-col min-h-screen bg-gradient-to-b from-gray-100 to-white">
      <div className="bg-gray-800 text-white px-4 py-4 flex items-center gap-3">
        <button onClick={() => dispatch({ type: 'GO_HOME' })} className="text-white text-2xl">←</button>
        <span className="text-lg font-bold">{L.header}</span>
      </div>

      {!selectedDispute ? (
        <div className="flex flex-col px-4 py-6 gap-4">
          <h2 className="text-gray-700 font-bold text-lg">{L.disputedJobs(disputes.length)}</h2>

          {disputes.length === 0 ? (
            <div className="bg-white rounded-2xl p-6 text-center text-gray-400 border border-gray-200">
              <p className="text-4xl mb-2">✅</p>
              <p>{L.empty}</p>
            </div>
          ) : (
            disputes.map(d => {
              const job = state.jobs.find(j => j.id === d.job_id);
              const payment = state.payments.find(p => p.job_id === d.job_id);
              return (
                <button
                  key={d.id}
                  onClick={() => setSelectedDisputeId(d.id)}
                  className={`bg-white border-2 rounded-2xl p-4 text-left shadow-sm active:scale-95 transition-all ${
                    d.status === 'open' ? 'border-red-400' : 'border-green-400'
                  }`}
                >
                  <div className="flex justify-between items-start">
                    <div>
                      <p className="font-bold text-gray-800">
                        {getTradeLabel(job?.trade, state.language) || job?.description} — {job?.place}
                      </p>
                      <p className="text-gray-500 text-sm">₹{payment?.amount || job?.pay}</p>
                      <p className="text-xs text-gray-400 mt-1">{d.employer_note}</p>
                    </div>
                    <span className={`text-xs px-2 py-1 rounded-full font-bold ${
                      d.status === 'open'
                        ? 'bg-red-100 text-red-700'
                        : d.resolution === 'released'
                        ? 'bg-green-100 text-green-700'
                        : 'bg-gray-100 text-gray-600'
                    }`}>
                      {d.status === 'open' ? L.open : d.resolution === 'released' ? L.released : L.refunded}
                    </span>
                  </div>
                </button>
              );
            })
          )}

          <button onClick={() => dispatch({ type: 'GO_HOME' })} className="text-gray-500 underline text-sm text-center mt-4">
            {T.backHome}
          </button>
        </div>
      ) : (
        <div className="flex flex-col px-4 py-6 gap-4">
          <button onClick={() => setSelectedDisputeId(null)} className="text-gray-600 text-sm flex items-center gap-1">
            {L.allDisputes}
          </button>

          <div className="bg-red-50 border border-red-300 rounded-2xl p-4">
            <p className="text-red-800 font-bold">
              {L.disputeTitle}: {getTradeLabel(selectedJob?.trade, state.language) || selectedJob?.description}
            </p>
            <p className="text-red-600 text-sm">{selectedJob?.place} • ₹{selectedJob?.pay}</p>
            <p className="text-gray-600 text-sm mt-2">{L.employerNote} "{selectedDispute.employer_note}"</p>
          </div>

          {selectedAgreement && (
            <div className="bg-white rounded-2xl border border-gray-200 shadow p-4">
              <p className="font-bold text-gray-700 mb-2">{L.termsTitle}</p>
              <div className="space-y-1 text-sm text-gray-600">
                <p>🔨 {T.agreement.work}: {selectedAgreement.terms.work}</p>
                <p>📍 {T.agreement.place}: {selectedAgreement.terms.place}</p>
                <p>⏰ {T.agreement.time}: {selectedAgreement.terms.time}</p>
                <p>💰 {T.agreement.rate}: ₹{selectedAgreement.terms.rate}</p>
              </div>
            </div>
          )}

          {selectedAgreement && (
            <button
              onClick={playRecording}
              className="bg-gray-100 border-2 border-gray-300 text-gray-700 rounded-2xl px-6 py-3 flex items-center gap-3 w-full justify-center font-bold text-base"
            >
              <span className="text-2xl">▶️</span>
              {selectedAgreement.recording_consent ? L.playRec : L.playText}
            </button>
          )}

          <div className="bg-blue-50 rounded-2xl p-4 text-sm space-y-1 border border-blue-200">
            <p className="font-bold text-blue-800 mb-2">{L.confirmations}</p>
            <p className={selectedAgreement?.worker_confirmed_at ? 'text-green-700' : 'text-gray-400'}>
              {T.agreement.workerLabel}: {selectedAgreement?.worker_confirmed_at
                ? new Date(selectedAgreement.worker_confirmed_at).toLocaleString(state.language === 'en' ? 'en-IN' : 'hi-IN')
                : L.notConfirmed}
            </p>
            <p className={selectedAgreement?.employer_confirmed_at ? 'text-green-700' : 'text-gray-400'}>
              {T.agreement.employerLabel}: {selectedAgreement?.employer_confirmed_at
                ? new Date(selectedAgreement.employer_confirmed_at).toLocaleString(state.language === 'en' ? 'en-IN' : 'hi-IN')
                : L.notConfirmed}
            </p>
          </div>

          {selectedDispute.status === 'open' ? (
            <div className="flex flex-col gap-3">
              <p className="text-gray-600 text-sm text-center font-bold">{L.decide}</p>
              <button
                onClick={() => resolve('released')}
                className="w-full bg-green-600 text-white rounded-2xl py-5 font-bold text-lg active:scale-95 transition-all shadow"
              >
                {L.releaseWorker}
              </button>
              <button
                onClick={() => resolve('refunded')}
                className="w-full bg-red-500 text-white rounded-2xl py-4 font-bold text-lg active:scale-95 transition-all"
              >
                {L.refundEmployer}
              </button>
            </div>
          ) : (
            <div className={`rounded-2xl p-4 text-center font-bold text-lg ${
              selectedDispute.resolution === 'released'
                ? 'bg-green-100 text-green-700 border border-green-400'
                : 'bg-gray-100 text-gray-600 border border-gray-300'
            }`}>
              {selectedDispute.resolution === 'released' ? L.resolvedReleased : L.resolvedRefunded}
            </div>
          )}
        </div>
      )}
    </div>
  );
}

// IncomingCallOverlay — WhatsApp-style incoming voice call screen

import React, { useEffect } from 'react';
import { useStore } from '../store/appStore';
import { speak } from '../utils/voiceEngine';
import { useT, getSpeechLang } from '../utils/i18n';

export default function IncomingCallOverlay() {
  const { state, dispatch } = useStore();
  const T = useT(state.language);
  const L = T.incoming;
  const call = state.incomingCall;

  useEffect(() => {
    if (!call) return;
    speak(call.ringSpeech || L.ringSpeech, { lang: getSpeechLang(state.language) });
  }, [call, state.language, L.ringSpeech]);

  if (!call) return null;

  return (
    <div className="fixed inset-0 z-50 flex items-center justify-center bg-black/70">
      <div className="w-full max-w-[420px] min-h-screen bg-gradient-to-b from-[#0b141a] via-[#111b21] to-[#075e54] text-white flex flex-col justify-between px-6 py-10">
        <div className="text-center space-y-1">
          <p className="text-xs text-emerald-300/80 tracking-wide flex items-center justify-center gap-1">
            <span>🔒</span> {L.encrypted}
          </p>
        </div>

        <div className="flex flex-col items-center text-center">
          <div className="relative mb-6">
            <span className="absolute inset-0 rounded-full bg-emerald-400/30 animate-ping" />
            <div className="relative w-32 h-32 rounded-full bg-gradient-to-br from-emerald-500 to-teal-700 flex items-center justify-center text-6xl shadow-2xl border-4 border-emerald-300/40">
              📞
            </div>
          </div>
          <h2 className="text-3xl font-bold tracking-tight">
            {call.callerName || L.callerName}
          </h2>
          <p className="text-emerald-300 text-base mt-2 animate-pulse">
            {call.callerSubtitle || L.callerSub}
          </p>
        </div>

        <div className="flex items-center justify-around pb-8">
          <div className="flex flex-col items-center gap-2">
            <button
              onClick={() => dispatch({ type: 'DISMISS_INCOMING_CALL' })}
              className="w-16 h-16 rounded-full bg-red-600 hover:bg-red-700 active:scale-90 flex items-center justify-center text-2xl shadow-xl transition-all"
              aria-label="Decline"
            >
              📵
            </button>
            <span className="text-xs text-gray-300">{L.decline}</span>
          </div>

          <div className="flex flex-col items-center gap-2">
            <button
              onClick={() => dispatch({ type: 'ANSWER_INCOMING_CALL' })}
              className="w-18 h-18 rounded-full bg-emerald-500 hover:bg-emerald-600 active:scale-90 flex items-center justify-center text-3xl shadow-2xl animate-bounce transition-all"
              aria-label="Accept"
            >
              📞
            </button>
            <span className="text-xs text-emerald-300 font-bold">{L.answer}</span>
          </div>
        </div>
      </div>
    </div>
  );
}

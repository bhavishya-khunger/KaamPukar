// useSpeech hook — manages the voice I/O lifecycle for a single call screen state

import { useState, useEffect, useRef, useCallback } from 'react';
import {
  speak, stopSpeaking, createRecognizer,
  isSpeechRecognitionSupported, isSpeechSynthesisSupported,
  CONFIDENCE_OK, CONFIDENCE_NOISE,
} from '../utils/voiceEngine';

export const MIC_STATE = {
  IDLE: 'idle',
  LISTENING: 'listening',
  THINKING: 'thinking',
  SPEAKING: 'speaking',
};

export default function useSpeech({ onResult, onSilence, onError, onPermissionDenied, lang = 'hi-IN' }) {
  const [micState, setMicState] = useState(MIC_STATE.IDLE);
  const [transcript, setTranscript] = useState('');
  const [confidence, setConfidence] = useState(null);
  const [supported, setSupported] = useState(true);
  const recognizerRef = useRef(null);
  const listeningRef = useRef(false);

  // Keep latest callbacks in refs to avoid stale closures across state transitions
  const onResultRef = useRef(onResult);
  const onSilenceRef = useRef(onSilence);
  const onErrorRef = useRef(onError);
  const onPermissionDeniedRef = useRef(onPermissionDenied);

  useEffect(() => { onResultRef.current = onResult; }, [onResult]);
  useEffect(() => { onSilenceRef.current = onSilence; }, [onSilence]);
  useEffect(() => { onErrorRef.current = onError; }, [onError]);
  useEffect(() => { onPermissionDeniedRef.current = onPermissionDenied; }, [onPermissionDenied]);

  useEffect(() => {
    const recOk = isSpeechRecognitionSupported();
    isSpeechSynthesisSupported();
    setSupported(recOk);
    if (!recOk) onErrorRef.current?.('unsupported');
    return () => {
      stopSpeaking();
      if (recognizerRef.current) {
        try { recognizerRef.current.abort(); } catch {}
      }
    };
  }, []);

  const stopListening = useCallback(() => {
    listeningRef.current = false;
    setMicState(MIC_STATE.IDLE);
    try { recognizerRef.current?.abort(); } catch {}
    recognizerRef.current = null;
  }, []);

  const startListening = useCallback(() => {
    if (!isSpeechRecognitionSupported()) return;
    if (listeningRef.current) return;
    listeningRef.current = true;
    setTranscript('');
    setConfidence(null);
    setMicState(MIC_STATE.LISTENING);

    const rec = createRecognizer(
      (result) => {
        setTranscript(result.transcript);
        setConfidence(result.confidence);
        if (result.isFinal) {
          listeningRef.current = false;
          setMicState(MIC_STATE.THINKING);
          onResultRef.current?.(result);
        }
      },
      (err) => {
        listeningRef.current = false;
        setMicState(MIC_STATE.IDLE);
        if (err === 'aborted') return; // Intentional abort, not an error
        if (err === 'not-allowed' || err === 'service-not-allowed') {
          onPermissionDeniedRef.current?.();
        } else {
          onErrorRef.current?.(err);
        }
      },
      () => {
        if (!listeningRef.current) return;
        listeningRef.current = false;
        setMicState(MIC_STATE.IDLE);
        onSilenceRef.current?.();
      },
      lang
    );

    if (rec) {
      recognizerRef.current = rec;
      try {
        rec.start();
      } catch (e) {
        listeningRef.current = false;
        setMicState(MIC_STATE.IDLE);
        onErrorRef.current?.(e.message);
      }
    }
  }, [lang]);

  const sayAndListen = useCallback(async (text, rate = 0.92) => {
    stopListening();
    setMicState(MIC_STATE.SPEAKING);
    try {
      await speak(text, { rate, lang });
    } catch {}
    setMicState(MIC_STATE.IDLE);
    // Small delay after TTS ends before starting recognition so mic doesn't catch TTS echo
    await new Promise(r => setTimeout(r, 350));
    startListening();
  }, [lang, startListening, stopListening]);

  const sayOnly = useCallback(async (text, rate = 0.92) => {
    stopListening();
    setMicState(MIC_STATE.SPEAKING);
    try {
      await speak(text, { rate, lang });
    } catch {}
    setMicState(MIC_STATE.IDLE);
  }, [lang, stopListening]);

  const interrupt = useCallback(() => {
    stopSpeaking();
    stopListening();
    setMicState(MIC_STATE.IDLE);
  }, [stopListening]);

  return {
    micState,
    transcript,
    confidence,
    supported,
    sayAndListen,
    sayOnly,
    startListening,
    stopListening,
    interrupt,
    setTranscript,
    setMicState,
  };
}

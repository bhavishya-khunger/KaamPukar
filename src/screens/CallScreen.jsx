// CallScreen — WhatsApp-style Voice Call Interface + Poll-type Option Picker + Full i18n

import React, { useState, useEffect, useCallback, useRef } from 'react';
import { useStore, useCurrentWorker, useCurrentEmployer, useActiveJob, generateId } from '../store/appStore';
import useSpeech, { MIC_STATE } from '../hooks/useSpeech';
import { detectYesNo, detectHelp, detectTrade, detectCity, speak } from '../utils/voiceEngine';
import { parseHindiNumber, isValidDailyRate, formatAmountHindi } from '../utils/numberParser';
import {
  useT, getTradeLabel, getCityLabel, getWorkerName,
  getWorkerVoiceProfile, getSpeechLang,
} from '../utils/i18n';
import { callGroqAssistant, getGroqApiKey, setGroqApiKey } from '../utils/aiEngine';

const MAX_RETRIES = 3;
const CONFIDENCE_THRESHOLD = 0.75;
const CONFIDENCE_NOISE = 0.5;

const TRADE_KEYS = [
  { value: 'Painter', emoji: '🎨' },
  { value: 'Plumber', emoji: '🔧' },
  { value: 'Mason', emoji: '🧱' },
  { value: 'Electrician', emoji: '⚡' },
  { value: 'Helper', emoji: '💪' },
  { value: 'Domestic Worker', emoji: '🏠' },
  { value: 'Driver', emoji: '🚗' },
];

const CITY_KEYS = ['Chandigarh', 'Jodhpur', 'Jaipur', 'Delhi', 'Lucknow', 'Patna'];

const RATE_OPTIONS = [
  { value: '500', label: '₹500' },
  { value: '600', label: '₹600' },
  { value: '700', label: '₹700' },
  { value: '800', label: '₹800' },
  { value: '1000', label: '₹1000' },
];

export default function CallScreen() {
  const { state, dispatch } = useStore();
  const T = useT(state.language);
  const L = T.call;
  const P = L.prompts;
  const speechLang = getSpeechLang(state.language);

  const worker = useCurrentWorker();
  const employer = useCurrentEmployer();
  const activeJob = useActiveJob();

  const form = state.callDraft || {};
  const setForm = useCallback((updater) => {
    const nextPatch = typeof updater === 'function' ? updater(state.callDraft || {}) : updater;
    dispatch({ type: 'SET_CALL_DRAFT', patch: nextPatch });
  }, [dispatch, state.callDraft]);

  const [systemText, setSystemText] = useState('');
  const [userText, setUserText] = useState('');
  const [retryCount, setRetryCount] = useState(0);
  const [silenceCount, setSilenceCount] = useState(0);
  const [showKeyboard, setShowKeyboard] = useState(false);
  const [keyboardInput, setKeyboardInput] = useState('');
  const [toast, setToast] = useState(null);
  const [matchedWorkers, setMatchedWorkers] = useState([]);
  const [consentAsked, setConsentAsked] = useState(false);
  const [muted, setMuted] = useState(false);
  const [callSeconds, setCallSeconds] = useState(0);
  const [selectedPoll, setSelectedPoll] = useState(null);
  const [chatHistory, setChatHistory] = useState([]);
  const [showAiModal, setShowAiModal] = useState(false);
  const [groqKeyInput, setGroqKeyInput] = useState(() => getGroqApiKey());
  const [aiActive, setAiActive] = useState(() => Boolean(getGroqApiKey()));

  const callState = state.callState;
  const isWorker = state.currentRole === 'worker';
  const isEmployer = state.currentRole === 'employer';
  const isOnline = state.isOnline;

  // Ref to track the previous callState so we only drive on actual transitions
  const prevCallStateRef = useRef(null);
  const prevLangRef = useRef(state.language);

  useEffect(() => {
    const interval = setInterval(() => setCallSeconds(s => s + 1), 1000);
    return () => clearInterval(interval);
  }, []);

  const formattedTimer = `${String(Math.floor(callSeconds / 60)).padStart(2, '0')}:${String(callSeconds % 60).padStart(2, '0')}`;

  const showToast = useCallback((msg, duration = 3000) => {
    setToast(msg);
    setTimeout(() => setToast(null), duration);
  }, []);

  const {
    micState, confidence, supported,
    sayAndListen, sayOnly, startListening, stopListening, interrupt,
  } = useSpeech({
    lang: speechLang,
    onResult: handleVoiceResult,
    onSilence: handleSilence,
    onError: handleVoiceError,
    onPermissionDenied: () => {
      dispatch({ type: 'SET_MIC_DENIED', denied: true });
      dispatch({ type: 'SET_VOICE_AVAILABLE', available: false });
    },
  });

  useEffect(() => {
    if (!callState) return;
    // Only drive state when callState actually changes, or when language changes
    const stateChanged = callState !== prevCallStateRef.current;
    const langChanged = state.language !== prevLangRef.current;
    if (!stateChanged && !langChanged) return;
    prevCallStateRef.current = callState;
    prevLangRef.current = state.language;
    setSelectedPoll(null);
    driveState(callState);
  }, [callState, state.language]);

  function driveState(cs, overridePrompt = null) {
    const promptText = overridePrompt || getPromptForState(cs);
    if (!promptText) return;
    setSystemText(promptText);
    setUserText('');
    setShowKeyboard(false);
    setKeyboardInput('');
    sayAndListen(promptText);
  }

  function getPromptForState(cs) {
    const timeLabel = state.language === 'en' ? 'Tomorrow 9 AM' : state.language === 'hinglish' ? 'Kal subah 9 baje' : 'कल सुबह 9 बजे';
    if (isWorker) {
      switch (cs) {
        case 'W0': return P.W0;
        case 'W1': return P.W1(form.name || getWorkerName(worker, state.language) || (state.language === 'en' ? 'Friend' : 'आप'));
        case 'W2': return P.W2;
        case 'W3': return P.W3;
        case 'W4': {
          const name = form.name || getWorkerName(worker, state.language);
          const trade = getTradeLabel(form.trade || worker?.trade, state.language);
          const city = getCityLabel(form.city || worker?.city, state.language);
          const rawRate = form.daily_rate || worker?.daily_rate || 700;
          const rateText = state.language === 'hi' ? formatAmountHindi(rawRate) : rawRate;
          return P.W4(name, trade, city, rateText);
        }
        case 'W4b': return P.W4b;
        case 'W5': return P.W5(getWorkerName(worker, state.language) || '');
        case 'W6': {
          const job = activeJob || state.jobs.find(j => j.status === 'open' && j.trade === worker?.trade);
          if (!job) return state.language === 'en' ? 'No jobs available right now.' : state.language === 'hinglish' ? 'Abhi koi kaam available nahi hai.' : 'कोई काम उपलब्ध नहीं है।';
          return P.W6(job.place, getTradeLabel(job.trade, state.language), job.pay);
        }
        case 'W7': {
          const job = activeJob;
          if (!job) return T.agreement.header;
          return P.W7(getTradeLabel(job.trade, state.language), job.place, timeLabel, job.pay);
        }
        case 'W7c': return P.W7c;
        case 'W8': return P.W8;
        case 'W9': {
          const pay = activeJob?.pay || 700;
          return P.W9(state.language === 'hi' ? formatAmountHindi(pay) : pay);
        }
        case 'W9b': return P.W9b;
        case 'DONE': return P.DONE;
        case 'ERROR': return P.ERROR;
        default: return null;
      }
    } else if (isEmployer) {
      switch (cs) {
        case 'E0': return P.E0;
        case 'E2': {
          const job = form.job || { trade: 'Painter', place: 'Sector 15', pay: 700 };
          return P.E2(getTradeLabel(job.trade, state.language), getCityLabel(job.place || 'Chandigarh', state.language), job.pay);
        }
        case 'E4': {
          const job = form.postedJob || form.job || activeJob;
          if (!job) return T.agreement.header;
          return P.E4(getTradeLabel(job.trade, state.language), job.place || 'Chandigarh', timeLabel, job.pay);
        }
        case 'E4c': return P.E4c;
        case 'E6': return P.E6;
        case 'E7': return P.E7;
        case 'DONE': return P.EDONE;
        default: return null;
      }
    }
    return null;
  }

  function handleVoiceResult(result) {
    const { transcript: raw, confidence: conf, isFinal } = result;
    if (!isFinal) return;
    setUserText(raw);
    setRetryCount(0);
    setSilenceCount(0);
    processInput(raw, conf);
  }

  function getMissingJobFields(job = {}) {
    const missing = [];
    if (!job.trade) missing.push('trade');
    if (!job.city && !job.place) missing.push('city');
    if (!job.pay) missing.push('pay');
    return missing;
  }

  function getEmployerFieldQuestion(field) {
    if (field === 'trade') {
      return state.language === 'en' ? 'Which worker do you need? Pick below.' : state.language === 'hinglish' ? 'Kis worker ki zaroorat hai? Neeche chunein.' : 'किस कामगार की ज़रूरत है? नीचे से चुनें।';
    }
    if (field === 'city') {
      return state.language === 'en' ? 'In which city or area do you need the worker?' : state.language === 'hinglish' ? 'Kis shehar ya ilake mein kaam hai?' : 'किस शहर या इलाके में काम है?';
    }
    return state.language === 'en' ? 'What is your daily budget?' : state.language === 'hinglish' ? 'Kitne rupaye denge?' : 'कितने रुपये देंगे?';
  }

  async function processInput(raw, conf = 1.0) {
    if (conf < CONFIDENCE_THRESHOLD && conf >= CONFIDENCE_NOISE && conf > 0) {
      const msg = state.language === 'en' ? `Did you say "${raw}"?` : state.language === 'hinglish' ? `Kya aapne "${raw}" kaha?` : `क्या आपने "${raw}" कहा?`;
      sayAndListen(msg);
      setSystemText(msg);
      return;
    }

    if (conf < CONFIDENCE_NOISE && conf > 0) {
      const msg = state.language === 'en' ? 'Too much background noise. Please speak clearly.' : state.language === 'hinglish' ? 'Aas-paas shor bahut hai. Thoda dheere boliye.' : 'आस-पास आवाज़ बहुत है। फ़ोन पास लाकर थोड़ा धीरे बोलिए।';
      sayAndListen(msg);
      setSystemText(msg);
      return;
    }

    if (detectHelp(raw)) {
      const prompt = getPromptForState(callState);
      if (prompt) {
        sayAndListen(prompt, 0.75);
        return;
      }
    }

    // Optional Groq AI conversational handling for open-ended onboarding/job-posting states
    const aiEligibleStates = ['W0', 'W1', 'W2', 'W3', 'E0', 'E1'];
    if (aiActive && aiEligibleStates.includes(callState)) {
      const aiRes = await callGroqAssistant({
        role: state.currentRole,
        language: state.language,
        callState,
        draft: form,
        history: chatHistory,
        userText: raw,
      });
      if (aiRes && aiRes.reply) {
        setChatHistory(h => [...h.slice(-6), { role: 'user', content: raw }, { role: 'assistant', content: aiRes.reply }]);
        const ext = aiRes.extracted || {};
        if (isWorker) {
          const patch = {};
          if (ext.name) patch.name = ext.name;
          if (ext.trade) patch.trade = ext.trade;
          if (ext.city) { patch.city = ext.city; patch.area = ext.city; }
          if (ext.daily_rate) patch.daily_rate = Number(ext.daily_rate);
          if (Object.keys(patch).length > 0) setForm(f => ({ ...f, ...patch }));
        } else if (isEmployer) {
          const prevJob = form.job || {};
          const nextJob = {
            ...prevJob,
            trade: ext.trade || prevJob.trade || null,
            city: ext.city || ext.place || prevJob.city || null,
            place: ext.place || ext.city || prevJob.place || null,
            pay: ext.pay ? Number(ext.pay) : prevJob.pay || null,
          };
          setForm(f => ({ ...f, job: nextJob }));
        }
        if (aiRes.nextState && aiRes.nextState !== callState) {
          // Update ref so useEffect doesn't overwrite Grok's custom reply
          prevCallStateRef.current = aiRes.nextState;
          dispatch({ type: 'SET_CALL_STATE', callState: aiRes.nextState });
        }
        setSystemText(aiRes.reply);
        sayAndListen(aiRes.reply);
        return;
      }
    }

    routeInput(raw, callState);
  }

  function routeInput(raw, cs) {
    if (isWorker) handleWorkerInput(raw, cs);
    else if (isEmployer) handleEmployerInput(raw, cs);
  }

  function handleWorkerInput(raw, cs) {
    switch (cs) {
      case 'W0': {
        const name = raw.trim().split(/\s+/)[0] || raw.trim();
        if (!name || name.length < 2) { retry(); return; }
        setForm(f => ({ ...f, name }));
        dispatch({ type: 'SET_CALL_STATE', callState: 'W1' });
        break;
      }
      case 'W1': {
        const trade = detectTrade(raw);
        if (!trade) {
          const msg = state.language === 'en' ? 'Are you a Painter, Plumber, or Mason? Pick below.' : state.language === 'hinglish' ? 'Aap Painter, Plumber ya Mason hain? Neeche se chunein.' : 'आप पेंटर हैं, प्लंबर हैं, या मिस्त्री? नीचे से चुनें।';
          sayAndListen(msg);
          setSystemText(msg);
          incRetry();
          return;
        }
        setForm(f => ({ ...f, trade }));
        dispatch({ type: 'SET_CALL_STATE', callState: 'W2' });
        break;
      }
      case 'W2': {
        const city = detectCity(raw) || raw.trim();
        const area = raw.trim();
        if (!city) { retry(); return; }
        setForm(f => ({ ...f, city, area }));
        dispatch({ type: 'SET_CALL_STATE', callState: 'W3' });
        break;
      }
      case 'W3': {
        const amount = parseHindiNumber(raw);
        if (!amount) {
          const msg = state.language === 'en' ? 'Please say a valid amount or pick below.' : state.language === 'hinglish' ? 'Sahi rupaye bataayein ya neeche se chunein.' : 'सही रुपये बताइए या नीचे से चुनें।';
          sayAndListen(msg);
          setSystemText(msg);
          incRetry();
          return;
        }
        if (!isValidDailyRate(amount)) {
          const msg = state.language === 'en' ? `Did you say ${amount}? Please choose between 200 and 3000.` : state.language === 'hinglish' ? `Kya aapne ${amount} kaha? 200 se 3000 ke beech bataayein.` : `क्या आपने ${amount} रुपये कहा? 200 से 3000 के बीच बताइए।`;
          sayAndListen(msg);
          incRetry();
          return;
        }
        setForm(f => ({ ...f, daily_rate: amount }));
        dispatch({ type: 'SET_CALL_STATE', callState: 'W4' });
        break;
      }
      case 'W4': {
        const yn = detectYesNo(raw);
        if (yn === 'contradiction') {
          const msg = state.language === 'en' ? 'I did not understand. Please say Yes or No.' : state.language === 'hinglish' ? 'Main samjha nahi. Sirf Haan ya Na boliye.' : 'मैं समझा नहीं। सिर्फ़ हाँ या ना बोलिए।';
          sayAndListen(msg);
          return;
        }
        if (yn === 'yes') {
          saveWorkerProfile();
          dispatch({ type: 'SET_SCREEN', screen: 'profile' });
        } else if (yn === 'no') {
          dispatch({ type: 'SET_CALL_STATE', callState: 'W4b' });
        } else {
          retry();
        }
        break;
      }
      case 'W4b': {
        const t = raw.toLowerCase();
        if (t.includes('नाम') || t.includes('naam') || t.includes('name')) {
          dispatch({ type: 'SET_CALL_STATE', callState: 'W0' });
        } else if (t.includes('काम') || t.includes('kaam') || t.includes('trade')) {
          dispatch({ type: 'SET_CALL_STATE', callState: 'W1' });
        } else if (t.includes('जगह') || t.includes('jagah') || t.includes('city')) {
          dispatch({ type: 'SET_CALL_STATE', callState: 'W2' });
        } else if (t.includes('रुपये') || t.includes('rupaye') || t.includes('rate') || t.includes('पैसे')) {
          dispatch({ type: 'SET_CALL_STATE', callState: 'W3' });
        } else {
          retry();
        }
        break;
      }
      case 'W5': {
        const yn = detectYesNo(raw);
        if (yn === 'yes') {
          dispatch({ type: 'UPDATE_WORKER_AVAILABILITY', workerId: worker.id, available: true });
          const job = state.jobs.find(j => j.status === 'open' && j.trade === worker.trade);
          if (job) {
            dispatch({ type: 'SET_ACTIVE_JOB', jobId: job.id });
            dispatch({ type: 'SET_CALL_STATE', callState: 'W6' });
          } else {
            const msg = state.language === 'en' ? 'Great! Your profile is now visible to customers.' : state.language === 'hinglish' ? 'Theek hai! Aapka profile customers ko dikh raha hai.' : 'ठीक है! आपका प्रोफ़ाइल ग्राहकों को दिख रहा है।';
            sayOnly(msg);
            setSystemText(msg);
            setTimeout(() => dispatch({ type: 'SET_SCREEN', screen: 'profile' }), 2000);
          }
        } else if (yn === 'no') {
          dispatch({ type: 'UPDATE_WORKER_AVAILABILITY', workerId: worker.id, available: false });
          const msg = state.language === 'en' ? 'Okay, I will ask again tomorrow.' : state.language === 'hinglish' ? 'Theek hai, kal poochunga.' : 'ठीक है, कल पूछूँगा।';
          sayOnly(msg);
          setSystemText(msg);
          setTimeout(() => dispatch({ type: 'SET_SCREEN', screen: 'profile' }), 2000);
        } else {
          retry();
        }
        break;
      }
      case 'W6': {
        const yn = detectYesNo(raw);
        if (yn === 'yes') {
          const job = activeJob || state.jobs.find(j => j.status === 'open' && j.trade === worker?.trade);
          if (job) {
            dispatch({ type: 'UPDATE_JOB', job: { ...job, status: 'agreed' } });
            dispatch({ type: 'SET_ACTIVE_JOB', jobId: job.id });
          }
          dispatch({ type: 'SET_CALL_STATE', callState: 'W7' });
        } else if (yn === 'no') {
          const msg = state.language === 'en' ? 'Okay, we will offer the next job.' : state.language === 'hinglish' ? 'Theek hai, agle kaam ke liye bataayenge.' : 'ठीक है। अगले काम के लिए बताएंगे।';
          sayOnly(msg);
          setSystemText(msg);
          setTimeout(() => dispatch({ type: 'SET_SCREEN', screen: 'profile' }), 2000);
        } else {
          retry();
        }
        break;
      }
      case 'W7': {
        const yn = detectYesNo(raw);
        if (yn === 'yes') {
          if (!consentAsked) {
            setConsentAsked(true);
            dispatch({ type: 'SET_CALL_STATE', callState: 'W7c' });
          }
        } else if (yn === 'no') {
          sayAndListen(state.language === 'en' ? 'Which term should be changed?' : 'कौन सी शर्त बदलनी है?');
        } else {
          retry();
        }
        break;
      }
      case 'W7c': {
        const yn = detectYesNo(raw);
        const consent = yn === 'yes';
        const job = activeJob;
        if (job) {
          const agreementId = generateId('agr');
          const timeLabel = state.language === 'en' ? 'Tomorrow 9 AM' : state.language === 'hinglish' ? 'Kal subah 9 baje' : 'कल सुबह 9 बजे';
          const terms = {
            work: getTradeLabel(job.trade, state.language),
            place: job.place,
            time: timeLabel,
            rate: job.pay,
          };
          const agreement = {
            id: agreementId,
            job_id: job.id,
            worker_id: worker.id,
            terms,
            worker_confirmed_at: new Date().toISOString(),
            employer_confirmed_at: new Date().toISOString(),
            recording_consent: consent,
            recording_transcript: consent ? `${terms.work}, ${terms.place}, ${terms.time}, ${terms.rate}` : null,
          };
          const payment = { id: generateId('pmt'), job_id: job.id, amount: job.pay, state: 'hold' };
          dispatch({ type: 'SAVE_AGREEMENT', agreement, payment });
          dispatch({ type: 'SAVE_PAYMENT', payment });
          dispatch({ type: 'UPDATE_JOB', job: { ...job, status: 'in_progress' } });
        }
        dispatch({ type: 'SET_SCREEN', screen: 'agreement' });
        break;
      }
      case 'W8': {
        const yn = detectYesNo(raw);
        if (yn === 'yes') {
          if (activeJob) dispatch({ type: 'UPDATE_JOB', job: { ...activeJob, status: 'worker_done' } });
          dispatch({ type: 'SET_CALL_STATE', callState: 'W9' });
        } else if (yn === 'no') {
          sayAndListen(state.language === 'en' ? 'Okay, let us know when done.' : 'ठीक है। काम पूरा होने पर दोबारा बोलिएगा।');
        } else {
          retry();
        }
        break;
      }
      case 'W9':
        dispatch({ type: 'SET_CALL_STATE', callState: 'W9b' });
        break;
      case 'W9b': {
        const yn = detectYesNo(raw);
        if (yn === 'no') {
          dispatch({ type: 'SET_CALL_STATE', callState: 'DONE' });
          return;
        }
        if (yn !== 'yes' && raw.trim().length > 2 && activeJob) {
          dispatch({
            type: 'ADD_REVIEW',
            review: {
              id: generateId('rev'),
              job_id: activeJob.id,
              worker_id: worker?.id,
              text: raw.trim(),
              created_at: new Date().toISOString(),
            },
          });
        }
        dispatch({ type: 'SET_CALL_STATE', callState: 'DONE' });
        break;
      }
      case 'DONE':
        setTimeout(() => dispatch({ type: 'SET_SCREEN', screen: worker ? 'profile' : 'home' }), 2000);
        break;
      case 'ERROR': {
        dispatch({
          type: 'ADD_CALLBACK',
          request: { id: generateId('cb'), user_id: worker?.id || 'unknown', reason: 'repeated_failure', created_at: new Date().toISOString() },
        });
        showToast(state.language === 'en' ? 'A human helper will call you back soon.' : 'मानव सहायक आपको जल्द ही call करेगा।', 5000);
        setTimeout(() => dispatch({ type: 'SET_SCREEN', screen: 'home' }), 3500);
        break;
      }
      default: break;
    }
  }

  function handleEmployerInput(raw, cs) {
    switch (cs) {
      case 'E0': {
        const trade = detectTrade(raw);
        const city = detectCity(raw);
        const amount = parseHindiNumber(raw);

        const jobDraft = {
          trade: trade || null,
          city: city || null,
          pay: amount || null,
          place: city || null,
          description: raw.trim(),
        };

        const missing = getMissingJobFields(jobDraft);
        setForm(f => ({ ...f, job: jobDraft }));

        if (missing.length === 0) {
          dispatch({ type: 'SET_CALL_STATE', callState: 'E2' });
        } else {
          const q = getEmployerFieldQuestion(missing[0]);
          prevCallStateRef.current = 'E1';
          dispatch({ type: 'SET_CALL_STATE', callState: 'E1' });
          setSystemText(q);
          sayAndListen(q);
        }
        break;
      }
      case 'E1': {
        const currentJob = form.job || {};
        const missingBefore = getMissingJobFields(currentJob);
        const field = missingBefore[0];

        // Extract any entities mentioned, plus assign the targeted missing field directly
        const detectedTrade = detectTrade(raw);
        const detectedCity = detectCity(raw);
        const detectedPay = parseHindiNumber(raw);

        const updatedJob = { ...currentJob };
        if (detectedTrade) updatedJob.trade = detectedTrade;
        if (detectedCity) { updatedJob.city = detectedCity; updatedJob.place = detectedCity; }
        if (detectedPay) updatedJob.pay = detectedPay;

        if (field === 'trade' && !updatedJob.trade) {
          updatedJob.trade = raw.trim();
        } else if (field === 'city' && !updatedJob.city) {
          updatedJob.city = raw.trim();
          updatedJob.place = raw.trim();
        } else if (field === 'pay' && !updatedJob.pay) {
          updatedJob.pay = detectedPay || 700;
        }

        setForm(f => ({ ...f, job: updatedJob }));
        const remaining = getMissingJobFields(updatedJob);
        if (remaining.length > 0) {
          const q = getEmployerFieldQuestion(remaining[0]);
          setSystemText(q);
          sayAndListen(q);
        } else {
          dispatch({ type: 'SET_CALL_STATE', callState: 'E2' });
        }
        break;
      }
      case 'E2': {
        const yn = detectYesNo(raw);
        if (yn === 'yes') {
          const job = form.job || {};
          const newJob = {
            id: generateId('job'),
            employer_id: employer?.id || 'e1',
            trade: job.trade || 'Painter',
            date_time: (() => { const d = new Date(); d.setDate(d.getDate() + 1); d.setHours(9, 0, 0, 0); return d.toISOString(); })(),
            place: job.place || 'Sector 15, Chandigarh',
            pay: job.pay || 700,
            workers_needed: 1,
            status: 'open',
            description: getTradeLabel(job.trade || 'Painter', state.language),
          };
          dispatch({ type: 'POST_JOB', job: newJob });
          setForm(f => ({ ...f, postedJob: newJob }));

          const exactMatches = state.workers.filter(
            w => w.available_today && w.trade === newJob.trade
          );
          const fallbackMatches = exactMatches.length > 0
            ? exactMatches
            : state.workers.filter(w => w.available_today);
          setMatchedWorkers(fallbackMatches);
          dispatch({ type: 'SET_CALL_STATE', callState: 'E3' });
        } else if (yn === 'no') {
          dispatch({ type: 'SET_CALL_STATE', callState: 'E0' });
        } else {
          retry();
        }
        break;
      }
      case 'E4': {
        const yn = detectYesNo(raw);
        if (yn === 'yes') {
          if (!consentAsked) {
            setConsentAsked(true);
            dispatch({ type: 'SET_CALL_STATE', callState: 'E4c' });
          }
        } else {
          retry();
        }
        break;
      }
      case 'E4c': {
        const yn = detectYesNo(raw);
        const consent = yn === 'yes';
        const job = form.postedJob || activeJob;
        if (job) {
          const agreementId = generateId('agr');
          const timeLabel = state.language === 'en' ? 'Tomorrow 9 AM' : state.language === 'hinglish' ? 'Kal subah 9 baje' : 'कल सुबह 9 बजे';
          const terms = {
            work: getTradeLabel(job.trade, state.language),
            place: job.place,
            time: timeLabel,
            rate: job.pay,
          };
          const selectedWorkerId = form.selectedWorkerId || matchedWorkers[0]?.id || 'w1';
          const agreement = {
            id: agreementId,
            job_id: job.id,
            worker_id: selectedWorkerId,
            terms,
            worker_confirmed_at: new Date().toISOString(),
            employer_confirmed_at: new Date().toISOString(),
            recording_consent: consent,
            recording_transcript: consent ? `${terms.work}, ${terms.place}, ${terms.time}, ${terms.rate}` : null,
          };
          dispatch({ type: 'SAVE_AGREEMENT', agreement });
          dispatch({ type: 'SET_ACTIVE_JOB', jobId: job.id });
        }
        dispatch({ type: 'SET_SCREEN', screen: 'agreement' });
        break;
      }
      case 'E6': {
        const yn = detectYesNo(raw);
        if (yn === 'yes') {
          const pmt = state.payments.find(p => p.job_id === activeJob?.id);
          if (pmt) {
            dispatch({ type: 'SAVE_PAYMENT', payment: { ...pmt, state: 'released' } });
            dispatch({ type: 'UPDATE_JOB', job: { ...activeJob, status: 'paid' } });
          }
          dispatch({ type: 'SET_CALL_STATE', callState: 'E7' });
        } else if (yn === 'no') {
          dispatch({
            type: 'ADD_DISPUTE',
            dispute: {
              id: generateId('disp'),
              job_id: activeJob?.id,
              employer_note: state.language === 'en' ? 'Work was not satisfactory.' : 'काम संतोषजनक नहीं था।',
              status: 'open',
              resolution: null,
            },
          });
          if (activeJob) dispatch({ type: 'UPDATE_JOB', job: { ...activeJob, status: 'disputed' } });
          sayOnly(T.payment.disputedSub);
          setTimeout(() => dispatch({ type: 'SET_SCREEN', screen: 'mediator' }), 2000);
        } else {
          retry();
        }
        break;
      }
      case 'E7': {
        if (raw.trim().length > 2 && activeJob) {
          dispatch({
            type: 'ADD_REVIEW',
            review: {
              id: generateId('rev'),
              job_id: activeJob.id,
              worker_id: state.agreements.find(a => a.job_id === activeJob.id)?.worker_id,
              text: raw.trim(),
              created_at: new Date().toISOString(),
            },
          });
        }
        dispatch({ type: 'SET_CALL_STATE', callState: 'DONE' });
        break;
      }
      case 'DONE':
        setTimeout(() => dispatch({ type: 'GO_HOME' }), 2000);
        break;
      default: break;
    }
  }

  function saveWorkerProfile() {
    const id = worker?.id || generateId('w');
    const nameVal = form.name || worker?.name || (state.language === 'en' ? 'Worker' : 'कामगार');
    const tradeVal = form.trade || worker?.trade || 'Painter';
    const cityVal = form.city || worker?.city || 'Chandigarh';
    const rateVal = form.daily_rate || worker?.daily_rate || 700;

    const newWorker = {
      id,
      user_id: state.authUser?.id || null,
      phone: state.authUser?.phone || null,
      name: nameVal,
      nameRoman: nameVal,
      trade: tradeVal,
      tradeHindi: getTradeLabel(tradeVal, 'hi'),
      city: cityVal,
      area: form.area || worker?.area || '',
      daily_rate: rateVal,
      language: speechLang,
      available_today: true,
      voice_profile_text: getWorkerVoiceProfile({ name: nameVal, nameRoman: nameVal, trade: tradeVal, city: cityVal, daily_rate: rateVal }, state.language),
      jobs_done: worker?.jobs_done || 0,
      jobs_on_time: worker?.jobs_on_time || 0,
      created_at: worker?.created_at || new Date().toISOString(),
      photo: null,
    };
    dispatch({ type: 'SAVE_WORKER', worker: newWorker });
  }

  function handleSilence() {
    const sc = silenceCount + 1;
    setSilenceCount(sc);
    if (retryCount >= MAX_RETRIES - 1) {
      dispatch({ type: 'SET_CALL_STATE', callState: 'ERROR' });
      return;
    }
    const msg = state.language === 'en' ? 'I could not hear you. Please speak again or tap below.' : state.language === 'hinglish' ? 'Awaaz nahi aayi. Dobara boliye ya neeche chunein.' : 'मुझे आवाज़ नहीं आई। दोबारा बोलिए या नीचे चुनें।';
    sayAndListen(msg);
    setSystemText(msg);
  }

  function handleVoiceError(err) {
    if (err === 'unsupported') {
      dispatch({ type: 'SET_VOICE_AVAILABLE', available: false });
    } else {
      incRetry();
    }
  }

  function retry() {
    const r = retryCount + 1;
    setRetryCount(r);
    if (r >= MAX_RETRIES) {
      dispatch({ type: 'SET_CALL_STATE', callState: 'ERROR' });
      return;
    }
    const prompt = getPromptForState(callState);
    if (prompt) {
      const prefix = state.language === 'en' ? 'I did not understand. ' : state.language === 'hinglish' ? 'Main samjha nahi. ' : 'मैं समझा नहीं। ';
      sayAndListen(`${prefix}${prompt}`);
      setSystemText(`${prefix}${prompt}`);
    }
  }

  function incRetry() {
    const r = retryCount + 1;
    setRetryCount(r);
    if (r >= MAX_RETRIES) {
      dispatch({ type: 'SET_CALL_STATE', callState: 'ERROR' });
    }
  }

  const handlePollPick = (value, label) => {
    setSelectedPoll(value);
    setUserText(label || value);
    interrupt();
    setTimeout(() => {
      processInput(value, 1.0);
    }, 150);
  };

  const handleTapYes = () => {
    setUserText(T.yes);
    interrupt();
    processInput('yes', 1.0);
  };

  const handleTapNo = () => {
    setUserText(T.no);
    interrupt();
    processInput('no', 1.0);
  };

  const handleRepeat = () => {
    const prompt = getPromptForState(callState);
    if (prompt) {
      sayAndListen(prompt, 0.8);
      setSystemText(prompt);
    }
  };

  const handleKeyboardSubmit = () => {
    if (!keyboardInput.trim()) return;
    setUserText(keyboardInput);
    interrupt();
    processInput(keyboardInput, 1.0);
    setKeyboardInput('');
    setShowKeyboard(false);
  };

  const tradePollOptions = TRADE_KEYS.map(t => ({
    value: t.value,
    emoji: t.emoji,
    label: getTradeLabel(t.value, state.language),
  }));

  const cityPollOptions = CITY_KEYS.map(c => ({
    value: c,
    label: getCityLabel(c, state.language),
  }));

  const fieldPollOptions = [
    { value: 'name', label: state.language === 'en' ? '👤 Name' : state.language === 'hinglish' ? '👤 Naam' : '👤 नाम' },
    { value: 'trade', label: state.language === 'en' ? '🔨 Trade' : state.language === 'hinglish' ? '🔨 Kaam' : '🔨 काम' },
    { value: 'city', label: state.language === 'en' ? '📍 City' : state.language === 'hinglish' ? '📍 Jagah' : '📍 जगह' },
    { value: 'rate', label: state.language === 'en' ? '💰 Rate' : state.language === 'hinglish' ? '💰 Rupaye' : '💰 रुपये' },
  ];

  const pollConfig = (() => {
    if (isWorker && callState === 'W1') return { title: L.pollTrade, options: tradePollOptions };
    if (isWorker && callState === 'W2') return { title: L.pollCity, options: cityPollOptions };
    if (isWorker && callState === 'W3') return { title: L.pollRate, options: RATE_OPTIONS };
    if (isWorker && callState === 'W4b') return { title: L.pollField, options: fieldPollOptions };
    if (isEmployer && callState === 'E0') {
      return { title: L.pollEmpTrade, options: tradePollOptions };
    }
    if (isEmployer && callState === 'E1') {
      const nextField = getMissingJobFields(form.job || {})[0];
      if (nextField === 'trade') return { title: L.pollEmpTrade, options: tradePollOptions };
      if (nextField === 'city') return { title: L.pollCity, options: cityPollOptions };
      if (nextField === 'pay') return { title: L.pollEmpPay, options: RATE_OPTIONS };
    }
    return null;
  })();

  // ── Matching screen (E3) ───────────────────────────────────────────────────
  if (callState === 'E3' && isEmployer) {
    return (
      <div className="flex flex-col min-h-screen bg-[#ece5dd]">
        <div className="bg-[#075e54] text-white px-4 py-4 flex items-center gap-3 shadow">
          <button onClick={() => dispatch({ type: 'GO_HOME' })} className="text-white text-2xl">←</button>
          <div>
            <span className="text-lg font-bold block">{L.matchedTitle(matchedWorkers.length)}</span>
            <span className="text-xs text-emerald-200">{L.matchedSub}</span>
          </div>
        </div>
        <div className="flex flex-col px-4 py-5 gap-3">
          {matchedWorkers.length === 0 ? (
            <div className="bg-white rounded-2xl p-6 text-center text-gray-500">
              <p className="text-4xl mb-2">😔</p>
              <p>{L.noMatch}</p>
            </div>
          ) : (
            matchedWorkers.map((w) => (
              <div key={w.id} className="bg-white rounded-2xl border border-gray-200 p-4 shadow-sm space-y-3">
                <div className="flex items-center gap-3">
                  <div className="w-14 h-14 bg-emerald-100 rounded-full flex items-center justify-center text-3xl">
                    {w.trade === 'Painter' ? '🎨' : w.trade === 'Plumber' ? '🔧' : '👷'}
                  </div>
                  <div className="flex-1">
                    <div className="flex items-center justify-between">
                      <p className="font-bold text-gray-900 text-lg">{getWorkerName(w, state.language)}</p>
                      <span className="bg-emerald-100 text-emerald-800 text-xs font-bold px-2 py-0.5 rounded-full">
                        ₹{w.daily_rate}{T.perDay}
                      </span>
                    </div>
                    <p className="text-gray-600 text-sm">
                      {getTradeLabel(w.trade, state.language)} • {w.area ? `${w.area}, ` : ''}{getCityLabel(w.city, state.language)}
                    </p>
                    <p className="text-xs text-gray-500 mt-0.5">
                      ✅ {w.jobs_done} {T.browse.jobs} • ⏱️ {w.jobs_on_time} {T.browse.onTime}
                    </p>
                  </div>
                </div>

                <div className="grid grid-cols-3 gap-2">
                  <button
                    onClick={() => speak(getWorkerVoiceProfile(w, state.language), { lang: speechLang })}
                    className="bg-orange-50 text-orange-700 border border-orange-200 py-2 rounded-xl text-xs font-bold"
                  >
                    🔊 {T.listen}
                  </button>
                  <button
                    onClick={() => dispatch({ type: 'VIEW_WORKER_PROFILE', workerId: w.id })}
                    className="bg-gray-100 text-gray-800 py-2 rounded-xl text-xs font-bold"
                  >
                    {T.browse.profileBtn}
                  </button>
                  <button
                    onClick={() => {
                      const job = form.postedJob || state.jobs.find(j => j.status === 'open');
                      if (job) dispatch({ type: 'SET_ACTIVE_JOB', jobId: job.id });
                      setForm(f => ({ ...f, selectedWorkerId: w.id }));
                      dispatch({ type: 'SET_CALL_STATE', callState: 'E4' });
                    }}
                    className="bg-[#075e54] text-white py-2 rounded-xl text-xs font-bold"
                  >
                    {L.chooseAndPay}
                  </button>
                </div>
              </div>
            ))
          )}
          <button onClick={() => dispatch({ type: 'GO_HOME' })} className="text-[#075e54] underline text-sm text-center mt-2">
            {T.backHome}
          </button>
        </div>
      </div>
    );
  }

  const statusLabel = {
    [MIC_STATE.IDLE]: L.idle,
    [MIC_STATE.LISTENING]: L.listening,
    [MIC_STATE.THINKING]: L.thinking,
    [MIC_STATE.SPEAKING]: L.speaking,
  }[micState];

  return (
    <div className="flex flex-col min-h-screen bg-gradient-to-b from-[#075e54] via-[#0b141a] to-[#0b141a] text-white relative">
      {!isOnline && (
        <div className="bg-yellow-500 text-black text-center text-xs py-1.5 px-4 font-bold">
          {L.offline}
        </div>
      )}

      {(!supported || state.micPermissionDenied) && (
        <div className="bg-red-700/90 text-white text-center text-xs py-1.5 px-4">
          {L.micDenied}
        </div>
      )}

      {toast && (
        <div className="fixed top-4 left-1/2 -translate-x-1/2 z-50 bg-white text-gray-800 rounded-2xl shadow-lg px-5 py-2.5 text-sm font-bold max-w-xs text-center">
          {toast}
        </div>
      )}

      {/* WhatsApp Top Bar */}
      <div className="px-4 pt-4 pb-2 flex items-center justify-between">
        <button
          onClick={() => { interrupt(); dispatch({ type: 'GO_HOME' }); }}
          className="w-9 h-9 rounded-full bg-white/10 flex items-center justify-center text-lg"
        >
          ⌄
        </button>
        <div className="text-center">
          <p className="text-[11px] text-emerald-200/80 flex items-center justify-center gap-1">
            <span>🔒</span> End-to-end encrypted
          </p>
          <p className="text-base font-bold leading-tight">
            {isWorker ? L.callerWorker : L.callerEmployer}
          </p>
          <p className="text-xs text-emerald-300 font-mono">{formattedTimer}</p>
        </div>
        <button
          onClick={() => setShowAiModal(true)}
          title="Groq AI Settings"
          className={`px-2.5 h-9 rounded-full flex items-center justify-center text-xs font-bold border transition-all ${
            aiActive
              ? 'bg-emerald-500/20 border-emerald-400 text-emerald-200'
              : 'bg-white/10 border-white/10 text-gray-300'
          }`}
        >
          🤖 AI
        </button>
      </div>

      {showAiModal && (
        <div className="fixed inset-0 z-50 bg-black/70 flex items-center justify-center px-5">
          <div className="w-full max-w-sm bg-[#1f2c34] border border-white/15 rounded-2xl p-5 space-y-3 text-white shadow-2xl">
            <h3 className="text-base font-bold">🤖 Groq AI Voice Assistant</h3>
            <p className="text-xs text-gray-300">
              {state.language === 'en'
                ? 'Paste your Groq API key for natural AI-powered call replies (optional).'
                : state.language === 'hinglish'
                ? 'Natural AI call ke liye apna Groq API key daalein (optional).'
                : 'बेहतर AI बातचीत के लिए अपनी Groq API key डालें (ऐच्छिक)।'}
            </p>
            <input
              type="password"
              value={groqKeyInput}
              onChange={e => setGroqKeyInput(e.target.value)}
              placeholder="gsk_..."
              className="w-full bg-[#111b21] border border-white/15 rounded-xl px-3 py-2 text-sm text-white outline-none"
            />
            <div className="flex gap-2 justify-end pt-1">
              <button
                onClick={() => setShowAiModal(false)}
                className="px-3 py-1.5 rounded-xl bg-white/10 text-xs font-bold"
              >
                {state.language === 'en' ? 'Cancel' : 'बंद करें'}
              </button>
              <button
                onClick={() => {
                  setGroqApiKey(groqKeyInput);
                  setAiActive(Boolean(groqKeyInput.trim()));
                  setShowAiModal(false);
                  showToast(groqKeyInput.trim() ? '🤖 Groq AI enabled!' : 'Groq AI disabled');
                }}
                className="px-4 py-1.5 rounded-xl bg-emerald-500 text-xs font-bold text-white"
              >
                {state.language === 'en' ? 'Save' : 'सेव करें'}
              </button>
            </div>
          </div>
        </div>
      )}

      {/* Center */}
      <div className="flex-1 flex flex-col items-center justify-start px-4 pt-3 pb-2 overflow-y-auto gap-3">
        <div className="relative my-1">
          {(micState === MIC_STATE.LISTENING || micState === MIC_STATE.SPEAKING) && (
            <span className="animate-ping absolute inset-0 rounded-full bg-emerald-400/40" />
          )}
          <button
            onClick={() => {
              if (micState === MIC_STATE.IDLE) startListening();
              else if (micState === MIC_STATE.LISTENING) stopListening();
            }}
            className={`relative w-24 h-24 rounded-full text-4xl flex items-center justify-center shadow-2xl border-4 transition-all active:scale-90 ${
              micState === MIC_STATE.LISTENING ? 'bg-emerald-500 border-emerald-300'
                : micState === MIC_STATE.SPEAKING ? 'bg-teal-600 border-teal-300'
                : micState === MIC_STATE.THINKING ? 'bg-blue-600 border-blue-300'
                : 'bg-[#1f2c34] border-white/20'
            }`}
          >
            {micState === MIC_STATE.THINKING ? '💭' : micState === MIC_STATE.SPEAKING ? '🔊' : '🎙️'}
          </button>
        </div>
        <p className="text-xs text-emerald-300 font-medium">{statusLabel}</p>

        <div className="w-full bg-[#1f2c34]/95 border border-white/10 rounded-2xl p-4 shadow-lg">
          <p className="text-white text-2xl leading-snug font-semibold text-center">{systemText}</p>
        </div>

        {userText && (
          <div className="w-full bg-[#005c4b] rounded-xl px-3.5 py-2 flex items-center justify-between gap-2 shadow">
            <p className="text-sm text-emerald-50 truncate">{L.youSaid}: "{userText}"</p>
            <button onClick={() => setShowKeyboard(true)} className="text-xs text-emerald-200">✏️</button>
          </div>
        )}
        {confidence !== null && confidence < CONFIDENCE_THRESHOLD && (
          <p className="text-yellow-300 text-xs">{L.unclear}</p>
        )}

        {pollConfig && (
          <div className="w-full bg-[#111b21]/90 border border-emerald-500/30 rounded-2xl p-3 space-y-2">
            <p className="text-xs font-bold text-emerald-300 px-1">📊 {pollConfig.title}</p>
            <div className="grid grid-cols-2 gap-2">
              {pollConfig.options.map(opt => {
                const isSelected = selectedPoll === opt.value;
                return (
                  <button
                    key={opt.value}
                    onClick={() => handlePollPick(opt.value, opt.label)}
                    className={`flex items-center gap-2 px-3 py-2.5 rounded-xl text-left text-sm font-bold border transition-all active:scale-95 ${
                      isSelected
                        ? 'bg-emerald-600 border-emerald-300 text-white'
                        : 'bg-[#1f2c34] hover:bg-[#2a3942] border-white/10 text-gray-100'
                    }`}
                  >
                    <span className={`w-4 h-4 rounded-full border-2 flex items-center justify-center shrink-0 ${
                      isSelected ? 'border-white bg-white' : 'border-emerald-400'
                    }`}>
                      {isSelected && <span className="w-2 h-2 rounded-full bg-emerald-600" />}
                    </span>
                    <span className="truncate">{opt.emoji ? `${opt.emoji} ` : ''}{opt.label}</span>
                  </button>
                );
              })}
            </div>
          </div>
        )}
      </div>

      {showKeyboard && (
        <div className="px-4 pb-2">
          <div className="bg-[#1f2c34] rounded-2xl p-2.5 flex gap-2 border border-white/15">
            <input
              type="text"
              value={keyboardInput}
              onChange={e => setKeyboardInput(e.target.value)}
              onKeyDown={e => e.key === 'Enter' && handleKeyboardSubmit()}
              placeholder={L.typePlaceholder}
              className="flex-1 bg-[#111b21] text-white rounded-xl px-3 py-2 text-base outline-none"
              autoFocus
            />
            <button onClick={handleKeyboardSubmit} className="bg-emerald-500 text-white rounded-xl px-4 py-2 font-bold">
              {L.send}
            </button>
          </div>
        </div>
      )}

      <div className="px-4 pb-2 grid grid-cols-2 gap-3">
        <button
          onClick={handleTapYes}
          className="bg-emerald-600 hover:bg-emerald-700 active:scale-95 text-white rounded-2xl py-3.5 font-bold text-xl shadow-lg transition-all"
        >
          {T.yes}
        </button>
        <button
          onClick={handleTapNo}
          className="bg-red-600/90 hover:bg-red-700 active:scale-95 text-white rounded-2xl py-3.5 font-bold text-xl shadow-lg transition-all"
        >
          {T.no}
        </button>
      </div>

      <div className="px-4 pb-5 pt-1">
        <div className="bg-[#1f2c34] rounded-3xl py-3 px-4 flex items-center justify-around shadow-2xl border border-white/10">
          <button
            onClick={handleRepeat}
            className="w-12 h-12 rounded-full bg-white/10 hover:bg-white/20 flex items-center justify-center text-lg"
          >
            🔊
          </button>

          <button
            onClick={() => {
              if (muted) { setMuted(false); startListening(); }
              else { setMuted(true); stopListening(); }
            }}
            className={`w-12 h-12 rounded-full flex items-center justify-center text-lg ${
              muted ? 'bg-white text-gray-900' : 'bg-white/10 hover:bg-white/20 text-white'
            }`}
          >
            {muted ? '🔇' : '🎙️'}
          </button>

          <button
            onClick={() => setShowKeyboard(v => !v)}
            className={`w-12 h-12 rounded-full flex items-center justify-center text-lg ${
              showKeyboard ? 'bg-emerald-500 text-white' : 'bg-white/10 hover:bg-white/20 text-white'
            }`}
          >
            ⌨️
          </button>

          <button
            onClick={() => { interrupt(); dispatch({ type: 'GO_HOME' }); }}
            className="w-14 h-12 rounded-full bg-red-600 hover:bg-red-700 active:scale-90 flex items-center justify-center text-xl shadow-lg"
          >
            📵
          </button>
        </div>
      </div>
    </div>
  );
}

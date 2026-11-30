// LoginScreen — Fake phone number + OTP (000) login + auto-call or manual call

import React, { useState, useEffect } from 'react';
import { useStore, generateId } from '../store/appStore';
import { api } from '../utils/api';
import { useT, getWorkerName } from '../utils/i18n';

export default function LoginScreen() {
  const { state, dispatch } = useStore();
  const T = useT(state.language);
  const L = T.login;

  const [role, setRole] = useState(state.currentRole || 'worker');
  const [name, setName] = useState('');
  const [phone, setPhone] = useState('');
  const [step, setStep] = useState('phone'); // 'phone' | 'otp' | 'ready'
  const [otp, setOtp] = useState('');
  const [error, setError] = useState('');
  const [loading, setLoading] = useState(false);
  const [countdown, setCountdown] = useState(3);
  const [loggedAccount, setLoggedAccount] = useState(null);

  useEffect(() => {
    if (step !== 'ready' || !loggedAccount) return;
    if (loggedAccount.role === 'worker' && !loggedAccount.worker) {
      if (countdown <= 0) {
        dispatch({
          type: 'TRIGGER_INCOMING_CALL',
          payload: {
            callerName: T.incoming.callerName,
            callerSubtitle: T.incoming.callerSub,
            targetRole: 'worker',
            targetCallState: 'W0',
            ringSpeech: T.incoming.ringSpeech,
          },
        });
        return;
      }
      const t = setTimeout(() => setCountdown(c => c - 1), 1000);
      return () => clearTimeout(t);
    }
  }, [step, countdown, loggedAccount, dispatch, T]);

  const handleSendOtp = async (e) => {
    e.preventDefault();
    setError('');
    const digits = phone.replace(/\D/g, '');
    if (digits.length < 6) {
      setError(L.errPhone);
      return;
    }
    setLoading(true);
    try {
      await api.sendOtp(digits);
      setStep('otp');
    } catch (err) {
      setError(err.message);
    } finally {
      setLoading(false);
    }
  };

  const handleVerifyOtp = async (e) => {
    e.preventDefault();
    setError('');
    if (otp.trim() !== '000') {
      setError(L.errOtp);
      return;
    }
    setLoading(true);
    const digits = phone.replace(/\D/g, '');
    try {
      let res = await api.verifyOtp(digits, otp.trim(), role);
      if (!res) {
        const existingWorker = state.workers.find(w => w.phone === digits) || null;
        const existingEmployer = state.employers.find(emp => emp.phone === digits) || null;
        const userId = generateId('u');
        const displayName = name.trim() || existingWorker?.name || existingEmployer?.name || (role === 'worker' ? 'Worker' : 'Employer');
        const employerObj = role === 'employer'
          ? (existingEmployer || { id: generateId('e'), user_id: userId, phone: digits, name: displayName, nameRoman: displayName, city: 'Chandigarh' })
          : null;
        res = {
          user: { id: userId, phone: digits, name: displayName, role },
          isNew: role === 'worker' ? !existingWorker : !existingEmployer,
          worker: existingWorker,
          employer: employerObj,
        };
      } else {
        const displayName = name.trim() || res.worker?.name || res.employer?.name || res.user?.name || (role === 'worker' ? 'Worker' : 'Employer');
        res = {
          ...res,
          user: { ...res.user, name: displayName },
          employer: res.employer || (role === 'employer'
            ? { id: generateId('e'), user_id: res.user.id, phone: digits, name: displayName, nameRoman: displayName, city: 'Chandigarh' }
            : null),
        };
      }
      dispatch({ type: 'SET_AUTH', user: res.user, worker: res.worker, employer: res.employer });
      setLoggedAccount({ ...res, role });
      setCountdown(3);
      setStep('ready');
    } catch (err) {
      setError(err.message);
    } finally {
      setLoading(false);
    }
  };

  const startCallNow = () => {
    if (role === 'worker') {
      dispatch({ type: 'SET_ROLE', role: 'worker', screen: 'call', callState: 'W0' });
    } else if (role === 'employer') {
      dispatch({ type: 'SET_ROLE', role: 'employer', screen: 'call', callState: 'E0' });
    } else {
      dispatch({ type: 'SET_ROLE', role: 'mediator', screen: 'mediator', callState: null });
    }
  };

  return (
    <div className="flex flex-col min-h-screen bg-gradient-to-b from-[#075e54] via-[#0b141a] to-[#0b141a] text-white">
      <div className="flex items-center gap-3 px-4 pt-5 pb-3">
        <button
          onClick={() => dispatch({ type: 'GO_HOME' })}
          className="text-white/80 hover:text-white text-2xl"
        >
          ←
        </button>
        <div>
          <h1 className="text-lg font-bold">{L.title}</h1>
          <p className="text-xs text-emerald-300">{L.sub}</p>
        </div>
      </div>

      <div className="flex-1 flex flex-col justify-center px-6 pb-10">
        {step === 'phone' && (
          <form onSubmit={handleSendOtp} className="bg-[#1f2c34] rounded-3xl p-6 shadow-2xl border border-white/10 space-y-5">
            <div className="text-center">
              <div className="text-4xl mb-2">📱</div>
              <h2 className="text-xl font-bold">{L.enterPhone}</h2>
              <p className="text-xs text-gray-400 mt-1">{L.phoneHint}</p>
            </div>

            <div className="grid grid-cols-2 gap-2">
              <button
                type="button"
                onClick={() => setRole('worker')}
                className={`py-3 rounded-xl font-bold text-sm border transition-all ${
                  role === 'worker'
                    ? 'bg-emerald-600 border-emerald-400 text-white'
                    : 'bg-[#111b21] border-white/10 text-gray-300'
                }`}
              >
                {L.workerRole}
              </button>
              <button
                type="button"
                onClick={() => setRole('employer')}
                className={`py-3 rounded-xl font-bold text-sm border transition-all ${
                  role === 'employer'
                    ? 'bg-blue-600 border-blue-400 text-white'
                    : 'bg-[#111b21] border-white/10 text-gray-300'
                }`}
              >
                {L.employerRole}
              </button>
            </div>

            <div>
              <label className="text-xs text-gray-400 block mb-1">
                {state.language === 'en' ? 'Your Name' : state.language === 'hinglish' ? 'Aapka Naam' : 'आपका नाम'}
              </label>
              <input
                type="text"
                value={name}
                onChange={e => setName(e.target.value)}
                placeholder={state.language === 'en' ? 'e.g. Satyendra / Meena' : state.language === 'hinglish' ? 'jaise: Satyendra / Meena' : 'जैसे: सत्येंद्र / मीना'}
                className="w-full bg-[#111b21] rounded-xl border border-white/15 px-3 py-3 text-white text-base outline-none mb-3"
              />
              <label className="text-xs text-gray-400 block mb-1">{L.phoneLabel}</label>
              <div className="flex items-center bg-[#111b21] rounded-xl border border-white/15 px-3 py-3">
                <span className="text-gray-400 mr-2 font-bold">+91</span>
                <input
                  type="tel"
                  value={phone}
                  onChange={e => setPhone(e.target.value)}
                  placeholder="9876543210"
                  className="bg-transparent text-white text-lg w-full outline-none"
                  autoFocus
                />
              </div>
            </div>

            {error && <p className="text-red-400 text-sm text-center">{error}</p>}

            <button
              type="submit"
              disabled={loading}
              className="w-full bg-emerald-500 hover:bg-emerald-600 active:scale-95 text-white font-bold text-lg py-4 rounded-2xl shadow-lg transition-all"
            >
              {loading ? L.sending : L.sendOtp}
            </button>
          </form>
        )}

        {step === 'otp' && (
          <form onSubmit={handleVerifyOtp} className="bg-[#1f2c34] rounded-3xl p-6 shadow-2xl border border-white/10 space-y-5">
            <div className="text-center">
              <div className="text-4xl mb-2">🔐</div>
              <h2 className="text-xl font-bold">{L.enterOtp}</h2>
              <p className="text-sm text-emerald-300 mt-1">+91 {phone}</p>
              <div className="mt-2 inline-block bg-emerald-900/60 border border-emerald-500/40 rounded-full px-3 py-1 text-xs text-emerald-200">
                {L.demoOtpBadge}
              </div>
            </div>

            <div className="flex gap-2">
              <input
                type="text"
                inputMode="numeric"
                maxLength={6}
                value={otp}
                onChange={e => setOtp(e.target.value)}
                placeholder="000"
                className="flex-1 bg-[#111b21] text-white text-center text-2xl tracking-[0.4em] font-bold rounded-xl border border-white/15 py-3 outline-none"
                autoFocus
              />
              <button
                type="button"
                onClick={() => setOtp('000')}
                className="bg-[#2a3942] hover:bg-[#374854] text-emerald-300 px-3 rounded-xl text-xs font-bold"
              >
                {L.autoFill}
              </button>
            </div>

            {error && <p className="text-red-400 text-sm text-center">{error}</p>}

            <button
              type="submit"
              disabled={loading}
              className="w-full bg-emerald-500 hover:bg-emerald-600 active:scale-95 text-white font-bold text-lg py-4 rounded-2xl shadow-lg transition-all"
            >
              {loading ? L.verifying : L.verify}
            </button>

            <button
              type="button"
              onClick={() => setStep('phone')}
              className="w-full text-gray-400 text-xs underline"
            >
              {L.changePhone}
            </button>
          </form>
        )}

        {step === 'ready' && loggedAccount && (
          <div className="bg-[#1f2c34] rounded-3xl p-6 shadow-2xl border border-white/10 space-y-5 text-center">
            <div className="text-5xl">✅</div>
            <h2 className="text-2xl font-bold text-emerald-300">{L.created}</h2>
            <p className="text-sm text-gray-300">+91 {loggedAccount.user.phone}</p>

            {role === 'worker' && !loggedAccount.worker ? (
              <>
                <div className="bg-[#111b21] rounded-2xl p-4 border border-emerald-500/30">
                  <p className="text-emerald-300 font-bold text-base animate-pulse">
                    📞 {L.countdown(countdown)}
                  </p>
                  <p className="text-xs text-gray-400 mt-1">{L.countdownSub}</p>
                </div>

                <button
                  onClick={startCallNow}
                  className="w-full bg-emerald-500 hover:bg-emerald-600 active:scale-95 text-white font-bold text-lg py-4 rounded-2xl shadow-lg flex items-center justify-center gap-2 transition-all"
                >
                  <span>📞</span> {L.callNow}
                </button>
              </>
            ) : role === 'worker' && loggedAccount.worker ? (
              <div className="space-y-3">
                <p className="text-sm text-gray-300">
                  {L.alreadyHave} <strong>{getWorkerName(loggedAccount.worker, state.language)}</strong>
                </p>
                <button
                  onClick={() => dispatch({ type: 'SET_SCREEN', screen: 'profile' })}
                  className="w-full bg-emerald-500 text-white font-bold text-lg py-4 rounded-2xl"
                >
                  {L.viewProfile}
                </button>
                <button
                  onClick={startCallNow}
                  className="w-full bg-[#2a3942] text-white font-bold py-3 rounded-2xl text-sm"
                >
                  {L.callUpdate}
                </button>
              </div>
            ) : (
              <div className="space-y-3">
                <button
                  onClick={() => dispatch({ type: 'SET_SCREEN', screen: 'home' })}
                  className="w-full bg-emerald-500 text-white font-bold text-lg py-4 rounded-2xl"
                >
                  🏠 {state.language === 'en' ? 'Go to Customer Home' : state.language === 'hinglish' ? 'Home par Jaayein' : 'होम पर जाएँ'}
                </button>
                <button
                  onClick={() => dispatch({ type: 'SET_SCREEN', screen: 'profile' })}
                  className="w-full bg-[#2a3942] text-white font-bold text-base py-3.5 rounded-2xl"
                >
                  {L.viewProfile}
                </button>
                <button
                  onClick={startCallNow}
                  className="w-full bg-blue-600 text-white font-bold text-base py-3.5 rounded-2xl"
                >
                  {L.callPostJob}
                </button>
              </div>
            )}
          </div>
        )}
      </div>
    </div>
  );
}

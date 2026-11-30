// App-wide state store using React context + Postgres API sync + localStorage fallback

import React, { createContext, useContext, useReducer, useEffect } from 'react';
import { seedWorkers, seedEmployers, seedJobs, seedReviews } from '../data/seedData';
import { api } from '../utils/api';

const STORAGE_KEY = 'kaampukar_v2';
const TAB_SESSION_KEY = 'kaampukar_tab_v2';

function loadSharedState() {
  try {
    const raw = localStorage.getItem(STORAGE_KEY);
    if (raw) return JSON.parse(raw);
  } catch (e) {}
  return null;
}

function loadTabSession() {
  try {
    const raw = sessionStorage.getItem(TAB_SESSION_KEY);
    if (raw) return JSON.parse(raw);
  } catch (e) {}
  return null;
}

function saveState(state) {
  try {
    const shared = {
      workers: state.workers,
      employers: state.employers,
      jobs: state.jobs,
      agreements: state.agreements,
      payments: state.payments,
      reviews: state.reviews,
      disputes: state.disputes,
      callbackRequests: state.callbackRequests,
    };
    localStorage.setItem(STORAGE_KEY, JSON.stringify(shared));

    const tabSession = {
      authUser: state.authUser,
      currentRole: state.currentRole,
      currentWorkerId: state.currentWorkerId,
      currentEmployerId: state.currentEmployerId,
      viewedWorkerId: state.viewedWorkerId,
      language: state.language,
      screen: state.screen,
      callState: state.callState,
      callDraft: state.callDraft,
      activeJobId: state.activeJobId,
    };
    sessionStorage.setItem(TAB_SESSION_KEY, JSON.stringify(tabSession));
  } catch (e) {}
}

export function buildInitialState() {
  const shared = loadSharedState();
  const tab = loadTabSession();

  return {
    // Per-tab Auth & Session
    authUser: tab?.authUser || null, // { id, phone, name, role }
    currentRole: tab?.currentRole || null, // 'worker' | 'employer' | 'mediator'
    currentWorkerId: tab?.currentWorkerId || null,
    currentEmployerId: tab?.currentEmployerId || null,
    viewedWorkerId: tab?.viewedWorkerId || null,
    language: tab?.language || 'hi', // 'hi' | 'hinglish' | 'en'
    dbConnected: false,

    // Shared Data across tabs
    workers: shared?.workers?.length ? shared.workers : seedWorkers,
    employers: shared?.employers?.length ? shared.employers : seedEmployers,
    jobs: shared?.jobs?.length ? shared.jobs : seedJobs,
    agreements: shared?.agreements || [],
    payments: shared?.payments || [],
    reviews: shared?.reviews?.length ? shared.reviews : seedReviews,
    disputes: shared?.disputes || [],
    callbackRequests: shared?.callbackRequests || [],

    // Per-tab UI state
    screen: tab?.screen || 'home',
    callState: tab?.callState || null,
    callDraft: tab?.callDraft || {},
    incomingCall: null,
    voiceAvailable: true,
    micPermissionDenied: false,
    isOnline: navigator.onLine,
    offlineQueue: [],
    activeJobId: tab?.activeJobId || null,
  };
}

const initialState = buildInitialState();

function reducer(state, action) {
  let next;
  switch (action.type) {
    case 'HYDRATE_FROM_DB':
      next = {
        ...state,
        dbConnected: true,
        workers: action.data.workers?.length ? action.data.workers : state.workers,
        employers: action.data.employers?.length ? action.data.employers : state.employers,
        jobs: action.data.jobs?.length ? action.data.jobs : state.jobs,
        agreements: action.data.agreements || state.agreements,
        payments: action.data.payments || state.payments,
        reviews: action.data.reviews?.length ? action.data.reviews : state.reviews,
        disputes: action.data.disputes || state.disputes,
      };
      break;
    case 'SET_DB_CONNECTED':
      next = { ...state, dbConnected: action.connected };
      break;
    case 'SYNC_SHARED_DATA':
      return {
        ...state,
        workers: action.data.workers || state.workers,
        employers: action.data.employers || state.employers,
        jobs: action.data.jobs || state.jobs,
        agreements: action.data.agreements || state.agreements,
        payments: action.data.payments || state.payments,
        reviews: action.data.reviews || state.reviews,
        disputes: action.data.disputes || state.disputes,
        callbackRequests: action.data.callbackRequests || state.callbackRequests,
      };
    case 'SET_AUTH':
      next = {
        ...state,
        authUser: action.user,
        currentRole: action.user?.role || state.currentRole,
        currentWorkerId: action.worker?.id || state.currentWorkerId,
        currentEmployerId: action.employer?.id || state.currentEmployerId,
        callDraft: action.user?.name ? { ...(state.callDraft || {}), name: action.user.name } : state.callDraft,
        workers: action.worker
          ? (state.workers.some(w => w.id === action.worker.id)
              ? state.workers.map(w => w.id === action.worker.id ? action.worker : w)
              : [action.worker, ...state.workers])
          : state.workers,
        employers: action.employer
          ? (state.employers.some(e => e.id === action.employer.id)
              ? state.employers.map(e => e.id === action.employer.id ? action.employer : e)
              : [action.employer, ...state.employers])
          : state.employers,
      };
      break;
    case 'LOGOUT':
      next = {
        ...state,
        authUser: null,
        currentRole: null,
        currentWorkerId: null,
        currentEmployerId: null,
        screen: 'home',
        callState: null,
      };
      break;
    case 'SET_ROLE':
      next = {
        ...state,
        currentRole: action.role,
        screen: action.screen || (action.role === 'mediator' ? 'mediator' : 'call'),
        callState: action.callState ?? (action.role === 'worker' ? 'W0' : action.role === 'employer' ? 'E0' : null),
        callDraft: (action.callState === 'W0' || action.callState === 'E0') ? {} : (state.callDraft || {}),
      };
      break;
    case 'SET_CALL_DRAFT':
      next = { ...state, callDraft: { ...(state.callDraft || {}), ...action.patch } };
      break;
    case 'CLEAR_CALL_DRAFT':
      next = { ...state, callDraft: {} };
      break;
    case 'SET_SCREEN':
      next = { ...state, screen: action.screen };
      break;
    case 'SET_CALL_STATE':
      next = { ...state, callState: action.callState };
      break;
    case 'TRIGGER_INCOMING_CALL':
      next = { ...state, incomingCall: action.payload };
      break;
    case 'DISMISS_INCOMING_CALL':
      next = { ...state, incomingCall: null };
      break;
    case 'ANSWER_INCOMING_CALL':
      next = {
        ...state,
        currentRole: state.incomingCall?.targetRole || state.currentRole,
        callState: state.incomingCall?.targetCallState || 'W0',
        screen: 'call',
        incomingCall: null,
      };
      break;
    case 'VIEW_WORKER_PROFILE':
      next = { ...state, viewedWorkerId: action.workerId, screen: 'profile' };
      break;
    case 'SET_LANGUAGE':
      next = { ...state, language: action.language };
      break;
    case 'SAVE_WORKER':
      next = {
        ...state,
        workers: state.workers.some(w => w.id === action.worker.id)
          ? state.workers.map(w => w.id === action.worker.id ? action.worker : w)
          : [action.worker, ...state.workers],
        currentWorkerId: action.isSelf === false ? state.currentWorkerId : action.worker.id,
      };
      api.saveWorker(action.worker).catch(() => {});
      break;
    case 'SET_CURRENT_WORKER':
      next = { ...state, currentWorkerId: action.id };
      break;
    case 'SET_CURRENT_EMPLOYER':
      next = { ...state, currentEmployerId: action.id };
      break;
    case 'SAVE_EMPLOYER':
      next = {
        ...state,
        employers: state.employers.some(e => e.id === action.employer.id)
          ? state.employers.map(e => e.id === action.employer.id ? action.employer : e)
          : [action.employer, ...state.employers],
        currentEmployerId: action.employer.id,
      };
      break;
    case 'POST_JOB':
      next = { ...state, jobs: [action.job, ...state.jobs], activeJobId: action.job.id };
      api.postJob(action.job).catch(() => {});
      break;
    case 'UPDATE_JOB':
      next = { ...state, jobs: state.jobs.map(j => j.id === action.job.id ? action.job : j) };
      api.updateJobStatus(action.job.id, action.job.status).catch(() => {});
      break;
    case 'SAVE_AGREEMENT':
      next = {
        ...state,
        agreements: [...state.agreements.filter(a => a.id !== action.agreement.id), action.agreement],
      };
      api.saveAgreement(action.agreement, action.payment || null).catch(() => {});
      break;
    case 'SAVE_PAYMENT':
      next = {
        ...state,
        payments: [...state.payments.filter(p => p.id !== action.payment.id), action.payment],
      };
      if (action.payment.state === 'released') {
        api.releasePayment(action.payment.id).catch(() => api.savePayment(action.payment).catch(() => {}));
      } else {
        api.savePayment(action.payment).catch(() => {});
      }
      break;
    case 'ADD_REVIEW':
      next = { ...state, reviews: [action.review, ...state.reviews] };
      api.addReview(action.review).catch(() => {});
      break;
    case 'ADD_DISPUTE':
      next = { ...state, disputes: [action.dispute, ...state.disputes] };
      api.addDispute(action.dispute).catch(() => {});
      break;
    case 'UPDATE_DISPUTE':
      next = { ...state, disputes: state.disputes.map(d => d.id === action.dispute.id ? action.dispute : d) };
      if (action.dispute.status === 'resolved') {
        api.resolveDispute(action.dispute.id, action.dispute.resolution).catch(() => {});
      }
      break;
    case 'ADD_CALLBACK':
      next = { ...state, callbackRequests: [...state.callbackRequests, action.request] };
      api.addCallback(action.request).catch(() => {});
      break;
    case 'SET_VOICE_AVAILABLE':
      next = { ...state, voiceAvailable: action.available };
      break;
    case 'SET_MIC_DENIED':
      next = { ...state, micPermissionDenied: action.denied };
      break;
    case 'SET_ONLINE':
      next = { ...state, isOnline: action.online };
      break;
    case 'SET_ACTIVE_JOB':
      next = { ...state, activeJobId: action.jobId };
      break;
    case 'UPDATE_WORKER_AVAILABILITY': {
      const target = state.workers.find(w => w.id === action.workerId);
      const updated = target ? { ...target, available_today: action.available } : null;
      next = {
        ...state,
        workers: state.workers.map(w =>
          w.id === action.workerId ? { ...w, available_today: action.available } : w
        ),
      };
      if (updated) api.saveWorker(updated).catch(() => {});
      break;
    }
    case 'RESET':
      localStorage.removeItem(STORAGE_KEY);
      next = buildInitialState();
      break;
    case 'GO_HOME':
      next = { ...state, screen: 'home', callState: null, callDraft: {}, viewedWorkerId: null };
      break;
    default:
      return state;
  }
  saveState(next);
  return next;
}

const StoreContext = createContext(null);

export function StoreProvider({ children }) {
  const [state, dispatch] = useReducer(reducer, initialState);

  useEffect(() => {
    const handleOnline = () => dispatch({ type: 'SET_ONLINE', online: true });
    const handleOffline = () => dispatch({ type: 'SET_ONLINE', online: false });
    const handleStorage = (e) => {
      if (e.key === STORAGE_KEY && e.newValue) {
        try {
          dispatch({ type: 'SYNC_SHARED_DATA', data: JSON.parse(e.newValue) });
        } catch {}
      }
    };
    window.addEventListener('online', handleOnline);
    window.addEventListener('offline', handleOffline);
    window.addEventListener('storage', handleStorage);

    // Hydrate from PostgreSQL backend if available
    api.fetchState().then((data) => {
      if (data) {
        dispatch({ type: 'HYDRATE_FROM_DB', data });
      }
    }).catch(() => {});

    return () => {
      window.removeEventListener('online', handleOnline);
      window.removeEventListener('offline', handleOffline);
      window.removeEventListener('storage', handleStorage);
    };
  }, []);

  return (
    <StoreContext.Provider value={{ state, dispatch }}>
      {children}
    </StoreContext.Provider>
  );
}

export function useStore() {
  const ctx = useContext(StoreContext);
  if (!ctx) throw new Error('useStore must be used inside StoreProvider');
  return ctx;
}

export function useCurrentWorker() {
  const { state } = useStore();
  const targetId = state.viewedWorkerId || state.currentWorkerId;
  return state.workers.find(w => w.id === targetId) || null;
}

export function useCurrentEmployer() {
  const { state } = useStore();
  return state.employers.find(e => e.id === state.currentEmployerId) || null;
}

export function useActiveJob() {
  const { state } = useStore();
  return state.jobs.find(j => j.id === state.activeJobId) || null;
}

export function generateId(prefix = 'id') {
  return `${prefix}_${Date.now()}_${Math.random().toString(36).slice(2, 7)}`;
}

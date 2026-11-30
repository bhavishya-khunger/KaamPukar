// JobCard — standalone job listing card (used in matching and browse)

import React from 'react';
import { useStore } from '../store/appStore';
import { speak } from '../utils/voiceEngine';

export default function JobCard({ job, onAccept, onDecline, showButtons = true }) {
  const { state } = useStore();
  const employer = job ? state.employers.find(e => e.id === job.employer_id) : null;

  if (!job) return null;

  const dateLabel = (() => {
    if (!job.date_time) return 'कल';
    const d = new Date(job.date_time);
    const now = new Date();
    const diff = Math.round((d - now) / (1000 * 60 * 60 * 24));
    if (diff === 0) return 'आज';
    if (diff === 1) return 'कल';
    return d.toLocaleDateString('hi-IN');
  })();

  const timeLabel = (() => {
    if (!job.date_time) return 'सुबह 9 बजे';
    const d = new Date(job.date_time);
    return d.toLocaleTimeString('hi-IN', { hour: '2-digit', minute: '2-digit' });
  })();

  const tradeEmoji = {
    Painter: '🎨', Plumber: '🔧', Electrician: '⚡',
    Mason: '🧱', Helper: '💪', 'Domestic Worker': '🏠', Driver: '🚗',
  }[job.trade] || '🔨';

  const statusColors = {
    open: 'bg-green-100 text-green-700 border-green-300',
    offered: 'bg-yellow-100 text-yellow-700 border-yellow-300',
    agreed: 'bg-blue-100 text-blue-700 border-blue-300',
    in_progress: 'bg-orange-100 text-orange-700 border-orange-300',
    worker_done: 'bg-purple-100 text-purple-700 border-purple-300',
    paid: 'bg-green-200 text-green-800 border-green-400',
    disputed: 'bg-red-100 text-red-700 border-red-300',
    cancelled: 'bg-gray-100 text-gray-500 border-gray-300',
  };

  const statusLabels = {
    open: 'खुला', offered: 'ऑफर दिया', agreed: 'सहमत',
    in_progress: 'चल रहा है', worker_done: 'कामगार पूरा', paid: 'भुगतान हो गया',
    disputed: 'विवाद में', cancelled: 'रद्द',
  };

  const announceJob = () => {
    speak(`${dateLabel} ${timeLabel}, ${job.place}, ${job.description || job.trade}, ${job.pay} रुपये।`);
  };

  return (
    <div className="bg-white rounded-2xl border border-gray-200 shadow-sm overflow-hidden">
      {/* Header */}
      <div className="bg-orange-50 px-4 py-3 flex items-center justify-between border-b border-orange-100">
        <div className="flex items-center gap-2">
          <span className="text-2xl">{tradeEmoji}</span>
          <div>
            <p className="font-bold text-orange-800">{job.description || job.trade}</p>
            {employer && <p className="text-xs text-gray-500">{employer.name}</p>}
          </div>
        </div>
        <span className={`text-xs px-2 py-1 rounded-full border font-medium ${statusColors[job.status] || 'bg-gray-100 text-gray-500'}`}>
          {statusLabels[job.status] || job.status}
        </span>
      </div>

      {/* Details */}
      <div className="px-4 py-3 space-y-2">
        <div className="flex items-center gap-2 text-gray-700">
          <span>📍</span>
          <span className="text-base">{job.place}</span>
        </div>
        <div className="flex items-center gap-2 text-gray-700">
          <span>⏰</span>
          <span className="text-base">{dateLabel}, {timeLabel}</span>
        </div>
        <div className="flex items-center gap-2">
          <span>💰</span>
          <span className="text-green-700 font-bold text-xl">₹{job.pay}</span>
          <span className="text-gray-400 text-sm">/ दिन</span>
        </div>
        {job.workers_needed > 1 && (
          <div className="flex items-center gap-2 text-gray-500 text-sm">
            <span>👥</span>
            <span>{job.workers_needed} कामगार चाहिए</span>
          </div>
        )}
      </div>

      {/* Announce button */}
      <div className="px-4 pb-3">
        <button
          onClick={announceJob}
          className="text-orange-600 text-sm flex items-center gap-1 active:scale-95 transition-all"
        >
          <span>🔊</span> सुनें
        </button>
      </div>

      {/* Action buttons */}
      {showButtons && (
        <div className="px-4 pb-4 grid grid-cols-2 gap-3">
          {onAccept && (
            <button
              onClick={() => onAccept(job)}
              className="bg-green-600 hover:bg-green-700 text-white rounded-xl py-4 font-bold text-lg active:scale-95 transition-all"
            >
              हाँ ✓
            </button>
          )}
          {onDecline && (
            <button
              onClick={() => onDecline(job)}
              className="bg-red-500 hover:bg-red-600 text-white rounded-xl py-4 font-bold text-lg active:scale-95 transition-all"
            >
              ना ✗
            </button>
          )}
        </div>
      )}
    </div>
  );
}

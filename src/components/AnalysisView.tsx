import { Archive, Download, RefreshCw, ShieldAlert } from 'lucide-react';
import { useState } from 'react';
import { apiRequest } from '../lib/api';
import type { Lang } from '../lib/i18n';
import type { SystemState, TimeframeDays } from '../lib/types';

interface AnalysisViewProps {
  state: SystemState;
  lang: Lang;
  onStateChange: (state: SystemState) => void;
  onOpenUpload: () => void;
}

const TIMEFRAMES: TimeframeDays[] = [7, 14, 21, 30];

export function AnalysisView({
  state,
  lang,
  onStateChange,
  onOpenUpload,
}: AnalysisViewProps) {
  const analysis = state.lastAnalysis;
  const timeframeDays = analysis?.timeframeDays ?? 14;
  const [busy, setBusy] = useState(false);
  const [message, setMessage] = useState<string | null>(null);
  const [error, setError] = useState<string | null>(null);

  const handleAnalyze = async (days: TimeframeDays) => {
    setBusy(true);
    setError(null);
    setMessage(null);
    try {
      const res = await apiRequest<{ state: SystemState }>('/api/analyze', {
        method: 'POST',
        body: JSON.stringify({ timeframeDays: days }),
      });
      onStateChange(res.state);
    } catch (err) {
      setError(err instanceof Error ? err.message : 'Analysis update failed.');
    } finally {
      setBusy(false);
    }
  };

  const handlePrune = async () => {
    setBusy(true);
    setError(null);
    setMessage(null);
    try {
      const res = await apiRequest<{ state: SystemState; prunedCount: number }>('/api/prune', {
        method: 'POST',
        body: JSON.stringify({ timeframeDays }),
      });
      onStateChange(res.state);
      setMessage(
        lang === 'sw'
          ? `Majina ${res.prunedCount} yasiyo hai yamehamishiwa kwenye Cache.`
          : `Moved ${res.prunedCount} inactive contact(s) into your encrypted Cache.`,
      );
    } catch (err) {
      setError(err instanceof Error ? err.message : 'Prune failed.');
    } finally {
      setBusy(false);
    }
  };

  const items = analysis?.items ?? [];

  return (
    <div className="space-y-6">
      <div className="grid gap-4 sm:grid-cols-4">
        <div className="rounded-2xl border border-slate-200 bg-white p-4">
          <div className="text-xs font-medium text-slate-500">
            {lang === 'sw' ? 'Jumla ya Majina' : 'Total Contacts'}
          </div>
          <div className="mt-1 text-2xl font-bold text-slate-900">{state.contacts.length}</div>
        </div>
        <div className="rounded-2xl border border-slate-200 bg-white p-4">
          <div className="text-xs font-medium text-slate-500">
            {lang === 'sw' ? 'Majina Hai' : 'Active Contacts'}
          </div>
          <div className="mt-1 text-2xl font-bold text-emerald-600">
            {analysis?.activeCount ?? 0}
          </div>
        </div>
        <div className="rounded-2xl border border-slate-200 bg-white p-4">
          <div className="text-xs font-medium text-slate-500">
            {lang === 'sw' ? 'Yasiyo Hai' : 'Inactive Contacts'}
          </div>
          <div className="mt-1 text-2xl font-bold text-amber-600">
            {analysis?.inactiveCount ?? 0}
          </div>
        </div>
        <div className="rounded-2xl border border-slate-200 bg-white p-4">
          <div className="text-xs font-medium text-slate-500">
            {lang === 'sw' ? 'Kwenye Cache' : 'In Cache'}
          </div>
          <div className="mt-1 text-2xl font-bold text-indigo-600">{state.cacheCount}</div>
        </div>
      </div>

      <div className="flex flex-wrap items-center justify-between gap-3 rounded-2xl border border-slate-200 bg-white p-4">
        <div className="flex flex-wrap items-center gap-2">
          <span className="text-xs font-semibold text-slate-600">
            {lang === 'sw' ? 'Kipindi cha Ukimya:' : 'Inactivity Threshold:'}
          </span>
          {TIMEFRAMES.map((days) => (
            <button
              key={days}
              type="button"
              disabled={busy}
              onClick={() => handleAnalyze(days)}
              className={`rounded-lg px-3 py-1.5 text-xs font-semibold transition ${
                timeframeDays === days
                  ? 'bg-indigo-600 text-white'
                  : 'border border-slate-200 bg-slate-50 text-slate-700 hover:bg-slate-100'
              }`}
            >
              {days} {lang === 'sw' ? 'siku' : 'days'}
            </button>
          ))}
        </div>

        <div className="flex flex-wrap items-center gap-2">
          {analysis && analysis.inactiveCount > 0 ? (
            <button
              type="button"
              disabled={busy}
              onClick={handlePrune}
              className="inline-flex items-center gap-2 rounded-xl bg-amber-600 px-3.5 py-2 text-xs font-semibold text-white hover:bg-amber-700 disabled:opacity-60"
            >
              <Archive className="h-4 w-4" />
              <span>
                {lang === 'sw'
                  ? `Hamishia Yasiyo Hai kwenye Cache (${analysis.inactiveCount})`
                  : `Move Inactive to Cache (${analysis.inactiveCount})`}
              </span>
            </button>
          ) : null}

          {state.contacts.length > 0 ? (
            <a
              href="/api/export/active.vcf"
              download="active-contacts.vcf"
              className="inline-flex items-center gap-2 rounded-xl border border-slate-200 bg-white px-3.5 py-2 text-xs font-semibold text-slate-700 hover:bg-slate-50"
            >
              <Download className="h-4 w-4" />
              <span>
                {lang === 'sw'
                  ? 'Pakua majina hai (.vcf)'
                  : 'Download active contacts (.vcf)'}
              </span>
            </a>
          ) : null}
        </div>
      </div>

      {message ? (
        <div className="rounded-xl border border-emerald-200 bg-emerald-50 px-4 py-3 text-sm text-emerald-800">
          {message}
        </div>
      ) : null}

      {error ? (
        <div className="rounded-xl border border-rose-200 bg-rose-50 px-4 py-3 text-sm text-rose-700">
          {error}
        </div>
      ) : null}

      {items.length === 0 ? (
        <div className="rounded-2xl border border-dashed border-slate-300 bg-white p-10 text-center">
          <RefreshCw className="mx-auto h-8 w-8 text-slate-400" />
          <h3 className="mt-3 text-base font-semibold text-slate-900">
            {lang === 'sw' ? 'Hakuna majina bado' : 'No contacts imported yet'}
          </h3>
          <p className="mt-1 text-sm text-slate-500">
            {lang === 'sw'
              ? 'Pakia CSV au vCard (.vcf) kuona asilimia za mawasiliano.'
              : 'Upload a CSV or vCard (.vcf) file to see communication share percentages.'}
          </p>
          <button
            type="button"
            onClick={onOpenUpload}
            className="mt-4 rounded-xl bg-indigo-600 px-4 py-2 text-sm font-semibold text-white hover:bg-indigo-700"
          >
            {lang === 'sw' ? 'Pakia Majina & SMS' : 'Upload Contacts & SMS'}
          </button>
        </div>
      ) : (
        <div className="overflow-hidden rounded-2xl border border-slate-200 bg-white">
          <div className="overflow-x-auto">
            <table className="w-full text-left text-sm">
              <thead className="border-b border-slate-200 bg-slate-50 text-xs font-semibold text-slate-600">
                <tr>
                  <th className="px-4 py-3">{lang === 'sw' ? 'Jina' : 'Contact'}</th>
                  <th className="px-4 py-3">{lang === 'sw' ? 'Simu' : 'Phone'}</th>
                  <th className="px-4 py-3">SMS / {lang === 'sw' ? 'Simu' : 'Calls'}</th>
                  <th className="px-4 py-3">{lang === 'sw' ? 'Asilimia' : 'Share %'}</th>
                  <th className="px-4 py-3">{lang === 'sw' ? 'Siku' : 'Days Ago'}</th>
                  <th className="px-4 py-3">{lang === 'sw' ? 'Hali' : 'Status'}</th>
                </tr>
              </thead>
              <tbody className="divide-y divide-slate-100">
                {items.map((item) => (
                  <tr key={item.contactId} className="hover:bg-slate-50/60">
                    <td className="px-4 py-3 font-medium text-slate-900">{item.savedName}</td>
                    <td className="px-4 py-3 font-mono text-xs text-slate-600">{item.phone}</td>
                    <td className="px-4 py-3 text-xs text-slate-600">
                      {item.smsCount} SMS · {item.callCount} calls
                    </td>
                    <td className="px-4 py-3">
                      <div className="flex items-center gap-2">
                        <div className="h-2 w-20 overflow-hidden rounded-full bg-slate-100">
                          <div
                            className="h-full rounded-full bg-indigo-600"
                            style={{ width: `${Math.min(100, item.interactionPct)}%` }}
                          />
                        </div>
                        <span className="text-xs font-semibold text-slate-700">
                          {item.interactionPct}%
                        </span>
                      </div>
                    </td>
                    <td className="px-4 py-3 text-xs text-slate-600">
                      {item.daysSinceLastInteraction}d
                    </td>
                    <td className="px-4 py-3">
                      {item.isInactive ? (
                        <span className="inline-flex items-center gap-1 rounded-md bg-amber-100 px-2 py-0.5 text-xs font-semibold text-amber-800">
                          <ShieldAlert className="h-3 w-3" />
                          {lang === 'sw' ? 'Kimya' : 'Inactive'}
                        </span>
                      ) : (
                        <span className="inline-flex rounded-md bg-emerald-100 px-2 py-0.5 text-xs font-semibold text-emerald-800">
                          {lang === 'sw' ? 'Hai' : 'Active'}
                        </span>
                      )}
                    </td>
                  </tr>
                ))}
              </tbody>
            </table>
          </div>
        </div>
      )}
    </div>
  );
}

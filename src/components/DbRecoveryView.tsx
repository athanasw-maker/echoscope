import { Clock, RotateCcw, Search, ShieldCheck } from 'lucide-react';
import { useEffect, useState, type FormEvent } from 'react';
import { getRecoveryTiming } from '../lib/analyzer';
import { apiRequest } from '../lib/api';
import type { Lang } from '../lib/i18n';
import type { CacheEntry, SystemState } from '../lib/types';

interface DbRecoveryViewProps {
  state: SystemState;
  lang: Lang;
  onStateChange: (state: SystemState) => void;
}

export function DbRecoveryView({ state, lang, onStateChange }: DbRecoveryViewProps) {
  const [reason, setReason] = useState('');
  const [clue, setClue] = useState('');
  const [matches, setMatches] = useState<CacheEntry[]>([]);
  const [activeRequestId, setActiveRequestId] = useState<string | null>(
    state.recoveryRequests[0]?.id ?? null,
  );
  const [now, setNow] = useState(Date.now());
  const [busy, setBusy] = useState(false);
  const [error, setError] = useState<string | null>(null);
  const [statusMsg, setStatusMsg] = useState<string | null>(null);

  useEffect(() => {
    const timer = setInterval(() => setNow(Date.now()), 1000);
    return () => clearInterval(timer);
  }, []);

  useEffect(() => {
    if (!activeRequestId && state.recoveryRequests[0]) {
      setActiveRequestId(state.recoveryRequests[0].id);
    }
  }, [activeRequestId, state.recoveryRequests]);

  const handleSubmitRequest = async (e: FormEvent) => {
    e.preventDefault();
    setBusy(true);
    setError(null);
    setStatusMsg(null);
    try {
      const res = await apiRequest<{ request: { id: string }; state: SystemState }>(
        '/api/recovery-requests',
        {
          method: 'POST',
          body: JSON.stringify({ reason }),
        },
      );
      onStateChange(res.state);
      setActiveRequestId(res.request.id);
      setReason('');
    } catch (err) {
      setError(err instanceof Error ? err.message : 'Unable to submit recovery request.');
    } finally {
      setBusy(false);
    }
  };

  const handleSearch = async (e: FormEvent, requestId: string) => {
    e.preventDefault();
    setBusy(true);
    setError(null);
    setStatusMsg(null);
    try {
      const res = await apiRequest<{ matches: CacheEntry[]; state: SystemState }>(
        `/api/recovery-requests/${encodeURIComponent(requestId)}/search`,
        {
          method: 'POST',
          body: JSON.stringify({ clue }),
        },
      );
      setMatches(res.matches);
      onStateChange(res.state);
      if (res.matches.length === 0) {
        setStatusMsg(
          lang === 'sw'
            ? 'Hakuna majina yaliyolingana na kielelezo hicho.'
            : 'No Cache entries matched that memory clue.',
        );
      }
    } catch (err) {
      setError(err instanceof Error ? err.message : 'Search failed.');
    } finally {
      setBusy(false);
    }
  };

  const handleRestoreFromRecovery = async (entryId: string, requestId: string) => {
    setBusy(true);
    setError(null);
    try {
      const res = await apiRequest<{ state: SystemState; restoredName: string }>(
        '/api/cache/restore',
        {
          method: 'POST',
          body: JSON.stringify({ entryId, recoveryRequestId: requestId }),
        },
      );
      onStateChange(res.state);
      setMatches((prev) => prev.filter((m) => m.id !== entryId));
      setStatusMsg(
        lang === 'sw'
          ? `${res.restoredName} limerejeshwa.`
          : `Restored ${res.restoredName} to your Phonebook.`,
      );
    } catch (err) {
      setError(err instanceof Error ? err.message : 'Restore failed.');
    } finally {
      setBusy(false);
    }
  };

  return (
    <div className="space-y-6">
      <div className="rounded-2xl border border-slate-200 bg-white p-6">
        <div className="flex items-center gap-2 text-indigo-600">
          <Clock className="h-5 w-5" />
          <h2 className="text-base font-bold text-slate-900">
            {lang === 'sw'
              ? `Omba Urejeshaji wa DB (Muda wa kusubiri: saa ${state.recoveryWaitHours})`
              : `Request Delayed DB Recovery (${state.recoveryWaitHours}h security wait)`}
          </h2>
        </div>
        <p className="mt-1 text-xs text-slate-600">
          {lang === 'sw'
            ? 'Kama umesahau PIN ya Cache, wasilisha ombi. Baada ya muda wa kusubiri kukamilika, tafuta kwa sehemu ya jina au tarakimu 3+ za simu.'
            : 'If you cannot unlock your Cache with your PIN, submit a recovery request. Once the wait window expires, search with a partial name or 3+ phone digits.'}
        </p>

        <form onSubmit={handleSubmitRequest} className="mt-4 flex flex-col gap-3 sm:flex-row">
          <input
            type="text"
            required
            minLength={4}
            value={reason}
            onChange={(e) => setReason(e.target.value)}
            placeholder={
              lang === 'sw'
                ? 'Eleza sababu (mfano: Nimesahau PIN ya Cache)...'
                : 'Reason (e.g. Forgot my Cache PIN after switching phones)...'
            }
            className="flex-1 rounded-xl border border-slate-200 px-3 py-2.5 text-sm outline-none focus:border-indigo-500"
          />
          <button
            type="submit"
            disabled={busy}
            className="rounded-xl bg-indigo-600 px-5 py-2.5 text-sm font-semibold text-white hover:bg-indigo-700 disabled:opacity-60"
          >
            {lang === 'sw' ? 'Tuma Ombi' : 'Submit Request'}
          </button>
        </form>
      </div>

      {error ? (
        <div className="rounded-xl border border-rose-200 bg-rose-50 px-4 py-3 text-sm text-rose-700">
          {error}
        </div>
      ) : null}
      {statusMsg ? (
        <div className="rounded-xl border border-emerald-200 bg-emerald-50 px-4 py-3 text-sm text-emerald-800">
          {statusMsg}
        </div>
      ) : null}

      <div className="space-y-4">
        {state.recoveryRequests.map((req) => {
          const timing = getRecoveryTiming(req, now);
          const minsLeft = Math.ceil(timing.remainingMs / 60000);
          return (
            <div key={req.id} className="rounded-2xl border border-slate-200 bg-white p-5">
              <div className="flex flex-wrap items-center justify-between gap-2">
                <div>
                  <div className="text-sm font-semibold text-slate-900">{req.reason}</div>
                  <div className="text-xs text-slate-500">
                    {new Date(req.requestedAt).toLocaleString()} · {req.waitHoursApplied}h wait
                  </div>
                </div>
                {timing.isUnlocked ? (
                  <span className="inline-flex items-center gap-1 rounded-md bg-emerald-100 px-2.5 py-1 text-xs font-semibold text-emerald-800">
                    <ShieldCheck className="h-3.5 w-3.5" />
                    {lang === 'sw' ? 'Tayari Kutafuta' : 'Unlocked'}
                  </span>
                ) : (
                  <span className="rounded-md bg-amber-100 px-2.5 py-1 text-xs font-semibold text-amber-800">
                    {minsLeft} min remaining
                  </span>
                )}
              </div>

              {timing.isUnlocked ? (
                <form
                  onSubmit={(e) => handleSearch(e, req.id)}
                  className="mt-4 flex flex-col gap-2 sm:flex-row"
                >
                  <div className="relative flex-1">
                    <Search className="pointer-events-none absolute top-3 left-3 h-4 w-4 text-slate-400" />
                    <input
                      type="text"
                      required
                      minLength={3}
                      value={clue}
                      onChange={(e) => {
                        setClue(e.target.value);
                        setActiveRequestId(req.id);
                      }}
                      placeholder={
                        lang === 'sw'
                          ? 'Herufi 3+ za jina au tarakimu 3+ za mwisho...'
                          : 'Enter 3+ name characters or last 3+ digits...'
                      }
                      className="w-full rounded-xl border border-slate-200 py-2.5 pr-3 pl-9 text-sm outline-none focus:border-indigo-500"
                    />
                  </div>
                  <button
                    type="submit"
                    disabled={busy}
                    className="rounded-xl bg-emerald-600 px-4 py-2.5 text-sm font-semibold text-white hover:bg-emerald-700 disabled:opacity-60"
                  >
                    {lang === 'sw' ? 'Tafuta Kumbukumbu' : 'Search Cache'}
                  </button>
                </form>
              ) : null}
            </div>
          );
        })}
      </div>

      {matches.length > 0 && activeRequestId ? (
        <div className="grid gap-3 sm:grid-cols-2 lg:grid-cols-3">
          {matches.map((m) => (
            <div key={m.id} className="rounded-2xl border border-emerald-200 bg-white p-4">
              <div className="font-semibold text-slate-900">{m.savedName}</div>
              <div className="mt-0.5 font-mono text-xs text-slate-600">{m.phone}</div>
              <button
                type="button"
                disabled={busy}
                onClick={() => handleRestoreFromRecovery(m.id, activeRequestId)}
                className="mt-3 inline-flex w-full items-center justify-center gap-1.5 rounded-xl bg-emerald-600 py-2 text-xs font-semibold text-white hover:bg-emerald-700"
              >
                <RotateCcw className="h-3.5 w-3.5" />
                <span>{lang === 'sw' ? 'Rejesha' : 'Restore Contact'}</span>
              </button>
            </div>
          ))}
        </div>
      ) : null}
    </div>
  );
}

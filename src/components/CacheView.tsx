import { KeyRound, Lock, RotateCcw, Unlock } from 'lucide-react';
import { useState, type FormEvent } from 'react';
import { apiRequest } from '../lib/api';
import type { Lang } from '../lib/i18n';
import type { SystemState } from '../lib/types';

interface CacheViewProps {
  state: SystemState;
  lang: Lang;
  onStateChange: (state: SystemState) => void;
  onGoToRecovery: () => void;
}

export function CacheView({
  state,
  lang,
  onStateChange,
  onGoToRecovery,
}: CacheViewProps) {
  const [pin, setPin] = useState('');
  const [currentPin, setCurrentPin] = useState('');
  const [newPin, setNewPin] = useState('');
  const [busy, setBusy] = useState(false);
  const [error, setError] = useState<string | null>(null);
  const [statusMsg, setStatusMsg] = useState<string | null>(null);

  const handleSetupOrChangePin = async (e: FormEvent) => {
    e.preventDefault();
    setBusy(true);
    setError(null);
    setStatusMsg(null);
    try {
      const res = await apiRequest<{ state: SystemState }>('/api/cache/setup-pin', {
        method: 'POST',
        body: JSON.stringify(
          state.hasCachePin ? { currentPin, pin: newPin } : { pin: newPin },
        ),
      });
      onStateChange(res.state);
      setCurrentPin('');
      setNewPin('');
      setStatusMsg(lang === 'sw' ? 'PIN ya Cache imehifadhiwa.' : 'Cache PIN saved and unlocked.');
    } catch (err) {
      setError(err instanceof Error ? err.message : 'Unable to save PIN.');
    } finally {
      setBusy(false);
    }
  };

  const handleUnlock = async (e: FormEvent) => {
    e.preventDefault();
    setBusy(true);
    setError(null);
    setStatusMsg(null);
    try {
      const res = await apiRequest<{ state: SystemState }>('/api/cache/unlock', {
        method: 'POST',
        body: JSON.stringify({ pin }),
      });
      onStateChange(res.state);
      setPin('');
    } catch (err) {
      setError(err instanceof Error ? err.message : 'Failed to unlock Cache.');
    } finally {
      setBusy(false);
    }
  };

  const handleLock = async () => {
    setBusy(true);
    setError(null);
    try {
      const res = await apiRequest<{ state: SystemState }>('/api/cache/lock', {
        method: 'POST',
      });
      onStateChange(res.state);
    } catch (err) {
      setError(err instanceof Error ? err.message : 'Failed to lock Cache.');
    } finally {
      setBusy(false);
    }
  };

  const handleRestore = async (entryId: string) => {
    setBusy(true);
    setError(null);
    setStatusMsg(null);
    try {
      const res = await apiRequest<{ state: SystemState; restoredName: string }>(
        '/api/cache/restore',
        {
          method: 'POST',
          body: JSON.stringify({ entryId }),
        },
      );
      onStateChange(res.state);
      setStatusMsg(
        lang === 'sw'
          ? `${res.restoredName} limerejeshwa kwenye kitabu cha simu.`
          : `Restored ${res.restoredName} back to your active Phonebook.`,
      );
    } catch (err) {
      setError(err instanceof Error ? err.message : 'Restore failed.');
    } finally {
      setBusy(false);
    }
  };

  return (
    <div className="space-y-6">
      {!state.hasCachePin ? (
        <div className="mx-auto max-w-md rounded-2xl border border-slate-200 bg-white p-6">
          <div className="flex items-center gap-2 text-indigo-600">
            <KeyRound className="h-5 w-5" />
            <h2 className="text-base font-bold text-slate-900">
              {lang === 'sw' ? 'Weka PIN ya Cache (tarakimu 4–8)' : 'Create Cache PIN (4–8 digits)'}
            </h2>
          </div>
          <p className="mt-1.5 text-xs text-slate-600">
            {lang === 'sw'
              ? 'Majina yasiyo hai yanayohifadhiwa kwenye Cache husimbwa kwa AES-256-GCM na kulindwa kwa PIN hii.'
              : 'Archived contacts in Cache are encrypted at rest and require this PIN to view or restore.'}
          </p>
          <form onSubmit={handleSetupOrChangePin} className="mt-4 space-y-3">
            <input
              type="password"
              inputMode="numeric"
              pattern="\d{4,8}"
              required
              value={newPin}
              onChange={(e) => setNewPin(e.target.value)}
              placeholder="e.g. 4826"
              className="w-full rounded-xl border border-slate-200 px-3 py-2.5 text-sm outline-none focus:border-indigo-500"
            />
            {error ? <p className="text-xs text-rose-600">{error}</p> : null}
            <button
              type="submit"
              disabled={busy}
              className="w-full rounded-xl bg-indigo-600 py-2.5 text-sm font-semibold text-white hover:bg-indigo-700 disabled:opacity-60"
            >
              {lang === 'sw' ? 'Hifadhi PIN ya Cache' : 'Save Cache PIN'}
            </button>
          </form>
        </div>
      ) : !state.cacheUnlocked ? (
        <div className="mx-auto max-w-md rounded-2xl border border-slate-200 bg-white p-6">
          <div className="flex items-center gap-2 text-amber-600">
            <Lock className="h-5 w-5" />
            <h2 className="text-base font-bold text-slate-900">
              {lang === 'sw' ? 'Cache Imefungwa' : 'Cache Locked'}
            </h2>
          </div>
          <p className="mt-1 text-xs text-slate-600">
            {lang === 'sw'
              ? `Kuna majina ${state.cacheCount} yaliyohifadhiwa. Weka PIN kufungua.`
              : `${state.cacheCount} encrypted contact(s) stored. Enter your PIN to unlock.`}
          </p>
          <form onSubmit={handleUnlock} className="mt-4 space-y-3">
            <input
              type="password"
              inputMode="numeric"
              required
              value={pin}
              onChange={(e) => setPin(e.target.value)}
              placeholder={lang === 'sw' ? 'Weka PIN...' : 'Enter Cache PIN...'}
              className="w-full rounded-xl border border-slate-200 px-3 py-2.5 text-sm outline-none focus:border-indigo-500"
            />
            {error ? <p className="text-xs text-rose-600">{error}</p> : null}
            <button
              type="submit"
              disabled={busy}
              className="w-full rounded-xl bg-indigo-600 py-2.5 text-sm font-semibold text-white hover:bg-indigo-700 disabled:opacity-60"
            >
              {lang === 'sw' ? 'Fungua Cache' : 'Unlock Cache'}
            </button>
          </form>
          <button
            type="button"
            onClick={onGoToRecovery}
            className="mt-3 w-full text-center text-xs font-medium text-indigo-600 hover:underline"
          >
            {lang === 'sw' ? 'Umesahau PIN? Tumia DB Recovery' : 'Forgot PIN? Use DB Recovery'}
          </button>
        </div>
      ) : (
        <div className="space-y-4">
          <div className="flex flex-wrap items-center justify-between gap-3 rounded-2xl border border-slate-200 bg-white p-4">
            <div className="flex items-center gap-2 text-emerald-700">
              <Unlock className="h-5 w-5" />
              <span className="text-sm font-semibold">
                {lang === 'sw'
                  ? `Cache Imefunguliwa (${state.cache.length})`
                  : `Cache Unlocked (${state.cache.length} entries)`}
              </span>
            </div>
            <button
              type="button"
              disabled={busy}
              onClick={handleLock}
              className="inline-flex items-center gap-1.5 rounded-xl border border-slate-200 px-3.5 py-2 text-xs font-semibold text-slate-700 hover:bg-slate-50"
            >
              <Lock className="h-4 w-4" />
              <span>{lang === 'sw' ? 'Funga Cache' : 'Lock Cache'}</span>
            </button>
          </div>

          {statusMsg ? (
            <div className="rounded-xl border border-emerald-200 bg-emerald-50 px-4 py-2.5 text-sm text-emerald-800">
              {statusMsg}
            </div>
          ) : null}
          {error ? (
            <div className="rounded-xl border border-rose-200 bg-rose-50 px-4 py-2.5 text-sm text-rose-700">
              {error}
            </div>
          ) : null}

          <div className="grid gap-3 sm:grid-cols-2 lg:grid-cols-3">
            {state.cache.map((entry) => (
              <div key={entry.id} className="rounded-2xl border border-slate-200 bg-white p-4">
                <div className="font-semibold text-slate-900">{entry.savedName}</div>
                <div className="mt-0.5 font-mono text-xs text-slate-600">{entry.phone}</div>
                <div className="mt-2 text-xs text-slate-500">
                  {entry.daysInactiveAtDeletion}d inactive · {entry.interactionPctAtDeletion}%
                </div>
                <button
                  type="button"
                  disabled={busy}
                  onClick={() => handleRestore(entry.id)}
                  className="mt-3 inline-flex w-full items-center justify-center gap-1.5 rounded-xl bg-emerald-600 py-2 text-xs font-semibold text-white hover:bg-emerald-700 disabled:opacity-60"
                >
                  <RotateCcw className="h-3.5 w-3.5" />
                  <span>{lang === 'sw' ? 'Rejesha' : 'Restore Contact'}</span>
                </button>
              </div>
            ))}
            {state.cache.length === 0 ? (
              <div className="col-span-full rounded-2xl border border-dashed border-slate-300 bg-white p-8 text-center text-sm text-slate-500">
                {lang === 'sw' ? 'Cache haina majina kwa sasa.' : 'Your Cache is currently empty.'}
              </div>
            ) : null}
          </div>
        </div>
      )}
    </div>
  );
}

import { Lock, Mail, Smartphone, User } from 'lucide-react';
import { useEffect, useState, type FormEvent } from 'react';
import { apiRequest } from '../lib/api';
import { COPY, type Lang } from '../lib/i18n';
import type { DeviceType, SystemState } from '../lib/types';

interface AuthScreenProps {
  lang: Lang;
  onAuthenticated: (state: SystemState) => void;
}

export function AuthScreen({ lang, onAuthenticated }: AuthScreenProps) {
  const t = COPY[lang];
  const [mode, setMode] = useState<'register' | 'login'>('register');
  const [userName, setUserName] = useState('');
  const [email, setEmail] = useState('');
  const [password, setPassword] = useState('');
  const [deviceType, setDeviceType] = useState<DeviceType>('iPhone');
  const [deviceModel, setDeviceModel] = useState('iPhone 15 · iOS 18');
  const [consentAccepted, setConsentAccepted] = useState(false);
  const [loading, setLoading] = useState(false);
  const [error, setError] = useState<string | null>(null);

  useEffect(() => {
    const onMessage = (event: MessageEvent) => {
      if (event.origin !== window.location.origin) return;
      const data = event.data as { type?: string; error?: string };
      if (data?.type === 'ECHOSCOPE_GOOGLE_AUTH_SUCCESS') {
        void apiRequest<{ authenticated: boolean; state: SystemState | null }>('/api/auth/session')
          .then((res) => {
            if (res.authenticated && res.state) {
              onAuthenticated(res.state);
            }
          })
          .catch((err) => {
            setError(err instanceof Error ? err.message : 'Unable to complete Google sign-in.');
          });
      } else if (data?.type === 'ECHOSCOPE_GOOGLE_AUTH_ERROR') {
        setError(data.error || 'Google authentication failed.');
      }
    };
    window.addEventListener('message', onMessage);
    return () => window.removeEventListener('message', onMessage);
  }, [onAuthenticated]);

  const handleSelectDevice = (next: DeviceType) => {
    setDeviceType(next);
    if (next === 'Android' && deviceModel.startsWith('iPhone')) {
      setDeviceModel('Samsung Galaxy / Android 15');
    } else if (next === 'iPhone' && !deviceModel.startsWith('iPhone')) {
      setDeviceModel('iPhone 15 · iOS 18');
    }
  };

  const handleSubmit = async (e: FormEvent) => {
    e.preventDefault();
    setError(null);
    setLoading(true);
    try {
      if (mode === 'register') {
        const res = await apiRequest<{ state: SystemState }>('/api/auth/register', {
          method: 'POST',
          body: JSON.stringify({
            userName,
            email,
            password,
            deviceType,
            deviceModel,
            consentAccepted,
          }),
        });
        onAuthenticated(res.state);
      } else {
        const res = await apiRequest<{ state: SystemState }>('/api/auth/login', {
          method: 'POST',
          body: JSON.stringify({ email, password }),
        });
        onAuthenticated(res.state);
      }
    } catch (err) {
      setError(err instanceof Error ? err.message : 'Authentication failed.');
    } finally {
      setLoading(false);
    }
  };

  const handleGoogleAuth = async () => {
    setError(null);
    try {
      const qs = new URLSearchParams({ deviceType, deviceModel }).toString();
      const res = await apiRequest<{ url: string }>(`/api/auth/google/url?${qs}`);
      window.location.href = res.url;
    } catch (err) {
      setError(err instanceof Error ? err.message : 'Google Sign-In is not available.');
    }
  };

  return (
    <main className="mx-auto flex max-w-lg flex-col px-4 py-10">
      <div className="overflow-hidden rounded-2xl border border-slate-200 bg-white shadow-sm">
        <div className="h-1.5 w-full bg-gradient-to-r from-indigo-600 via-teal-500 to-indigo-600" />
        <div className="p-6 sm:p-8">
          <div className="mb-6">
            <h1 className="text-2xl font-bold tracking-tight text-slate-900">{t.brand}</h1>
            <p className="mt-1.5 text-sm text-slate-600">{t.authSubtitle}</p>
          </div>

          <div
            role="tablist"
            aria-label="Authentication mode"
            className="mb-6 grid grid-cols-2 rounded-xl border border-slate-200 bg-slate-50 p-1"
          >
            <button
              type="button"
              role="tab"
              aria-selected={mode === 'register'}
              onClick={() => {
                setMode('register');
                setError(null);
              }}
              className={`rounded-lg py-2 text-sm font-semibold transition ${
                mode === 'register'
                  ? 'bg-indigo-600 text-white shadow-xs'
                  : 'text-slate-600 hover:text-slate-900'
              }`}
            >
              {t.register}
            </button>
            <button
              type="button"
              role="tab"
              aria-selected={mode === 'login'}
              onClick={() => {
                setMode('login');
                setError(null);
              }}
              className={`rounded-lg py-2 text-sm font-semibold transition ${
                mode === 'login'
                  ? 'bg-indigo-600 text-white shadow-xs'
                  : 'text-slate-600 hover:text-slate-900'
              }`}
            >
              {t.signIn}
            </button>
          </div>

          {error ? (
            <div className="mb-4 rounded-xl border border-rose-200 bg-rose-50 px-3.5 py-2.5 text-sm text-rose-700">
              {error}
            </div>
          ) : null}

          <form onSubmit={handleSubmit} className="space-y-4">
            {mode === 'register' ? (
              <div>
                <label className="mb-1.5 block text-xs font-semibold text-slate-700">
                  {t.fullName}
                </label>
                <div className="relative">
                  <User className="pointer-events-none absolute top-3 left-3 h-4 w-4 text-slate-400" />
                  <input
                    type="text"
                    required
                    value={userName}
                    onChange={(e) => setUserName(e.target.value)}
                    placeholder="e.g. Amina Hassan"
                    className="w-full rounded-xl border border-slate-200 py-2.5 pr-3 pl-9 text-sm outline-none focus:border-indigo-500 focus:ring-2 focus:ring-indigo-100"
                  />
                </div>
              </div>
            ) : null}

            <div>
              <label className="mb-1.5 block text-xs font-semibold text-slate-700">{t.email}</label>
              <div className="relative">
                <Mail className="pointer-events-none absolute top-3 left-3 h-4 w-4 text-slate-400" />
                <input
                  type="email"
                  required
                  value={email}
                  onChange={(e) => setEmail(e.target.value)}
                  placeholder="you@example.com"
                  className="w-full rounded-xl border border-slate-200 py-2.5 pr-3 pl-9 text-sm outline-none focus:border-indigo-500 focus:ring-2 focus:ring-indigo-100"
                />
              </div>
            </div>

            <div>
              <label className="mb-1.5 block text-xs font-semibold text-slate-700">
                {mode === 'register' ? t.password : t.passwordPlain}
              </label>
              <div className="relative">
                <Lock className="pointer-events-none absolute top-3 left-3 h-4 w-4 text-slate-400" />
                <input
                  type="password"
                  required
                  minLength={6}
                  value={password}
                  onChange={(e) => setPassword(e.target.value)}
                  placeholder="••••••••"
                  className="w-full rounded-xl border border-slate-200 py-2.5 pr-3 pl-9 text-sm outline-none focus:border-indigo-500 focus:ring-2 focus:ring-indigo-100"
                />
              </div>
            </div>

            {mode === 'register' ? (
              <>
                <div>
                  <label className="mb-1.5 block text-xs font-semibold text-slate-700">
                    {t.phoneDevice}
                  </label>
                  <div className="grid grid-cols-2 gap-2.5">
                    {(['iPhone', 'Android'] as const).map((dt) => (
                      <button
                        key={dt}
                        type="button"
                        onClick={() => handleSelectDevice(dt)}
                        className={`inline-flex items-center justify-center gap-2 rounded-xl border py-2.5 text-sm font-semibold transition ${
                          deviceType === dt
                            ? 'border-teal-700 bg-teal-700 text-white'
                            : 'border-slate-200 bg-white text-slate-700 hover:bg-slate-50'
                        }`}
                      >
                        <Smartphone className="h-4 w-4" />
                        <span>{dt}</span>
                      </button>
                    ))}
                  </div>
                </div>

                <div>
                  <label className="mb-1.5 block text-xs font-semibold text-slate-700">
                    {t.phoneModel}
                  </label>
                  <input
                    type="text"
                    required
                    value={deviceModel}
                    onChange={(e) => setDeviceModel(e.target.value)}
                    className="w-full rounded-xl border border-slate-200 px-3 py-2.5 text-sm outline-none focus:border-indigo-500 focus:ring-2 focus:ring-indigo-100"
                  />
                </div>

                <label className="flex cursor-pointer items-start gap-2.5 rounded-xl border border-slate-200 bg-slate-50 p-3 text-xs text-slate-600">
                  <input
                    type="checkbox"
                    checked={consentAccepted}
                    onChange={(e) => setConsentAccepted(e.target.checked)}
                    className="mt-0.5 h-4 w-4 rounded border-slate-300 text-indigo-600"
                  />
                  <span>{t.consent}</span>
                </label>
              </>
            ) : null}

            <button
              type="submit"
              disabled={loading}
              className="w-full rounded-xl bg-indigo-600 py-3 text-sm font-semibold text-white transition hover:bg-indigo-700 disabled:opacity-60"
            >
              {loading ? '...' : mode === 'register' ? t.createAccount : t.signInBtn}
            </button>
          </form>

          <div className="my-5 flex items-center gap-3 text-xs text-slate-400">
            <div className="h-px flex-1 bg-slate-200" />
            <span>{t.googleDivider}</span>
            <div className="h-px flex-1 bg-slate-200" />
          </div>

          <button
            type="button"
            onClick={handleGoogleAuth}
            className="flex w-full items-center justify-center gap-2 rounded-xl border border-slate-200 bg-white py-2.5 text-sm font-semibold text-slate-700 transition hover:bg-slate-50"
          >
            <span>{mode === 'register' ? t.registerGoogle : t.signInGoogle}</span>
          </button>
        </div>
      </div>
    </main>
  );
}

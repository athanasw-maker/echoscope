import type { Lang } from '../lib/i18n';

interface TopBarProps {
  lang: Lang;
  onChangeLang: (lang: Lang) => void;
  userName?: string;
  onLogout?: () => void;
  signOutLabel?: string;
}

export function TopBar({
  lang,
  onChangeLang,
  userName,
  onLogout,
  signOutLabel = 'Sign Out',
}: TopBarProps) {
  return (
    <header className="border-b border-slate-200 bg-white">
      <div className="mx-auto flex h-14 max-w-6xl items-center justify-between px-4 sm:px-6">
        <div className="flex items-center gap-3">
          <span className="text-lg font-bold tracking-tight text-slate-900">Echoscope</span>
          {userName ? (
            <span className="hidden rounded-md bg-slate-100 px-2 py-0.5 text-xs font-medium text-slate-600 sm:inline-block">
              {userName}
            </span>
          ) : null}
        </div>
        <div className="flex items-center gap-3">
          <div
            role="group"
            aria-label="Language selection"
            className="inline-flex rounded-lg border border-slate-200 bg-slate-50 p-0.5"
          >
            <button
              type="button"
              onClick={() => onChangeLang('en')}
              className={`rounded-md px-2.5 py-1 text-xs font-semibold transition ${
                lang === 'en'
                  ? 'bg-white text-indigo-700 shadow-xs'
                  : 'text-slate-600 hover:text-slate-900'
              }`}
            >
              EN
            </button>
            <button
              type="button"
              onClick={() => onChangeLang('sw')}
              className={`rounded-md px-2.5 py-1 text-xs font-semibold transition ${
                lang === 'sw'
                  ? 'bg-white text-indigo-700 shadow-xs'
                  : 'text-slate-600 hover:text-slate-900'
              }`}
            >
              SW
            </button>
          </div>
          {onLogout ? (
            <button
              type="button"
              onClick={onLogout}
              className="rounded-lg border border-slate-200 bg-white px-3 py-1.5 text-xs font-medium text-slate-700 transition hover:bg-slate-50"
            >
              {signOutLabel}
            </button>
          ) : null}
        </div>
      </div>
    </header>
  );
}

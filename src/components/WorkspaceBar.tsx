import { BarChart3, BookUser, Clock, Lock, Upload } from 'lucide-react';
import { COPY, type Lang } from '../lib/i18n';
import type { SystemState } from '../lib/types';

export type WorkspaceTab = 'analysis' | 'phonebook' | 'cache' | 'recovery';

interface WorkspaceBarProps {
  activeTab: WorkspaceTab;
  onSelectTab: (tab: WorkspaceTab) => void;
  onOpenUpload: () => void;
  state: SystemState;
  lang: Lang;
}

export function WorkspaceBar({
  activeTab,
  onSelectTab,
  onOpenUpload,
  state,
  lang,
}: WorkspaceBarProps) {
  const t = COPY[lang];
  const tabs: Array<{ id: WorkspaceTab; label: string; badge?: number; icon: typeof BarChart3 }> = [
    { id: 'analysis', label: t.analysis, icon: BarChart3 },
    { id: 'phonebook', label: t.phonebook, badge: state.contacts.length, icon: BookUser },
    { id: 'cache', label: t.cache, badge: state.cacheCount, icon: Lock },
    { id: 'recovery', label: t.dbRecovery, badge: state.recoveryRequests.length, icon: Clock },
  ];

  return (
    <div className="border-b border-slate-200 bg-white">
      <div className="mx-auto flex max-w-6xl flex-wrap items-center justify-between gap-3 px-4 py-3 sm:px-6">
        <nav className="flex flex-wrap items-center gap-1.5" aria-label="Workspace navigation">
          {tabs.map((tab) => {
            const Icon = tab.icon;
            const active = activeTab === tab.id;
            return (
              <button
                key={tab.id}
                type="button"
                onClick={() => onSelectTab(tab.id)}
                className={`inline-flex items-center gap-2 rounded-lg px-3 py-1.5 text-sm font-medium transition ${
                  active
                    ? 'bg-indigo-600 text-white shadow-xs'
                    : 'text-slate-600 hover:bg-slate-100 hover:text-slate-900'
                }`}
              >
                <Icon className="h-4 w-4" />
                <span>{tab.label}</span>
                {typeof tab.badge === 'number' ? (
                  <span
                    className={`rounded-md px-1.5 py-0.5 text-xs font-semibold ${
                      active ? 'bg-indigo-500 text-white' : 'bg-slate-100 text-slate-700'
                    }`}
                  >
                    {tab.badge}
                  </span>
                ) : null}
              </button>
            );
          })}
        </nav>

        <div className="flex items-center gap-3">
          <span className="hidden text-xs text-slate-500 md:inline">
            {state.profile.deviceType} · {state.profile.deviceModel}
          </span>
          <button
            type="button"
            onClick={onOpenUpload}
            className="inline-flex items-center gap-2 rounded-lg bg-emerald-600 px-3.5 py-2 text-sm font-semibold text-white transition hover:bg-emerald-700"
          >
            <Upload className="h-4 w-4" />
            <span>{t.uploadContacts}</span>
          </button>
        </div>
      </div>
    </div>
  );
}

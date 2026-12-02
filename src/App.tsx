import { useCallback, useEffect, useState } from 'react';
import { AnalysisView } from './components/AnalysisView';
import { AuthScreen } from './components/AuthScreen';
import { CacheView } from './components/CacheView';
import { DbRecoveryView } from './components/DbRecoveryView';
import { PhonebookView } from './components/PhonebookView';
import { TopBar } from './components/TopBar';
import { UploadContactsModal } from './components/UploadContactsModal';
import { WorkspaceBar, type WorkspaceTab } from './components/WorkspaceBar';
import { apiRequest } from './lib/api';
import { COPY, type Lang } from './lib/i18n';
import type { SystemState } from './lib/types';

export default function App() {
  const [lang, setLang] = useState<Lang>('en');
  const [state, setState] = useState<SystemState | null>(null);
  const [checkingSession, setCheckingSession] = useState(true);
  const [activeTab, setActiveTab] = useState<WorkspaceTab>('analysis');
  const [uploadOpen, setUploadOpen] = useState(false);

  const loadSession = useCallback(async () => {
    try {
      const res = await apiRequest<{ authenticated: boolean; state: SystemState | null }>(
        '/api/auth/session',
      );
      if (res.authenticated && res.state) {
        setState(res.state);
      } else {
        setState(null);
      }
    } catch {
      setState(null);
    } finally {
      setCheckingSession(false);
    }
  }, []);

  useEffect(() => {
    void loadSession();
  }, [loadSession]);

  const handleLogout = async () => {
    try {
      await apiRequest('/api/auth/logout', { method: 'POST' });
    } finally {
      setState(null);
      setActiveTab('analysis');
    }
  };

  if (checkingSession) {
    return (
      <div className="min-h-screen bg-slate-50">
        <TopBar lang={lang} onChangeLang={setLang} />
        <div className="mx-auto max-w-6xl px-4 py-16 text-center text-sm text-slate-500">
          Loading Echoscope...
        </div>
      </div>
    );
  }

  if (!state) {
    return (
      <div className="min-h-screen bg-slate-50">
        <TopBar lang={lang} onChangeLang={setLang} />
        <AuthScreen lang={lang} onAuthenticated={(nextState) => setState(nextState)} />
      </div>
    );
  }

  return (
    <div className="min-h-screen bg-slate-50">
      <TopBar
        lang={lang}
        onChangeLang={setLang}
        userName={state.profile.userName}
        onLogout={handleLogout}
        signOutLabel={COPY[lang].signOut}
      />
      <WorkspaceBar
        activeTab={activeTab}
        onSelectTab={setActiveTab}
        onOpenUpload={() => setUploadOpen(true)}
        state={state}
        lang={lang}
      />

      <main className="mx-auto max-w-6xl px-4 py-6 sm:px-6">
        {activeTab === 'analysis' ? (
          <AnalysisView
            state={state}
            lang={lang}
            onStateChange={setState}
            onOpenUpload={() => setUploadOpen(true)}
          />
        ) : null}

        {activeTab === 'phonebook' ? (
          <PhonebookView contacts={state.contacts} lang={lang} />
        ) : null}

        {activeTab === 'cache' ? (
          <CacheView
            state={state}
            lang={lang}
            onStateChange={setState}
            onGoToRecovery={() => setActiveTab('recovery')}
          />
        ) : null}

        {activeTab === 'recovery' ? (
          <DbRecoveryView state={state} lang={lang} onStateChange={setState} />
        ) : null}
      </main>

      <UploadContactsModal
        open={uploadOpen}
        lang={lang}
        onClose={() => setUploadOpen(false)}
        onImported={(nextState) => {
          setState(nextState);
          setActiveTab('analysis');
        }}
      />
    </div>
  );
}

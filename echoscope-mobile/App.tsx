import { useCallback, useEffect, useRef, useState } from 'react';
import { Ionicons } from '@expo/vector-icons';
import * as FileSystem from 'expo-file-system';
import * as SecureStore from 'expo-secure-store';
import * as Sharing from 'expo-sharing';
import { StatusBar } from 'expo-status-bar';
import {
  ActivityIndicator,
  Linking,
  StyleSheet,
  Text,
  TouchableOpacity,
  View,
} from 'react-native';
import { SafeAreaProvider, SafeAreaView } from 'react-native-safe-area-context';
import { DrawerMenu } from './src/components/DrawerMenu';
import { TopBar } from './src/components/TopBar';
import { UploadModal } from './src/components/UploadModal';
import { analyzeContacts, exportContactsToVcf } from './src/lib/analyzer';
import { DEFAULT_SERVER_URL, api } from './src/lib/api';
import { DICTIONARY } from './src/lib/i18n';
import {
  getOfflineSessionState,
  offlineAnalyze,
  offlineExportVcf,
  offlineImport,
  offlineLogin,
  offlineLogout,
  offlinePrune,
  offlineRegister,
  offlineRestoreContact,
  offlineSearchRecovery,
  offlineSetupPin,
  offlineSubmitRecovery,
  offlineUnlockCache,
} from './src/lib/localStore';
import { COLORS } from './src/lib/theme';
import type {
  ActiveTab,
  DeviceType,
  LanguageCode,
  MemoryMatchResult,
  StorageMode,
  SystemState,
  TimeframeDays,
} from './src/lib/types';
import { AnalysisScreen } from './src/screens/AnalysisScreen';
import { AuthScreen } from './src/screens/AuthScreen';
import { CacheScreen } from './src/screens/CacheScreen';
import { PhonebookScreen } from './src/screens/PhonebookScreen';
import { RecoveryScreen } from './src/screens/RecoveryScreen';

const PREF_MODE_KEY = 'echoscope_storage_mode';
const PREF_SERVER_URL_KEY = 'echoscope_server_url';
const PREF_TOKEN_KEY = 'echoscope_session_token';

export default function App() {
  const [storageMode, setStorageMode] = useState<StorageMode>('offline');
  const [serverUrl, setServerUrl] = useState(DEFAULT_SERVER_URL);
  const [token, setToken] = useState<string | null>(null);
  const [state, setState] = useState<SystemState | null>(null);
  const [isInitializing, setIsInitializing] = useState(true);
  const [activeTab, setActiveTab] = useState<ActiveTab>('analysis');
  const [timeframeDays, setTimeframeDays] = useState<TimeframeDays>(14);
  const [language, setLanguage] = useState<LanguageCode>('en');
  const [isCacheUnlocked, setIsCacheUnlocked] = useState(false);
  const [isMenuOpen, setIsMenuOpen] = useState(false);
  const [isUploadOpen, setIsUploadOpen] = useState(false);
  const [isBusy, setIsBusy] = useState(false);
  const [notice, setNotice] = useState<{ kind: 'info' | 'error'; text: string } | null>(null);
  const noticeTimerRef = useRef<ReturnType<typeof setTimeout> | null>(null);

  const t = DICTIONARY[language];

  const showNotice = useCallback((kind: 'info' | 'error', text: string) => {
    setNotice({ kind, text });
    if (noticeTimerRef.current) clearTimeout(noticeTimerRef.current);
    noticeTimerRef.current = setTimeout(() => {
      setNotice((curr) => (curr?.text === text ? null : curr));
    }, 5000);
  }, []);

  useEffect(() => {
    let mounted = true;
    (async () => {
      try {
        const savedMode = (await SecureStore.getItemAsync(PREF_MODE_KEY)) as StorageMode | null;
        const savedUrl = await SecureStore.getItemAsync(PREF_SERVER_URL_KEY);
        const savedToken = await SecureStore.getItemAsync(PREF_TOKEN_KEY);

        const nextMode: StorageMode = savedMode === 'server' ? 'server' : 'offline';
        const nextUrl = savedUrl || DEFAULT_SERVER_URL;
        if (!mounted) return;

        setStorageMode(nextMode);
        setServerUrl(nextUrl);

        if (nextMode === 'offline') {
          const offlineState = await getOfflineSessionState(false);
          if (!mounted) return;
          setState(offlineState);
          if (offlineState?.lastAnalysis?.timeframeDays) {
            setTimeframeDays(offlineState.lastAnalysis.timeframeDays);
          }
        } else if (savedToken) {
          setToken(savedToken);
          const res = await api<SystemState>('/api/state', {
            method: 'GET',
            token: savedToken,
            baseUrl: nextUrl,
          });
          if (!mounted) return;
          if (res.ok && res.data) {
            setState(res.data);
            setIsCacheUnlocked(Boolean(res.data.cacheUnlocked));
            if (res.data.lastAnalysis?.timeframeDays) {
              setTimeframeDays(res.data.lastAnalysis.timeframeDays);
            }
          } else {
            await SecureStore.deleteItemAsync(PREF_TOKEN_KEY);
            setToken(null);
          }
        }
      } finally {
        if (mounted) setIsInitializing(false);
      }
    })();

    return () => {
      mounted = false;
    };
  }, []);

  async function handleChangeStorageMode(mode: StorageMode) {
    setStorageMode(mode);
    setState(null);
    setToken(null);
    setIsCacheUnlocked(false);
    await SecureStore.setItemAsync(PREF_MODE_KEY, mode);
    if (mode === 'offline') {
      const offlineState = await getOfflineSessionState(false);
      setState(offlineState);
    }
  }

  async function handleChangeServerUrl(url: string) {
    setServerUrl(url);
    await SecureStore.setItemAsync(PREF_SERVER_URL_KEY, url);
  }

  async function handleRegister(payload: {
    userName: string;
    email: string;
    password: string;
    deviceType: DeviceType;
    deviceModel: string;
    consentAccepted: boolean;
  }): Promise<string | null> {
    setIsBusy(true);
    try {
      if (storageMode === 'offline') {
        const res = await offlineRegister(payload);
        if (!res.ok) return res.error;
        setState(res.state);
        setIsCacheUnlocked(false);
        setActiveTab('cache');
        return null;
      }

      const res = await api<{ token: string; state: SystemState }>('/api/auth/register', {
        method: 'POST',
        body: payload,
        baseUrl: serverUrl,
      });
      if (!res.ok || !res.data) return res.error || 'Registration failed.';
      setToken(res.data.token);
      await SecureStore.setItemAsync(PREF_TOKEN_KEY, res.data.token);
      setState(res.data.state);
      setIsCacheUnlocked(false);
      setActiveTab('cache');
      return null;
    } finally {
      setIsBusy(false);
    }
  }

  async function handleLogin(payload: {
    email: string;
    password: string;
  }): Promise<string | null> {
    setIsBusy(true);
    try {
      if (storageMode === 'offline') {
        const res = await offlineLogin(payload);
        if (!res.ok) return res.error;
        setState(res.state);
        setIsCacheUnlocked(false);
        setActiveTab('analysis');
        return null;
      }

      const res = await api<{ token: string; state: SystemState }>('/api/auth/login', {
        method: 'POST',
        body: payload,
        baseUrl: serverUrl,
      });
      if (!res.ok || !res.data) return res.error || 'Sign in failed.';
      setToken(res.data.token);
      await SecureStore.setItemAsync(PREF_TOKEN_KEY, res.data.token);
      setState(res.data.state);
      setIsCacheUnlocked(false);
      setActiveTab('analysis');
      return null;
    } finally {
      setIsBusy(false);
    }
  }

  async function handleGoogleAuth(payload: {
    deviceType: DeviceType;
    deviceModel: string;
  }): Promise<string | null> {
    if (storageMode === 'offline') {
      return 'Switch to Server Sync mode to sign in with Google Account.';
    }
    setIsBusy(true);
    try {
      const params = new URLSearchParams({
        deviceType: payload.deviceType,
        deviceModel: payload.deviceModel,
      });
      const res = await api<{ url?: string }>(`/api/auth/google/url?${params.toString()}`, {
        method: 'GET',
        baseUrl: serverUrl,
      });
      if (!res.ok || !res.data?.url) return res.error || 'Unable to start Google Sign-In.';
      await Linking.openURL(res.data.url);
      return null;
    } finally {
      setIsBusy(false);
    }
  }

  async function handleSignOut() {
    setIsBusy(true);
    try {
      if (storageMode === 'offline') {
        await offlineLogout();
      } else {
        await api('/api/auth/logout', { method: 'POST', token, baseUrl: serverUrl });
        await SecureStore.deleteItemAsync(PREF_TOKEN_KEY);
      }
      setToken(null);
      setState(null);
      setIsCacheUnlocked(false);
      setActiveTab('analysis');
    } finally {
      setIsBusy(false);
    }
  }

  async function handleImportContacts(rawText: string): Promise<string | null> {
    setIsBusy(true);
    try {
      if (storageMode === 'offline') {
        const res = await offlineImport(rawText, isCacheUnlocked);
        if (!res.ok) return res.error;
        setState(res.state);
        setActiveTab('analysis');
        showNotice('info', `Imported ${res.importedCount} contacts.`);
        return null;
      }

      const res = await api<{ state: SystemState; importedCount: number }>('/api/import', {
        method: 'POST',
        token,
        body: { rawText },
        baseUrl: serverUrl,
      });
      if (!res.ok || !res.data) return res.error || 'Import failed.';
      setState(res.data.state);
      setActiveTab('analysis');
      showNotice('info', `Imported ${res.data.importedCount} contacts.`);
      return null;
    } finally {
      setIsBusy(false);
    }
  }

  async function handleChangeTimeframe(days: TimeframeDays) {
    setTimeframeDays(days);
    setIsBusy(true);
    try {
      if (storageMode === 'offline') {
        const res = await offlineAnalyze(days, isCacheUnlocked);
        if (res.ok) setState(res.state);
        return;
      }
      const res = await api<{ state: SystemState }>('/api/analyze', {
        method: 'POST',
        token,
        body: { timeframeDays: days },
        baseUrl: serverUrl,
      });
      if (res.ok && res.data) setState(res.data.state);
      else if (res.error) showNotice('error', res.error);
    } finally {
      setIsBusy(false);
    }
  }

  async function handlePruneInactive() {
    if (state && !state.hasCachePin) {
      showNotice('error', 'Create your 4–8 digit Cache PIN first before moving inactive contacts.');
      setActiveTab('cache');
      return;
    }
    setIsBusy(true);
    try {
      if (storageMode === 'offline') {
        const res = await offlinePrune(timeframeDays, isCacheUnlocked);
        if (!res.ok) {
          showNotice('error', res.error);
          return;
        }
        setState(res.state);
        showNotice(
          'info',
          `${res.prunedCount} inactive contact(s) moved to Cache. Export active-contacts.vcf to update Android.`,
        );
        return;
      }

      const res = await api<{ state: SystemState; prunedCount: number }>('/api/prune', {
        method: 'POST',
        token,
        body: { timeframeDays },
        baseUrl: serverUrl,
      });
      if (!res.ok || !res.data) {
        showNotice('error', res.error || 'Could not move inactive contacts to Cache.');
        return;
      }
      setState(res.data.state);
      showNotice(
        'info',
        `${res.data.prunedCount} inactive contact(s) moved to Cache. Export active-contacts.vcf to update Android.`,
      );
    } finally {
      setIsBusy(false);
    }
  }

  async function handleExportActiveVcf() {
    setIsBusy(true);
    try {
      let vcfText = '';
      if (storageMode === 'offline') {
        const res = await offlineExportVcf();
        if (!res.ok) {
          showNotice('error', res.error);
          return;
        }
        vcfText = res.vcf;
      } else {
        const res = await api<string>('/api/export/active.vcf', {
          method: 'GET',
          token,
          responseType: 'text',
          baseUrl: serverUrl,
        });
        if (!res.ok || typeof res.data !== 'string') {
          vcfText = state ? exportContactsToVcf(state.contacts) : '';
        } else {
          vcfText = res.data;
        }
      }

      const fileUri = `${FileSystem.documentDirectory}active-contacts.vcf`;
      await FileSystem.writeAsStringAsync(fileUri, vcfText, {
        encoding: FileSystem.EncodingType.UTF8,
      });
      if (await Sharing.isAvailableAsync()) {
        await Sharing.shareAsync(fileUri, {
          mimeType: 'text/vcard',
          dialogTitle: 'Export active contacts (.vcf)',
        });
      } else {
        showNotice('info', `Saved active-contacts.vcf (${vcfText.length} bytes).`);
      }
    } catch {
      showNotice('error', 'Could not export active-contacts.vcf.');
    } finally {
      setIsBusy(false);
    }
  }

  async function handleSetupPin(pin: string, currentPin?: string): Promise<string | null> {
    setIsBusy(true);
    try {
      if (storageMode === 'offline') {
        const res = await offlineSetupPin(pin, currentPin);
        if (!res.ok) return res.error;
        setState(res.state);
        setIsCacheUnlocked(true);
        showNotice('info', currentPin ? 'Cache PIN updated.' : 'Cache PIN saved.');
        return null;
      }

      const res = await api<{ state: SystemState }>('/api/cache/setup-pin', {
        method: 'POST',
        token,
        body: currentPin ? { pin, currentPin } : { pin },
        baseUrl: serverUrl,
      });
      if (!res.ok || !res.data) return res.error || 'Could not save Cache PIN.';
      setState(res.data.state);
      setIsCacheUnlocked(true);
      showNotice('info', currentPin ? 'Cache PIN updated.' : 'Cache PIN saved.');
      return null;
    } finally {
      setIsBusy(false);
    }
  }

  async function handleUnlockCache(pin: string): Promise<string | null> {
    setIsBusy(true);
    try {
      if (storageMode === 'offline') {
        const res = await offlineUnlockCache(pin);
        if (!res.ok) return res.error;
        setState(res.state);
        setIsCacheUnlocked(true);
        return null;
      }

      const res = await api<{ unlocked: boolean; state: SystemState }>('/api/cache/unlock', {
        method: 'POST',
        token,
        body: { pin },
        baseUrl: serverUrl,
      });
      if (!res.ok || !res.data) return res.error || 'Incorrect Cache PIN.';
      setState(res.data.state);
      setIsCacheUnlocked(true);
      return null;
    } finally {
      setIsBusy(false);
    }
  }

  async function handleLockCache() {
    setIsCacheUnlocked(false);
    if (storageMode === 'server') {
      await api('/api/cache/lock', { method: 'POST', token, baseUrl: serverUrl });
    }
  }

  async function handleRestoreContact(entryId: string, recoveryRequestId?: string) {
    setIsBusy(true);
    try {
      if (storageMode === 'offline') {
        const res = await offlineRestoreContact(entryId, recoveryRequestId, isCacheUnlocked);
        if (!res.ok) {
          showNotice('error', res.error);
          return;
        }
        setState(res.state);
        showNotice('info', `${res.restoredName} restored to your active list.`);
        return;
      }

      const res = await api<{ state: SystemState; restoredName: string }>('/api/cache/restore', {
        method: 'POST',
        token,
        body: { entryId, recoveryRequestId },
        baseUrl: serverUrl,
      });
      if (!res.ok || !res.data) {
        showNotice('error', res.error || 'Unable to restore contact.');
        return;
      }
      setState(res.data.state);
      showNotice('info', `${res.data.restoredName} restored to your active list.`);
    } finally {
      setIsBusy(false);
    }
  }

  async function handleSubmitRecovery(reason: string): Promise<string | null> {
    setIsBusy(true);
    try {
      if (storageMode === 'offline') {
        const res = await offlineSubmitRecovery(reason, isCacheUnlocked);
        if (!res.ok) return res.error;
        setState(res.state);
        showNotice('info', 'Database recovery request created.');
        return null;
      }

      const res = await api<{ state: SystemState }>('/api/recovery-requests', {
        method: 'POST',
        token,
        body: { reason },
        baseUrl: serverUrl,
      });
      if (!res.ok || !res.data) return res.error || 'Could not submit request.';
      setState(res.data.state);
      showNotice('info', 'Database recovery request created.');
      return null;
    } finally {
      setIsBusy(false);
    }
  }

  async function handleSearchRecovery(
    requestId: string,
    clue: string,
  ): Promise<{ matches: MemoryMatchResult[]; error: string | null }> {
    setIsBusy(true);
    try {
      if (storageMode === 'offline') {
        const res = await offlineSearchRecovery(requestId, clue, isCacheUnlocked);
        if (!res.ok) return { matches: [], error: res.error };
        setState(res.state);
        return { matches: res.matches, error: null };
      }

      const res = await api<{ state: SystemState; matches: MemoryMatchResult[] }>(
        `/api/recovery-requests/${requestId}/search`,
        {
          method: 'POST',
          token,
          body: { clue },
          baseUrl: serverUrl,
        },
      );
      if (!res.ok || !res.data) {
        return { matches: [], error: res.error || 'Verification failed.' };
      }
      setState(res.data.state);
      return { matches: res.data.matches, error: null };
    } finally {
      setIsBusy(false);
    }
  }

  const summary = state
    ? state.lastAnalysis && state.lastAnalysis.timeframeDays === timeframeDays
      ? state.lastAnalysis
      : analyzeContacts(state.contacts, state.smsLogs, timeframeDays)
    : null;

  return (
    <SafeAreaProvider>
      <SafeAreaView style={styles.safeArea}>
        <StatusBar style="dark" />
        <TopBar
          title={t.appName}
          language={language}
          storageMode={storageMode}
          onChangeLanguage={setLanguage}
          onOpenMenu={() => setIsMenuOpen(true)}
          showMenuButton={Boolean(state)}
        />

        {notice ? (
          <View
            style={[
              styles.noticeBar,
              notice.kind === 'error' ? styles.noticeError : styles.noticeInfo,
            ]}
          >
            <Text
              style={[
                styles.noticeText,
                { color: notice.kind === 'error' ? COLORS.rose : COLORS.primaryDark },
              ]}
            >
              {notice.text}
            </Text>
          </View>
        ) : null}

        {isInitializing ? (
          <View style={styles.center}>
            <ActivityIndicator size="large" color={COLORS.primary} />
          </View>
        ) : !state || !summary ? (
          <AuthScreen
            t={t}
            storageMode={storageMode}
            serverUrl={serverUrl}
            onChangeStorageMode={handleChangeStorageMode}
            onChangeServerUrl={handleChangeServerUrl}
            onLogin={handleLogin}
            onRegister={handleRegister}
            onGoogleAuth={handleGoogleAuth}
            isBusy={isBusy}
          />
        ) : (
          <View style={styles.mainWrap}>
            {!state.hasCachePin && activeTab !== 'cache' ? (
              <View style={styles.pinBanner}>
                <Text style={styles.pinBannerText}>{t.pinBannerTitle}</Text>
                <TouchableOpacity
                  onPress={() => setActiveTab('cache')}
                  style={styles.pinBannerBtn}
                >
                  <Text style={styles.pinBannerBtnText}>{t.pinBannerBtn}</Text>
                </TouchableOpacity>
              </View>
            ) : null}

            <View style={styles.screenArea}>
              {activeTab === 'analysis' && (
                <AnalysisScreen
                  summary={summary}
                  timeframeDays={timeframeDays}
                  onChangeTimeframe={handleChangeTimeframe}
                  onPruneInactive={handlePruneInactive}
                  onExportActiveVcf={handleExportActiveVcf}
                  onOpenUpload={() => setIsUploadOpen(true)}
                  isBusy={isBusy}
                  t={t}
                />
              )}
              {activeTab === 'phonebook' && (
                <PhonebookScreen
                  contacts={state.contacts}
                  smsLogs={state.smsLogs}
                  onExportActiveVcf={handleExportActiveVcf}
                  t={t}
                />
              )}
              {activeTab === 'cache' && (
                <CacheScreen
                  hasCachePin={state.hasCachePin}
                  cacheCount={state.cacheCount}
                  cacheEntries={state.cache}
                  isUnlocked={isCacheUnlocked}
                  onSetupPin={handleSetupPin}
                  onUnlock={handleUnlockCache}
                  onLock={handleLockCache}
                  onRestoreContact={(id) => handleRestoreContact(id)}
                  onGoToRecovery={() => setActiveTab('recovery')}
                  isBusy={isBusy}
                  t={t}
                />
              )}
              {activeTab === 'recovery' && (
                <RecoveryScreen
                  profile={state.profile}
                  recoveryWaitHours={state.recoveryWaitHours}
                  requests={state.recoveryRequests}
                  onSubmitRequest={handleSubmitRecovery}
                  onSearchClue={handleSearchRecovery}
                  onRestoreFromRecovery={(entryId, reqId) =>
                    handleRestoreContact(entryId, reqId)
                  }
                  isBusy={isBusy}
                  t={t}
                />
              )}
            </View>

            <View style={styles.bottomTabs}>
              {(
                [
                  { id: 'analysis', label: t.navAnalysis, icon: 'analytics-outline' },
                  { id: 'phonebook', label: t.navPhonebook, icon: 'people-outline' },
                  { id: 'cache', label: t.navCache, icon: 'lock-closed-outline' },
                  { id: 'recovery', label: t.navRecovery, icon: 'time-outline' },
                ] as const
              ).map((tab) => {
                const active = activeTab === tab.id;
                return (
                  <TouchableOpacity
                    key={tab.id}
                    onPress={() => setActiveTab(tab.id)}
                    style={styles.bottomTabBtn}
                  >
                    <Ionicons
                      name={tab.icon}
                      size={20}
                      color={active ? COLORS.primary : COLORS.textSoft}
                    />
                    <Text
                      style={[
                        styles.bottomTabText,
                        active && styles.bottomTabTextActive,
                      ]}
                    >
                      {tab.label}
                    </Text>
                  </TouchableOpacity>
                );
              })}
            </View>

            <DrawerMenu
              visible={isMenuOpen}
              onClose={() => setIsMenuOpen(false)}
              profile={state.profile}
              activeTab={activeTab}
              cacheCount={state.cacheCount}
              onSelectTab={setActiveTab}
              onOpenUpload={() => setIsUploadOpen(true)}
              onGoHome={() => setActiveTab('analysis')}
              onSignOut={handleSignOut}
              t={t}
            />

            <UploadModal
              visible={isUploadOpen}
              onClose={() => setIsUploadOpen(false)}
              onImport={handleImportContacts}
              isBusy={isBusy}
              t={t}
            />
          </View>
        )}
      </SafeAreaView>
    </SafeAreaProvider>
  );
}

const styles = StyleSheet.create({
  safeArea: {
    flex: 1,
    backgroundColor: COLORS.bg,
  },
  center: {
    flex: 1,
    alignItems: 'center',
    justifyContent: 'center',
  },
  mainWrap: {
    flex: 1,
  },
  screenArea: {
    flex: 1,
  },
  noticeBar: {
    paddingHorizontal: 14,
    paddingVertical: 10,
    borderBottomWidth: 1,
  },
  noticeInfo: {
    backgroundColor: COLORS.primaryTint,
    borderBottomColor: COLORS.primarySoft,
  },
  noticeError: {
    backgroundColor: COLORS.roseSoft,
    borderBottomColor: '#FECDD3',
  },
  noticeText: {
    fontSize: 12,
    fontWeight: '600',
  },
  pinBanner: {
    flexDirection: 'row',
    alignItems: 'center',
    justifyContent: 'space-between',
    gap: 10,
    backgroundColor: COLORS.amberSoft,
    paddingHorizontal: 14,
    paddingVertical: 9,
    borderBottomWidth: 1,
    borderBottomColor: '#FDE68A',
  },
  pinBannerText: {
    flex: 1,
    fontSize: 12,
    fontWeight: '600',
    color: COLORS.amberText,
  },
  pinBannerBtn: {
    backgroundColor: COLORS.amber,
    paddingHorizontal: 10,
    paddingVertical: 6,
    borderRadius: 6,
  },
  pinBannerBtnText: {
    color: COLORS.white,
    fontSize: 11,
    fontWeight: '700',
  },
  bottomTabs: {
    flexDirection: 'row',
    backgroundColor: COLORS.surface,
    borderTopWidth: 1,
    borderTopColor: COLORS.border,
    paddingVertical: 8,
  },
  bottomTabBtn: {
    flex: 1,
    alignItems: 'center',
    gap: 3,
  },
  bottomTabText: {
    fontSize: 11,
    fontWeight: '600',
    color: COLORS.textSoft,
  },
  bottomTabTextActive: {
    color: COLORS.primary,
    fontWeight: '700',
  },
});

import { useState } from 'react';
import { Ionicons } from '@expo/vector-icons';
import {
  ActivityIndicator,
  ScrollView,
  StyleSheet,
  Text,
  TextInput,
  TouchableOpacity,
  View,
} from 'react-native';
import type { MobileTranslations } from '../lib/i18n';
import { COLORS } from '../lib/theme';
import type { DeviceType, StorageMode } from '../lib/types';

interface AuthScreenProps {
  t: MobileTranslations;
  storageMode: StorageMode;
  serverUrl: string;
  onChangeStorageMode: (mode: StorageMode) => void;
  onChangeServerUrl: (url: string) => void;
  onLogin: (payload: { email: string; password: string }) => Promise<string | null>;
  onRegister: (payload: {
    userName: string;
    email: string;
    password: string;
    deviceType: DeviceType;
    deviceModel: string;
    consentAccepted: boolean;
  }) => Promise<string | null>;
  onGoogleAuth: (payload: { deviceType: DeviceType; deviceModel: string }) => Promise<string | null>;
  isBusy: boolean;
}

export function AuthScreen({
  t,
  storageMode,
  serverUrl,
  onChangeStorageMode,
  onChangeServerUrl,
  onLogin,
  onRegister,
  onGoogleAuth,
  isBusy,
}: AuthScreenProps) {
  const [mode, setMode] = useState<'register' | 'login'>('register');
  const [userName, setUserName] = useState('');
  const [email, setEmail] = useState('');
  const [password, setPassword] = useState('');
  const [deviceType, setDeviceType] = useState<DeviceType>('Android');
  const [deviceModel, setDeviceModel] = useState('Samsung Galaxy · Android 15');
  const [consentAccepted, setConsentAccepted] = useState(false);
  const [showServerConfig, setShowServerConfig] = useState(false);
  const [error, setError] = useState<string | null>(null);

  function handleSelectDevice(nextType: DeviceType) {
    setDeviceType(nextType);
    setDeviceModel(
      nextType === 'Android' ? 'Samsung Galaxy · Android 15' : 'iPhone 15 · iOS 18',
    );
  }

  async function handleSubmit() {
    setError(null);
    if (mode === 'login') {
      const err = await onLogin({ email, password });
      if (err) setError(err);
    } else {
      const err = await onRegister({
        userName,
        email,
        password,
        deviceType,
        deviceModel,
        consentAccepted,
      });
      if (err) setError(err);
    }
  }

  async function handleGooglePress() {
    setError(null);
    const err = await onGoogleAuth({ deviceType, deviceModel });
    if (err) setError(err);
  }

  return (
    <ScrollView contentContainerStyle={styles.scroll} keyboardShouldPersistTaps="handled">
      <View style={styles.card}>
        <View style={styles.accentBar} />
        <View style={styles.inner}>
          <Text style={styles.title}>{t.appName}</Text>
          <Text style={styles.subtitle}>{t.authSubtitle}</Text>

          <View style={styles.storageModeRow}>
            <TouchableOpacity
              onPress={() => onChangeStorageMode('offline')}
              style={[
                styles.storagePill,
                storageMode === 'offline' && styles.storagePillActive,
              ]}
            >
              <Ionicons
                name="phone-portrait-outline"
                size={14}
                color={storageMode === 'offline' ? COLORS.primary : COLORS.textSoft}
              />
              <Text
                style={[
                  styles.storagePillText,
                  storageMode === 'offline' && styles.storagePillTextActive,
                ]}
              >
                {t.modeOffline}
              </Text>
            </TouchableOpacity>

            <TouchableOpacity
              onPress={() => onChangeStorageMode('server')}
              style={[
                styles.storagePill,
                storageMode === 'server' && styles.storagePillActive,
              ]}
            >
              <Ionicons
                name="cloud-outline"
                size={14}
                color={storageMode === 'server' ? COLORS.primary : COLORS.textSoft}
              />
              <Text
                style={[
                  styles.storagePillText,
                  storageMode === 'server' && styles.storagePillTextActive,
                ]}
              >
                {t.modeServer}
              </Text>
            </TouchableOpacity>
          </View>

          {storageMode === 'server' ? (
            <View style={styles.serverBox}>
              <TouchableOpacity
                onPress={() => setShowServerConfig((v) => !v)}
                style={styles.serverToggle}
              >
                <Text style={styles.serverToggleText}>
                  Server URL: {serverUrl.replace(/^https?:\/\//, '').slice(0, 32)}...
                </Text>
                <Ionicons
                  name={showServerConfig ? 'chevron-up' : 'chevron-down'}
                  size={15}
                  color={COLORS.textSoft}
                />
              </TouchableOpacity>
              {showServerConfig ? (
                <TextInput
                  value={serverUrl}
                  onChangeText={onChangeServerUrl}
                  placeholder="https://your-server.example.com"
                  placeholderTextColor={COLORS.textSoft}
                  autoCapitalize="none"
                  keyboardType="url"
                  style={styles.serverInput}
                />
              ) : null}
            </View>
          ) : null}

          <View style={styles.tabs}>
            <TouchableOpacity
              onPress={() => {
                setMode('register');
                setError(null);
              }}
              style={[styles.tab, mode === 'register' && styles.tabActive]}
            >
              <Text style={[styles.tabText, mode === 'register' && styles.tabTextActive]}>
                {t.tabRegister}
              </Text>
            </TouchableOpacity>
            <TouchableOpacity
              onPress={() => {
                setMode('login');
                setError(null);
              }}
              style={[styles.tab, mode === 'login' && styles.tabActive]}
            >
              <Text style={[styles.tabText, mode === 'login' && styles.tabTextActive]}>
                {t.tabSignIn}
              </Text>
            </TouchableOpacity>
          </View>

          {mode === 'register' ? (
            <View style={styles.field}>
              <Text style={styles.label}>Full Name</Text>
              <TextInput
                value={userName}
                onChangeText={setUserName}
                placeholder="e.g. Amina Hassan"
                placeholderTextColor={COLORS.textSoft}
                style={styles.input}
              />
            </View>
          ) : null}

          <View style={styles.field}>
            <Text style={styles.label}>Email Address</Text>
            <TextInput
              value={email}
              onChangeText={setEmail}
              placeholder="you@example.com"
              placeholderTextColor={COLORS.textSoft}
              autoCapitalize="none"
              keyboardType="email-address"
              style={styles.input}
            />
          </View>

          <View style={styles.field}>
            <Text style={styles.label}>
              {mode === 'register' ? 'Password (min 6 characters)' : 'Password'}
            </Text>
            <TextInput
              value={password}
              onChangeText={setPassword}
              placeholder="••••••••"
              placeholderTextColor={COLORS.textSoft}
              secureTextEntry
              style={styles.input}
            />
          </View>

          {mode === 'register' ? (
            <>
              <View style={styles.field}>
                <Text style={styles.label}>Your Phone Device</Text>
                <View style={styles.deviceRow}>
                  <TouchableOpacity
                    onPress={() => handleSelectDevice('Android')}
                    style={[
                      styles.deviceBtn,
                      deviceType === 'Android' && styles.deviceBtnActive,
                    ]}
                  >
                    <Ionicons
                      name="logo-android"
                      size={16}
                      color={deviceType === 'Android' ? COLORS.white : COLORS.textMuted}
                    />
                    <Text
                      style={[
                        styles.deviceBtnText,
                        deviceType === 'Android' && styles.deviceBtnTextActive,
                      ]}
                    >
                      Android
                    </Text>
                  </TouchableOpacity>
                  <TouchableOpacity
                    onPress={() => handleSelectDevice('iPhone')}
                    style={[
                      styles.deviceBtn,
                      deviceType === 'iPhone' && styles.deviceBtnActive,
                    ]}
                  >
                    <Ionicons
                      name="phone-portrait-outline"
                      size={16}
                      color={deviceType === 'iPhone' ? COLORS.white : COLORS.textMuted}
                    />
                    <Text
                      style={[
                        styles.deviceBtnText,
                        deviceType === 'iPhone' && styles.deviceBtnTextActive,
                      ]}
                    >
                      iPhone
                    </Text>
                  </TouchableOpacity>
                </View>
              </View>

              <View style={styles.field}>
                <Text style={styles.label}>Phone Model</Text>
                <TextInput
                  value={deviceModel}
                  onChangeText={setDeviceModel}
                  style={styles.input}
                />
              </View>

              <TouchableOpacity
                onPress={() => setConsentAccepted((v) => !v)}
                style={styles.consentBox}
              >
                <Ionicons
                  name={consentAccepted ? 'checkbox' : 'square-outline'}
                  size={20}
                  color={consentAccepted ? COLORS.primary : COLORS.textSoft}
                />
                <Text style={styles.consentText}>{t.privacyConsentLabel}</Text>
              </TouchableOpacity>
            </>
          ) : null}

          {error ? <Text style={styles.errorText}>{error}</Text> : null}

          <TouchableOpacity
            onPress={handleSubmit}
            disabled={isBusy}
            style={[styles.primaryBtn, isBusy && styles.disabled]}
          >
            {isBusy ? (
              <ActivityIndicator size="small" color={COLORS.white} />
            ) : (
              <Text style={styles.primaryBtnText}>
                {mode === 'register' ? t.registerBtn : t.signInBtn}
              </Text>
            )}
          </TouchableOpacity>

          {storageMode === 'server' ? (
            <>
              <Text style={styles.divider}>{t.orDivider}</Text>
              <TouchableOpacity
                onPress={handleGooglePress}
                disabled={isBusy}
                style={styles.googleBtn}
              >
                <Ionicons name="logo-google" size={16} color={COLORS.text} />
                <Text style={styles.googleBtnText}>
                  {mode === 'register' ? t.googleRegisterBtn : t.googleSignInBtn}
                </Text>
              </TouchableOpacity>
            </>
          ) : null}
        </View>
      </View>
    </ScrollView>
  );
}

const styles = StyleSheet.create({
  scroll: {
    padding: 16,
    paddingBottom: 36,
  },
  card: {
    backgroundColor: COLORS.surface,
    borderRadius: 16,
    borderWidth: 1,
    borderColor: COLORS.border,
    overflow: 'hidden',
  },
  accentBar: {
    height: 4,
    backgroundColor: COLORS.primary,
  },
  inner: {
    padding: 18,
    gap: 12,
  },
  title: {
    fontSize: 22,
    fontWeight: '700',
    color: COLORS.text,
    textAlign: 'center',
  },
  subtitle: {
    fontSize: 13,
    lineHeight: 19,
    color: COLORS.textMuted,
    textAlign: 'center',
    marginBottom: 4,
  },
  storageModeRow: {
    flexDirection: 'row',
    gap: 8,
  },
  storagePill: {
    flex: 1,
    flexDirection: 'row',
    alignItems: 'center',
    justifyContent: 'center',
    gap: 6,
    paddingVertical: 8,
    borderRadius: 8,
    borderWidth: 1,
    borderColor: COLORS.border,
    backgroundColor: COLORS.bg,
  },
  storagePillActive: {
    borderColor: COLORS.primary,
    backgroundColor: COLORS.primaryTint,
  },
  storagePillText: {
    fontSize: 12,
    fontWeight: '600',
    color: COLORS.textSoft,
  },
  storagePillTextActive: {
    color: COLORS.primaryDark,
  },
  serverBox: {
    backgroundColor: COLORS.bg,
    borderRadius: 8,
    borderWidth: 1,
    borderColor: COLORS.border,
    padding: 8,
    gap: 6,
  },
  serverToggle: {
    flexDirection: 'row',
    alignItems: 'center',
    justifyContent: 'space-between',
  },
  serverToggleText: {
    fontSize: 11,
    fontFamily: 'monospace',
    color: COLORS.textMuted,
  },
  serverInput: {
    backgroundColor: COLORS.surface,
    borderWidth: 1,
    borderColor: COLORS.borderStrong,
    borderRadius: 6,
    paddingHorizontal: 10,
    paddingVertical: 7,
    fontSize: 12,
    color: COLORS.text,
  },
  tabs: {
    flexDirection: 'row',
    backgroundColor: COLORS.surfaceAlt,
    borderRadius: 10,
    padding: 4,
  },
  tab: {
    flex: 1,
    paddingVertical: 9,
    borderRadius: 8,
    alignItems: 'center',
  },
  tabActive: {
    backgroundColor: COLORS.indigo,
  },
  tabText: {
    fontSize: 13,
    fontWeight: '700',
    color: COLORS.textMuted,
  },
  tabTextActive: {
    color: COLORS.white,
  },
  field: {
    gap: 5,
  },
  label: {
    fontSize: 12,
    fontWeight: '600',
    color: COLORS.textMuted,
  },
  input: {
    backgroundColor: COLORS.surface,
    borderWidth: 1,
    borderColor: COLORS.borderStrong,
    borderRadius: 10,
    paddingHorizontal: 12,
    paddingVertical: 10,
    fontSize: 14,
    color: COLORS.text,
  },
  deviceRow: {
    flexDirection: 'row',
    gap: 8,
  },
  deviceBtn: {
    flex: 1,
    flexDirection: 'row',
    alignItems: 'center',
    justifyContent: 'center',
    gap: 6,
    paddingVertical: 10,
    borderRadius: 10,
    borderWidth: 1,
    borderColor: COLORS.borderStrong,
    backgroundColor: COLORS.surface,
  },
  deviceBtnActive: {
    backgroundColor: COLORS.primary,
    borderColor: COLORS.primary,
  },
  deviceBtnText: {
    fontSize: 13,
    fontWeight: '600',
    color: COLORS.textMuted,
  },
  deviceBtnTextActive: {
    color: COLORS.white,
  },
  consentBox: {
    flexDirection: 'row',
    alignItems: 'flex-start',
    gap: 10,
    backgroundColor: COLORS.bg,
    borderWidth: 1,
    borderColor: COLORS.border,
    borderRadius: 10,
    padding: 10,
  },
  consentText: {
    flex: 1,
    fontSize: 12,
    lineHeight: 17,
    color: COLORS.textMuted,
  },
  errorText: {
    fontSize: 12,
    fontWeight: '600',
    color: COLORS.rose,
  },
  primaryBtn: {
    backgroundColor: COLORS.indigo,
    paddingVertical: 13,
    borderRadius: 10,
    alignItems: 'center',
    marginTop: 2,
  },
  primaryBtnText: {
    color: COLORS.white,
    fontSize: 14,
    fontWeight: '700',
  },
  disabled: {
    opacity: 0.6,
  },
  divider: {
    textAlign: 'center',
    fontSize: 11,
    color: COLORS.textSoft,
    marginTop: 4,
  },
  googleBtn: {
    flexDirection: 'row',
    alignItems: 'center',
    justifyContent: 'center',
    gap: 8,
    paddingVertical: 11,
    borderRadius: 10,
    borderWidth: 1,
    borderColor: COLORS.borderStrong,
    backgroundColor: COLORS.surface,
  },
  googleBtnText: {
    fontSize: 13,
    fontWeight: '600',
    color: COLORS.text,
  },
});

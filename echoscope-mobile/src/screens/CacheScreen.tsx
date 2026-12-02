import { useMemo, useState } from 'react';
import { Ionicons } from '@expo/vector-icons';
import { ScrollView, StyleSheet, Text, TextInput, TouchableOpacity, View } from 'react-native';
import { isValidPin } from '../lib/analyzer';
import type { MobileTranslations } from '../lib/i18n';
import { COLORS } from '../lib/theme';
import type { CacheEntry } from '../lib/types';

interface CacheScreenProps {
  hasCachePin: boolean;
  cacheCount: number;
  cacheEntries: CacheEntry[];
  isUnlocked: boolean;
  onSetupPin: (pin: string, currentPin?: string) => Promise<string | null>;
  onUnlock: (pin: string) => Promise<string | null>;
  onLock: () => void;
  onRestoreContact: (entryId: string) => Promise<void>;
  onGoToRecovery: () => void;
  isBusy: boolean;
  t: MobileTranslations;
}

export function CacheScreen({
  hasCachePin,
  cacheCount,
  cacheEntries,
  isUnlocked,
  onSetupPin,
  onUnlock,
  onLock,
  onRestoreContact,
  onGoToRecovery,
  isBusy,
  t,
}: CacheScreenProps) {
  const [pin, setPin] = useState('');
  const [currentPin, setCurrentPin] = useState('');
  const [newPin, setNewPin] = useState('');
  const [search, setSearch] = useState('');
  const [showChangePin, setShowChangePin] = useState(false);
  const [error, setError] = useState<string | null>(null);
  const [changeError, setChangeError] = useState<string | null>(null);

  const filtered = useMemo(() => {
    const q = search.trim().toLowerCase();
    if (!q) return cacheEntries;
    return cacheEntries.filter(
      (e) => e.savedName.toLowerCase().includes(q) || e.phone.toLowerCase().includes(q),
    );
  }, [cacheEntries, search]);

  async function handleFirstTimePin() {
    setError(null);
    if (!isValidPin(pin)) {
      setError('Cache PIN must be 4–8 digits.');
      return;
    }
    const err = await onSetupPin(pin.trim());
    if (err) {
      setError(err);
    } else {
      setPin('');
    }
  }

  async function handleUnlock() {
    setError(null);
    if (!isValidPin(pin)) {
      setError('Cache PIN must be 4–8 digits.');
      return;
    }
    const err = await onUnlock(pin.trim());
    if (err) {
      setError(err);
    } else {
      setPin('');
    }
  }

  async function handleChangePin() {
    setChangeError(null);
    if (!isValidPin(currentPin) || !isValidPin(newPin)) {
      setChangeError('Both current and new Cache PINs must be 4–8 digits.');
      return;
    }
    const err = await onSetupPin(newPin.trim(), currentPin.trim());
    if (err) {
      setChangeError(err);
    } else {
      setCurrentPin('');
      setNewPin('');
      setShowChangePin(false);
    }
  }

  if (!hasCachePin) {
    return (
      <ScrollView contentContainerStyle={styles.scroll} keyboardShouldPersistTaps="handled">
        <View style={styles.card}>
          <View style={styles.iconCircle}>
            <Ionicons name="key-outline" size={24} color={COLORS.primary} />
          </View>
          <Text style={styles.title}>{t.setupCachePinTitle}</Text>
          <Text style={styles.desc}>{t.setupCachePinDesc}</Text>

          <Text style={styles.label}>{t.enterPinPrompt}</Text>
          <TextInput
            value={pin}
            onChangeText={(txt) => setPin(txt.replace(/\D/g, '').slice(0, 8))}
            placeholder="1234"
            placeholderTextColor={COLORS.textSoft}
            keyboardType="number-pad"
            maxLength={8}
            secureTextEntry
            style={styles.pinInput}
          />
          {error ? <Text style={styles.errorText}>{error}</Text> : null}

          <TouchableOpacity
            onPress={handleFirstTimePin}
            disabled={isBusy}
            style={[styles.primaryBtn, isBusy && styles.disabled]}
          >
            <Text style={styles.primaryBtnText}>{t.saveCachePinBtn}</Text>
          </TouchableOpacity>
        </View>
      </ScrollView>
    );
  }

  if (!isUnlocked) {
    return (
      <ScrollView contentContainerStyle={styles.scroll} keyboardShouldPersistTaps="handled">
        <View style={styles.card}>
          <View style={styles.iconCircle}>
            <Ionicons name="lock-closed-outline" size={24} color={COLORS.primary} />
          </View>
          <Text style={styles.title}>{t.cacheTitle}</Text>
          <Text style={styles.desc}>{t.cacheDesc}</Text>
          <Text style={styles.countBadge}>{cacheCount} contacts archived</Text>

          <Text style={styles.label}>{t.enterPinPrompt}</Text>
          <TextInput
            value={pin}
            onChangeText={(txt) => setPin(txt.replace(/\D/g, '').slice(0, 8))}
            placeholder="••••"
            placeholderTextColor={COLORS.textSoft}
            keyboardType="number-pad"
            maxLength={8}
            secureTextEntry
            style={styles.pinInput}
          />
          {error ? <Text style={styles.errorText}>{error}</Text> : null}

          <TouchableOpacity
            onPress={handleUnlock}
            disabled={isBusy}
            style={[styles.primaryBtn, isBusy && styles.disabled]}
          >
            <Text style={styles.primaryBtnText}>{t.unlockCache}</Text>
          </TouchableOpacity>

          <View style={styles.recoveryFooter}>
            <Text style={styles.recoveryPrompt}>{t.cantAccessCache}</Text>
            <TouchableOpacity onPress={onGoToRecovery}>
              <Text style={styles.recoveryLink}>{t.requestFromDbLink}</Text>
            </TouchableOpacity>
          </View>
        </View>
      </ScrollView>
    );
  }

  return (
    <ScrollView contentContainerStyle={styles.scroll} keyboardShouldPersistTaps="handled">
      <View style={styles.unlockedHeader}>
        <View style={styles.unlockedTop}>
          <View style={{ flex: 1 }}>
            <Text style={styles.title}>{t.cacheTitle}</Text>
            <Text style={styles.desc}>{cacheEntries.length} archived contacts</Text>
          </View>
          <View style={styles.headerActions}>
            <TouchableOpacity
              onPress={() => {
                setShowChangePin((v) => !v);
                setChangeError(null);
              }}
              style={styles.smallBtn}
            >
              <Text style={styles.smallBtnText}>{t.changePinBtn}</Text>
            </TouchableOpacity>
            <TouchableOpacity onPress={onLock} style={styles.lockBtn}>
              <Ionicons name="lock-closed-outline" size={14} color={COLORS.rose} />
              <Text style={styles.lockBtnText}>{t.lockCache}</Text>
            </TouchableOpacity>
          </View>
        </View>

        {showChangePin ? (
          <View style={styles.changePinBox}>
            <Text style={styles.label}>{t.currentPinPrompt}</Text>
            <TextInput
              value={currentPin}
              onChangeText={(txt) => setCurrentPin(txt.replace(/\D/g, '').slice(0, 8))}
              placeholder="••••"
              placeholderTextColor={COLORS.textSoft}
              keyboardType="number-pad"
              maxLength={8}
              secureTextEntry
              style={styles.pinInput}
            />
            <Text style={styles.label}>{t.newPinPrompt}</Text>
            <TextInput
              value={newPin}
              onChangeText={(txt) => setNewPin(txt.replace(/\D/g, '').slice(0, 8))}
              placeholder="••••"
              placeholderTextColor={COLORS.textSoft}
              keyboardType="number-pad"
              maxLength={8}
              secureTextEntry
              style={styles.pinInput}
            />
            {changeError ? <Text style={styles.errorText}>{changeError}</Text> : null}
            <TouchableOpacity
              onPress={handleChangePin}
              disabled={isBusy}
              style={styles.primaryBtn}
            >
              <Text style={styles.primaryBtnText}>{t.saveNewPinBtn}</Text>
            </TouchableOpacity>
          </View>
        ) : null}

        <View style={styles.searchWrap}>
          <Ionicons name="search-outline" size={16} color={COLORS.textSoft} />
          <TextInput
            value={search}
            onChangeText={setSearch}
            placeholder={t.searchCache}
            placeholderTextColor={COLORS.textSoft}
            style={styles.searchInput}
          />
        </View>
      </View>

      {filtered.length === 0 ? (
        <View style={styles.emptyCard}>
          <Text style={styles.emptyText}>No contacts in Cache yet.</Text>
        </View>
      ) : (
        <View style={styles.listCard}>
          {filtered.map((entry) => (
            <View key={entry.id} style={styles.entryRow}>
              <View style={{ flex: 1 }}>
                <Text style={styles.entryName}>{entry.savedName}</Text>
                <Text style={styles.entryPhone}>{entry.phone}</Text>
                <Text style={styles.entryMeta}>
                  Inactive {entry.daysInactiveAtDeletion}d · {entry.interactionPctAtDeletion}% share
                </Text>
              </View>
              <TouchableOpacity
                onPress={() => onRestoreContact(entry.id)}
                disabled={isBusy}
                style={styles.restoreBtn}
              >
                <Ionicons name="refresh-outline" size={15} color={COLORS.primaryDark} />
                <Text style={styles.restoreText}>{t.restoreToPhone}</Text>
              </TouchableOpacity>
            </View>
          ))}
        </View>
      )}
    </ScrollView>
  );
}

const styles = StyleSheet.create({
  scroll: {
    padding: 14,
    gap: 12,
    paddingBottom: 32,
  },
  card: {
    backgroundColor: COLORS.surface,
    borderWidth: 1,
    borderColor: COLORS.border,
    borderRadius: 16,
    padding: 20,
    gap: 10,
  },
  iconCircle: {
    width: 48,
    height: 48,
    borderRadius: 14,
    backgroundColor: COLORS.primaryTint,
    alignItems: 'center',
    justifyContent: 'center',
    alignSelf: 'center',
  },
  title: {
    fontSize: 17,
    fontWeight: '700',
    color: COLORS.text,
  },
  desc: {
    fontSize: 12,
    lineHeight: 18,
    color: COLORS.textMuted,
  },
  countBadge: {
    alignSelf: 'flex-start',
    fontSize: 12,
    fontWeight: '700',
    color: COLORS.primaryDark,
    backgroundColor: COLORS.primaryTint,
    paddingHorizontal: 10,
    paddingVertical: 4,
    borderRadius: 6,
  },
  label: {
    fontSize: 12,
    fontWeight: '600',
    color: COLORS.textMuted,
    marginTop: 4,
  },
  pinInput: {
    backgroundColor: COLORS.bg,
    borderWidth: 1,
    borderColor: COLORS.borderStrong,
    borderRadius: 10,
    paddingHorizontal: 14,
    paddingVertical: 11,
    fontSize: 18,
    letterSpacing: 4,
    textAlign: 'center',
    color: COLORS.text,
  },
  errorText: {
    fontSize: 12,
    fontWeight: '600',
    color: COLORS.rose,
  },
  primaryBtn: {
    backgroundColor: COLORS.primary,
    paddingVertical: 13,
    borderRadius: 10,
    alignItems: 'center',
    marginTop: 4,
  },
  primaryBtnText: {
    color: COLORS.white,
    fontSize: 14,
    fontWeight: '700',
  },
  disabled: {
    opacity: 0.6,
  },
  recoveryFooter: {
    marginTop: 10,
    paddingTop: 12,
    borderTopWidth: 1,
    borderTopColor: COLORS.border,
    alignItems: 'center',
    gap: 4,
  },
  recoveryPrompt: {
    fontSize: 12,
    color: COLORS.textSoft,
  },
  recoveryLink: {
    fontSize: 13,
    fontWeight: '700',
    color: COLORS.amber,
  },
  unlockedHeader: {
    backgroundColor: COLORS.surface,
    borderWidth: 1,
    borderColor: COLORS.border,
    borderRadius: 14,
    padding: 14,
    gap: 12,
  },
  unlockedTop: {
    flexDirection: 'row',
    alignItems: 'flex-start',
    justifyContent: 'space-between',
    gap: 8,
  },
  headerActions: {
    flexDirection: 'row',
    gap: 6,
  },
  smallBtn: {
    paddingHorizontal: 10,
    paddingVertical: 7,
    borderRadius: 8,
    borderWidth: 1,
    borderColor: COLORS.borderStrong,
    backgroundColor: COLORS.surface,
  },
  smallBtnText: {
    fontSize: 12,
    fontWeight: '600',
    color: COLORS.text,
  },
  lockBtn: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: 4,
    paddingHorizontal: 10,
    paddingVertical: 7,
    borderRadius: 8,
    backgroundColor: COLORS.roseSoft,
  },
  lockBtnText: {
    fontSize: 12,
    fontWeight: '700',
    color: COLORS.rose,
  },
  changePinBox: {
    backgroundColor: COLORS.bg,
    borderWidth: 1,
    borderColor: COLORS.border,
    borderRadius: 10,
    padding: 12,
    gap: 6,
  },
  searchWrap: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: 8,
    borderWidth: 1,
    borderColor: COLORS.borderStrong,
    borderRadius: 10,
    paddingHorizontal: 12,
    paddingVertical: 8,
    backgroundColor: COLORS.bg,
  },
  searchInput: {
    flex: 1,
    fontSize: 13,
    color: COLORS.text,
  },
  emptyCard: {
    backgroundColor: COLORS.surface,
    borderWidth: 1,
    borderColor: COLORS.border,
    borderRadius: 14,
    padding: 28,
    alignItems: 'center',
  },
  emptyText: {
    fontSize: 13,
    color: COLORS.textSoft,
  },
  listCard: {
    backgroundColor: COLORS.surface,
    borderWidth: 1,
    borderColor: COLORS.border,
    borderRadius: 14,
    overflow: 'hidden',
  },
  entryRow: {
    padding: 13,
    borderBottomWidth: 1,
    borderBottomColor: COLORS.border,
    flexDirection: 'row',
    alignItems: 'center',
    justifyContent: 'space-between',
    gap: 10,
  },
  entryName: {
    fontSize: 14,
    fontWeight: '700',
    color: COLORS.text,
  },
  entryPhone: {
    fontSize: 12,
    fontFamily: 'monospace',
    color: COLORS.textMuted,
  },
  entryMeta: {
    fontSize: 11,
    color: COLORS.textSoft,
    marginTop: 2,
  },
  restoreBtn: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: 4,
    paddingHorizontal: 10,
    paddingVertical: 8,
    borderRadius: 8,
    backgroundColor: COLORS.primaryTint,
    borderWidth: 1,
    borderColor: COLORS.primarySoft,
  },
  restoreText: {
    fontSize: 11,
    fontWeight: '700',
    color: COLORS.primaryDark,
  },
});

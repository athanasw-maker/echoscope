import { useEffect, useState } from 'react';
import { Ionicons } from '@expo/vector-icons';
import { ScrollView, StyleSheet, Text, TextInput, TouchableOpacity, View } from 'react-native';
import { getRecoveryTiming } from '../lib/analyzer';
import type { MobileTranslations } from '../lib/i18n';
import { COLORS } from '../lib/theme';
import type { MemoryMatchResult, RecoveryRequest, UserDeviceProfile } from '../lib/types';

interface RecoveryScreenProps {
  profile: UserDeviceProfile;
  recoveryWaitHours: number;
  requests: RecoveryRequest[];
  onSubmitRequest: (reason: string) => Promise<string | null>;
  onSearchClue: (
    requestId: string,
    clue: string,
  ) => Promise<{ matches: MemoryMatchResult[]; error: string | null }>;
  onRestoreFromRecovery: (entryId: string, recoveryRequestId: string) => Promise<void>;
  isBusy: boolean;
  t: MobileTranslations;
}

export function RecoveryScreen({
  profile,
  recoveryWaitHours,
  requests,
  onSubmitRequest,
  onSearchClue,
  onRestoreFromRecovery,
  isBusy,
  t,
}: RecoveryScreenProps) {
  const [nowMs, setNowMs] = useState(() => Date.now());
  const [reason, setReason] = useState('');
  const [formError, setFormError] = useState<string | null>(null);
  const [cluesByReq, setCluesByReq] = useState<Record<string, string>>({});
  const [resultsByReq, setResultsByReq] = useState<Record<string, MemoryMatchResult[]>>({});
  const [errorsByReq, setErrorsByReq] = useState<Record<string, string | null>>({});

  useEffect(() => {
    const id = setInterval(() => setNowMs(Date.now()), 1000);
    return () => clearInterval(id);
  }, []);

  async function handleSubmit() {
    setFormError(null);
    const err = await onSubmitRequest(reason);
    if (err) {
      setFormError(err);
    } else {
      setReason('');
    }
  }

  async function handleSearch(requestId: string) {
    const clue = cluesByReq[requestId] ?? '';
    setErrorsByReq((prev) => ({ ...prev, [requestId]: null }));
    const res = await onSearchClue(requestId, clue);
    if (res.error) {
      setErrorsByReq((prev) => ({ ...prev, [requestId]: res.error }));
    } else {
      setResultsByReq((prev) => ({ ...prev, [requestId]: res.matches }));
    }
  }

  return (
    <ScrollView contentContainerStyle={styles.scroll} keyboardShouldPersistTaps="handled">
      <View style={styles.card}>
        <Text style={styles.title}>{t.recoveryTitle}</Text>
        <Text style={styles.desc}>{t.recoveryDesc}</Text>

        <View style={styles.metaBox}>
          <View style={styles.metaRow}>
            <Text style={styles.metaLabel}>{t.systemWaitWindow}</Text>
            <Text style={styles.metaValue}>
              {recoveryWaitHours} {t.hoursLabel}
            </Text>
          </View>
          <View style={styles.metaRow}>
            <Text style={styles.metaLabel}>{t.loggedIdentity}</Text>
            <Text style={styles.metaValue}>
              {profile.userName} · {profile.deviceType}
            </Text>
          </View>
        </View>

        <Text style={styles.label}>{t.reasonLabel}</Text>
        <TextInput
          value={reason}
          onChangeText={setReason}
          placeholder="e.g. Forgot Cache PIN or switched Android phone..."
          placeholderTextColor={COLORS.textSoft}
          multiline
          style={styles.textarea}
        />
        {formError ? <Text style={styles.errorText}>{formError}</Text> : null}

        <TouchableOpacity
          onPress={handleSubmit}
          disabled={isBusy}
          style={[styles.amberBtn, isBusy && styles.disabled]}
        >
          <Text style={styles.amberBtnText}>
            {t.submitRequestBtn} ({recoveryWaitHours}h)
          </Text>
        </TouchableOpacity>
      </View>

      {requests.length === 0 ? (
        <View style={styles.emptyCard}>
          <Text style={styles.emptyText}>No database recovery requests yet.</Text>
        </View>
      ) : (
        requests.map((req) => {
          const timing = getRecoveryTiming(req, nowMs);
          const matches = resultsByReq[req.id] ?? [];
          const reqErr = errorsByReq[req.id];

          return (
            <View key={req.id} style={styles.reqCard}>
              <View style={styles.reqHeader}>
                <Text style={styles.reqTitle}>{req.requesterUserName}</Text>
                <View
                  style={[
                    styles.statusPill,
                    { backgroundColor: timing.isUnlocked ? COLORS.emeraldSoft : COLORS.amberSoft },
                  ]}
                >
                  <Ionicons
                    name={timing.isUnlocked ? 'shield-checkmark-outline' : 'time-outline'}
                    size={13}
                    color={timing.isUnlocked ? COLORS.emerald : COLORS.amberText}
                  />
                  <Text
                    style={[
                      styles.statusText,
                      { color: timing.isUnlocked ? COLORS.emerald : COLORS.amberText },
                    ]}
                  >
                    {timing.isUnlocked ? 'Unlocked' : timing.formattedRemaining}
                  </Text>
                </View>
              </View>

              <Text style={styles.reqReason}>{req.reason}</Text>

              {!timing.isUnlocked ? (
                <View style={styles.lockedBanner}>
                  <Text style={styles.lockedBannerText}>
                    {t.lockedNotice} ({timing.formattedRemaining})
                  </Text>
                </View>
              ) : (
                <View style={styles.searchSection}>
                  <Text style={styles.unlockedBanner}>{t.unlockedNotice}</Text>
                  <Text style={styles.label}>{t.memoryClueLabel}</Text>
                  <View style={styles.clueRow}>
                    <TextInput
                      value={cluesByReq[req.id] ?? ''}
                      onChangeText={(txt) =>
                        setCluesByReq((prev) => ({ ...prev, [req.id]: txt }))
                      }
                      placeholder={t.memoryCluePlaceholder}
                      placeholderTextColor={COLORS.textSoft}
                      style={styles.clueInput}
                    />
                    <TouchableOpacity
                      onPress={() => handleSearch(req.id)}
                      disabled={isBusy}
                      style={styles.searchBtn}
                    >
                      <Text style={styles.searchBtnText}>{t.searchDatabaseBtn}</Text>
                    </TouchableOpacity>
                  </View>
                  {reqErr ? <Text style={styles.errorText}>{reqErr}</Text> : null}

                  {matches.map((m) => (
                    <View key={m.entry.id} style={styles.matchRow}>
                      <View style={{ flex: 1 }}>
                        <Text style={styles.matchName}>{m.entry.savedName}</Text>
                        <Text style={styles.matchPhone}>{m.entry.phone}</Text>
                        <Text style={styles.matchMeta}>
                          {m.matchReason} ({m.score}%)
                        </Text>
                      </View>
                      <TouchableOpacity
                        onPress={() => onRestoreFromRecovery(m.entry.id, req.id)}
                        disabled={isBusy}
                        style={styles.restoreBtn}
                      >
                        <Text style={styles.restoreBtnText}>{t.restoreToPhone}</Text>
                      </TouchableOpacity>
                    </View>
                  ))}
                </View>
              )}
            </View>
          );
        })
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
    borderRadius: 14,
    padding: 16,
    gap: 10,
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
  metaBox: {
    backgroundColor: COLORS.bg,
    borderRadius: 10,
    padding: 10,
    gap: 5,
    borderWidth: 1,
    borderColor: COLORS.border,
  },
  metaRow: {
    flexDirection: 'row',
    justifyContent: 'space-between',
  },
  metaLabel: {
    fontSize: 12,
    color: COLORS.textSoft,
  },
  metaValue: {
    fontSize: 12,
    fontWeight: '700',
    color: COLORS.text,
  },
  label: {
    fontSize: 12,
    fontWeight: '600',
    color: COLORS.textMuted,
  },
  textarea: {
    minHeight: 76,
    borderWidth: 1,
    borderColor: COLORS.borderStrong,
    borderRadius: 10,
    padding: 10,
    fontSize: 13,
    color: COLORS.text,
    textAlignVertical: 'top',
  },
  errorText: {
    fontSize: 12,
    fontWeight: '600',
    color: COLORS.rose,
  },
  amberBtn: {
    backgroundColor: COLORS.amber,
    paddingVertical: 13,
    borderRadius: 10,
    alignItems: 'center',
  },
  amberBtnText: {
    color: COLORS.white,
    fontSize: 14,
    fontWeight: '700',
  },
  disabled: {
    opacity: 0.6,
  },
  emptyCard: {
    backgroundColor: COLORS.surface,
    borderWidth: 1,
    borderColor: COLORS.border,
    borderRadius: 14,
    padding: 24,
    alignItems: 'center',
  },
  emptyText: {
    fontSize: 13,
    color: COLORS.textSoft,
  },
  reqCard: {
    backgroundColor: COLORS.surface,
    borderWidth: 1,
    borderColor: COLORS.border,
    borderRadius: 14,
    padding: 14,
    gap: 10,
  },
  reqHeader: {
    flexDirection: 'row',
    justifyContent: 'space-between',
    alignItems: 'center',
  },
  reqTitle: {
    fontSize: 14,
    fontWeight: '700',
    color: COLORS.text,
  },
  statusPill: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: 4,
    paddingHorizontal: 8,
    paddingVertical: 4,
    borderRadius: 6,
  },
  statusText: {
    fontSize: 11,
    fontWeight: '700',
    fontFamily: 'monospace',
  },
  reqReason: {
    fontSize: 13,
    color: COLORS.textMuted,
  },
  lockedBanner: {
    backgroundColor: COLORS.amberSoft,
    padding: 10,
    borderRadius: 8,
  },
  lockedBannerText: {
    fontSize: 12,
    color: COLORS.amberText,
  },
  searchSection: {
    gap: 8,
    paddingTop: 8,
    borderTopWidth: 1,
    borderTopColor: COLORS.border,
  },
  unlockedBanner: {
    fontSize: 12,
    fontWeight: '600',
    color: COLORS.emerald,
  },
  clueRow: {
    flexDirection: 'row',
    gap: 8,
  },
  clueInput: {
    flex: 1,
    borderWidth: 1,
    borderColor: COLORS.borderStrong,
    borderRadius: 8,
    paddingHorizontal: 10,
    paddingVertical: 8,
    fontSize: 13,
    color: COLORS.text,
  },
  searchBtn: {
    backgroundColor: COLORS.emerald,
    paddingHorizontal: 12,
    borderRadius: 8,
    justifyContent: 'center',
  },
  searchBtnText: {
    color: COLORS.white,
    fontSize: 12,
    fontWeight: '700',
  },
  matchRow: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: 8,
    padding: 10,
    borderRadius: 8,
    backgroundColor: COLORS.emeraldSoft,
  },
  matchName: {
    fontSize: 13,
    fontWeight: '700',
    color: COLORS.text,
  },
  matchPhone: {
    fontSize: 12,
    fontFamily: 'monospace',
    color: COLORS.textMuted,
  },
  matchMeta: {
    fontSize: 11,
    color: COLORS.textSoft,
  },
  restoreBtn: {
    backgroundColor: COLORS.surface,
    borderWidth: 1,
    borderColor: COLORS.emerald,
    paddingHorizontal: 10,
    paddingVertical: 7,
    borderRadius: 8,
  },
  restoreBtnText: {
    fontSize: 11,
    fontWeight: '700',
    color: COLORS.emerald,
  },
});

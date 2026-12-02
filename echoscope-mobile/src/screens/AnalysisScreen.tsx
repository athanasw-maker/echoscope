import { useMemo, useState } from 'react';
import { Ionicons } from '@expo/vector-icons';
import {
  Modal,
  ScrollView,
  StyleSheet,
  Text,
  TextInput,
  TouchableOpacity,
  View,
} from 'react-native';
import type { MobileTranslations } from '../lib/i18n';
import { COLORS } from '../lib/theme';
import type { AnalysisSummary, AnalyzedContact, TimeframeDays } from '../lib/types';

interface AnalysisScreenProps {
  summary: AnalysisSummary;
  timeframeDays: TimeframeDays;
  onChangeTimeframe: (days: TimeframeDays) => void;
  onPruneInactive: () => void;
  onExportActiveVcf: () => void;
  onOpenUpload: () => void;
  isBusy: boolean;
  t: MobileTranslations;
}

const TIMEFRAMES: TimeframeDays[] = [7, 14, 21, 30];

export function AnalysisScreen({
  summary,
  timeframeDays,
  onChangeTimeframe,
  onPruneInactive,
  onExportActiveVcf,
  onOpenUpload,
  isBusy,
  t,
}: AnalysisScreenProps) {
  const [filter, setFilter] = useState('');
  const [selected, setSelected] = useState<AnalyzedContact | null>(null);

  const filtered = useMemo(() => {
    const q = filter.trim().toLowerCase();
    if (!q) return summary.results;
    return summary.results.filter(
      (r) =>
        r.contact.savedName.toLowerCase().includes(q) ||
        r.contact.phone.toLowerCase().includes(q),
    );
  }, [filter, summary.results]);

  return (
    <ScrollView contentContainerStyle={styles.scroll} keyboardShouldPersistTaps="handled">
      <View style={styles.kpiGrid}>
        <View style={styles.kpiCard}>
          <Text style={styles.kpiLabel}>{t.kpiContacts}</Text>
          <Text style={styles.kpiValue}>{summary.totalContacts}</Text>
        </View>
        <View style={styles.kpiCard}>
          <Text style={styles.kpiLabel}>{t.kpiInteractions}</Text>
          <Text style={styles.kpiValue}>{summary.totalInteractions}</Text>
        </View>
        <View style={styles.kpiCard}>
          <Text style={styles.kpiLabel}>{t.kpiTopShare}</Text>
          <Text style={styles.kpiValue} numberOfLines={1}>
            {summary.topContactName ? `${summary.topContactPct}%` : '0%'}
          </Text>
          <Text style={styles.kpiSub} numberOfLines={1}>
            {summary.topContactName ?? '—'}
          </Text>
        </View>
        <View style={[styles.kpiCard, summary.inactiveCount > 0 && styles.kpiWarn]}>
          <Text style={styles.kpiLabel}>{t.kpiInactive}</Text>
          <Text
            style={[
              styles.kpiValue,
              summary.inactiveCount > 0 && { color: COLORS.amberText },
            ]}
          >
            {summary.inactiveCount}
          </Text>
        </View>
      </View>

      <View style={styles.card}>
        <Text style={styles.cardTitle}>{t.timeframeHeading}</Text>
        <Text style={styles.cardDesc}>{t.timeframeDesc}</Text>

        <View style={styles.timeframeRow}>
          {TIMEFRAMES.map((days) => {
            const label =
              days === 7
                ? t.timeframe7
                : days === 14
                  ? t.timeframe14
                  : days === 21
                    ? t.timeframe21
                    : t.timeframe30;
            const active = timeframeDays === days;
            return (
              <TouchableOpacity
                key={days}
                disabled={isBusy}
                onPress={() => onChangeTimeframe(days)}
                style={[styles.tfPill, active && styles.tfPillActive]}
              >
                <Text style={[styles.tfText, active && styles.tfTextActive]}>{label}</Text>
              </TouchableOpacity>
            );
          })}
        </View>

        <View style={styles.actionsCol}>
          <TouchableOpacity
            onPress={onPruneInactive}
            disabled={isBusy || summary.inactiveCount === 0}
            style={[
              styles.pruneBtn,
              (isBusy || summary.inactiveCount === 0) && styles.disabledBtn,
            ]}
          >
            <Ionicons name="archive-outline" size={17} color={COLORS.white} />
            <Text style={styles.pruneBtnText}>
              {t.pruneBtn} ({summary.inactiveCount})
            </Text>
          </TouchableOpacity>

          <View style={styles.secondaryRow}>
            <TouchableOpacity
              onPress={onExportActiveVcf}
              disabled={isBusy || summary.totalContacts === 0}
              style={[
                styles.exportBtn,
                styles.flex1,
                (isBusy || summary.totalContacts === 0) && styles.disabledBtn,
              ]}
            >
              <Ionicons name="download-outline" size={16} color={COLORS.primary} />
              <Text style={styles.exportBtnText}>{t.exportActiveVcfBtn}</Text>
            </TouchableOpacity>

            <TouchableOpacity onPress={onOpenUpload} style={styles.uploadSmallBtn}>
              <Ionicons name="add-circle-outline" size={16} color={COLORS.indigo} />
              <Text style={styles.uploadSmallText}>{t.uploadContactsBtn}</Text>
            </TouchableOpacity>
          </View>
        </View>
      </View>

      {summary.totalContacts === 0 ? (
        <View style={styles.emptyCard}>
          <Ionicons name="people-outline" size={34} color={COLORS.textSoft} />
          <Text style={styles.emptyTitle}>{t.emptyContactsTitle}</Text>
          <Text style={styles.emptyDesc}>{t.emptyContactsDesc}</Text>
          <TouchableOpacity onPress={onOpenUpload} style={styles.emptyCta}>
            <Text style={styles.emptyCtaText}>{t.uploadContactsBtn}</Text>
          </TouchableOpacity>
        </View>
      ) : (
        <View style={styles.listCard}>
          <View style={styles.searchWrap}>
            <Ionicons name="search-outline" size={16} color={COLORS.textSoft} />
            <TextInput
              value={filter}
              onChangeText={setFilter}
              placeholder={t.filterPlaceholder}
              placeholderTextColor={COLORS.textSoft}
              style={styles.searchInput}
            />
          </View>

          {filtered.map((item) => (
            <TouchableOpacity
              key={item.contact.id}
              onPress={() => setSelected(item)}
              style={styles.contactRow}
            >
              <View style={styles.contactTop}>
                <View style={styles.flex1}>
                  <Text style={styles.contactName}>{item.contact.savedName}</Text>
                  <Text style={styles.contactPhone}>{item.contact.phone}</Text>
                </View>
                <View
                  style={[
                    styles.statusBadge,
                    item.isInactive ? styles.statusInactive : styles.statusActive,
                  ]}
                >
                  <Text
                    style={[
                      styles.statusText,
                      { color: item.isInactive ? COLORS.amberText : COLORS.emerald },
                    ]}
                  >
                    {item.isInactive ? t.statusInactive : t.statusActive}
                  </Text>
                </View>
              </View>

              <View style={styles.progressTrack}>
                <View
                  style={[
                    styles.progressFill,
                    {
                      width: `${Math.min(100, Math.max(2, item.sharePct))}%`,
                      backgroundColor: item.isInactive ? COLORS.amber : COLORS.primary,
                    },
                  ]}
                />
              </View>

              <View style={styles.metaRow}>
                <Text style={styles.metaText}>
                  {item.sharePct}% · {item.smsCount} SMS · {item.callCount} Calls
                </Text>
                <Text style={styles.metaText}>
                  {item.daysSinceLastContact === 0
                    ? t.today
                    : `${item.daysSinceLastContact}${t.daysAgo}`}
                </Text>
              </View>
            </TouchableOpacity>
          ))}
        </View>
      )}

      <Modal
        visible={selected !== null}
        transparent
        animationType="fade"
        onRequestClose={() => setSelected(null)}
      >
        <View style={styles.modalBackdrop}>
          <View style={styles.modalCard}>
            <View style={styles.modalHeader}>
              <Text style={styles.modalTitle}>{selected?.contact.savedName}</Text>
              <TouchableOpacity onPress={() => setSelected(null)}>
                <Ionicons name="close" size={20} color={COLORS.textMuted} />
              </TouchableOpacity>
            </View>
            {selected ? (
              <View style={styles.modalBody}>
                <Text style={styles.modalPhone}>{selected.contact.phone}</Text>
                <Text style={styles.modalStat}>
                  Share: {selected.sharePct}% ({selected.totalInteractions} total interactions)
                </Text>
                <Text style={styles.modalStat}>
                  Calls: {selected.callCount} · Inbound SMS: {selected.inboundSms} · Outbound SMS:{' '}
                  {selected.outboundSms}
                </Text>
                <Text style={styles.modalStat}>
                  Last contact:{' '}
                  {selected.daysSinceLastContact === 0
                    ? t.today
                    : `${selected.daysSinceLastContact}${t.daysAgo}`}
                </Text>
              </View>
            ) : null}
          </View>
        </View>
      </Modal>
    </ScrollView>
  );
}

const styles = StyleSheet.create({
  scroll: {
    padding: 14,
    gap: 12,
    paddingBottom: 32,
  },
  kpiGrid: {
    flexDirection: 'row',
    flexWrap: 'wrap',
    gap: 10,
  },
  kpiCard: {
    width: '48.4%',
    backgroundColor: COLORS.surface,
    borderWidth: 1,
    borderColor: COLORS.border,
    borderRadius: 12,
    padding: 12,
  },
  kpiWarn: {
    borderColor: '#FDE68A',
    backgroundColor: '#FFFBEB',
  },
  kpiLabel: {
    fontSize: 11,
    fontWeight: '600',
    color: COLORS.textSoft,
  },
  kpiValue: {
    fontSize: 22,
    fontWeight: '700',
    color: COLORS.text,
    marginTop: 4,
  },
  kpiSub: {
    fontSize: 11,
    color: COLORS.textMuted,
    marginTop: 2,
  },
  card: {
    backgroundColor: COLORS.surface,
    borderWidth: 1,
    borderColor: COLORS.border,
    borderRadius: 14,
    padding: 14,
    gap: 10,
  },
  cardTitle: {
    fontSize: 15,
    fontWeight: '700',
    color: COLORS.text,
  },
  cardDesc: {
    fontSize: 12,
    lineHeight: 17,
    color: COLORS.textMuted,
  },
  timeframeRow: {
    flexDirection: 'row',
    gap: 8,
  },
  tfPill: {
    flex: 1,
    paddingVertical: 9,
    borderRadius: 9,
    borderWidth: 1,
    borderColor: COLORS.borderStrong,
    backgroundColor: COLORS.bg,
    alignItems: 'center',
  },
  tfPillActive: {
    backgroundColor: COLORS.primary,
    borderColor: COLORS.primary,
  },
  tfText: {
    fontSize: 12,
    fontWeight: '700',
    color: COLORS.textMuted,
  },
  tfTextActive: {
    color: COLORS.white,
  },
  actionsCol: {
    gap: 8,
    marginTop: 2,
  },
  pruneBtn: {
    flexDirection: 'row',
    alignItems: 'center',
    justifyContent: 'center',
    gap: 8,
    backgroundColor: COLORS.amber,
    paddingVertical: 12,
    borderRadius: 10,
  },
  pruneBtnText: {
    color: COLORS.white,
    fontSize: 13,
    fontWeight: '700',
  },
  secondaryRow: {
    flexDirection: 'row',
    gap: 8,
  },
  flex1: {
    flex: 1,
  },
  exportBtn: {
    flexDirection: 'row',
    alignItems: 'center',
    justifyContent: 'center',
    gap: 6,
    paddingVertical: 10,
    paddingHorizontal: 10,
    borderRadius: 10,
    borderWidth: 1,
    borderColor: COLORS.primarySoft,
    backgroundColor: COLORS.primaryTint,
  },
  exportBtnText: {
    fontSize: 12,
    fontWeight: '700',
    color: COLORS.primaryDark,
  },
  uploadSmallBtn: {
    flexDirection: 'row',
    alignItems: 'center',
    justifyContent: 'center',
    gap: 5,
    paddingVertical: 10,
    paddingHorizontal: 12,
    borderRadius: 10,
    borderWidth: 1,
    borderColor: COLORS.borderStrong,
    backgroundColor: COLORS.surface,
  },
  uploadSmallText: {
    fontSize: 12,
    fontWeight: '600',
    color: COLORS.indigo,
  },
  disabledBtn: {
    opacity: 0.5,
  },
  emptyCard: {
    backgroundColor: COLORS.surface,
    borderWidth: 1,
    borderColor: COLORS.border,
    borderRadius: 14,
    padding: 24,
    alignItems: 'center',
    gap: 8,
  },
  emptyTitle: {
    fontSize: 15,
    fontWeight: '700',
    color: COLORS.text,
  },
  emptyDesc: {
    fontSize: 12,
    lineHeight: 18,
    color: COLORS.textMuted,
    textAlign: 'center',
  },
  emptyCta: {
    marginTop: 6,
    backgroundColor: COLORS.primary,
    paddingHorizontal: 18,
    paddingVertical: 11,
    borderRadius: 10,
  },
  emptyCtaText: {
    color: COLORS.white,
    fontSize: 13,
    fontWeight: '700',
  },
  listCard: {
    backgroundColor: COLORS.surface,
    borderWidth: 1,
    borderColor: COLORS.border,
    borderRadius: 14,
    overflow: 'hidden',
  },
  searchWrap: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: 8,
    paddingHorizontal: 12,
    paddingVertical: 10,
    borderBottomWidth: 1,
    borderBottomColor: COLORS.border,
    backgroundColor: COLORS.bg,
  },
  searchInput: {
    flex: 1,
    fontSize: 13,
    color: COLORS.text,
    paddingVertical: 2,
  },
  contactRow: {
    padding: 13,
    borderBottomWidth: 1,
    borderBottomColor: COLORS.border,
    gap: 7,
  },
  contactTop: {
    flexDirection: 'row',
    alignItems: 'center',
    justifyContent: 'space-between',
    gap: 8,
  },
  contactName: {
    fontSize: 14,
    fontWeight: '700',
    color: COLORS.text,
  },
  contactPhone: {
    fontSize: 12,
    fontFamily: 'monospace',
    color: COLORS.textMuted,
  },
  statusBadge: {
    paddingHorizontal: 8,
    paddingVertical: 3,
    borderRadius: 6,
  },
  statusActive: {
    backgroundColor: COLORS.emeraldSoft,
  },
  statusInactive: {
    backgroundColor: COLORS.amberSoft,
  },
  statusText: {
    fontSize: 11,
    fontWeight: '700',
  },
  progressTrack: {
    height: 5,
    borderRadius: 3,
    backgroundColor: COLORS.surfaceAlt,
    overflow: 'hidden',
  },
  progressFill: {
    height: '100%',
    borderRadius: 3,
  },
  metaRow: {
    flexDirection: 'row',
    justifyContent: 'space-between',
  },
  metaText: {
    fontSize: 11,
    color: COLORS.textSoft,
  },
  modalBackdrop: {
    flex: 1,
    backgroundColor: 'rgba(15, 23, 42, 0.5)',
    justifyContent: 'center',
    padding: 20,
  },
  modalCard: {
    backgroundColor: COLORS.surface,
    borderRadius: 14,
    padding: 18,
    gap: 10,
  },
  modalHeader: {
    flexDirection: 'row',
    alignItems: 'center',
    justifyContent: 'space-between',
  },
  modalTitle: {
    fontSize: 16,
    fontWeight: '700',
    color: COLORS.text,
  },
  modalBody: {
    gap: 6,
  },
  modalPhone: {
    fontSize: 13,
    fontFamily: 'monospace',
    color: COLORS.primary,
  },
  modalStat: {
    fontSize: 13,
    color: COLORS.textMuted,
  },
});

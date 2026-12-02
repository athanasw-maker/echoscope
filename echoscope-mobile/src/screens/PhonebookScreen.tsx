import { useMemo, useState } from 'react';
import { Ionicons } from '@expo/vector-icons';
import { ScrollView, StyleSheet, Text, TextInput, TouchableOpacity, View } from 'react-native';
import type { MobileTranslations } from '../lib/i18n';
import { COLORS } from '../lib/theme';
import type { ContactRecord, SmsMessage } from '../lib/types';

interface PhonebookScreenProps {
  contacts: ContactRecord[];
  smsLogs: SmsMessage[];
  onExportActiveVcf: () => void;
  t: MobileTranslations;
}

export function PhonebookScreen({
  contacts,
  smsLogs,
  onExportActiveVcf,
  t,
}: PhonebookScreenProps) {
  const [search, setSearch] = useState('');
  const [expandedId, setExpandedId] = useState<string | null>(null);

  const smsCounts = useMemo(() => {
    const map = new Map<string, number>();
    for (const m of smsLogs) {
      map.set(m.contactId, (map.get(m.contactId) ?? 0) + 1);
    }
    return map;
  }, [smsLogs]);

  const filtered = useMemo(() => {
    const q = search.trim().toLowerCase();
    if (!q) return contacts;
    return contacts.filter(
      (c) => c.savedName.toLowerCase().includes(q) || c.phone.toLowerCase().includes(q),
    );
  }, [contacts, search]);

  return (
    <ScrollView contentContainerStyle={styles.scroll} keyboardShouldPersistTaps="handled">
      <View style={styles.headerCard}>
        <View style={styles.headerRow}>
          <View>
            <Text style={styles.title}>{t.activePhonebook}</Text>
            <Text style={styles.subtitle}>{contacts.length} contacts</Text>
          </View>
          <TouchableOpacity
            onPress={onExportActiveVcf}
            disabled={contacts.length === 0}
            style={[styles.exportBtn, contacts.length === 0 && { opacity: 0.5 }]}
          >
            <Ionicons name="download-outline" size={15} color={COLORS.primaryDark} />
            <Text style={styles.exportText}>.vcf</Text>
          </TouchableOpacity>
        </View>

        <View style={styles.searchWrap}>
          <Ionicons name="search-outline" size={16} color={COLORS.textSoft} />
          <TextInput
            value={search}
            onChangeText={setSearch}
            placeholder={t.searchPhonebook}
            placeholderTextColor={COLORS.textSoft}
            style={styles.searchInput}
          />
        </View>
      </View>

      {filtered.length === 0 ? (
        <View style={styles.emptyCard}>
          <Text style={styles.emptyText}>No matching active contacts.</Text>
        </View>
      ) : (
        <View style={styles.listCard}>
          {filtered.map((contact) => {
            const isExpanded = expandedId === contact.id;
            const smsTotal = smsCounts.get(contact.id) ?? 0;
            return (
              <TouchableOpacity
                key={contact.id}
                onPress={() => setExpandedId(isExpanded ? null : contact.id)}
                style={styles.row}
              >
                <View style={styles.rowTop}>
                  <View style={styles.avatar}>
                    <Text style={styles.avatarText}>
                      {contact.savedName.slice(0, 1).toUpperCase()}
                    </Text>
                  </View>
                  <View style={styles.flex1}>
                    <Text style={styles.name}>{contact.savedName}</Text>
                    <Text style={styles.phone}>{contact.phone}</Text>
                  </View>
                  <Text style={styles.countText}>
                    {smsTotal} SMS · {contact.callCount} Calls
                  </Text>
                </View>

                {isExpanded ? (
                  <View style={styles.detailBox}>
                    <Text style={styles.detailText}>Source: {contact.category}</Text>
                    <Text style={styles.detailText}>
                      Last call:{' '}
                      {contact.lastCallAt
                        ? new Date(contact.lastCallAt).toLocaleDateString()
                        : 'N/A'}
                    </Text>
                  </View>
                ) : null}
              </TouchableOpacity>
            );
          })}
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
  headerCard: {
    backgroundColor: COLORS.surface,
    borderWidth: 1,
    borderColor: COLORS.border,
    borderRadius: 14,
    padding: 14,
    gap: 12,
  },
  headerRow: {
    flexDirection: 'row',
    alignItems: 'center',
    justifyContent: 'space-between',
  },
  title: {
    fontSize: 16,
    fontWeight: '700',
    color: COLORS.text,
  },
  subtitle: {
    fontSize: 12,
    color: COLORS.textSoft,
    marginTop: 2,
  },
  exportBtn: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: 4,
    paddingHorizontal: 12,
    paddingVertical: 7,
    borderRadius: 8,
    backgroundColor: COLORS.primaryTint,
    borderWidth: 1,
    borderColor: COLORS.primarySoft,
  },
  exportText: {
    fontSize: 12,
    fontWeight: '700',
    color: COLORS.primaryDark,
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
  row: {
    padding: 13,
    borderBottomWidth: 1,
    borderBottomColor: COLORS.border,
    gap: 8,
  },
  rowTop: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: 10,
  },
  avatar: {
    width: 36,
    height: 36,
    borderRadius: 10,
    backgroundColor: COLORS.primaryTint,
    alignItems: 'center',
    justifyContent: 'center',
  },
  avatarText: {
    fontSize: 14,
    fontWeight: '700',
    color: COLORS.primaryDark,
  },
  flex1: {
    flex: 1,
  },
  name: {
    fontSize: 14,
    fontWeight: '700',
    color: COLORS.text,
  },
  phone: {
    fontSize: 12,
    fontFamily: 'monospace',
    color: COLORS.textMuted,
  },
  countText: {
    fontSize: 11,
    color: COLORS.textSoft,
  },
  detailBox: {
    backgroundColor: COLORS.bg,
    borderRadius: 8,
    padding: 10,
    gap: 3,
  },
  detailText: {
    fontSize: 12,
    color: COLORS.textMuted,
  },
});

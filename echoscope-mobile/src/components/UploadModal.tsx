import { useState } from 'react';
import * as Contacts from 'expo-contacts';
import * as DocumentPicker from 'expo-document-picker';
import * as FileSystem from 'expo-file-system';
import { Ionicons } from '@expo/vector-icons';
import {
  ActivityIndicator,
  Modal,
  ScrollView,
  StyleSheet,
  Text,
  TextInput,
  TouchableOpacity,
  View,
} from 'react-native';
import { SAMPLE_CSV, convertAndroidContactsToRawCsv } from '../lib/analyzer';
import type { MobileTranslations } from '../lib/i18n';
import { COLORS } from '../lib/theme';

interface UploadModalProps {
  visible: boolean;
  onClose: () => void;
  onImport: (rawText: string) => Promise<string | null>;
  isBusy: boolean;
  t: MobileTranslations;
}

export function UploadModal({
  visible,
  onClose,
  onImport,
  isBusy,
  t,
}: UploadModalProps) {
  const [rawText, setRawText] = useState('');
  const [error, setError] = useState<string | null>(null);
  const [readingPhone, setReadingPhone] = useState(false);

  async function handleImportAndroidContacts() {
    setError(null);
    setReadingPhone(true);
    try {
      const { status } = await Contacts.requestPermissionsAsync();
      if (status !== 'granted') {
        setError('Contacts permission denied. Grant permission in Android Settings or upload a CSV/VCF file.');
        return;
      }
      const { data } = await Contacts.getContactsAsync({
        fields: [Contacts.Fields.Name, Contacts.Fields.PhoneNumbers],
      });
      const csv = convertAndroidContactsToRawCsv(data);
      if (!csv) {
        setError('No contacts with phone numbers were found on this Android device.');
        return;
      }
      setRawText(csv);
    } catch {
      setError('Unable to read Android contacts. You can pick a .csv/.vcf file or paste CSV lines below.');
    } finally {
      setReadingPhone(false);
    }
  }

  async function handlePickFile() {
    setError(null);
    try {
      const result = await DocumentPicker.getDocumentAsync({
        type: ['text/csv', 'text/vcard', 'text/x-vcard', 'text/plain', '*/*'],
        copyToCacheDirectory: true,
      });
      if (result.canceled || !result.assets?.[0]?.uri) return;
      const content = await FileSystem.readAsStringAsync(result.assets[0].uri, {
        encoding: FileSystem.EncodingType.UTF8,
      });
      setRawText(content);
    } catch {
      setError('Could not read the selected file.');
    }
  }

  async function handleSubmit() {
    setError(null);
    if (!rawText.trim()) {
      setError('Load contacts from your phone, pick a file, or paste CSV/VCF text first.');
      return;
    }
    const err = await onImport(rawText);
    if (err) {
      setError(err);
    } else {
      setRawText('');
      onClose();
    }
  }

  return (
    <Modal visible={visible} animationType="slide" onRequestClose={onClose}>
      <View style={styles.root}>
        <View style={styles.header}>
          <Text style={styles.title}>{t.uploadContactsBtn}</Text>
          <TouchableOpacity onPress={onClose} style={styles.closeBtn}>
            <Ionicons name="close" size={20} color={COLORS.textMuted} />
          </TouchableOpacity>
        </View>

        <ScrollView contentContainerStyle={styles.content} keyboardShouldPersistTaps="handled">
          <View style={styles.infoBox}>
            <Text style={styles.infoTitle}>{t.uploadExplainTitle}</Text>
            <Text style={styles.infoBody}>{t.uploadExplainBody}</Text>
          </View>

          <View style={styles.actionsStack}>
            <TouchableOpacity
              onPress={handleImportAndroidContacts}
              disabled={readingPhone || isBusy}
              style={styles.androidBtn}
            >
              {readingPhone ? (
                <ActivityIndicator size="small" color={COLORS.white} />
              ) : (
                <Ionicons name="phone-portrait-outline" size={18} color={COLORS.white} />
              )}
              <Text style={styles.androidBtnText}>{t.importFromAndroidBtn}</Text>
            </TouchableOpacity>

            <View style={styles.twoColRow}>
              <TouchableOpacity
                onPress={handlePickFile}
                disabled={isBusy}
                style={[styles.secondaryBtn, styles.flex1]}
              >
                <Ionicons name="document-text-outline" size={16} color={COLORS.primary} />
                <Text style={styles.secondaryBtnText}>{t.pickFileBtn}</Text>
              </TouchableOpacity>

              <TouchableOpacity
                onPress={() => {
                  setError(null);
                  setRawText(SAMPLE_CSV);
                }}
                disabled={isBusy}
                style={[styles.secondaryBtn, styles.flex1]}
              >
                <Ionicons name="sparkles-outline" size={16} color={COLORS.indigo} />
                <Text style={[styles.secondaryBtnText, { color: COLORS.indigo }]}>
                  {t.loadSampleBtn}
                </Text>
              </TouchableOpacity>
            </View>
          </View>

          <Text style={styles.inputLabel}>CSV (Name, Phone, SMSCount, CallCount, DaysAgo) or VCF</Text>
          <TextInput
            value={rawText}
            onChangeText={setRawText}
            multiline
            textAlignVertical="top"
            placeholder={SAMPLE_CSV}
            placeholderTextColor={COLORS.textSoft}
            style={styles.textarea}
            autoCapitalize="none"
          />

          {error ? <Text style={styles.errorText}>{error}</Text> : null}

          <TouchableOpacity
            onPress={handleSubmit}
            disabled={isBusy}
            style={[styles.submitBtn, isBusy && styles.disabledBtn]}
          >
            {isBusy ? (
              <ActivityIndicator size="small" color={COLORS.white} />
            ) : (
              <Text style={styles.submitBtnText}>{t.uploadContactsBtn}</Text>
            )}
          </TouchableOpacity>
        </ScrollView>
      </View>
    </Modal>
  );
}

const styles = StyleSheet.create({
  root: {
    flex: 1,
    backgroundColor: COLORS.bg,
  },
  header: {
    paddingTop: 48,
    paddingBottom: 14,
    paddingHorizontal: 18,
    backgroundColor: COLORS.surface,
    borderBottomWidth: 1,
    borderBottomColor: COLORS.border,
    flexDirection: 'row',
    alignItems: 'center',
    justifyContent: 'space-between',
  },
  title: {
    fontSize: 17,
    fontWeight: '700',
    color: COLORS.text,
  },
  closeBtn: {
    padding: 6,
    borderRadius: 8,
    backgroundColor: COLORS.surfaceAlt,
  },
  content: {
    padding: 16,
    gap: 14,
  },
  infoBox: {
    backgroundColor: COLORS.primaryTint,
    borderWidth: 1,
    borderColor: COLORS.primarySoft,
    borderRadius: 12,
    padding: 14,
  },
  infoTitle: {
    fontSize: 13,
    fontWeight: '700',
    color: COLORS.primaryDark,
    marginBottom: 4,
  },
  infoBody: {
    fontSize: 12,
    lineHeight: 18,
    color: COLORS.textMuted,
  },
  actionsStack: {
    gap: 10,
  },
  androidBtn: {
    flexDirection: 'row',
    alignItems: 'center',
    justifyContent: 'center',
    gap: 8,
    backgroundColor: COLORS.primary,
    paddingVertical: 13,
    borderRadius: 10,
  },
  androidBtnText: {
    color: COLORS.white,
    fontSize: 14,
    fontWeight: '700',
  },
  twoColRow: {
    flexDirection: 'row',
    gap: 10,
  },
  flex1: {
    flex: 1,
  },
  secondaryBtn: {
    flexDirection: 'row',
    alignItems: 'center',
    justifyContent: 'center',
    gap: 6,
    backgroundColor: COLORS.surface,
    borderWidth: 1,
    borderColor: COLORS.borderStrong,
    paddingVertical: 11,
    paddingHorizontal: 10,
    borderRadius: 10,
  },
  secondaryBtnText: {
    fontSize: 12,
    fontWeight: '600',
    color: COLORS.primary,
  },
  inputLabel: {
    fontSize: 12,
    fontWeight: '600',
    color: COLORS.textMuted,
  },
  textarea: {
    minHeight: 170,
    backgroundColor: COLORS.surface,
    borderWidth: 1,
    borderColor: COLORS.borderStrong,
    borderRadius: 10,
    padding: 12,
    fontSize: 12,
    color: COLORS.text,
    fontFamily: 'monospace',
  },
  errorText: {
    fontSize: 12,
    fontWeight: '600',
    color: COLORS.rose,
  },
  submitBtn: {
    backgroundColor: COLORS.indigo,
    paddingVertical: 14,
    borderRadius: 10,
    alignItems: 'center',
    marginTop: 4,
  },
  submitBtnText: {
    color: COLORS.white,
    fontSize: 14,
    fontWeight: '700',
  },
  disabledBtn: {
    opacity: 0.6,
  },
});

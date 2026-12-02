import { Ionicons } from '@expo/vector-icons';
import { StyleSheet, Text, TouchableOpacity, View } from 'react-native';
import { COLORS } from '../lib/theme';
import type { LanguageCode, StorageMode } from '../lib/types';

interface TopBarProps {
  title: string;
  language: LanguageCode;
  storageMode: StorageMode;
  onChangeLanguage: (lang: LanguageCode) => void;
  onOpenMenu?: () => void;
  showMenuButton: boolean;
}

export function TopBar({
  title,
  language,
  storageMode,
  onChangeLanguage,
  onOpenMenu,
  showMenuButton,
}: TopBarProps) {
  return (
    <View style={styles.container}>
      <View style={styles.leftRow}>
        {showMenuButton && onOpenMenu ? (
          <TouchableOpacity
            onPress={onOpenMenu}
            accessibilityLabel="Open navigation menu"
            style={styles.menuBtn}
          >
            <Ionicons name="menu" size={22} color={COLORS.text} />
          </TouchableOpacity>
        ) : null}
        <View>
          <Text style={styles.brand}>{title}</Text>
          <Text style={styles.subBadge}>
            {storageMode === 'offline' ? 'Android Local Mode' : 'Echoscope Server'}
          </Text>
        </View>
      </View>

      <View style={styles.langGroup}>
        <TouchableOpacity
          onPress={() => onChangeLanguage('en')}
          style={[styles.langBtn, language === 'en' && styles.langBtnActive]}
        >
          <Text style={[styles.langText, language === 'en' && styles.langTextActive]}>EN</Text>
        </TouchableOpacity>
        <TouchableOpacity
          onPress={() => onChangeLanguage('sw')}
          style={[styles.langBtn, language === 'sw' && styles.langBtnActive]}
        >
          <Text style={[styles.langText, language === 'sw' && styles.langTextActive]}>SW</Text>
        </TouchableOpacity>
      </View>
    </View>
  );
}

const styles = StyleSheet.create({
  container: {
    flexDirection: 'row',
    alignItems: 'center',
    justifyContent: 'space-between',
    paddingHorizontal: 16,
    paddingVertical: 12,
    backgroundColor: COLORS.surface,
    borderBottomWidth: 1,
    borderBottomColor: COLORS.border,
  },
  leftRow: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: 10,
  },
  menuBtn: {
    width: 38,
    height: 38,
    borderRadius: 10,
    borderWidth: 1,
    borderColor: COLORS.border,
    backgroundColor: COLORS.bg,
    alignItems: 'center',
    justifyContent: 'center',
  },
  brand: {
    fontSize: 18,
    fontWeight: '700',
    color: COLORS.text,
    letterSpacing: -0.3,
  },
  subBadge: {
    fontSize: 11,
    fontWeight: '500',
    color: COLORS.primary,
  },
  langGroup: {
    flexDirection: 'row',
    borderWidth: 1,
    borderColor: COLORS.borderStrong,
    borderRadius: 8,
    padding: 2,
    backgroundColor: COLORS.bg,
  },
  langBtn: {
    paddingHorizontal: 10,
    paddingVertical: 5,
    borderRadius: 6,
  },
  langBtnActive: {
    backgroundColor: COLORS.surface,
  },
  langText: {
    fontSize: 12,
    fontWeight: '600',
    color: COLORS.textSoft,
  },
  langTextActive: {
    color: COLORS.primary,
  },
});

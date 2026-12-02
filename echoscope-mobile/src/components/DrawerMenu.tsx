import { Ionicons } from '@expo/vector-icons';
import { Modal, Pressable, ScrollView, StyleSheet, Text, TouchableOpacity, View } from 'react-native';
import type { MobileTranslations } from '../lib/i18n';
import { COLORS } from '../lib/theme';
import type { ActiveTab, UserDeviceProfile } from '../lib/types';

interface DrawerMenuProps {
  visible: boolean;
  onClose: () => void;
  profile: UserDeviceProfile;
  activeTab: ActiveTab;
  cacheCount: number;
  onSelectTab: (tab: ActiveTab) => void;
  onOpenUpload: () => void;
  onGoHome: () => void;
  onSignOut: () => void;
  t: MobileTranslations;
}

export function DrawerMenu({
  visible,
  onClose,
  profile,
  activeTab,
  cacheCount,
  onSelectTab,
  onOpenUpload,
  onGoHome,
  onSignOut,
  t,
}: DrawerMenuProps) {
  const items: Array<{
    key: string;
    label: string;
    icon: keyof typeof Ionicons.glyphMap;
    active?: boolean;
    badge?: number;
    onPress: () => void;
  }> = [
    {
      key: 'home',
      label: t.menuHome,
      icon: 'home-outline',
      onPress: () => {
        onGoHome();
        onClose();
      },
    },
    {
      key: 'upload',
      label: t.menuUpload,
      icon: 'cloud-upload-outline',
      onPress: () => {
        onClose();
        onOpenUpload();
      },
    },
    {
      key: 'analysis',
      label: t.menuAnalysis,
      icon: 'analytics-outline',
      active: activeTab === 'analysis',
      onPress: () => {
        onSelectTab('analysis');
        onClose();
      },
    },
    {
      key: 'phonebook',
      label: t.menuPhonebook,
      icon: 'people-outline',
      active: activeTab === 'phonebook',
      onPress: () => {
        onSelectTab('phonebook');
        onClose();
      },
    },
    {
      key: 'cache',
      label: t.menuCache,
      icon: 'lock-closed-outline',
      active: activeTab === 'cache',
      badge: cacheCount,
      onPress: () => {
        onSelectTab('cache');
        onClose();
      },
    },
    {
      key: 'recovery',
      label: t.menuRecovery,
      icon: 'time-outline',
      active: activeTab === 'recovery',
      onPress: () => {
        onSelectTab('recovery');
        onClose();
      },
    },
  ];

  return (
    <Modal visible={visible} transparent animationType="fade" onRequestClose={onClose}>
      <View style={styles.backdrop}>
        <View style={styles.drawer}>
          <View style={styles.header}>
            <View style={styles.headerTextWrap}>
              <Text style={styles.title}>{t.menuTitle}</Text>
              <Text style={styles.subtitle} numberOfLines={1}>
                {profile.userName} · {profile.deviceType}
              </Text>
              <Text style={styles.email} numberOfLines={1}>
                {profile.email}
              </Text>
            </View>
            <TouchableOpacity onPress={onClose} style={styles.closeBtn}>
              <Ionicons name="close" size={20} color={COLORS.textMuted} />
            </TouchableOpacity>
          </View>

          <ScrollView style={styles.body} contentContainerStyle={styles.bodyContent}>
            {items.map((item) => (
              <TouchableOpacity
                key={item.key}
                onPress={item.onPress}
                style={[styles.navItem, item.active && styles.navItemActive]}
              >
                <View style={styles.navItemLeft}>
                  <Ionicons
                    name={item.icon}
                    size={19}
                    color={item.active ? COLORS.primary : COLORS.textMuted}
                  />
                  <Text style={[styles.navItemText, item.active && styles.navItemTextActive]}>
                    {item.label}
                  </Text>
                </View>
                {typeof item.badge === 'number' && item.badge > 0 ? (
                  <View style={styles.badge}>
                    <Text style={styles.badgeText}>{item.badge}</Text>
                  </View>
                ) : null}
              </TouchableOpacity>
            ))}
          </ScrollView>

          <View style={styles.footer}>
            <TouchableOpacity
              onPress={() => {
                onClose();
                onSignOut();
              }}
              style={styles.signOutBtn}
            >
              <Ionicons name="log-out-outline" size={18} color={COLORS.rose} />
              <Text style={styles.signOutText}>{t.menuBackToStart}</Text>
            </TouchableOpacity>
          </View>
        </View>
        <Pressable style={styles.outside} onPress={onClose} />
      </View>
    </Modal>
  );
}

const styles = StyleSheet.create({
  backdrop: {
    flex: 1,
    flexDirection: 'row',
    backgroundColor: 'rgba(15, 23, 42, 0.45)',
  },
  drawer: {
    width: '82%',
    maxWidth: 320,
    backgroundColor: COLORS.surface,
    height: '100%',
    borderRightWidth: 1,
    borderRightColor: COLORS.border,
  },
  outside: {
    flex: 1,
  },
  header: {
    paddingTop: 48,
    paddingBottom: 16,
    paddingHorizontal: 18,
    borderBottomWidth: 1,
    borderBottomColor: COLORS.border,
    flexDirection: 'row',
    alignItems: 'flex-start',
    justifyContent: 'space-between',
    gap: 8,
  },
  headerTextWrap: {
    flex: 1,
  },
  title: {
    fontSize: 17,
    fontWeight: '700',
    color: COLORS.text,
  },
  subtitle: {
    fontSize: 12,
    fontWeight: '600',
    color: COLORS.primary,
    marginTop: 4,
  },
  email: {
    fontSize: 11,
    color: COLORS.textSoft,
    marginTop: 2,
  },
  closeBtn: {
    padding: 6,
    borderRadius: 8,
    backgroundColor: COLORS.surfaceAlt,
  },
  body: {
    flex: 1,
  },
  bodyContent: {
    padding: 12,
    gap: 6,
  },
  navItem: {
    flexDirection: 'row',
    alignItems: 'center',
    justifyContent: 'space-between',
    paddingVertical: 12,
    paddingHorizontal: 12,
    borderRadius: 10,
  },
  navItemActive: {
    backgroundColor: COLORS.primaryTint,
    borderWidth: 1,
    borderColor: COLORS.primarySoft,
  },
  navItemLeft: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: 10,
    flex: 1,
  },
  navItemText: {
    fontSize: 14,
    fontWeight: '600',
    color: COLORS.textMuted,
  },
  navItemTextActive: {
    color: COLORS.primaryDark,
  },
  badge: {
    backgroundColor: COLORS.surfaceAlt,
    borderRadius: 10,
    paddingHorizontal: 8,
    paddingVertical: 2,
  },
  badgeText: {
    fontSize: 11,
    fontWeight: '700',
    color: COLORS.text,
  },
  footer: {
    padding: 16,
    borderTopWidth: 1,
    borderTopColor: COLORS.border,
  },
  signOutBtn: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: 8,
    paddingVertical: 11,
    paddingHorizontal: 12,
    borderRadius: 10,
    backgroundColor: COLORS.roseSoft,
  },
  signOutText: {
    fontSize: 13,
    fontWeight: '600',
    color: COLORS.rose,
  },
});

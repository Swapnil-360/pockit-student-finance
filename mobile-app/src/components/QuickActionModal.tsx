import React from 'react';
import {
  View,
  Text,
  Modal,
  StyleSheet,
  TouchableOpacity,
  Platform,
} from 'react-native';
import { Ionicons } from '@expo/vector-icons';
import * as Haptics from 'expo-haptics';
import { useSafeAreaInsets } from 'react-native-safe-area-context';
import { useTheme } from '../constants/ThemeContext';
import { Language } from '../constants/translations';

interface QuickActionModalProps {
  visible: boolean;
  onClose: () => void;
  onOpenIncome: () => void;
  onOpenExpense: () => void;
  language: Language;
}

export const QuickActionModal: React.FC<QuickActionModalProps> = ({
  visible,
  onClose,
  onOpenIncome,
  onOpenExpense,
  language,
}) => {
  const { isDark, theme } = useTheme();
  const insets = useSafeAreaInsets();
  const safeBottom = Math.max(insets.bottom, 16);

  const handleIncome = () => {
    try {
      Haptics.impactAsync(Haptics.ImpactFeedbackStyle.Medium);
    } catch {}
    onClose();
    setTimeout(onOpenIncome, 150);
  };

  const handleExpense = () => {
    try {
      Haptics.impactAsync(Haptics.ImpactFeedbackStyle.Medium);
    } catch {}
    onClose();
    setTimeout(onOpenExpense, 150);
  };

  return (
    <Modal
      visible={visible}
      transparent
      animationType="fade"
      onRequestClose={onClose}
    >
      <View style={styles.overlay}>
        <TouchableOpacity style={styles.backdrop} activeOpacity={1} onPress={onClose} />

        <View
          style={[
            styles.sheetContainer,
            {
              backgroundColor: theme.surface,
              borderColor: theme.border,
              paddingBottom: safeBottom + 16,
            },
          ]}
        >
          {/* Sheet Handle */}
          <View style={[styles.dragHandle, { backgroundColor: theme.borderMedium }]} />

          <View style={styles.headerRow}>
            <Text style={[styles.title, { color: theme.textPrimary }]}>
              {language === 'bn' ? 'দ্রুত লেনদেন যোগ করুন' : 'Quick Transaction'}
            </Text>
            <TouchableOpacity onPress={onClose} style={styles.closeBtn}>
              <Ionicons name="close" size={20} color={theme.textMuted} />
            </TouchableOpacity>
          </View>

          <Text style={[styles.subtitle, { color: theme.textSecondary }]}>
            {language === 'bn'
              ? '৫ সেকেন্ডের মধ্যে আপনার আয় বা খরচের হিসাব অন্তর্ভুক্ত করুন'
              : 'Log daily inflow or outflow in under 5 seconds'}
          </Text>

          {/* Modern 2-Column Action Cards */}
          <View style={styles.actionsGrid}>
            {/* Log Expense (Primary daily action) */}
            <TouchableOpacity
              style={[
                styles.actionCard,
                {
                  backgroundColor: isDark ? '#22262B' : '#F8FAFC',
                  borderColor: isDark ? 'rgba(244, 123, 78, 0.28)' : 'rgba(244, 123, 78, 0.26)',
                },
              ]}
              onPress={handleExpense}
              activeOpacity={0.78}
            >
              <View style={styles.cardTopRow}>
                <View style={[styles.iconBox, { backgroundColor: theme.terracottaSoft }]}>
                  <Ionicons name="arrow-up-outline" size={20} color={theme.primary} />
                </View>
                <Ionicons name="add" size={18} color={theme.primary} />
              </View>
              <Text style={[styles.actionTitle, { color: theme.textPrimary }]}>
                {language === 'bn' ? 'খরচ যোগ' : 'Expense'}
              </Text>
              <Text style={[styles.actionDesc, { color: theme.textSecondary }]} numberOfLines={2}>
                {language === 'bn' ? 'খাবার, যাতায়াত, বিল ও অন্যান্য' : 'Food, travel, bills & more'}
              </Text>
            </TouchableOpacity>

            {/* Add Income */}
            <TouchableOpacity
              style={[
                styles.actionCard,
                {
                  backgroundColor: isDark ? '#22262B' : '#F8FAFC',
                  borderColor: isDark ? 'rgba(16, 185, 129, 0.28)' : 'rgba(16, 185, 129, 0.26)',
                },
              ]}
              onPress={handleIncome}
              activeOpacity={0.78}
            >
              <View style={styles.cardTopRow}>
                <View style={[styles.iconBox, { backgroundColor: isDark ? 'rgba(16, 185, 129, 0.16)' : '#E6F9F0' }]}>
                  <Ionicons name="arrow-down-outline" size={20} color="#10B981" />
                </View>
                <Ionicons name="add" size={18} color="#10B981" />
              </View>
              <Text style={[styles.actionTitle, { color: theme.textPrimary }]}>
                {language === 'bn' ? 'আয় যোগ' : 'Income'}
              </Text>
              <Text style={[styles.actionDesc, { color: theme.textSecondary }]} numberOfLines={2}>
                {language === 'bn' ? 'টিউশনি, ভাতা বা উপার্জিত অর্থ' : 'Allowance, tuition, freelance'}
              </Text>
            </TouchableOpacity>
          </View>
        </View>
      </View>
    </Modal>
  );
};

const styles = StyleSheet.create({
  overlay: {
    flex: 1,
    justifyContent: 'flex-end',
  },
  backdrop: {
    ...StyleSheet.absoluteFill,
    backgroundColor: 'rgba(15, 23, 42, 0.60)',
  },
  sheetContainer: {
    borderTopLeftRadius: 28,
    borderTopRightRadius: 28,
    borderWidth: 1,
    paddingHorizontal: 20,
    paddingTop: 12,
  },
  dragHandle: {
    width: 36,
    height: 4,
    borderRadius: 2,
    alignSelf: 'center',
    marginBottom: 16,
  },
  headerRow: {
    flexDirection: 'row',
    justifyContent: 'space-between',
    alignItems: 'center',
  },
  title: {
    fontSize: 18,
    fontWeight: '800',
    letterSpacing: -0.3,
  },
  closeBtn: {
    padding: 6,
  },
  subtitle: {
    fontSize: 12,
    marginTop: 2,
    marginBottom: 16,
  },
  actionsGrid: {
    flexDirection: 'row',
    gap: 12,
  },
  actionCard: {
    flex: 1,
    padding: 16,
    borderRadius: 18,
    borderWidth: 1,
  },
  cardTopRow: {
    flexDirection: 'row',
    alignItems: 'center',
    justifyContent: 'space-between',
    marginBottom: 14,
  },
  iconBox: {
    width: 40,
    height: 40,
    borderRadius: 12,
    alignItems: 'center',
    justifyContent: 'center',
  },
  actionTitle: {
    fontSize: 15.5,
    fontWeight: '700',
    marginBottom: 4,
  },
  actionDesc: {
    fontSize: 12,
    lineHeight: 16,
    fontWeight: '500',
  },
});

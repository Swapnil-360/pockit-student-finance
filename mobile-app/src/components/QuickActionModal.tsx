import React, { useState } from 'react';
import {
  View,
  Text,
  Modal,
  StyleSheet,
  TouchableOpacity,
  TextInput,
  ActivityIndicator,
  Alert,
} from 'react-native';
import { Ionicons } from '@expo/vector-icons';
import * as Haptics from 'expo-haptics';
import { useSafeAreaInsets } from 'react-native-safe-area-context';
import { useTheme } from '../constants/ThemeContext';
import { Language } from '../constants/translations';
import { addExpense, addIncome } from '../services/api';
import { parseMobileBankingSms } from '../utils/smsParser';

interface QuickActionModalProps {
  visible: boolean;
  onClose: () => void;
  onOpenIncome: () => void;
  onOpenExpense: () => void;
  language: Language;
  userId?: string;
  onTransactionSaved?: () => void;
  onQuickExpenseLogged?: (expenseId: string, label: string, amount: number) => void;
}

const INSTANT_PRESETS = [
  { amount: 25, category: 'Food', en: 'Tea ৳25', bn: 'চা ৳২৫', noteEn: 'Tea & Snacks', noteBn: 'চা ও নাস্তা' },
  { amount: 30, category: 'Transport', en: 'Rickshaw ৳30', bn: 'রিকশা ৳৩০', noteEn: 'Rickshaw', noteBn: 'রিকশা ভাড়া' },
  { amount: 65, category: 'Food', en: 'Meal ৳65', bn: 'মিল ৳৬৫', noteEn: 'Campus Meal', noteBn: 'ক্যাম্পাস মিল' },
  { amount: 20, category: 'Academic', en: 'Print ৳20', bn: 'প্রিন্ট ৳২০', noteEn: 'Print / Notes', noteBn: 'প্রিন্ট ও নোট' },
  { amount: 49, category: 'Bills', en: 'Net ৳49', bn: 'নেট ৳৪৯', noteEn: 'Mobile Data', noteBn: 'মোবাইল ডেটা' },
];

export const QuickActionModal: React.FC<QuickActionModalProps> = ({
  visible,
  onClose,
  onOpenIncome,
  onOpenExpense,
  language,
  userId,
  onTransactionSaved,
  onQuickExpenseLogged,
}) => {
  const { isDark, theme } = useTheme();
  const insets = useSafeAreaInsets();
  const safeBottom = Math.max(insets.bottom, 16);
  const [smsOpen, setSmsOpen] = useState(false);
  const [smsText, setSmsText] = useState('');
  const [overrideType, setOverrideType] = useState<'income' | 'expense' | null>(null);
  const [savingSms, setSavingSms] = useState(false);
  const [savingPresetIdx, setSavingPresetIdx] = useState<number | null>(null);

  const handleInstantPreset = async (idx: number) => {
    if (!userId || savingPresetIdx !== null) return;
    const preset = INSTANT_PRESETS[idx];
    setSavingPresetIdx(idx);
    try {
      const label = language === 'bn' ? preset.noteBn : preset.noteEn;
      const res = await addExpense({
        user_id: userId,
        amount: preset.amount,
        category: preset.category,
        payment_method: 'Cash',
        note: label,
      });
      try { Haptics.notificationAsync(Haptics.NotificationFeedbackType.Success); } catch {}
      onTransactionSaved?.();
      const createdId = res?.expense?.id;
      if (createdId && !String(createdId).startsWith('offline_exp_')) {
        onQuickExpenseLogged?.(String(createdId), label, preset.amount);
      }
      onClose();
    } catch (e: any) {
      Alert.alert(language === 'bn' ? 'ত্রুটি' : 'Error', e?.message || 'Failed to log quick preset.');
    } finally {
      setSavingPresetIdx(null);
    }
  };

  const parsedSms = smsText.trim().length > 4 ? parseMobileBankingSms(smsText) : null;
  const detectedType: 'income' | 'expense' = overrideType || parsedSms?.type || 'expense';

  const handleSaveParsedSms = async () => {
    if (!userId || !parsedSms?.amount || parsedSms.amount <= 0) {
      Alert.alert(
        language === 'bn' ? 'সঠিক এসএমএস দিন' : 'Invalid SMS',
        language === 'bn'
          ? 'টাকার পরিমাণ শনাক্ত করা যায়নি। সম্পূর্ণ bKash/Nagad এসএমএস পেস্ট করুন।'
          : 'Could not detect amount. Please paste the full bKash/Nagad SMS.'
      );
      return;
    }
    setSavingSms(true);
    try {
      if (detectedType === 'income') {
        await addIncome({
          user_id: userId,
          amount: parsedSms.amount,
          source: 'Other',
          payment_method: parsedSms.paymentMethod || 'bKash',
          note: `${parsedSms.paymentMethod || 'MFS'}${parsedSms.note ? ` • ${parsedSms.note}` : ''}`,
        });
      } else {
        await addExpense({
          user_id: userId,
          amount: parsedSms.amount,
          category: 'Other',
          payment_method: parsedSms.paymentMethod || 'bKash',
          note: parsedSms.note || `${parsedSms.paymentMethod || 'MFS'} SMS`,
        });
      }
      try { Haptics.notificationAsync(Haptics.NotificationFeedbackType.Success); } catch {}
      setSmsText('');
      setOverrideType(null);
      setSmsOpen(false);
      onTransactionSaved?.();
      onClose();
    } catch (e: any) {
      Alert.alert(language === 'bn' ? 'ত্রুটি' : 'Error', e?.message || 'Failed to save SMS transaction.');
    } finally {
      setSavingSms(false);
    }
  };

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

          {/* 1-Tap Student Instant Expense Presets */}
          {!!userId && (
            <View style={{ marginTop: 14 }}>
              <Text style={{ fontSize: 11, fontWeight: '700', color: theme.textMuted, marginBottom: 7 }}>
                {language === 'bn' ? '১-ট্যাপ দ্রুত খরচ (তাৎক্ষণিক যোগ)' : '1-Tap Instant Presets (Logs Immediately)'}
              </Text>
              <View style={{ flexDirection: 'row', flexWrap: 'wrap', gap: 7 }}>
                {INSTANT_PRESETS.map((p, idx) => {
                  const busy = savingPresetIdx === idx;
                  return (
                    <TouchableOpacity
                      key={p.en}
                      disabled={savingPresetIdx !== null}
                      onPress={() => handleInstantPreset(idx)}
                      style={{
                        flexDirection: 'row',
                        alignItems: 'center',
                        gap: 5,
                        paddingHorizontal: 10,
                        paddingVertical: 7,
                        borderRadius: 10,
                        borderWidth: 1,
                        borderColor: isDark ? 'rgba(244, 123, 78, 0.30)' : 'rgba(244, 123, 78, 0.25)',
                        backgroundColor: isDark ? 'rgba(244, 123, 78, 0.12)' : '#FFF7F2',
                      }}
                      activeOpacity={0.78}
                    >
                      {busy ? (
                        <ActivityIndicator size="small" color={theme.primary} />
                      ) : (
                        <Ionicons name="flash-outline" size={13} color={theme.primary} />
                      )}
                      <Text style={{ fontSize: 11.5, fontWeight: '700', color: theme.textPrimary }}>
                        {language === 'bn' ? p.bn : p.en}
                      </Text>
                    </TouchableOpacity>
                  );
                })}
              </View>
            </View>
          )}

          {/* Paste bKash / Nagad SMS Auto-Detect (Income or Expense) */}
          <View style={{ marginTop: 14 }}>
            <TouchableOpacity
              onPress={() => {
                setSmsOpen((v) => !v);
                setOverrideType(null);
              }}
              style={{
                flexDirection: 'row',
                alignItems: 'center',
                justifyContent: 'center',
                gap: 6,
                paddingVertical: 10,
                paddingHorizontal: 12,
                borderRadius: 12,
                borderWidth: 1,
                borderColor: theme.border,
                backgroundColor: theme.surfaceSubtle,
              }}
              activeOpacity={0.75}
            >
              <Ionicons name="clipboard-outline" size={15} color={theme.primary} />
              <Text style={{ fontSize: 12.5, fontWeight: '700', color: theme.textPrimary }}>
                {language === 'bn'
                  ? 'bKash / Nagad এসএমএস পেস্ট (আয় বা খরচ অটো)'
                  : 'Paste bKash / Nagad SMS (Auto Income/Expense)'}
              </Text>
            </TouchableOpacity>

            {smsOpen && (
              <View
                style={{
                  marginTop: 10,
                  padding: 12,
                  borderRadius: 14,
                  borderWidth: 1,
                  borderColor: theme.border,
                  backgroundColor: theme.surfaceSubtle,
                  gap: 10,
                }}
              >
                <TextInput
                  multiline
                  numberOfLines={2}
                  value={smsText}
                  onChangeText={(txt) => {
                    setSmsText(txt);
                    setOverrideType(null);
                  }}
                  placeholder={
                    language === 'bn'
                      ? 'যেমন: You have received Tk 2,500.00 from... বা Payment Tk 450.00...'
                      : 'e.g. You have received Tk 2,500.00... or Payment Tk 450.00...'
                  }
                  placeholderTextColor={theme.textMuted}
                  style={{
                    borderWidth: 1,
                    borderColor: theme.border,
                    backgroundColor: theme.surface,
                    color: theme.textPrimary,
                    borderRadius: 10,
                    padding: 10,
                    fontSize: 12,
                    minHeight: 56,
                    textAlignVertical: 'top',
                  }}
                />

                {parsedSms && (
                  <View style={{ flexDirection: 'row', alignItems: 'center', justifyContent: 'space-between', gap: 8 }}>
                    <TouchableOpacity
                      onPress={() => setOverrideType(detectedType === 'income' ? 'expense' : 'income')}
                      style={{
                        flexDirection: 'row',
                        alignItems: 'center',
                        gap: 6,
                        paddingHorizontal: 10,
                        paddingVertical: 6,
                        borderRadius: 10,
                        backgroundColor:
                          detectedType === 'income'
                            ? isDark ? 'rgba(16,185,129,0.18)' : '#E6F9F0'
                            : theme.terracottaSoft,
                      }}
                    >
                      <Ionicons
                        name={detectedType === 'income' ? 'arrow-down-outline' : 'arrow-up-outline'}
                        size={14}
                        color={detectedType === 'income' ? '#10B981' : theme.primary}
                      />
                      <Text
                        style={{
                          fontSize: 12,
                          fontWeight: '700',
                          color: detectedType === 'income' ? '#10B981' : theme.primary,
                        }}
                      >
                        {detectedType === 'income' ? (language === 'bn' ? 'আয়' : 'Income') : (language === 'bn' ? 'খরচ' : 'Expense')}
                        {parsedSms.amount ? ` • ৳${parsedSms.amount.toLocaleString()}` : ''}
                        {parsedSms.paymentMethod ? ` (${parsedSms.paymentMethod})` : ''}
                      </Text>
                    </TouchableOpacity>

                    <TouchableOpacity
                      disabled={savingSms || !parsedSms.amount}
                      onPress={handleSaveParsedSms}
                      style={{
                        paddingHorizontal: 14,
                        paddingVertical: 8,
                        borderRadius: 10,
                        backgroundColor: detectedType === 'income' ? '#10B981' : theme.primary,
                        opacity: !parsedSms.amount ? 0.5 : 1,
                      }}
                    >
                      {savingSms ? (
                        <ActivityIndicator size="small" color="#FFFFFF" />
                      ) : (
                        <Text style={{ color: '#FFFFFF', fontSize: 12.5, fontWeight: '700' }}>
                          {language === 'bn' ? 'সেভ করুন' : 'Save Now'}
                        </Text>
                      )}
                    </TouchableOpacity>
                  </View>
                )}
              </View>
            )}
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

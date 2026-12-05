import React, { useState, useEffect } from 'react';
import {
  Modal,
  View,
  Text,
  TouchableOpacity,
  TextInput,
  ScrollView,
  StyleSheet,
  Alert,
  Platform,
} from 'react-native';
import { Ionicons } from '@expo/vector-icons';
import * as Haptics from 'expo-haptics';
import { useSafeAreaInsets } from 'react-native-safe-area-context';
import { useTheme } from '../constants/ThemeContext';
import { Language } from '../constants/translations';
import { addExpense } from '../services/api';
import {
  PaymentReminderItem,
  getPaymentReminders,
  savePaymentReminders,
  schedulePaymentReminderNotification,
  cancelPaymentReminderNotification,
} from '../services/notifications';

interface PaymentRemindersModalProps {
  visible: boolean;
  userId: string;
  language: Language;
  onClose: () => void;
  onLoggedExpense?: () => void;
}

const REMINDER_CATEGORIES = [
  { key: 'Bills', en: 'Bill / Utility', bn: 'বিল / রিচার্জ' },
  { key: 'Borrowing', en: 'Give Money / Repay', bn: 'টাকা ফেরত / দেওয়া' },
  { key: 'Food', en: 'Food / Mess', bn: 'খাবার / মেস' },
  { key: 'Transport', en: 'Transport', bn: 'যাতায়াত' },
  { key: 'Academic', en: 'Academic / Fee', bn: 'পড়াশোনা / ফি' },
  { key: 'Other', en: 'Other', bn: 'অন্যান্য' },
];

export const PaymentRemindersModal: React.FC<PaymentRemindersModalProps> = ({
  visible,
  userId,
  language,
  onClose,
  onLoggedExpense,
}) => {
  const { isDark, theme } = useTheme();
  const insets = useSafeAreaInsets();
  const isBn = language === 'bn';

  const [items, setItems] = useState<PaymentReminderItem[]>([]);
  const [title, setTitle] = useState('');
  const [amount, setAmount] = useState('');
  const [category, setCategory] = useState('Bills');
  const [dueDate, setDueDate] = useState(() => {
    const d = new Date(Date.now() + 2 * 86400000);
    return `${d.getFullYear()}-${String(d.getMonth() + 1).padStart(2, '0')}-${String(d.getDate()).padStart(2, '0')}`;
  });
  const [frequency, setFrequency] = useState<'once' | 'monthly'>('monthly');
  const [remindBefore, setRemindBefore] = useState<0 | 1 | 2 | 3>(1);

  useEffect(() => {
    if (visible) {
      getPaymentReminders(userId).then(setItems);
    }
  }, [visible, userId]);

  const handleAdd = async () => {
    const amt = parseFloat(amount.trim());
    if (!title.trim() || isNaN(amt) || amt <= 0 || !/^\d{4}-\d{2}-\d{2}$/.test(dueDate.trim())) {
      Alert.alert(
        isBn ? 'তথ্য দিন' : 'Incomplete Details',
        isBn
          ? 'সঠিক নাম, টাকার পরিমাণ এবং YYYY-MM-DD তারিখে দিন।'
          : 'Please enter title, valid amount, and date (YYYY-MM-DD).'
      );
      return;
    }

    const newItem: PaymentReminderItem = {
      id: `rem_${Date.now()}`,
      title: title.trim(),
      amount: amt,
      category,
      dueDate: dueDate.trim(),
      frequency,
      remindDaysBefore: remindBefore,
    };

    const next = [newItem, ...items];
    setItems(next);
    await savePaymentReminders(userId, next);
    await schedulePaymentReminderNotification(newItem, language);
    try { Haptics.notificationAsync(Haptics.NotificationFeedbackType.Success); } catch {}
    setTitle('');
    setAmount('');
  };

  const handlePayAndLog = async (item: PaymentReminderItem) => {
    try {
      await addExpense({
        user_id: userId,
        amount: item.amount,
        category: item.category,
        payment_method: 'Cash',
        note: item.title,
      });

      let next: PaymentReminderItem[];
      if (item.frequency === 'monthly') {
        const dt = new Date(`${item.dueDate}T09:00:00`);
        dt.setMonth(dt.getMonth() + 1);
        const nextDate = `${dt.getFullYear()}-${String(dt.getMonth() + 1).padStart(2, '0')}-${String(dt.getDate()).padStart(2, '0')}`;
        const updated = { ...item, dueDate: nextDate };
        next = items.map((x) => (x.id === item.id ? updated : x));
        await schedulePaymentReminderNotification(updated, language);
      } else {
        next = items.filter((x) => x.id !== item.id);
        await cancelPaymentReminderNotification(item.id);
      }
      setItems(next);
      await savePaymentReminders(userId, next);
      try { Haptics.notificationAsync(Haptics.NotificationFeedbackType.Success); } catch {}
      onLoggedExpense?.();
    } catch (e: any) {
      Alert.alert(isBn ? 'ত্রুটি' : 'Error', e?.message || 'Failed to log payment.');
    }
  };

  const handleDelete = async (id: string) => {
    const next = items.filter((x) => x.id !== id);
    setItems(next);
    await savePaymentReminders(userId, next);
    await cancelPaymentReminderNotification(id);
  };

  return (
    <Modal visible={visible} transparent animationType="slide" onRequestClose={onClose}>
      <View style={styles.overlay}>
        <View
          style={[
            styles.sheet,
            {
              backgroundColor: theme.surface,
              borderColor: theme.border,
              paddingBottom: Math.max(insets.bottom, 20) + 8,
            },
          ]}
        >
          <View style={styles.headerRow}>
            <View style={{ flexDirection: 'row', alignItems: 'center', gap: 10 }}>
              <View style={[styles.iconBox, { backgroundColor: theme.terracottaSoft }]}>
                <Ionicons name="alarm-outline" size={18} color={theme.primary} />
              </View>
              <View>
                <Text style={[styles.title, { color: theme.textPrimary }]}>
                  {isBn ? 'বিল ও পেমেন্ট রিমাইন্ডার' : 'Payment & Bill Reminders'}
                </Text>
                <Text style={[styles.sub, { color: theme.textSecondary }]}>
                  {isBn ? 'যেকোনো খরচ বা টাকা দেওয়ার আগে নোটিফিকেশন পান' : 'Get alerted before any bill, expense or repayment'}
                </Text>
              </View>
            </View>
            <TouchableOpacity onPress={onClose} style={{ padding: 4 }}>
              <Ionicons name="close" size={20} color={theme.textMuted} />
            </TouchableOpacity>
          </View>

          <ScrollView showsVerticalScrollIndicator={false} contentContainerStyle={{ gap: 12 }}>
            {/* Add New Reminder Form */}
            <View style={[styles.formCard, { backgroundColor: theme.surfaceSubtle, borderColor: theme.border }]}>
              <TextInput
                value={title}
                onChangeText={setTitle}
                placeholder={isBn ? 'নাম (যেমন: ওয়াই-ফাই বিল / রাফিকে টাকা)' : 'Title (e.g. Wi-Fi Bill / Repay Rafi)'}
                placeholderTextColor={theme.textMuted}
                style={[styles.input, { color: theme.textPrimary, backgroundColor: theme.surface, borderColor: theme.border }]}
              />

              <View style={{ flexDirection: 'row', gap: 8 }}>
                <TextInput
                  value={amount}
                  onChangeText={setAmount}
                  keyboardType="numeric"
                  placeholder={isBn ? 'টাকা (৳)' : 'Amount (৳)'}
                  placeholderTextColor={theme.textMuted}
                  style={[styles.input, { flex: 1, color: theme.textPrimary, backgroundColor: theme.surface, borderColor: theme.border }]}
                />
                <TextInput
                  value={dueDate}
                  onChangeText={setDueDate}
                  placeholder="YYYY-MM-DD"
                  placeholderTextColor={theme.textMuted}
                  style={[styles.input, { flex: 1.2, color: theme.textPrimary, backgroundColor: theme.surface, borderColor: theme.border }]}
                />
              </View>

              {/* Category Chips */}
              <ScrollView horizontal showsHorizontalScrollIndicator={false} contentContainerStyle={{ gap: 6 }}>
                {REMINDER_CATEGORIES.map((c) => {
                  const active = category === c.key;
                  return (
                    <TouchableOpacity
                      key={c.key}
                      onPress={() => setCategory(c.key)}
                      style={[
                        styles.chip,
                        {
                          backgroundColor: active ? theme.terracottaSoft : theme.surface,
                          borderColor: active ? theme.primary : theme.border,
                        },
                      ]}
                    >
                      <Text style={{ fontSize: 11.5, fontWeight: '700', color: active ? theme.primary : theme.textSecondary }}>
                        {isBn ? c.bn : c.en}
                      </Text>
                    </TouchableOpacity>
                  );
                })}
              </ScrollView>

              {/* Frequency & Remind-Before Lead Time */}
              <View style={{ flexDirection: 'row', justifyContent: 'space-between', alignItems: 'center', gap: 8 }}>
                <View style={{ flexDirection: 'row', gap: 6 }}>
                  {(['monthly', 'once'] as const).map((f) => (
                    <TouchableOpacity
                      key={f}
                      onPress={() => setFrequency(f)}
                      style={[
                        styles.chip,
                        {
                          backgroundColor: frequency === f ? theme.slateBlueTint : theme.surface,
                          borderColor: frequency === f ? theme.slateBlue : theme.border,
                        },
                      ]}
                    >
                      <Text style={{ fontSize: 11, fontWeight: '700', color: frequency === f ? theme.slateBlue : theme.textSecondary }}>
                        {f === 'monthly' ? (isBn ? 'প্রতি মাসে' : 'Monthly') : (isBn ? 'একবার' : 'One-time')}
                      </Text>
                    </TouchableOpacity>
                  ))}
                </View>

                <View style={{ flexDirection: 'row', gap: 4 }}>
                  {([0, 1, 2, 3] as const).map((d) => (
                    <TouchableOpacity
                      key={d}
                      onPress={() => setRemindBefore(d)}
                      style={[
                        styles.chip,
                        {
                          paddingHorizontal: 8,
                          backgroundColor: remindBefore === d ? theme.primary : theme.surface,
                          borderColor: remindBefore === d ? theme.primary : theme.border,
                        },
                      ]}
                    >
                      <Text style={{ fontSize: 11, fontWeight: '700', color: remindBefore === d ? '#FFFFFF' : theme.textSecondary }}>
                        {d === 0 ? (isBn ? 'সেদিন' : '0d') : `-${d}d`}
                      </Text>
                    </TouchableOpacity>
                  ))}
                </View>
              </View>

              <TouchableOpacity
                onPress={handleAdd}
                style={[styles.addBtn, { backgroundColor: theme.primary }]}
                activeOpacity={0.85}
              >
                <Ionicons name="notifications-outline" size={16} color="#FFFFFF" />
                <Text style={styles.addBtnText}>
                  {isBn ? 'রিমাইন্ডার সেট করুন' : 'Save Reminder'}
                </Text>
              </TouchableOpacity>
            </View>

            {/* Saved Reminders List */}
            {items.length === 0 ? (
              <Text style={{ textAlign: 'center', fontSize: 12.5, color: theme.textMuted, paddingVertical: 14 }}>
                {isBn ? 'এখনও কোনো বিল বা পেমেন্ট রিমাইন্ডার নেই।' : 'No payment reminders scheduled yet.'}
              </Text>
            ) : (
              items.map((item) => (
                <View
                  key={item.id}
                  style={[styles.itemCard, { backgroundColor: theme.surface, borderColor: theme.border }]}
                >
                  <View style={{ flex: 1 }}>
                    <Text style={{ fontSize: 14, fontWeight: '700', color: theme.textPrimary }}>
                      {item.title} • ৳{item.amount.toLocaleString()}
                    </Text>
                    <Text style={{ fontSize: 11.5, color: theme.textSecondary, marginTop: 2 }}>
                      {item.dueDate} • {item.frequency === 'monthly' ? (isBn ? 'মাসিক' : 'Monthly') : (isBn ? 'একবার' : 'Once')} •{' '}
                      {item.remindDaysBefore === 0
                        ? isBn ? 'সেদিনই অ্যালার্ট' : 'Alert on due day'
                        : isBn ? `${item.remindDaysBefore} দিন আগে অ্যালার্ট` : `Alert ${item.remindDaysBefore}d before`}
                    </Text>
                  </View>
                  <TouchableOpacity
                    onPress={() => handlePayAndLog(item)}
                    style={{
                      paddingHorizontal: 10,
                      paddingVertical: 6,
                      borderRadius: 10,
                      backgroundColor: isDark ? 'rgba(16,185,129,0.16)' : '#E6F9F0',
                    }}
                  >
                    <Text style={{ fontSize: 11.5, fontWeight: '700', color: '#10B981' }}>
                      {isBn ? 'পরিশোধ' : 'Pay & Log'}
                    </Text>
                  </TouchableOpacity>
                  <TouchableOpacity onPress={() => handleDelete(item.id)} style={{ padding: 6 }}>
                    <Ionicons name="trash-outline" size={16} color={theme.textMuted} />
                  </TouchableOpacity>
                </View>
              ))
            )}
          </ScrollView>
        </View>
      </View>
    </Modal>
  );
};

const styles = StyleSheet.create({
  overlay: {
    flex: 1,
    justifyContent: 'flex-end',
    backgroundColor: 'rgba(15, 23, 42, 0.62)',
  },
  sheet: {
    borderTopLeftRadius: 24,
    borderTopRightRadius: 24,
    borderWidth: 1,
    paddingHorizontal: 18,
    paddingTop: 18,
    maxHeight: '88%',
  },
  headerRow: {
    flexDirection: 'row',
    justifyContent: 'space-between',
    alignItems: 'center',
    marginBottom: 14,
  },
  iconBox: {
    width: 38,
    height: 38,
    borderRadius: 12,
    alignItems: 'center',
    justifyContent: 'center',
  },
  title: {
    fontSize: 16,
    fontWeight: '800',
  },
  sub: {
    fontSize: 11.5,
    marginTop: 1,
  },
  formCard: {
    borderRadius: 16,
    borderWidth: 1,
    padding: 12,
    gap: 10,
  },
  input: {
    borderWidth: 1,
    borderRadius: 10,
    paddingHorizontal: 12,
    paddingVertical: 9,
    fontSize: 13,
  },
  chip: {
    paddingHorizontal: 10,
    paddingVertical: 6,
    borderRadius: 10,
    borderWidth: 1,
  },
  addBtn: {
    height: 42,
    borderRadius: 12,
    flexDirection: 'row',
    alignItems: 'center',
    justifyContent: 'center',
    gap: 6,
  },
  addBtnText: {
    color: '#FFFFFF',
    fontSize: 13.5,
    fontWeight: '700',
  },
  itemCard: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: 8,
    padding: 12,
    borderRadius: 14,
    borderWidth: 1,
  },
});


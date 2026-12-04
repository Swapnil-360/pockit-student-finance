import React, { useState, useEffect } from 'react';
import {
  View,
  Text,
  Modal,
  StyleSheet,
  TouchableOpacity,
  TextInput,
  ActivityIndicator,
  ScrollView,
  Alert,
} from 'react-native';
import { Ionicons } from '@expo/vector-icons';
import * as Haptics from 'expo-haptics';
import { useSafeAreaInsets } from 'react-native-safe-area-context';
import { useTheme } from '../constants/ThemeContext';
import { Language } from '../constants/translations';
import { MonthRolloverStatus, applyMonthRollover } from '../services/api';

interface NewMonthRolloverModalProps {
  visible: boolean;
  status: MonthRolloverStatus | null;
  userId: string;
  language: Language;
  onClose: () => void;
  onCompleted: () => void;
}

export const NewMonthRolloverModal: React.FC<NewMonthRolloverModalProps> = ({
  visible,
  status,
  userId,
  language,
  onClose,
  onCompleted,
}) => {
  const { isDark, theme } = useTheme();
  const insets = useSafeAreaInsets();
  const [allowance, setAllowance] = useState('');
  const [rent, setRent] = useState('');
  const [mess, setMess] = useState('');
  const [showAdjust, setShowAdjust] = useState(false);
  const [submitting, setSubmitting] = useState(false);

  useEffect(() => {
    if (status) {
      setAllowance(String(Math.round(status.baseline_allowance || 0)));
      setRent(String(Math.round(status.baseline_rent || 0)));
      setMess(String(Math.round(status.baseline_mess || 0)));
    }
  }, [status]);

  if (!status) return null;

  const handleAction = async (action: 'carry_over' | 'start_fresh') => {
    setSubmitting(true);
    try {
      const payload: any = {
        user_id: userId,
        action,
        carry_over_amount: action === 'carry_over' ? status.unspent_carryover : 0,
      };
      if (showAdjust) {
        const a = parseFloat(allowance);
        const r = parseFloat(rent);
        const m = parseFloat(mess);
        if (!isNaN(a) && a >= 0) payload.monthly_allowance_fixed = a;
        if (!isNaN(r) && r >= 0) payload.monthly_rent_fixed = r;
        if (!isNaN(m) && m >= 0) payload.mess_meal_fixed = m;
      }
      await applyMonthRollover(payload);
      try { Haptics.notificationAsync(Haptics.NotificationFeedbackType.Success); } catch {}
      onCompleted();
      onClose();
    } catch (e: any) {
      Alert.alert(
        language === 'bn' ? 'ত্রুটি' : 'Error',
        e?.message || 'Could not complete month rollover.'
      );
    } finally {
      setSubmitting(false);
    }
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
              <View style={[styles.iconBadge, { backgroundColor: theme.terracottaSoft }]}>
                <Ionicons name="calendar" size={18} color={theme.primary} />
              </View>
              <View>
                <Text style={[styles.title, { color: theme.textPrimary }]}>
                  {language === 'bn' ? `নতুন মাস শুরু (${status.current_month})` : `New Month Rollover (${status.current_month})`}
                </Text>
                <Text style={[styles.sub, { color: theme.textSecondary }]}>
                  {language === 'bn' ? `${status.prev_month} মাসের হিসাব সংরক্ষিত হয়েছে` : `${status.prev_month} has been archived`}
                </Text>
              </View>
            </View>
            <TouchableOpacity onPress={onClose} style={{ padding: 4 }}>
              <Ionicons name="close" size={20} color={theme.textMuted} />
            </TouchableOpacity>
          </View>

          <ScrollView showsVerticalScrollIndicator={false} contentContainerStyle={{ gap: 12 }}>
            {/* Previous Month Summary Card */}
            <View style={[styles.summaryCard, { backgroundColor: theme.surfaceSubtle, borderColor: theme.border }]}>
              <View style={styles.statRow}>
                <Text style={[styles.statLabel, { color: theme.textSecondary }]}>
                  {language === 'bn' ? 'গত মাসের মোট ফান্ড' : 'Last Month Funds'}
                </Text>
                <Text style={[styles.statVal, { color: theme.textPrimary }]}>
                  ৳{status.prev_total_funds.toLocaleString()}
                </Text>
              </View>
              <View style={styles.statRow}>
                <Text style={[styles.statLabel, { color: theme.textSecondary }]}>
                  {language === 'bn' ? 'গত মাসের মোট খরচ (ভাড়া ও মিল সহ)' : 'Last Month Spent (incl. Fixed)'}
                </Text>
                <Text style={[styles.statVal, { color: theme.primary }]}>
                  ৳{status.prev_total_spent.toLocaleString()}
                </Text>
              </View>
              <View style={[styles.divider, { backgroundColor: theme.border }]} />
              <View style={styles.statRow}>
                <Text style={[styles.statLabel, { color: theme.textPrimary, fontWeight: '700' }]}>
                  {language === 'bn' ? 'অবশিষ্ট ব্যালেন্স (Carryover)' : 'Unspent Carryover'}
                </Text>
                <Text style={[styles.statBig, { color: theme.riskLow }]}>
                  ৳{status.unspent_carryover.toLocaleString()}
                </Text>
              </View>
              <Text style={{ fontSize: 11, color: theme.textSecondary, marginTop: 4, lineHeight: 15 }}>
                {language === 'bn'
                  ? 'নতুন মাসে পরিবার বা কাজের টাকা যোগ না করা পর্যন্ত ভাড়া ও মিল ৳০ দেখাবে — শুধু ক্যারিওভার/৳০ ব্যালেন্স থাকবে।'
                  : 'New month stays at ৳0 (or Carryover) with Rent & Mess uncharged until you add this month’s income from family or work.'}
              </Text>
            </View>

            {/* Open Debts Notice */}
            {status.open_debts_count > 0 && (
              <View style={[styles.debtBanner, { backgroundColor: isDark ? 'rgba(245, 158, 11, 0.14)' : '#FEF3C7', borderColor: '#F59E0B' }]}>
                <Ionicons name="alert-circle" size={16} color="#D97706" />
                <Text style={{ flex: 1, fontSize: 12, fontWeight: '600', color: isDark ? '#FDE68A' : '#92400E' }}>
                  {language === 'bn'
                    ? `আপনার ${status.open_debts_count}টি অমীমাংসিত ধার/পাওনা (৳${status.open_debts_total.toLocaleString()}) বাকি আছে।`
                    : `You still have ${status.open_debts_count} unsettled debt(s) totaling ৳${status.open_debts_total.toLocaleString()}.`}
                </Text>
              </View>
            )}

            {/* Optional Baseline Adjust */}
            <TouchableOpacity
              onPress={() => setShowAdjust((v) => !v)}
              style={{ flexDirection: 'row', alignItems: 'center', justifyContent: 'space-between', paddingVertical: 4 }}
            >
              <Text style={{ fontSize: 12.5, fontWeight: '700', color: theme.primary }}>
                {language === 'bn' ? 'এই মাসের বাজেট/ভাড়া পরিবর্তন করবেন?' : 'Update Allowance, Rent or Mess for this month?'}
              </Text>
              <Ionicons name={showAdjust ? 'chevron-up' : 'chevron-down'} size={16} color={theme.primary} />
            </TouchableOpacity>

            {showAdjust && (
              <View style={{ gap: 8 }}>
                <View style={styles.inputRow}>
                  <Text style={[styles.inputLabel, { color: theme.textSecondary }]}>
                    {language === 'bn' ? 'মাসিক বাজেট (৳)' : 'Allowance (৳)'}
                  </Text>
                  <TextInput
                    value={allowance}
                    onChangeText={setAllowance}
                    keyboardType="numeric"
                    style={[styles.input, { color: theme.textPrimary, borderColor: theme.border, backgroundColor: theme.canvas }]}
                  />
                </View>
                <View style={styles.inputRow}>
                  <Text style={[styles.inputLabel, { color: theme.textSecondary }]}>
                    {language === 'bn' ? 'মেস/বাসা ভাড়া (৳)' : 'Rent (৳)'}
                  </Text>
                  <TextInput
                    value={rent}
                    onChangeText={setRent}
                    keyboardType="numeric"
                    style={[styles.input, { color: theme.textPrimary, borderColor: theme.border, backgroundColor: theme.canvas }]}
                  />
                </View>
                <View style={styles.inputRow}>
                  <Text style={[styles.inputLabel, { color: theme.textSecondary }]}>
                    {language === 'bn' ? 'মেস মিল (৳)' : 'Mess Meal (৳)'}
                  </Text>
                  <TextInput
                    value={mess}
                    onChangeText={setMess}
                    keyboardType="numeric"
                    style={[styles.input, { color: theme.textPrimary, borderColor: theme.border, backgroundColor: theme.canvas }]}
                  />
                </View>
              </View>
            )}
          </ScrollView>

          <View style={styles.btnRow}>
            <TouchableOpacity
              disabled={submitting}
              onPress={() => handleAction('start_fresh')}
              style={[styles.btnSecondary, { borderColor: theme.border, backgroundColor: theme.surfaceSubtle }]}
            >
              <Text style={[styles.btnSecondaryText, { color: theme.textPrimary }]}>
                {language === 'bn' ? 'নতুন করে শুরু' : 'Start Fresh'}
              </Text>
            </TouchableOpacity>

            {status.unspent_carryover > 0 && (
              <TouchableOpacity
                disabled={submitting}
                onPress={() => handleAction('carry_over')}
                style={[styles.btnPrimary, { backgroundColor: theme.primary }]}
              >
                {submitting ? (
                  <ActivityIndicator size="small" color="#FFFFFF" />
                ) : (
                  <Text style={styles.btnPrimaryText}>
                    {language === 'bn'
                      ? `৳${status.unspent_carryover.toLocaleString()} যোগ করুন`
                      : `Carry Over ৳${status.unspent_carryover.toLocaleString()}`}
                  </Text>
                )}
              </TouchableOpacity>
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
    backgroundColor: 'rgba(15, 23, 42, 0.62)',
  },
  sheet: {
    borderTopLeftRadius: 24,
    borderTopRightRadius: 24,
    borderWidth: 1,
    paddingHorizontal: 20,
    paddingTop: 18,
    maxHeight: '85%',
  },
  headerRow: {
    flexDirection: 'row',
    justifyContent: 'space-between',
    alignItems: 'center',
    marginBottom: 14,
  },
  iconBadge: {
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
  summaryCard: {
    borderRadius: 16,
    borderWidth: 1,
    padding: 14,
    gap: 8,
  },
  statRow: {
    flexDirection: 'row',
    justifyContent: 'space-between',
    alignItems: 'center',
  },
  statLabel: {
    fontSize: 12.5,
  },
  statVal: {
    fontSize: 13.5,
    fontWeight: '700',
  },
  statBig: {
    fontSize: 17,
    fontWeight: '800',
  },
  divider: {
    height: 1,
    marginVertical: 2,
  },
  debtBanner: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: 8,
    padding: 10,
    borderRadius: 12,
    borderWidth: 1,
  },
  inputRow: {
    flexDirection: 'row',
    alignItems: 'center',
    justifyContent: 'space-between',
    gap: 10,
  },
  inputLabel: {
    fontSize: 12,
    fontWeight: '600',
    flex: 1,
  },
  input: {
    width: 120,
    borderWidth: 1,
    borderRadius: 10,
    paddingHorizontal: 10,
    paddingVertical: 7,
    fontSize: 13,
    fontWeight: '700',
    textAlign: 'right',
  },
  btnRow: {
    flexDirection: 'row',
    gap: 10,
    marginTop: 16,
  },
  btnSecondary: {
    flex: 1,
    height: 46,
    borderRadius: 14,
    borderWidth: 1,
    alignItems: 'center',
    justifyContent: 'center',
  },
  btnSecondaryText: {
    fontSize: 13,
    fontWeight: '700',
  },
  btnPrimary: {
    flex: 1.5,
    height: 46,
    borderRadius: 14,
    alignItems: 'center',
    justifyContent: 'center',
  },
  btnPrimaryText: {
    color: '#FFFFFF',
    fontSize: 13.5,
    fontWeight: '800',
  },
});


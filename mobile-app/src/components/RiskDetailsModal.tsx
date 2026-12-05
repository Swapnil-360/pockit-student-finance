import React, { useEffect, useMemo, useState } from 'react';
import {
  View,
  Text,
  Modal,
  StyleSheet,
  TouchableOpacity,
  ScrollView,
  Platform,
} from 'react-native';
import { Ionicons } from '@expo/vector-icons';
import * as Haptics from 'expo-haptics';
import { useSafeAreaInsets } from 'react-native-safe-area-context';
import { useTheme } from '../constants/ThemeContext';
import { Language } from '../constants/translations';
import { RiskScoreSummary } from '../services/api';

interface RiskDetailsModalProps {
  visible: boolean;
  onClose: () => void;
  currentRisk: RiskScoreSummary;
  dailyLimit: number;
  daysRemaining: number;
  language: Language;
}

export const RiskDetailsModal: React.FC<RiskDetailsModalProps> = ({
  visible,
  onClose,
  currentRisk,
  dailyLimit,
  daysRemaining,
  language,
}) => {
  const { isDark, theme } = useTheme();
  const insets = useSafeAreaInsets();
  const safeBottom = Math.max(insets.bottom, 16);
  const [selectedCut, setSelectedCut] = useState<number>(0);

  useEffect(() => {
    if (!visible) setSelectedCut(0);
  }, [visible]);

  const cutOptions = useMemo(() => {
    const base = [0, 30, 50, 100, 150];
    const rec = currentRisk.recommended_daily_cut;
    if (rec && rec > 0 && rec <= 400 && !base.includes(rec)) {
      return [...base, rec].sort((a, b) => a - b);
    }
    return base;
  }, [currentRisk.recommended_daily_cut]);

  const livePacingAt = (daily: number): number => {
    if (daily <= 0) return 0.92;
    if (daily >= 250) return Math.max(0.12, 0.22 - ((daily - 250) / 250) * 0.1);
    if (daily >= 180) return 0.22 + ((250 - daily) / 70) * 0.1;
    if (daily >= 120) return 0.34 + ((180 - daily) / 60) * 0.14;
    if (daily >= 70) return 0.5 + ((120 - daily) / 50) * 0.18;
    return 0.7 + ((70 - daily) / 70) * 0.22;
  };

  const simDaily = Math.max(0, Math.round(dailyLimit + selectedCut));
  const simRiskPct = useMemo(() => {
    if (selectedCut === 0) return currentRisk.risk_score_pct;
    const basePacing = livePacingAt(dailyLimit);
    const newPacing = livePacingAt(simDaily);
    const deltaPct = (newPacing - basePacing) * 70; // ~70% live pacing weight mid-month
    let next = Math.max(5, Math.min(98, currentRisk.risk_score_pct + deltaPct));
    if (simDaily >= 250) next = Math.min(next, 30);
    else if (simDaily >= 180) next = Math.min(next, 42);
    else if (simDaily >= 120) next = Math.min(next, 58);
    return Math.round(next * 10) / 10;
  }, [selectedCut, currentRisk.risk_score_pct, dailyLimit, simDaily]);

  const simTierColor =
    simRiskPct >= 70 ? theme.primary : simRiskPct >= 40 ? theme.riskModerate : theme.riskLow;
  const simTierLabel =
    simRiskPct >= 70
      ? language === 'bn' ? 'উচ্চ ঝুঁকি' : 'HIGH RISK'
      : simRiskPct >= 40
      ? language === 'bn' ? 'মাঝারি ঝুঁকি' : 'MODERATE RISK'
      : language === 'bn' ? 'কম ঝুঁকি' : 'LOW RISK';

  const isHighRisk = currentRisk.risk_score_pct >= 70;
  const isModRisk = currentRisk.risk_score_pct >= 40 && currentRisk.risk_score_pct < 70;

  const tierColor = isHighRisk
    ? theme.primary
    : isModRisk
    ? theme.riskModerate
    : theme.riskLow;

  const tierBg = isHighRisk
    ? (isDark ? 'rgba(244, 123, 78, 0.16)' : '#FEE2E2')
    : isModRisk
    ? (isDark ? 'rgba(245, 158, 11, 0.16)' : '#FEF3C7')
    : (isDark ? 'rgba(16, 185, 129, 0.16)' : '#E6F9F0');

  const tierLabel = language === 'bn'
    ? currentRisk.risk_tier_bn || (isHighRisk ? 'উচ্চ ঝুঁকি' : isModRisk ? 'মাঝারি ঝুঁকি' : 'কম ঝুঁকি')
    : currentRisk.risk_tier;

  return (
    <Modal
      visible={visible}
      transparent
      animationType="slide"
      onRequestClose={onClose}
    >
      <View style={styles.overlay}>
        <TouchableOpacity
          style={styles.backdrop}
          activeOpacity={1}
          onPress={onClose}
        />

        <View
          style={[
            styles.sheetContainer,
            {
              backgroundColor: theme.surface,
              borderColor: theme.border,
              paddingBottom: safeBottom + 12,
            },
          ]}
        >
          {/* Drag Handle */}
          <View style={[styles.dragHandle, { backgroundColor: theme.borderMedium }]} />

          {/* Header Row */}
          <View style={styles.headerRow}>
            <View style={styles.headerTitleWrap}>
              <Text style={[styles.title, { color: theme.textPrimary }]}>
                {language === 'bn' ? 'আর্থিক ঝুঁকি বিশ্লেষণ' : 'Financial Risk Analysis'}
              </Text>
              <Text style={[styles.subtitle, { color: theme.textSecondary }]}>
                {language === 'bn'
                  ? 'ML মডেলের পূর্বাভাস ও ব্যয়ের বিশ্লেষণ'
                  : 'ML risk model breakdown & pacing drivers'}
              </Text>
            </View>
            <TouchableOpacity
              onPress={() => {
                try { Haptics.impactAsync(Haptics.ImpactFeedbackStyle.Light); } catch {}
                onClose();
              }}
              style={styles.closeBtn}
              activeOpacity={0.7}
            >
              <Ionicons name="close" size={22} color={theme.textSecondary} />
            </TouchableOpacity>
          </View>

          <ScrollView
            showsVerticalScrollIndicator={false}
            contentContainerStyle={styles.scrollContent}
          >
            {/* Top Score Banner */}
            <View
              style={[
                styles.scoreBanner,
                {
                  backgroundColor: isDark ? 'rgba(255, 255, 255, 0.04)' : '#F8FAFC',
                  borderColor: theme.border,
                },
              ]}
            >
              <View style={styles.scoreLeft}>
                <Text style={[styles.scoreNumber, { color: theme.textPrimary }]}>
                  {currentRisk.risk_score_pct.toFixed(1)}%
                </Text>
                <Text style={[styles.scoreLabel, { color: theme.textMuted }]}>
                  {language === 'bn' ? 'ঝুঁকির সম্ভাবনা' : 'Risk Probability'}
                </Text>
              </View>

              <View style={[styles.tierBadge, { backgroundColor: tierBg, borderColor: tierColor }]}>
                <Text style={[styles.tierBadgeText, { color: tierColor }]}>
                  {tierLabel}
                </Text>
              </View>
            </View>

            {/* Model Assessment Warning */}
            <View
              style={[
                styles.warningBox,
                {
                  backgroundColor: isDark ? 'rgba(244, 123, 78, 0.12)' : '#FFF5F0',
                  borderColor: isDark ? 'rgba(244, 123, 78, 0.3)' : 'rgba(242, 122, 73, 0.3)',
                },
              ]}
            >
              <Ionicons
                name={isHighRisk ? 'warning-outline' : 'information-circle-outline'}
                size={20}
                color={tierColor}
                style={{ marginTop: 1 }}
              />
              <Text style={[styles.warningText, { color: theme.textPrimary }]}>
                {language === 'bn'
                  ? currentRisk.summary_warning_bn || 'মাসের শেষে আপনার তহবিল শেষ হওয়ার ঝুঁকি রয়েছে।'
                  : currentRisk.summary_warning_en || 'Caution: Projected to run out of money before month-end.'}
              </Text>
            </View>

            {/* Vulnerability Drivers List */}
            {currentRisk.top_drivers && currentRisk.top_drivers.length > 0 && (
              <View style={styles.driversSection}>
                <Text style={[styles.sectionHeading, { color: theme.textSecondary }]}>
                  {language === 'bn' ? 'প্রধান ঝুঁকির কারণসমূহ' : 'Primary Vulnerability Drivers'}
                </Text>

                {currentRisk.top_drivers.map((d, idx) => {
                  const isCrit = d.severity === 'critical';
                  const isWarn = d.severity === 'warning';
                  const iconColor = isCrit
                    ? theme.primary
                    : isWarn
                    ? theme.riskModerate
                    : theme.riskLow;

                  return (
                    <View
                      key={idx}
                      style={[
                        styles.driverCard,
                        {
                          backgroundColor: isDark ? 'rgba(255, 255, 255, 0.03)' : '#FFFFFF',
                          borderColor: theme.border,
                        },
                      ]}
                    >
                      <View style={[styles.driverIconCircle, { backgroundColor: `${iconColor}18` }]}>
                        <Ionicons
                          name={isCrit ? 'alert-circle' : isWarn ? 'warning' : 'checkmark-circle'}
                          size={18}
                          color={iconColor}
                        />
                      </View>
                      <View style={styles.driverInfo}>
                        <View style={styles.driverTitleRow}>
                          <Text style={[styles.driverName, { color: theme.textPrimary }]}>
                            {language === 'bn' ? d.feature_bn : d.feature}
                          </Text>
                          <Text style={[styles.severityPill, { color: iconColor }]}>
                            {isCrit ? 'CRITICAL' : isWarn ? 'WARNING' : 'HEALTHY'}
                          </Text>
                        </View>
                        <Text style={[styles.driverDesc, { color: theme.textSecondary }]}>
                          {language === 'bn' ? d.description_bn : d.description_en}
                        </Text>
                      </View>
                    </View>
                  );
                })}
              </View>
            )}

            {/* Counterfactual Recommendation Card */}
            {(currentRisk.counterfactual_en || currentRisk.counterfactual_bn) && (
              <View
                style={[
                  styles.simCard,
                  {
                    backgroundColor: isDark ? 'rgba(16, 185, 129, 0.10)' : '#ECFDF5',
                    borderColor: isDark ? 'rgba(16, 185, 129, 0.30)' : '#A7F3D0',
                  },
                ]}
              >
                <View style={styles.simHeaderRow}>
                  <View style={styles.simTitleRow}>
                    <Ionicons name="sparkles-outline" size={17} color={theme.riskLow} />
                    <Text style={[styles.simTitle, { color: theme.textPrimary }]}>
                      {language === 'bn' ? 'ঝুঁকি কমানোর সহজ লক্ষ্য' : 'Actionable Recovery Target'}
                    </Text>
                  </View>
                  {currentRisk.top_controllable_category && (
                    <View style={[styles.catBadge, { backgroundColor: isDark ? 'rgba(255,255,255,0.08)' : '#FFFFFF' }]}>
                      <Text style={[styles.catBadgeText, { color: theme.textSecondary }]}>
                        {currentRisk.top_controllable_category}
                      </Text>
                    </View>
                  )}
                </View>
                <Text style={[styles.coachingDesc, { color: theme.textPrimary }]}>
                  {language === 'bn'
                    ? currentRisk.counterfactual_bn || currentRisk.counterfactual_en
                    : currentRisk.counterfactual_en || currentRisk.counterfactual_bn}
                </Text>
              </View>
            )}

            {/* Interactive What-If Daily Cut Simulator */}
            <View
              style={[
                styles.simCard,
                {
                  backgroundColor: isDark ? 'rgba(255, 255, 255, 0.03)' : '#F8FAFC',
                  borderColor: theme.border,
                },
              ]}
            >
              <Text style={[styles.sectionHeading, { color: theme.textSecondary, marginBottom: 6 }]}>
                {language === 'bn'
                  ? 'হোয়াট-ইফ সিমুলেটর (প্রতিদিন কত কমাতে চান?)'
                  : 'What-If Simulator (Test a Daily Cut)'}
              </Text>
              <View style={styles.cutRow}>
                {cutOptions.map((cut) => {
                  const active = selectedCut === cut;
                  return (
                    <TouchableOpacity
                      key={cut}
                      onPress={() => {
                        try { Haptics.selectionAsync(); } catch {}
                        setSelectedCut(cut);
                      }}
                      style={[
                        styles.cutChip,
                        {
                          backgroundColor: active
                            ? theme.primary
                            : isDark
                            ? 'rgba(255,255,255,0.06)'
                            : '#FFFFFF',
                          borderColor: active ? theme.primary : theme.border,
                        },
                      ]}
                      activeOpacity={0.8}
                    >
                      <Text
                        style={[
                          styles.cutChipText,
                          { color: active ? '#FFFFFF' : theme.textPrimary },
                        ]}
                      >
                        {cut === 0 ? (language === 'bn' ? 'বর্তমান' : 'Now') : `-৳${cut}/d`}
                      </Text>
                    </TouchableOpacity>
                  );
                })}
              </View>

              <View style={[styles.simResultRow, { borderTopColor: theme.border }]}>
                <View style={styles.simMetricBox}>
                  <Text style={[styles.simMetricLabel, { color: theme.textMuted }]}>
                    {language === 'bn' ? 'সম্ভাব্য ঝুঁকি' : 'Projected Risk'}
                  </Text>
                  <Text style={[styles.simMetricValue, { color: simTierColor }]}>
                    {simRiskPct.toFixed(1)}% · {simTierLabel}
                  </Text>
                </View>
                <View style={styles.simMetricBox}>
                  <Text style={[styles.simMetricLabel, { color: theme.textMuted }]}>
                    {language === 'bn' ? 'নতুন দৈনিক সীমা' : 'New Daily Safe'}
                  </Text>
                  <Text style={[styles.simMetricValue, { color: theme.textPrimary }]}>
                    ৳{simDaily}/{language === 'bn' ? 'দিন' : 'day'}
                  </Text>
                </View>
              </View>
            </View>

            {/* Daily Pacing Guidance */}
            <View
              style={[
                styles.coachingCard,
                {
                  backgroundColor: isDark ? 'rgba(90, 130, 150, 0.12)' : '#F0F6FA',
                  borderColor: theme.border,
                },
              ]}
            >
              <Ionicons name="compass-outline" size={20} color={theme.slateBlue} />
              <View style={styles.coachingTextCol}>
                <Text style={[styles.coachingTitle, { color: theme.textPrimary }]}>
                  {language === 'bn' ? 'দৈনিক খরচের পরামর্শ' : 'Daily Spending Pacing'}
                </Text>
                <Text style={[styles.coachingDesc, { color: theme.textSecondary }]}>
                  {language === 'bn'
                    ? `বাকি ${daysRemaining} দিনের জন্য প্রতিদিন সর্বোচ্চ ৳${dailyLimit} খরচ করতে পারেন। এর বেশি খরচ করলে মাসের শেষে ধার করতে হতে পারে।`
                    : `Keep daily spend at or below ৳${dailyLimit}/day across your remaining ${daysRemaining} days to prevent month-end liquidity deficit.`}
                </Text>
              </View>
            </View>

            {/* Close / Action Button */}
            <TouchableOpacity
              style={[styles.confirmBtn, { backgroundColor: theme.primary }]}
              onPress={() => {
                try { Haptics.impactAsync(Haptics.ImpactFeedbackStyle.Light); } catch {}
                onClose();
              }}
              activeOpacity={0.85}
            >
              <Text style={styles.confirmBtnText}>
                {language === 'bn' ? 'বুঝেছি' : 'Got It'}
              </Text>
            </TouchableOpacity>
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
  },
  backdrop: {
    ...StyleSheet.absoluteFill,
    backgroundColor: 'rgba(0, 0, 0, 0.60)',
  },
  sheetContainer: {
    borderTopLeftRadius: 26,
    borderTopRightRadius: 26,
    borderWidth: 1,
    maxHeight: '88%',
    paddingTop: 8,
    paddingHorizontal: 20,
    shadowOffset: { width: 0, height: -4 },
    shadowOpacity: 0.15,
    shadowRadius: 16,
    elevation: 10,
  },
  dragHandle: {
    width: 44,
    height: 5,
    borderRadius: 3,
    alignSelf: 'center',
    marginBottom: 14,
  },
  headerRow: {
    flexDirection: 'row',
    justifyContent: 'space-between',
    alignItems: 'flex-start',
    marginBottom: 16,
  },
  headerTitleWrap: {
    flex: 1,
    marginRight: 10,
  },
  title: {
    fontSize: 18,
    fontWeight: '800',
    letterSpacing: -0.3,
  },
  subtitle: {
    fontSize: 12,
    marginTop: 2,
  },
  closeBtn: {
    width: 32,
    height: 32,
    borderRadius: 16,
    alignItems: 'center',
    justifyContent: 'center',
  },
  scrollContent: {
    paddingBottom: 20,
  },
  scoreBanner: {
    flexDirection: 'row',
    justifyContent: 'space-between',
    alignItems: 'center',
    padding: 16,
    borderRadius: 18,
    borderWidth: 1,
    marginBottom: 12,
  },
  scoreLeft: {
    flexDirection: 'column',
  },
  scoreNumber: {
    fontSize: 28,
    fontWeight: '800',
    letterSpacing: -0.5,
    fontVariant: ['tabular-nums'],
  },
  scoreLabel: {
    fontSize: 11,
    fontWeight: '600',
    marginTop: 2,
  },
  tierBadge: {
    paddingHorizontal: 12,
    paddingVertical: 5,
    borderRadius: 12,
    borderWidth: 1,
  },
  tierBadgeText: {
    fontSize: 12,
    fontWeight: '800',
    letterSpacing: 0.4,
    textTransform: 'uppercase',
  },
  warningBox: {
    flexDirection: 'row',
    alignItems: 'flex-start',
    padding: 14,
    borderRadius: 16,
    borderWidth: 1,
    gap: 10,
    marginBottom: 18,
  },
  warningText: {
    flex: 1,
    fontSize: 13,
    lineHeight: 18,
    fontWeight: '500',
  },
  driversSection: {
    marginBottom: 16,
  },
  sectionHeading: {
    fontSize: 11,
    fontWeight: '800',
    textTransform: 'uppercase',
    letterSpacing: 0.6,
    marginBottom: 10,
  },
  driverCard: {
    flexDirection: 'row',
    alignItems: 'flex-start',
    padding: 12,
    borderRadius: 14,
    borderWidth: 1,
    gap: 12,
    marginBottom: 8,
  },
  driverIconCircle: {
    width: 32,
    height: 32,
    borderRadius: 16,
    alignItems: 'center',
    justifyContent: 'center',
    marginTop: 2,
  },
  driverInfo: {
    flex: 1,
  },
  driverTitleRow: {
    flexDirection: 'row',
    justifyContent: 'space-between',
    alignItems: 'center',
    marginBottom: 2,
  },
  driverName: {
    fontSize: 13,
    fontWeight: '700',
  },
  severityPill: {
    fontSize: 9,
    fontWeight: '800',
    letterSpacing: 0.3,
  },
  driverDesc: {
    fontSize: 11,
    lineHeight: 16,
  },
  coachingCard: {
    flexDirection: 'row',
    alignItems: 'flex-start',
    padding: 14,
    borderRadius: 16,
    borderWidth: 1,
    gap: 12,
    marginBottom: 20,
  },
  coachingTextCol: {
    flex: 1,
  },
  coachingTitle: {
    fontSize: 13,
    fontWeight: '700',
    marginBottom: 3,
  },
  coachingDesc: {
    fontSize: 12,
    lineHeight: 17,
  },
  simCard: {
    padding: 14,
    borderRadius: 16,
    borderWidth: 1,
    marginBottom: 14,
  },
  simHeaderRow: {
    flexDirection: 'row',
    justifyContent: 'space-between',
    alignItems: 'center',
    marginBottom: 6,
  },
  simTitleRow: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: 6,
  },
  simTitle: {
    fontSize: 13,
    fontWeight: '700',
  },
  catBadge: {
    paddingHorizontal: 8,
    paddingVertical: 3,
    borderRadius: 8,
  },
  catBadgeText: {
    fontSize: 10,
    fontWeight: '700',
  },
  cutRow: {
    flexDirection: 'row',
    flexWrap: 'wrap',
    gap: 8,
    marginTop: 4,
    marginBottom: 12,
  },
  cutChip: {
    paddingHorizontal: 11,
    paddingVertical: 6,
    borderRadius: 10,
    borderWidth: 1,
  },
  cutChipText: {
    fontSize: 11.5,
    fontWeight: '700',
  },
  simResultRow: {
    flexDirection: 'row',
    justifyContent: 'space-between',
    borderTopWidth: 1,
    paddingTop: 10,
    gap: 10,
  },
  simMetricBox: {
    flex: 1,
  },
  simMetricLabel: {
    fontSize: 10.5,
    fontWeight: '600',
    marginBottom: 2,
  },
  simMetricValue: {
    fontSize: 13,
    fontWeight: '800',
    fontVariant: ['tabular-nums'],
  },
  confirmBtn: {
    height: 48,
    borderRadius: 24,
    alignItems: 'center',
    justifyContent: 'center',
  },
  confirmBtnText: {
    color: '#FFFFFF',
    fontSize: 15,
    fontWeight: '700',
  },
});

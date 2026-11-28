import React from 'react';
import { View, Text, StyleSheet } from 'react-native';
import { useTheme } from '../constants/ThemeContext';
import { Language } from '../constants/translations';

interface SpendingActivityChartProps {
  dailyTrend: Array<{ date: string; amount: number }>;
  dailySafeLimit?: number;
  language: Language;
}

export const SpendingActivityChart: React.FC<SpendingActivityChartProps> = ({
  dailyTrend,
  dailySafeLimit,
  language,
}) => {
  const { isDark, theme } = useTheme();

  // Build real 7-day trend from backend (or zero-padded last 7 days)
  const daysOfWeekEn = ['Sun', 'Mon', 'Tue', 'Wed', 'Thu', 'Fri', 'Sat'];
  const daysOfWeekBn = ['রবি', 'সোম', 'মঙ্গল', 'বুধ', 'বৃহঃ', 'শুক্র', 'শনি'];

  const recent7 = React.useMemo(() => {
    const byDate = new Map<string, number>();
    (dailyTrend || []).forEach((d) => {
      if (d?.date) byDate.set(d.date.slice(0, 10), Number(d.amount || 0));
    });
    const out: Array<{ day: string; amount: number }> = [];
    const today = new Date();
    for (let i = 6; i >= 0; i--) {
      const dt = new Date(today);
      dt.setDate(today.getDate() - i);
      const iso = `${dt.getFullYear()}-${String(dt.getMonth() + 1).padStart(2, '0')}-${String(dt.getDate()).padStart(2, '0')}`;
      const dow = dt.getDay();
      out.push({
        day: language === 'bn' ? daysOfWeekBn[dow] : daysOfWeekEn[dow],
        amount: Math.round(byDate.get(iso) || 0),
      });
    }
    return out;
  }, [dailyTrend, language]);

  const maxAmount = Math.max(...recent7.map((d) => d.amount), dailySafeLimit || 0, 100);

  return (
    <View style={styles.container}>
      <View style={styles.headerRow}>
        <View style={{ flex: 1, marginRight: 8 }}>
          <Text style={[styles.title, { color: theme.textPrimary }]} numberOfLines={1}>
            {language === 'bn' ? 'সাপ্তাহিক খরচের গতিবিধি' : 'Spending Activity'}
          </Text>
          <Text style={[styles.subtitle, { color: theme.textSecondary }]} numberOfLines={1}>
            {language === 'bn' ? 'গত ৭ দিনের দৈনিক ব্যয়ের তুলনা' : 'Last 7 days daily expense trend'}
          </Text>
        </View>
        <View style={[styles.highlightPill, { backgroundColor: theme.terracottaSoft, flexShrink: 0 }]}>
          <View style={[styles.dot, { backgroundColor: theme.primary }]} />
          <Text style={[styles.highlightText, { color: theme.primary }]}>
            {language === 'bn' ? 'সর্বোচ্চ ব্যয়' : 'Peak Day'}
          </Text>
        </View>
      </View>

      {/* Bar Chart Container */}
      <View style={styles.chartBarsWrap}>
        {recent7.map((item, idx) => {
          const isHighest = item.amount === maxAmount && item.amount > 0;
          const barHeightRatio = Math.max(0.12, item.amount / maxAmount);
          const barHeight = Math.round(barHeightRatio * 110);

          return (
            <View key={idx} style={styles.barCol}>
              {/* Amount Label on Top */}
              <Text
                style={[
                  styles.barAmount,
                  {
                    color: isHighest ? theme.primary : theme.textMuted,
                    fontWeight: isHighest ? '800' : '500',
                  },
                ]}
              >
                {item.amount > 0 ? `৳${item.amount}` : '—'}
              </Text>

              {/* Bar Column Track */}
              <View style={[styles.barTrack, { backgroundColor: isDark ? '#141E2B' : '#E2EBF2' }]}>
                <View
                  style={[
                    styles.barFill,
                    {
                      height: barHeight,
                      backgroundColor:
                        item.amount <= 0
                          ? isDark
                            ? '#242930'
                            : '#D5E4EF'
                          : dailySafeLimit && item.amount > dailySafeLimit
                          ? theme.primary
                          : dailySafeLimit && item.amount <= dailySafeLimit
                          ? theme.riskLow
                          : isHighest
                          ? theme.primary
                          : isDark
                          ? '#324B60'
                          : '#C9DCE9',
                    },
                  ]}
                />
              </View>

              {/* Day Label */}
              <Text
                style={[
                  styles.barDay,
                  {
                    color: isHighest ? theme.primary : theme.textSecondary,
                    fontWeight: isHighest ? '700' : '500',
                  },
                ]}
              >
                {item.day}
              </Text>
            </View>
          );
        })}
      </View>
    </View>
  );
};

const styles = StyleSheet.create({
  container: {
    paddingVertical: 4,
  },
  headerRow: {
    flexDirection: 'row',
    justifyContent: 'space-between',
    alignItems: 'center',
    marginBottom: 16,
  },
  title: {
    fontSize: 16,
    fontWeight: '800',
    letterSpacing: -0.3,
  },
  subtitle: {
    fontSize: 11,
    marginTop: 2,
  },
  highlightPill: {
    flexDirection: 'row',
    alignItems: 'center',
    paddingHorizontal: 10,
    paddingVertical: 4,
    borderRadius: 14,
    gap: 6,
  },
  dot: {
    width: 6,
    height: 6,
    borderRadius: 3,
  },
  highlightText: {
    fontSize: 11,
    fontWeight: '700',
  },
  chartBarsWrap: {
    flexDirection: 'row',
    alignItems: 'flex-end',
    justifyContent: 'space-between',
    height: 155,
    paddingTop: 10,
  },
  barCol: {
    flex: 1,
    alignItems: 'center',
    justifyContent: 'flex-end',
    gap: 6,
  },
  barAmount: {
    fontSize: 10,
    fontVariant: ['tabular-nums'],
  },
  barTrack: {
    width: 22,
    height: 110,
    borderRadius: 11,
    justifyContent: 'flex-end',
    overflow: 'hidden',
  },
  barFill: {
    width: '100%',
    borderRadius: 11,
  },
  barDay: {
    fontSize: 10,
    textAlign: 'center',
  },
});


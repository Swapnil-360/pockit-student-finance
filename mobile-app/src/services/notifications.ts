import AsyncStorage from '@react-native-async-storage/async-storage';
import * as Notifications from 'expo-notifications';
import { Platform } from 'react-native';

export const DAILY_REMINDER_STORAGE_KEY = '@pockit_daily_reminder_settings';

export interface DailyReminderSettings {
  enabled: boolean;
  hour: number;   // 0-23
  minute: number; // 0-59
}

const DEFAULT_REMINDER_SETTINGS: DailyReminderSettings = {
  enabled: true,
  hour: 21,
  minute: 30,
};

// Set default notification handler behavior on native devices safely
if (Platform.OS !== 'web') {
  try {
    Notifications.setNotificationHandler({
      handleNotification: async () => ({
        shouldPlaySound: true,
        shouldSetBadge: false,
        shouldShowBanner: true,
        shouldShowList: true,
      }),
    });
  } catch {
    // Graceful handler setup
  }
}

export async function ensureAndroidChannels(): Promise<void> {
  if (Platform.OS !== 'android') return;
  try {
    await Notifications.setNotificationChannelAsync('daily-reminders', {
      name: 'Daily Reminders',
      importance: Notifications.AndroidImportance.HIGH,
      vibrationPattern: [0, 250, 250, 250],
      enableVibrate: true,
      lightColor: '#EA580C',
      sound: 'default',
      lockscreenVisibility: Notifications.AndroidNotificationVisibility.PUBLIC,
    });
    await Notifications.setNotificationChannelAsync('announcements', {
      name: 'Announcements & Updates',
      importance: Notifications.AndroidImportance.DEFAULT,
      lightColor: '#F47B4E',
      sound: 'default',
      lockscreenVisibility: Notifications.AndroidNotificationVisibility.PUBLIC,
    });
  } catch {
    // Channel setup fallback
  }
}

export async function requestNotificationPermissions(): Promise<boolean> {
  if (Platform.OS === 'web') return false;
  try {
    await ensureAndroidChannels();
    const { status: existingStatus } = await Notifications.getPermissionsAsync();
    let finalStatus = existingStatus;
    if (existingStatus !== 'granted') {
      const { status } = await Notifications.requestPermissionsAsync({
        ios: {
          allowAlert: true,
          allowBadge: true,
          allowSound: true,
        },
      });
      finalStatus = status;
    }
    return finalStatus === 'granted';
  } catch {
    return false;
  }
}

export async function getDailyReminderSettings(): Promise<DailyReminderSettings> {
  try {
    const raw = await AsyncStorage.getItem(DAILY_REMINDER_STORAGE_KEY);
    if (raw) {
      const parsed = JSON.parse(raw);
      return {
        enabled: parsed.enabled !== undefined ? Boolean(parsed.enabled) : true,
        hour: typeof parsed.hour === 'number' && parsed.hour >= 0 && parsed.hour <= 23 ? parsed.hour : 21,
        minute: typeof parsed.minute === 'number' && parsed.minute >= 0 && parsed.minute <= 59 ? parsed.minute : 30,
      };
    }
  } catch {}
  return { ...DEFAULT_REMINDER_SETTINGS };
}

export async function saveDailyReminderSettings(settings: DailyReminderSettings): Promise<void> {
  try {
    await AsyncStorage.setItem(DAILY_REMINDER_STORAGE_KEY, JSON.stringify(settings));
  } catch {}
}

export async function cancelDailySpendingReminder(): Promise<void> {
  if (Platform.OS === 'web') return;
  try {
    const scheduled = await Notifications.getAllScheduledNotificationsAsync();
    for (const item of scheduled) {
      if (item.content?.data?.type === 'daily_reminder' || !item.content?.data?.type) {
        await Notifications.cancelScheduledNotificationAsync(item.identifier);
      }
    }
  } catch {
    try {
      await Notifications.cancelAllScheduledNotificationsAsync();
    } catch {}
  }
}

/**
 * Schedules daily reminder push notification at user-defined hour/minute (default 9:30 PM).
 */
export async function scheduleDailySpendingReminder(
  language: 'en' | 'bn' = 'bn',
  hour = 21,
  minute = 30
): Promise<boolean> {
  if (Platform.OS === 'web') return false;
  try {
    const granted = await requestNotificationPermissions();
    if (!granted) return false;

    await cancelDailySpendingReminder();

    const title = language === 'bn' ? 'আজকের খরচের হিসাব রাখুন' : "Track Today's Expenses";
    const body =
      language === 'bn'
        ? 'আজকের খরচের হিসাব কি লিখেছেন? আর্থিক ঝুঁকি স্কোর সঠিক রাখতে এখনই খরচ বা আয় যোগ করুন।'
        : 'Did you track today’s expenses? Log your spending now to keep your Risk Score accurate.';

    const trigger: Notifications.DailyTriggerInput = {
      type: Notifications.SchedulableTriggerInputTypes.DAILY,
      hour,
      minute,
      ...(Platform.OS === 'android' ? { channelId: 'daily-reminders' } : {}),
    };

    await Notifications.scheduleNotificationAsync({
      content: {
        title,
        body,
        sound: true,
        priority: Notifications.AndroidNotificationPriority.HIGH,
        data: { type: 'daily_reminder' },
      },
      trigger,
    });
    return true;
  } catch (err) {
    console.warn('Failed to schedule daily spending reminder:', err);
    return false;
  }
}

export async function syncDailyReminderFromStorage(language: 'en' | 'bn' = 'bn'): Promise<void> {
  if (Platform.OS === 'web') return;
  const settings = await getDailyReminderSettings();
  if (settings.enabled) {
    await scheduleDailySpendingReminder(language, settings.hour, settings.minute);
  } else {
    await cancelDailySpendingReminder();
  }
}

export async function sendTestReminderNotification(language: 'en' | 'bn' = 'bn'): Promise<boolean> {
  if (Platform.OS === 'web') return false;
  try {
    const granted = await requestNotificationPermissions();
    if (!granted) return false;

    await Notifications.scheduleNotificationAsync({
      content: {
        title: language === 'bn' ? 'দৈনিক রিমাইন্ডার সক্রিয় আছে' : 'Daily Reminder Active',
        body:
          language === 'bn'
            ? 'দারুণ! আপনার নির্ধারিত সময়ে প্রতিদিন এই রিমাইন্ডার পাঠানো হবে।'
            : 'Great! You will receive your daily spending reminder at your chosen time.',
        sound: true,
        priority: Notifications.AndroidNotificationPriority.HIGH,
        data: { type: 'test_reminder' },
      },
      trigger: Platform.OS === 'android' ? { channelId: 'daily-reminders' } : null,
    });
    return true;
  } catch (err) {
    console.warn('Failed to send test reminder notification:', err);
    return false;
  }
}

export async function sendAnnouncementLocalNotification(title: string, message: string): Promise<void> {
  if (Platform.OS === 'web') return;
  try {
    const granted = await requestNotificationPermissions();
    if (!granted) return;
    await Notifications.scheduleNotificationAsync({
      content: {
        title,
        body: message,
        sound: true,
        data: { type: 'admin_announcement' },
      },
      trigger: Platform.OS === 'android' ? { channelId: 'announcements' } : null,
    });
  } catch {}
}

/**
 * Triggers instant local notification at most once per calendar day if a sudden expense
 * or budget shortfall puts the student into High Risk (>=70%).
 */
export async function sendHighRiskAlertNotification(
  riskScore: number,
  language: 'en' | 'bn' = 'bn',
  userId?: string
): Promise<void> {
  if (Platform.OS === 'web') return;
  try {
    const now = new Date();
    const today = `${now.getFullYear()}-${String(now.getMonth() + 1).padStart(2, '0')}-${String(now.getDate()).padStart(2, '0')}`;
    const dedupKey = `@pockit_last_high_risk_notified_${userId || 'default'}`;
    const raw = await AsyncStorage.getItem(dedupKey);
    if (raw) {
      try {
        const parsed = JSON.parse(raw);
        if (parsed?.date === today) {
          return;
        }
      } catch {}
    }

    const granted = await requestNotificationPermissions();
    if (!granted) return;

    const title = language === 'bn' ? 'উচ্চ আর্থিক ঝুঁকি সতর্কতা!' : 'High Financial Risk Alert!';
    const body =
      language === 'bn'
        ? `আপনার ঝুঁকি স্কোর ${Math.round(riskScore)}% এ পৌঁছেছে। মাস শেষ হওয়ার আগে অপ্রয়োজনীয় খরচ সীমিত রাখুন।`
        : `Your risk score is ${Math.round(riskScore)}%. Pause non-essential spending to protect your month-end balance.`;

    await AsyncStorage.setItem(dedupKey, JSON.stringify({ date: today, score: Math.round(riskScore) }));

    await Notifications.scheduleNotificationAsync({
      content: {
        title,
        body,
        sound: true,
        priority: Notifications.AndroidNotificationPriority.HIGH,
        data: { type: 'high_risk_alert' },
      },
      trigger: Platform.OS === 'android' ? { channelId: 'risk-alerts' } : null,
    });
  } catch (error) {
    console.warn('Failed to send high risk alert:', error);
  }
}

export interface PaymentReminderItem {
  id: string;
  title: string;
  amount: number;
  category: string;
  dueDate: string; // YYYY-MM-DD
  frequency: 'once' | 'monthly';
  remindDaysBefore: 0 | 1 | 2 | 3;
}

const getPaymentRemindersKey = (userId: string) => `@pockit_payment_reminders_${userId}`;

export async function getPaymentReminders(userId: string): Promise<PaymentReminderItem[]> {
  try {
    const raw = await AsyncStorage.getItem(getPaymentRemindersKey(userId));
    const parsed = raw ? JSON.parse(raw) : [];
    return Array.isArray(parsed) ? parsed : [];
  } catch {
    return [];
  }
}

export async function savePaymentReminders(userId: string, items: PaymentReminderItem[]): Promise<void> {
  try {
    await AsyncStorage.setItem(getPaymentRemindersKey(userId), JSON.stringify(items));
  } catch {}
}

export async function cancelPaymentReminderNotification(reminderId: string): Promise<void> {
  if (Platform.OS === 'web') return;
  try {
    const scheduled = await Notifications.getAllScheduledNotificationsAsync();
    for (const item of scheduled) {
      if (item.content?.data?.type === 'payment_reminder' && item.content?.data?.reminderId === reminderId) {
        await Notifications.cancelScheduledNotificationAsync(item.identifier);
      }
    }
  } catch {}
}

export async function schedulePaymentReminderNotification(
  reminder: PaymentReminderItem,
  language: 'en' | 'bn' = 'en'
): Promise<boolean> {
  if (Platform.OS === 'web') return false;
  try {
    const granted = await requestNotificationPermissions();
    if (!granted) return false;
    await cancelPaymentReminderNotification(reminder.id);

    const due = new Date(`${reminder.dueDate}T09:00:00`);
    if (isNaN(due.getTime())) return false;
    const notifyAt = new Date(due.getTime() - reminder.remindDaysBefore * 86400000);
    if (notifyAt.getTime() <= Date.now()) {
      // If reminder window already started for today, trigger in 5 seconds if due is today or future
      if (due.getTime() + 86400000 > Date.now()) {
        notifyAt.setTime(Date.now() + 5000);
      } else {
        return false;
      }
    }

    const leadTextEn =
      reminder.remindDaysBefore === 0
        ? 'due today'
        : `due in ${reminder.remindDaysBefore} day${reminder.remindDaysBefore > 1 ? 's' : ''}`;
    const leadTextBn =
      reminder.remindDaysBefore === 0 ? 'আজই পরিশোধের দিন' : `${reminder.remindDaysBefore} দিন পর পরিশোধের দিন`;

    await Notifications.scheduleNotificationAsync({
      content: {
        title: language === 'bn' ? `পেমেন্ট রিমাইন্ডার: ${reminder.title}` : `Payment Reminder: ${reminder.title}`,
        body:
          language === 'bn'
            ? `৳${reminder.amount.toLocaleString()} (${reminder.category}) — ${leadTextBn} (${reminder.dueDate})।`
            : `৳${reminder.amount.toLocaleString()} (${reminder.category}) is ${leadTextEn} (${reminder.dueDate}).`,
        sound: true,
        priority: Notifications.AndroidNotificationPriority.HIGH,
        data: { type: 'payment_reminder', reminderId: reminder.id },
      },
      trigger: {
        type: Notifications.SchedulableTriggerInputTypes.DATE,
        date: notifyAt,
        ...(Platform.OS === 'android' ? { channelId: 'daily-reminders' } : {}),
      } as Notifications.DateTriggerInput,
    });
    return true;
  } catch (e) {
    console.warn('Failed to schedule payment reminder:', e);
    return false;
  }
}

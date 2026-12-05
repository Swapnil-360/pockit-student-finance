import AsyncStorage from '@react-native-async-storage/async-storage';
import Constants from 'expo-constants';
import * as Updates from 'expo-updates';
import { Linking, Platform } from 'react-native';

const GITHUB_LATEST_RELEASE_URL =
  'https://api.github.com/repos/Swapnil-360/pockit-student-finance/releases/latest';
const FALLBACK_RELEASES_URL =
  'https://github.com/Swapnil-360/pockit-student-finance/releases/latest';
const NOTIFIED_VERSION_KEY = '@pockit_notified_update_version';

export interface AppUpdateInfo {
  hasUpdate: boolean;
  currentVersion: string;
  latestVersion: string;
  releaseTitle: string;
  releaseNotes: string;
  downloadUrl: string;
  releaseUrl: string;
}

export function getCurrentAppVersion(): string {
  const nativeVersion = String(Constants.expoConfig?.version || '2.1.1').replace(/^v/i, '').trim();
  // When delivered via EAS OTA onto an older native APK (e.g. 2.1.0), the JS bundle carries LATEST_WHATS_NEW.version (2.1.1)
  if (compareVersions(LATEST_WHATS_NEW.version, nativeVersion) > 0) {
    return LATEST_WHATS_NEW.version;
  }
  return nativeVersion;
}

export function compareVersions(latest: string, current: string): number {
  const a = latest.replace(/^v/i, '').split('.').map((n) => parseInt(n, 10) || 0);
  const b = current.replace(/^v/i, '').split('.').map((n) => parseInt(n, 10) || 0);
  const len = Math.max(a.length, b.length);
  for (let i = 0; i < len; i++) {
    const x = a[i] || 0;
    const y = b[i] || 0;
    if (x > y) return 1;
    if (x < y) return -1;
  }
  return 0;
}

export async function checkForGitHubUpdate(): Promise<AppUpdateInfo> {
  const currentVersion = getCurrentAppVersion();
  try {
    const controller = new AbortController();
    const timer = setTimeout(() => controller.abort(), 9000);
    const res = await fetch(GITHUB_LATEST_RELEASE_URL, {
      headers: { Accept: 'application/vnd.github+json' },
      signal: controller.signal,
    });
    clearTimeout(timer);

    if (!res.ok) {
      return {
        hasUpdate: false,
        currentVersion,
        latestVersion: currentVersion,
        releaseTitle: '',
        releaseNotes: '',
        downloadUrl: FALLBACK_RELEASES_URL,
        releaseUrl: FALLBACK_RELEASES_URL,
      };
    }

    const data = await res.json();
    const rawTag = String(data?.tag_name || currentVersion);
    const latestVersion = rawTag.replace(/^v/i, '').trim();
    const hasUpdate = compareVersions(latestVersion, currentVersion) > 0;

    const assets: any[] = Array.isArray(data?.assets) ? data.assets : [];
    const apkAsset = assets.find((a) => String(a?.name || '').toLowerCase().endsWith('.apk'));
    const downloadUrl = apkAsset?.browser_download_url || data?.html_url || FALLBACK_RELEASES_URL;

    return {
      hasUpdate,
      currentVersion,
      latestVersion,
      releaseTitle: String(data?.name || `Pockit v${latestVersion}`),
      releaseNotes: String(data?.body || '').trim(),
      downloadUrl,
      releaseUrl: String(data?.html_url || FALLBACK_RELEASES_URL),
    };
  } catch {
    return {
      hasUpdate: false,
      currentVersion,
      latestVersion: currentVersion,
      releaseTitle: '',
      releaseNotes: '',
      downloadUrl: FALLBACK_RELEASES_URL,
      releaseUrl: FALLBACK_RELEASES_URL,
    };
  }
}

let otaDownloadedReady = false;

export function markOtaUpdateReady() {
  otaDownloadedReady = true;
}

export async function checkForOtaUpdate(): Promise<boolean> {
  if (Platform.OS === 'web' || __DEV__ || !Updates.isEnabled) return false;
  if (otaDownloadedReady) return true;
  try {
    const res = await Updates.checkForUpdateAsync();
    return Boolean(res.isAvailable);
  } catch {
    return false;
  }
}

export async function applyOtaUpdate(): Promise<boolean> {
  if (Platform.OS === 'web' || __DEV__ || !Updates.isEnabled) return false;
  try {
    if (otaDownloadedReady) {
      await Updates.reloadAsync();
      return true;
    }
    const fetched = await Updates.fetchUpdateAsync();
    if (fetched.isNew) {
      otaDownloadedReady = true;
      await Updates.reloadAsync();
      return true;
    }
    return false;
  } catch {
    return false;
  }
}

export async function shouldNotifyForVersion(latestVersion: string): Promise<boolean> {
  try {
    const lastNotified = await AsyncStorage.getItem(NOTIFIED_VERSION_KEY);
    if (lastNotified === latestVersion) return false;
    await AsyncStorage.setItem(NOTIFIED_VERSION_KEY, latestVersion);
    return true;
  } catch {
    return false;
  }
}

export async function openApkDownload(url: string): Promise<void> {
  try {
    await Linking.openURL(url || FALLBACK_RELEASES_URL);
  } catch {}
}

export const LATEST_WHATS_NEW = {
  version: '2.1.1',
  date: '2026-12-05',
  titleEn: "What's New in Pockit v2.1.1",
  titleBn: 'Pockit v2.1.1-এ নতুন যা যুক্ত হয়েছে',
  highlightsEn: [
    'Smarter New-Month Rollover: carries over exact unspent funds and keeps Rent & Mess Meal Advance clear until confirmed.',
    'Auto bKash & Nagad SMS Parser: paste any transaction SMS in Quick Add to auto-detect Income or Expense.',
    'Accurate Risk & Unpaid Alerts: highlights unpaid Rent/Mess and prevents duplicate daily high-risk notifications.',
  ],
  highlightsBn: [
    'স্মার্ট নতুন মাস রোলওভার: অব্যবহৃত ব্যালেন্স সঠিকভাবে যোগ হয় এবং নিশ্চিত না করা পর্যন্ত ভাড়া ও মেস মিল আলাদা থাকে।',
    'অটো বিকাশ/নগদ SMS পার্সার: যেকোনো লেনদেন মেসেজ পেস্ট করলেই আয় বা খরচ স্বয়ংক্রিয়ভাবে শনাক্ত হয়।',
    'সঠিক ঝুঁকি সতর্কতা: বকেয়া ভাড়া/মিল সতর্কতা দেখায় এবং একই দিনে একাধিক উচ্চ-ঝুঁকি নোটিফিকেশন বন্ধ করে।',
  ],
};


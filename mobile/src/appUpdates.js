import { Linking, Platform } from 'react-native';
import * as Updates from 'expo-updates';
import { API_URL } from './config';

const CHECK_TIMEOUT_MS = 15_000;

export const currentAppVersion = Updates.runtimeVersion || require('../app.json').expo.version;

function versionParts(version) {
  const parts = String(version || '')
    .split(/[.+-]/)
    .slice(0, 3)
    .map((part) => Number.parseInt(part, 10) || 0);
  return [parts[0] ?? 0, parts[1] ?? 0, parts[2] ?? 0];
}

export function compareVersions(left, right) {
  const a = versionParts(left);
  const b = versionParts(right);
  for (let index = 0; index < 3; index += 1) {
    if (a[index] !== b[index]) return a[index] < b[index] ? -1 : 1;
  }
  return 0;
}

async function fetchReleaseMetadata() {
  const controller = new AbortController();
  const timer = setTimeout(() => controller.abort(), CHECK_TIMEOUT_MS);
  try {
    const response = await fetch(`${API_URL}/app-version`, {
      headers: { Accept: 'application/json' },
      signal: controller.signal,
    });
    if (!response.ok) throw new Error(`http_${response.status}`);
    const metadata = await response.json();
    if (!metadata?.latestVersion || !metadata?.minimumSupportedVersion || !metadata?.downloadUrl) {
      throw new Error('invalid_release_metadata');
    }
    return metadata;
  } finally {
    clearTimeout(timer);
  }
}

export async function checkForAppUpdate() {
  const release = await fetchReleaseMetadata();
  return {
    ...release,
    available: compareVersions(currentAppVersion, release.latestVersion) < 0,
  };
}

let pendingDownload;

async function downloadCompatibleUpdate(onStatus) {
  if (__DEV__ || !Updates.isEnabled || Platform.OS === 'web') return false;
  onStatus?.('checking');
  const update = await Updates.checkForUpdateAsync();
  if (!update.isAvailable) return false;
  onStatus?.('downloading');
  const downloaded = await Updates.fetchUpdateAsync();
  return downloaded.isNew || downloaded.isRollBackToEmbedded;
}

// Share a single check between startup and the Update button. Only a manual
// request may restart the app while the current session is in progress.
export function prepareUpdate(onStatus) {
  if (!pendingDownload) {
    pendingDownload = downloadCompatibleUpdate(onStatus).then(ready => {
      if (!ready) pendingDownload = undefined;
      return ready;
    }).catch(error => {
      pendingDownload = undefined;
      throw error;
    });
  }
  return pendingDownload;
}

export async function installCompatibleUpdate(onStatus) {
  if (!(await prepareUpdate(onStatus))) return false;
  onStatus?.('restarting');
  await Updates.reloadAsync();
  return true;
}

export async function openUpdateDownload(url) {
  if (!url || !(await Linking.canOpenURL(url))) throw new Error('download_unavailable');
  await Linking.openURL(url);
}

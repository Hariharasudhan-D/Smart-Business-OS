import { Platform } from 'react-native';
import * as Updates from 'expo-updates';

// Time out the network operation only. A late download can be picked up on
// the next launch but must never trigger a restart after sales have opened.
async function within(operation, ms) {
  let timer;
  try {
    const timeout = new Promise(resolve => {
      timer = setTimeout(() => resolve(null), ms);
    });
    return await Promise.race([operation, timeout]);
  } finally {
    clearTimeout(timer);
  }
}

export async function applyLaunchUpdate(show, active) {
  if (__DEV__ || Platform.OS === 'web' || !Updates.isEnabled) return;
  try {
    const check = await within(Updates.checkForUpdateAsync(), 6000);
    if (!active() || !(check?.isAvailable || check?.isRollBackToEmbedded)) return;
    show('Downloading update…');
    const result = await within(Updates.fetchUpdateAsync(), 45000);
    if (!active() || !(result?.isNew || result?.isRollBackToEmbedded)) return;
    show('Applying update…');
    await Updates.reloadAsync();
  } catch {
    // Keep the installed version usable offline or if Expo rejects the update.
  }
}

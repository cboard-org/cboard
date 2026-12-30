import { isAndroid } from './cordova-util';

const TILE_PRESS_VIBRATION_MS = 100;

// Safari, including on iOS, has no Vibration API. The Android app has it, but
// Android ignores the call until the app declares the VIBRATE permission.
// Desktop Chromium and Firefox for Android also ignore it, undetectably.
export const canVibrate = () =>
  typeof navigator.vibrate === 'function' && !isAndroid();

export const vibrateTilePress = () => {
  if (canVibrate()) {
    navigator.vibrate(TILE_PRESS_VIBRATION_MS);
  }
};

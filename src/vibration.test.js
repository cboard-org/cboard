import { canVibrate } from './vibration';
import { isAndroid } from './cordova-util';

rs.mock('./cordova-util', () => ({ isAndroid: rs.fn() }));

describe('canVibrate', () => {
  afterEach(() => {
    delete navigator.vibrate;
  });

  it.each([
    ['true in a browser with the Vibration API', true, false, true],
    ['false in a browser without it', false, false, false],
    ['false in the Android app, which lacks the permission', true, true, false]
  ])('is %s', (_, hasApi, inAndroidApp, expected) => {
    if (hasApi) navigator.vibrate = rs.fn();
    isAndroid.mockReturnValue(inAndroidApp);

    expect(canVibrate()).toBe(expected);
  });
});

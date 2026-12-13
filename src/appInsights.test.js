const mockLoadAppInsights = jest.fn();
const mockTrackPageView = jest.fn();
const mockAddTelemetryInitializer = jest.fn();
const mockAddDependencyInitializer = jest.fn();
const mockApplicationInsights = jest.fn();

jest.mock('@microsoft/applicationinsights-web', () => ({
  ApplicationInsights: function ApplicationInsights(opts) {
    mockApplicationInsights(opts);
    return {
      config: opts.config,
      context: { application: {} },
      loadAppInsights: mockLoadAppInsights,
      trackPageView: mockTrackPageView,
      addTelemetryInitializer: mockAddTelemetryInitializer,
      addDependencyInitializer: mockAddDependencyInitializer
    };
  }
}));

describe('appInsights', () => {
  const origEnv = process.env;
  const origCordova = window.cordova;
  const origDevice = window.device;
  const origMatchMedia = window.matchMedia;

  beforeEach(() => {
    jest.resetModules();
    jest.clearAllMocks();
    process.env = { ...origEnv };
    delete window.cordova;
    delete window.device;
    delete window.matchMedia;
  });

  afterAll(() => {
    process.env = origEnv;
    window.cordova = origCordova;
    window.device = origDevice;
    window.matchMedia = origMatchMedia;
  });

  it('uses connectionString when REACT_APP_AZURE_APPINSIGHTS_CONNECTION_STRING is set and enables rejection tracking', () => {
    process.env.REACT_APP_AZURE_APPINSIGHTS_CONNECTION_STRING =
      'InstrumentationKey=test-conn-key';
    process.env.REACT_APP_VERSION = '0.1.999';

    const { appInsights, initializeAppInsights } = require('./appInsights');

    expect(mockApplicationInsights).toHaveBeenCalledWith(
      expect.objectContaining({
        config: expect.objectContaining({
          connectionString: 'InstrumentationKey=test-conn-key',
          enableUnhandledPromiseRejectionTracking: true
        })
      })
    );
    expect(appInsights.config.instrumentationKey).toBeUndefined();

    initializeAppInsights();
    expect(mockLoadAppInsights).toHaveBeenCalledTimes(1);
    expect(appInsights.context.application.ver).toBe('0.1.999');
  });

  it('falls back to instrumentationKey when connectionString is unset', () => {
    delete process.env.REACT_APP_AZURE_APPINSIGHTS_CONNECTION_STRING;
    process.env.REACT_APP_AZURE_INST_KEY = 'fallback-key';

    require('./appInsights');

    expect(mockApplicationInsights).toHaveBeenCalledWith(
      expect.objectContaining({
        config: expect.objectContaining({
          instrumentationKey: 'fallback-key',
          enableUnhandledPromiseRejectionTracking: true
        })
      })
    );
  });

  it('tags runtimePlatform per item and scrubs emails and sensitive URLs from exceptions', () => {
    window.cordova = { platformId: 'android' };
    const { telemetryInitializer } = require('./appInsights');

    const item = {
      baseData: {
        url: 'https://app.cboard.io/reset?token=secret123&ok=1',
        message: 'Sync failed for user@example.com with Bearer abc.def.ghi',
        exceptions: [
          {
            message:
              'Rejected for alice@example.com at https://app.cboard.io/cb?access_token=xyz987',
            stack:
              'Error at https://app.cboard.io/?code=secretcode (bob@test.org)'
          }
        ]
      }
    };

    telemetryInitializer(item);

    expect(item.data.runtimePlatform).toBe('android');
    expect(item.baseData.properties.runtimePlatform).toBe('android');
    expect(item.baseData.url).toBe(
      'https://app.cboard.io/reset?token=[redacted]&ok=1'
    );
    expect(item.baseData.message).toBe(
      'Sync failed for [redacted-email] with Bearer [redacted-token]'
    );
    expect(item.baseData.exceptions[0].message).toBe(
      'Rejected for [redacted-email] at https://app.cboard.io/cb?access_token=[redacted]'
    );
    expect(item.baseData.exceptions[0].stack).toBe(
      'Error at https://app.cboard.io/?code=[redacted] ([redacted-email])'
    );

    window.cordova = {};
    const packagedItem = { baseData: {} };
    telemetryInitializer(packagedItem);
    expect(packagedItem.data.runtimePlatform).toBe('packaged');

    delete window.cordova;
    window.matchMedia = jest.fn().mockReturnValue({ matches: true });
    const pwaItem = { baseData: {} };
    telemetryInitializer(pwaItem);
    expect(pwaItem.data.runtimePlatform).toBe('pwa');

    window.matchMedia = jest.fn().mockReturnValue({ matches: false });
    const webItem = { baseData: {} };
    telemetryInitializer(webItem);
    expect(webItem.data.runtimePlatform).toBe('web');
  });
});

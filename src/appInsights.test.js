import {
  isTelemetryEnabled,
  sanitizeTelemetryItem,
  sanitizeTelemetryText,
  sanitizeTelemetryUrl
} from './appInsights';

const OFFICIAL_LOCATION = {
  protocol: 'https:',
  hostname: 'app.cboard.io',
  href: 'https://app.cboard.io/',
  pathname: '/'
};

describe('sanitizeTelemetryUrl', () => {
  it.each([
    ['/reset/user42/SECRET', '/reset/[redacted]'],
    ['/activate/SECRET', '/activate/[redacted]'],
    ['/access/cafe/SECRET', '/access/cafe/[redacted]'],
    ["/reset/user42/a)SECRET/b'SECRET", '/reset/[redacted]'],
    ['/activate/a)SECRET', '/activate/[redacted]'],
    ['/access/cafe/a"SECRET', '/access/cafe/[redacted]'],
    ['/board/sync/a]SECRET', '/board/sync/[redacted]'],
    ['/board/sync/SECRET@example.com', '/board/sync/[redacted]'],
    [
      'GET /communicator/byemail/SECRET%40example.com?page=1',
      'GET /communicator/byemail/[redacted]'
    ],
    [
      'https://api.arasaac.org/api/pictograms/en/search/SECRET',
      'https://api.arasaac.org/api/pictograms/en/search/[redacted]'
    ],
    [
      'https://cbuilder.cboard.io/api/cboard-symbols/pictograms/en/search/SECRET%20WORD',
      'https://cbuilder.cboard.io/api/cboard-symbols/pictograms/en/search/[redacted]'
    ],
    ['/other/SECRET@example.com', '/other/[redacted-email]'],
    ['/other/SECRET%40example.com', '/other/[redacted-email]'],
    ['/login/google/callback?code=SECRET', '/login/google/callback'],
    ['index.html#/login/google/callback?id_token=SECRET', 'index.html'],
    ['https://app.cboard.io/board/root', 'https://app.cboard.io/board/root'],
    ['Sync_Completed', 'Sync_Completed']
  ])('turns %s into %s', (value, expected) => {
    expect(sanitizeTelemetryUrl(value)).toBe(expected);
  });
});

describe('sanitizeTelemetryText', () => {
  it.each([
    [
      'at submitReset (https://app.cboard.io/reset/user42/SECRET?token=1:42:13)',
      'at submitReset (https://app.cboard.io/reset/[redacted])'
    ],
    [
      'Failed loading "https://app.cboard.io/login/google/callback?code=SECRET" for alice@example.com',
      'Failed loading "https://app.cboard.io/login/google/callback" for [redacted-email]'
    ],
    [
      "Error on '/activate/SECRET' with Bearer eyJhbGciOiJIUzI1NiJ9.abc_123-def.sig==",
      "Error on '/activate/[redacted]' with Bearer [redacted-token]"
    ],
    [
      'User bob%40example.com failed at [https://app.cboard.io/board/sync/bob%40example.com?page=1]',
      'User [redacted-email] failed at [https://app.cboard.io/board/sync/[redacted]]'
    ],
    [
      'Failed fetching "https://api.arasaac.org/api/pictograms/en/search/SECRET" for user',
      'Failed fetching "https://api.arasaac.org/api/pictograms/en/search/[redacted]" for user'
    ],
    [
      'Timeout on (https://cbuilder.cboard.io/api/cboard-symbols/pictograms/en/search/SECRET%20WORD)',
      'Timeout on (https://cbuilder.cboard.io/api/cboard-symbols/pictograms/en/search/[redacted])'
    ],
    [
      'at handleLogin (file:///android_asset/www/index.html#/login/google/callback?id_token=SECRET:1:2)',
      'at handleLogin (file:///android_asset/www/index.html)'
    ],
    [
      'at handleLogin (app://localhost/index.html#/reset/user42/SECRET:1:2)',
      'at handleLogin (app://localhost/index.html)'
    ],
    [
      'at handleClick (https://app.cboard.io/static/js/main.js:10:5)',
      'at handleClick (https://app.cboard.io/static/js/main.js:10:5)'
    ]
  ])('turns %s into %s', (value, expected) => {
    expect(sanitizeTelemetryText(value)).toBe(expected);
  });
});

describe('sanitizeTelemetryItem', () => {
  it.each([
    ['an array', [{ 'ai.operation.name': '/activate/SECRET' }]],
    ['an object', { 'ai.operation.name': '/activate/SECRET' }]
  ])('scrubs the operation name when tags is %s', (_, tags) => {
    sanitizeTelemetryItem({ tags });

    expect(JSON.stringify(tags)).toContain('/activate/[redacted]');
  });

  it('keeps the item when scrubbing throws', () => {
    const item = {
      get baseData() {
        throw new Error('unexpected shape');
      }
    };

    expect(sanitizeTelemetryItem(item)).toBe(true);
  });

  it('scrubs baseData.message and tolerates null or non-object exception entries', () => {
    const item = {
      baseData: {
        message: 'Failed for SECRET@example.com with Bearer SECRET_TOKEN',
        exceptions: [
          null,
          'not-an-object',
          {
            message: 'Auth failed with Bearer SECRET_TOKEN',
            stack: 'at fn (https://app.cboard.io/activate/SECRET:1:2)',
            parsedStack: [
              null,
              42,
              {
                fileName: 'https://app.cboard.io/activate/SECRET?x=1',
                assembly:
                  'at fn (https://app.cboard.io/activate/SECRET?x=1:1:2)',
                method: 'https://app.cboard.io/board/sync/SECRET'
              }
            ]
          }
        ]
      }
    };

    expect(sanitizeTelemetryItem(item)).toBe(true);
    expect(item.baseData.message).toBe(
      'Failed for [redacted-email] with Bearer [redacted-token]'
    );
    expect(item.baseData.exceptions[2].message).toBe(
      'Auth failed with Bearer [redacted-token]'
    );
    expect(item.baseData.exceptions[2].stack).toBe(
      'at fn (https://app.cboard.io/activate/[redacted])'
    );
    expect(item.baseData.exceptions[2].parsedStack[2]).toEqual({
      fileName: 'https://app.cboard.io/activate/[redacted]',
      assembly: 'at fn (https://app.cboard.io/activate/[redacted])',
      method: 'https://app.cboard.io/board/sync/[redacted]'
    });
    expect(JSON.stringify(item)).not.toContain('SECRET');
  });
});

describe('isTelemetryEnabled', () => {
  const enabled = (location, overrides = {}) =>
    isTelemetryEnabled({
      location,
      nodeEnv: 'production',
      connection: 'k',
      ...overrides
    });

  it.each([
    ['https:', 'app.cboard.io'],
    ['https:', 'www.app.cboard.io'],
    ['app:', 'localhost'],
    ['file:', '']
  ])('is on for %s//%s', (protocol, hostname) => {
    expect(enabled({ protocol, hostname })).toBe(true);
  });

  it.each([
    ['https:', 'app.qa.cboard.io'],
    ['http:', 'localhost'],
    ['http:', '127.0.0.1'],
    ['https:', 'cboard.example.org'],
    ['https:', 'app.cboard.io.evil.com'],
    ['https:', 'qa.app.cboard.io']
  ])('is off for %s//%s', (protocol, hostname) => {
    expect(enabled({ protocol, hostname })).toBe(false);
  });

  it('is off in development', () => {
    expect(
      enabled(
        { protocol: 'https:', hostname: 'app.cboard.io' },
        { nodeEnv: 'development' }
      )
    ).toBe(false);
  });

  it.each([[''], ['   ']])('is off for the connection %j', (connection) => {
    expect(
      enabled({ protocol: 'https:', hostname: 'app.cboard.io' }, { connection })
    ).toBe(false);
  });
});

// Starts capturing envelopes as soon as the SDK loads, so the first page view counts.
function initWithCapturedEnvelopes(instance, initFn, sent) {
  const load = instance.loadAppInsights;
  const loadSpy = jest
    .spyOn(instance, 'loadAppInsights')
    .mockImplementation(() => {
      load.call(instance);
      const { plugin } = instance.core.getPlugin('AppInsightsChannelPlugin');
      plugin.processTelemetry = (item, ctx) => {
        sent.push(
          plugin.constructor.constructEnvelope(
            item,
            instance.config.instrumentationKey,
            ctx.diagLog()
          )
        );
      };
    });
  try {
    initFn();
  } finally {
    loadSpy.mockRestore();
  }
}

// Runs the app's own setup through the real SDK and reads what it would send.
// The stubs are plain functions because Jest resets mocks before each test.
describe('telemetry sent by the app', () => {
  let appInsights;
  let initializeAppInsights;
  let reportError;
  const originalKey = process.env.REACT_APP_AZURE_INST_KEY;
  const originalFetch = global.fetch;
  const originalSend = XMLHttpRequest.prototype.send;
  const originalLocation = window.location;
  const sent = [];

  const findSent = (baseType) =>
    sent.find((envelope) => envelope.data.baseType === baseType);

  let firstPageView;

  beforeAll(() => {
    global.fetch = async () => ({
      status: 200,
      ok: true,
      headers: new Map([['x-secret', 'SECRET']])
    });
    XMLHttpRequest.prototype.send = function () {
      Object.defineProperty(this, 'readyState', { value: 4 });
      Object.defineProperty(this, 'status', { value: 500 });
      Object.defineProperty(this, 'responseText', { value: 'SECRET' });
      this.dispatchEvent(new Event('readystatechange'));
    };
    window.location = {
      ...originalLocation,
      ...OFFICIAL_LOCATION,
      href: 'https://app.cboard.io/reset/user42/SECRET',
      pathname: '/reset/user42/SECRET'
    };
    process.env.REACT_APP_AZURE_INST_KEY =
      '11111111-2222-3333-4444-555555555555';
    jest.isolateModules(() => {
      ({ appInsights, initializeAppInsights } = require('./appInsights'));
      ({ reportError } = require('./utils/reportError'));
    });

    initWithCapturedEnvelopes(appInsights, initializeAppInsights, sent);

    firstPageView = findSent('PageviewData');
  });

  beforeEach(() => {
    sent.length = 0;
  });

  afterAll(() => {
    appInsights.unload(false);
    global.fetch = originalFetch;
    XMLHttpRequest.prototype.send = originalSend;
    window.location = originalLocation;
    if (originalKey === undefined) {
      delete process.env.REACT_APP_AZURE_INST_KEY;
    } else {
      process.env.REACT_APP_AZURE_INST_KEY = originalKey;
    }
  });

  it('has no secrets in the first page view', () => {
    expect(firstPageView.data.baseData.url).toBe(
      'https://app.cboard.io/reset/[redacted]'
    );
    expect(JSON.stringify(firstPageView)).not.toContain('SECRET');
  });

  it('has no secrets in a page view after a route change', () => {
    const goTo = (pathname) => {
      // The mocked location doesn't follow history, so move it by hand.
      Object.assign(window.location, {
        href: `https://app.cboard.io${pathname}`,
        pathname
      });
      window.history.pushState({}, '', pathname);
    };

    jest.useFakeTimers();
    goTo('/activate/SECRET');
    goTo('/access/cafe/SECRET');
    // The SDK sends each page view 500 ms after its route change.
    jest.advanceTimersByTime(500);
    jest.useRealTimers();

    const pageView = sent[sent.length - 1];
    expect(pageView.data.baseData.url).toBe(
      'https://app.cboard.io/access/cafe/[redacted]'
    );
    expect(pageView.data.baseData.properties.refUri).toBe(
      'https://app.cboard.io/activate/[redacted]'
    );
    expect(pageView.tags['ai.operation.name']).toBe('/access/cafe/[redacted]');
    expect(JSON.stringify(pageView)).not.toContain('SECRET');
  });

  it('does not leak a long token through SDK truncation warnings', () => {
    const longToken = 'SECRET'.repeat(400);
    const url = `https://app.cboard.io/login/google/callback?id_token=${longToken}`;

    appInsights.trackPageView({ uri: url, name: url });
    appInsights.flush();

    expect(appInsights.core.logger.queue).toHaveLength(0);
    expect(findSent('MessageData')).toBeUndefined();
    expect(JSON.stringify(sent)).not.toContain('SECRET');
  });

  it('has no headers from a fetch request, except requestOrigin', async () => {
    await window.fetch('https://api.elevenlabs.io/v1/user', {
      headers: { 'xi-api-key': 'SECRET', requestOrigin: 'Component: Test' }
    });

    const request = findSent('RemoteDependencyData');
    expect(request.data.baseData.properties.requestOrigin).toBe(
      'Component: Test'
    );
    expect(JSON.stringify(request)).not.toContain('SECRET');
  });

  it('has no headers, email or error body from a failed XHR request', () => {
    const xhr = new XMLHttpRequest();
    xhr.open(
      'GET',
      'https://api.app.cboard.io/board/byemail/SECRET@example.com?page=1'
    );
    xhr.setRequestHeader('Ocp-Apim-Subscription-Key', 'SECRET');
    xhr.setRequestHeader('requestOrigin', 'Component: Test');
    xhr.send();

    const request = findSent('RemoteDependencyData');
    expect(request.data.baseData.name).toContain('/byemail/[redacted]');
    expect(request.data.baseData.properties.requestOrigin).toBe(
      'Component: Test'
    );
    expect(JSON.stringify(request)).not.toContain('SECRET');
  });

  it.each([
    'https://app.cboard.io/reset/user42/SECRET',
    'https://app.cboard.io/login/google/callback?code=SECRET',
    'file:///android_asset/www/index.html#/login/google/callback?id_token=SECRET'
  ])('has no secrets in a cross-origin script error on %s', (pageUrl) => {
    const urlSpy = jest.spyOn(document, 'URL', 'get').mockReturnValue(pageUrl);

    window.dispatchEvent(new ErrorEvent('error', { message: 'Script error.' }));
    urlSpy.mockRestore();

    const exception = findSent('ExceptionData');
    expect(exception.data.baseData.properties.url).toBe(
      sanitizeTelemetryUrl(pageUrl)
    );
    expect(JSON.stringify(exception)).not.toContain('SECRET');
  });

  it('removes secrets from the error boundary component stack and keeps safe frames', () => {
    const safeFrame =
      '    at App (https://app.cboard.io/static/js/main.js:10:5)';
    reportError(new Error('Render failed'), {
      boundary: 'root',
      componentStack: [
        'at Board (https://app.cboard.io/static/js/main.js?token=SECRET:42:13)',
        '    at Router (app://localhost/index.html#/activate/SECRET)',
        safeFrame
      ].join('\n')
    });

    const exception = findSent('ExceptionData');
    expect(exception.data.baseData.properties.componentStack).toBe(
      [
        'at Board (https://app.cboard.io/static/js/main.js)',
        '    at Router (app://localhost/index.html)',
        safeFrame
      ].join('\n')
    );
    expect(JSON.stringify(exception)).not.toContain('SECRET');
  });

  it('reports unhandled promise rejections without leaking secrets', () => {
    const savedHref = window.location.href;
    const savedPathname = window.location.pathname;
    const savedProtocol = window.location.protocol;
    Object.assign(window.location, {
      protocol: 'https:',
      href: 'https://app.cboard.io/reset/user42/SECRET_PAGE?code=SECRET_QUERY',
      pathname: '/reset/user42/SECRET_PAGE'
    });

    try {
      const error = new Error(
        'Sync failed for SECRET_USER@example.com with Bearer SECRET_BEARER.part-1_2+3/4== at https://app.cboard.io/login/google/callback?code=SECRET_OAUTH (/activate/SECRET_ACTIVATE)'
      );
      error.stack = [
        `Error: ${error.message}`,
        '    at submitReset (https://app.cboard.io/reset/user42/SECRET_STACK?token=SECRET_STACK_QUERY:42:13)',
        '    at syncBoards (https://app.cboard.io/board/sync/SECRET_STACK_USER%40example.com?page=1:10:5)',
        '    at handleClick (https://app.cboard.io/static/js/main.js:5:2)'
      ].join('\n');

      const event = new Event('unhandledrejection');
      Object.defineProperty(event, 'reason', { value: error });
      window.dispatchEvent(event);
    } finally {
      Object.assign(window.location, {
        protocol: savedProtocol,
        href: savedHref,
        pathname: savedPathname
      });
    }

    const exception = findSent('ExceptionData');
    expect(exception).toBeDefined();
    expect(exception.data.baseData.properties.url).toBe(
      'https://app.cboard.io/reset/[redacted]'
    );
    expect(exception.data.baseData.properties.errorSrc).toBe(
      'window.onerror@https://app.cboard.io/reset/[redacted]'
    );
    expect(exception.data.baseData.properties.message).toContain(
      '[redacted-email]'
    );
    expect(exception.data.baseData.properties.message).toContain(
      'Bearer [redacted-token]'
    );
    expect(exception.data.baseData.properties.message).toContain(
      'https://app.cboard.io/login/google/callback'
    );
    expect(exception.data.baseData.properties.message).toContain(
      '(/activate/[redacted])'
    );

    const detail = exception.data.baseData.exceptions[0];
    expect(detail.message).toContain('[redacted-email]');
    expect(detail.message).toContain('Bearer [redacted-token]');
    expect(detail.stack).toContain(
      'at submitReset (https://app.cboard.io/reset/[redacted])'
    );
    expect(detail.stack).toContain(
      'at syncBoards (https://app.cboard.io/board/sync/[redacted])'
    );
    expect(detail.parsedStack).toHaveLength(3);
    expect(detail.parsedStack[0].fileName).toBe(
      'https://app.cboard.io/reset/[redacted]'
    );
    expect(detail.parsedStack[0].assembly).toBe(
      'at submitReset (https://app.cboard.io/reset/[redacted])'
    );
    expect(detail.parsedStack[1].fileName).toBe(
      'https://app.cboard.io/board/sync/[redacted]'
    );
    expect(detail.parsedStack[1].assembly).toBe(
      'at syncBoards (https://app.cboard.io/board/sync/[redacted])'
    );
    expect(detail.parsedStack[2].fileName).toBe(
      'https://app.cboard.io/static/js/main.js'
    );
    expect(detail.parsedStack[2].assembly).toBe(
      'at handleClick (https://app.cboard.io/static/js/main.js:5:2)'
    );
    expect(exception.data.baseData.properties.runtimePlatform).toBe('web');
    expect(JSON.stringify(exception)).not.toContain('SECRET');
  });

  it('tags each telemetry item with runtimePlatform and updates when cordova loads', () => {
    const savedProtocol = window.location.protocol;
    const savedHref = window.location.href;
    const savedCordova = window.cordova;
    const savedMatchMedia = window.matchMedia;
    const savedStandaloneDescriptor = Object.getOwnPropertyDescriptor(
      window.navigator,
      'standalone'
    );

    const trackAndGetPlatform = (name) => {
      sent.length = 0;
      appInsights.trackEvent({ name });
      const event = findSent('EventData');
      return event.data.baseData.properties.runtimePlatform;
    };

    try {
      delete window.cordova;
      window.matchMedia = undefined;
      Object.defineProperty(window.navigator, 'standalone', {
        configurable: true,
        value: undefined
      });
      Object.assign(window.location, {
        protocol: 'https:',
        href: 'https://app.cboard.io/board/root'
      });

      expect(trackAndGetPlatform('Platform_Web')).toBe('web');

      window.matchMedia = (query) => ({
        matches: query === '(display-mode: standalone)'
      });
      expect(trackAndGetPlatform('Platform_PWA_Media')).toBe('pwa');

      window.matchMedia = undefined;
      Object.defineProperty(window.navigator, 'standalone', {
        configurable: true,
        value: true
      });
      expect(trackAndGetPlatform('Platform_PWA_Navigator')).toBe('pwa');

      Object.defineProperty(window.navigator, 'standalone', {
        configurable: true,
        value: undefined
      });

      // Packaged startup on file:// before window.cordova is defined, then Android.
      Object.assign(window.location, {
        protocol: 'file:',
        href: 'file:///android_asset/www/index.html'
      });
      expect(trackAndGetPlatform('Platform_Packaged_File')).toBe('packaged');

      window.cordova = { platformId: 'android' };
      expect(trackAndGetPlatform('Platform_Android')).toBe('android');

      window.cordova = { platformId: 'electron' };
      expect(trackAndGetPlatform('Platform_Electron')).toBe('electron');

      // Packaged startup on app://localhost before window.cordova is defined, then iOS.
      delete window.cordova;
      Object.assign(window.location, {
        protocol: 'app:',
        href: 'app://localhost/index.html'
      });
      expect(trackAndGetPlatform('Platform_Packaged_App')).toBe('packaged');

      window.cordova = { platformId: 'ios' };
      expect(trackAndGetPlatform('Platform_iOS')).toBe('ios');
    } finally {
      Object.assign(window.location, {
        protocol: savedProtocol,
        href: savedHref
      });
      if (savedCordova === undefined) {
        delete window.cordova;
      } else {
        window.cordova = savedCordova;
      }
      window.matchMedia = savedMatchMedia;
      if (savedStandaloneDescriptor) {
        Object.defineProperty(
          window.navigator,
          'standalone',
          savedStandaloneDescriptor
        );
      } else {
        delete window.navigator.standalone;
      }
    }
  });
});

describe('telemetry version tagging and connection configuration', () => {
  const ENV_KEYS = [
    'REACT_APP_VERSION',
    'REACT_APP_AZURE_APPINSIGHTS_CONNECTION_STRING',
    'REACT_APP_AZURE_INST_KEY'
  ];

  const withFreshAppInsights = (envOverrides, run, locationHref) => {
    const testLocation = locationHref
      ? {
          protocol: new URL(locationHref).protocol,
          hostname: new URL(locationHref).hostname,
          href: locationHref,
          pathname: new URL(locationHref).pathname
        }
      : OFFICIAL_LOCATION;
    const savedEnv = {};
    ENV_KEYS.forEach((key) => {
      savedEnv[key] = process.env[key];
      if (Object.prototype.hasOwnProperty.call(envOverrides, key)) {
        if (envOverrides[key] === undefined) {
          delete process.env[key];
        } else {
          process.env[key] = envOverrides[key];
        }
      }
    });

    const originalLocation = window.location;
    window.location = { ...originalLocation, ...testLocation };

    let freshModule;
    let freshConstants;
    try {
      jest.isolateModules(() => {
        freshConstants = require('./constants');
        freshModule = require('./appInsights');
      });
    } finally {
      window.location = originalLocation;
    }

    const sent = [];
    const {
      appInsights: freshAppInsights,
      initializeAppInsights: freshInitialize
    } = freshModule;
    window.location = { ...originalLocation, ...testLocation };

    const initAndCapture = () => {
      initWithCapturedEnvelopes(freshAppInsights, freshInitialize, sent);
    };

    try {
      run({
        appInsights: freshAppInsights,
        constants: freshConstants,
        initAndCapture,
        initializeAppInsights: freshInitialize,
        sent
      });
    } finally {
      window.location = originalLocation;
      if (freshAppInsights.core?.isInitialized?.()) {
        freshAppInsights.unload(false);
      }
      ENV_KEYS.forEach((key) => {
        if (savedEnv[key] === undefined) {
          delete process.env[key];
        } else {
          process.env[key] = savedEnv[key];
        }
      });
    }
  };

  it('sets ai.application.ver when REACT_APP_VERSION is provided', () => {
    withFreshAppInsights(
      {
        REACT_APP_VERSION: '0.1.2593',
        REACT_APP_AZURE_INST_KEY: 'cccccccc-cccc-cccc-cccc-cccccccccccc'
      },
      ({ appInsights: freshAppInsights, initAndCapture, sent }) => {
        initAndCapture();
        freshAppInsights.trackEvent({ name: 'Version_Check' });

        const pageView = sent.find(
          (envelope) => envelope.data.baseType === 'PageviewData'
        );
        const customEvent = sent.find(
          (envelope) => envelope.data.baseType === 'EventData'
        );

        expect(pageView.tags['ai.application.ver']).toBe('0.1.2593');
        expect(customEvent.tags['ai.application.ver']).toBe('0.1.2593');
      }
    );
  });

  it('omits ai.application.ver when REACT_APP_VERSION is unset', () => {
    withFreshAppInsights(
      {
        REACT_APP_VERSION: undefined,
        REACT_APP_AZURE_INST_KEY: 'cccccccc-cccc-cccc-cccc-cccccccccccc'
      },
      ({ initAndCapture, sent }) => {
        initAndCapture();

        const pageView = sent.find(
          (envelope) => envelope.data.baseType === 'PageviewData'
        );

        expect(pageView.tags['ai.application.ver']).toBeUndefined();
      }
    );
  });

  it('uses connectionString over instrumentationKey when configured', () => {
    const connectionString =
      'InstrumentationKey=11111111-1111-1111-1111-111111111111;IngestionEndpoint=https://westus2-0.in.applicationinsights.azure.com';

    withFreshAppInsights(
      {
        REACT_APP_AZURE_APPINSIGHTS_CONNECTION_STRING: connectionString,
        REACT_APP_AZURE_INST_KEY: 'aaaaaaaa-aaaa-aaaa-aaaa-aaaaaaaaaaaa'
      },
      ({ appInsights: freshAppInsights, initAndCapture, sent }) => {
        expect(freshAppInsights.config.connectionString).toBe(connectionString);
        expect(freshAppInsights.config.instrumentationKey).toBe(
          '11111111-1111-1111-1111-111111111111'
        );
        expect(freshAppInsights.config.endpointUrl).toBe(
          'https://westus2-0.in.applicationinsights.azure.com/v2/track'
        );

        initAndCapture();
        const pageView = sent.find(
          (envelope) => envelope.data.baseType === 'PageviewData'
        );
        expect(pageView.iKey).toBe('11111111-1111-1111-1111-111111111111');
      }
    );
  });

  it('falls back to AZURE_INST_KEY when connectionString is unset', () => {
    withFreshAppInsights(
      {
        REACT_APP_AZURE_APPINSIGHTS_CONNECTION_STRING: undefined,
        REACT_APP_AZURE_INST_KEY: 'bbbbbbbb-bbbb-bbbb-bbbb-bbbbbbbbbbbb'
      },
      ({ appInsights: freshAppInsights, constants, initAndCapture, sent }) => {
        expect(freshAppInsights.config.connectionString).toBeUndefined();
        expect(freshAppInsights.config.instrumentationKey).toBe(
          constants.AZURE_INST_KEY
        );
        expect(constants.AZURE_INST_KEY).toBe(
          'bbbbbbbb-bbbb-bbbb-bbbb-bbbbbbbbbbbb'
        );

        initAndCapture();
        const pageView = sent.find(
          (envelope) => envelope.data.baseType === 'PageviewData'
        );
        expect(pageView.iKey).toBe('bbbbbbbb-bbbb-bbbb-bbbb-bbbbbbbbbbbb');
      }
    );
  });

  it('has no key, does not load the SDK and does not throw without variables', () => {
    withFreshAppInsights(
      {
        REACT_APP_AZURE_APPINSIGHTS_CONNECTION_STRING: undefined,
        REACT_APP_AZURE_INST_KEY: undefined
      },
      ({
        appInsights: freshAppInsights,
        constants,
        initializeAppInsights: freshInitialize
      }) => {
        expect(constants.AZURE_INST_KEY).toBe('');
        const loadSpy = jest.spyOn(freshAppInsights, 'loadAppInsights');

        expect(() => freshInitialize()).not.toThrow();
        expect(loadSpy).not.toHaveBeenCalled();
        expect(() => freshAppInsights.trackEvent({ name: 'x' })).not.toThrow();
      }
    );
  });

  it('never loads the SDK on a non-official origin even with a key', () => {
    withFreshAppInsights(
      {
        REACT_APP_AZURE_APPINSIGHTS_CONNECTION_STRING: undefined,
        REACT_APP_AZURE_INST_KEY: 'dddddddd-dddd-dddd-dddd-dddddddddddd'
      },
      ({ appInsights: freshAppInsights, initializeAppInsights: freshInit }) => {
        expect(freshAppInsights.config.disableTelemetry).toBe(true);
        const loadSpy = jest.spyOn(freshAppInsights, 'loadAppInsights');

        expect(() => freshInit()).not.toThrow();
        expect(loadSpy).not.toHaveBeenCalled();
      },
      'https://app.qa.cboard.io/'
    );
  });
});

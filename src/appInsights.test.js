import {
  appInsights,
  initializeAppInsights,
  sanitizeTelemetryItem,
  sanitizeTelemetryUrl
} from './appInsights';

describe('sanitizeTelemetryUrl', () => {
  it.each([
    ['/reset/user42/SECRET', '/reset/[redacted]'],
    ['/activate/SECRET', '/activate/[redacted]'],
    ['/access/cafe/SECRET', '/access/cafe/[redacted]'],
    ['/board/sync/SECRET@example.com', '/board/sync/[redacted]'],
    [
      'GET /communicator/byemail/SECRET%40example.com?page=1',
      'GET /communicator/byemail/[redacted]'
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
});

// Runs the app's own setup through the real SDK and reads what it would send.
// The stubs are plain functions because Jest resets mocks before each test.
describe('telemetry sent by the app', () => {
  const originalFetch = global.fetch;
  const originalSend = XMLHttpRequest.prototype.send;
  const originalLocation = window.location;
  const sent = [];

  const captureSentItems = () => {
    const { plugin } = appInsights.core.getPlugin('AppInsightsChannelPlugin');
    plugin.processTelemetry = (item, ctx) => {
      sent.push(
        plugin.constructor.constructEnvelope(
          item,
          appInsights.config.instrumentationKey,
          ctx.diagLog()
        )
      );
    };
  };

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
      href: 'https://app.cboard.io/reset/user42/SECRET',
      pathname: '/reset/user42/SECRET'
    };

    // Start capturing as soon as the SDK loads, so the first page view counts.
    const load = appInsights.loadAppInsights;
    const loadSpy = jest
      .spyOn(appInsights, 'loadAppInsights')
      .mockImplementation(() => {
        load.call(appInsights);
        captureSentItems();
      });
    initializeAppInsights();
    loadSpy.mockRestore();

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
});

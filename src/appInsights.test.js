import { ApplicationInsights } from '@microsoft/applicationinsights-web';
import {
  appInsights,
  initializeAppInsights,
  sanitizeDependencyHeaders,
  sanitizeTelemetryItem,
  sanitizeTelemetryUrl
} from './appInsights';

describe('appInsights configuration', () => {
  it('disables response header capture and error response bodies', () => {
    const config = appInsights.config;
    expect(config.enableRequestHeaderTracking).toBe(true);
    expect(config.enableResponseHeaderTracking).toBe(false);
    expect(config.enableAjaxErrorStatusText).toBe(false);
    expect(config.correlationHeaderExcludedDomains).toContain(
      'api.elevenlabs.io'
    );
  });

  it('registers the telemetry initializer when initializeAppInsights runs', () => {
    const loadSpy = jest
      .spyOn(appInsights, 'loadAppInsights')
      .mockImplementation(() => {});
    const initSpy = jest
      .spyOn(appInsights, 'addTelemetryInitializer')
      .mockImplementation(() => {});
    const pvSpy = jest
      .spyOn(appInsights, 'trackPageView')
      .mockImplementation(() => {});

    initializeAppInsights();

    expect(loadSpy).toHaveBeenCalledTimes(1);
    expect(initSpy).toHaveBeenCalledWith(sanitizeTelemetryItem);
    expect(pvSpy).toHaveBeenCalledTimes(1);

    loadSpy.mockRestore();
    initSpy.mockRestore();
    pvSpy.mockRestore();
  });
});

describe('sanitizeTelemetryUrl', () => {
  it('redacts user emails in sync and byemail API paths and strips queries', () => {
    expect(
      sanitizeTelemetryUrl(
        'https://api.app.cboard.io/board/sync/alice@example.com'
      )
    ).toBe('https://api.app.cboard.io/board/sync/[redacted]');

    expect(
      sanitizeTelemetryUrl(
        'GET https://api.app.cboard.io/communicator/byemail/alice%40example.com?page=1'
      )
    ).toBe('GET https://api.app.cboard.io/communicator/byemail/[redacted]');

    expect(
      sanitizeTelemetryUrl(
        'https://api.app.cboard.io/board/byemail/bob@example.org?limit=10'
      )
    ).toBe('https://api.app.cboard.io/board/byemail/[redacted]');
  });

  it('strips query strings and hashes and redacts reset, activate, and access code segments', () => {
    expect(
      sanitizeTelemetryUrl(
        'https://app.cboard.io/reset/5f1a2b3c/secret-reset-token'
      )
    ).toBe('https://app.cboard.io/reset/[redacted]');

    expect(
      sanitizeTelemetryUrl(
        'https://app.cboard.io/activate/activation-token-123'
      )
    ).toBe('https://app.cboard.io/activate/[redacted]');

    expect(
      sanitizeTelemetryUrl('https://app.cboard.io/access/cafe-slug/SECRET01')
    ).toBe('https://app.cboard.io/access/cafe-slug/[redacted]');

    expect(
      sanitizeTelemetryUrl(
        'file:///android_asset/www/index.html#/login/googleidtoken/callback?id_token=eyJhbGci.secret'
      )
    ).toBe('file:///android_asset/www/index.html');

    expect(
      sanitizeTelemetryUrl(
        'https://app.cboard.io/login/facebook/callback?access_token=fb_secret&state=1'
      )
    ).toBe('https://app.cboard.io/login/facebook/callback');
  });

  it('leaves non-sensitive event names and board paths untouched', () => {
    expect(sanitizeTelemetryUrl('Sync_Completed')).toBe('Sync_Completed');
    expect(sanitizeTelemetryUrl('https://app.cboard.io/board/root')).toBe(
      'https://app.cboard.io/board/root'
    );
  });
});

describe('sanitizeTelemetryItem', () => {
  it('scrubs baseData URLs, ext.trace.name, tags, and header bags', () => {
    const envelope = {
      baseData: {
        target: 'https://api.app.cboard.io/board/sync/user@example.com',
        name: 'GET /board/sync/user@example.com?token=abc',
        uri: 'https://app.cboard.io/reset/u1/secret',
        refUri: 'https://app.cboard.io/activate/tok123',
        data: 'https://api.app.cboard.io/access/my-board/SECRET99',
        properties: {
          requestHeaders: { 'xi-api-key': 'sk_secret' },
          responseHeaders: { 'set-cookie': 'abc' },
          HttpMethod: 'POST'
        }
      },
      ext: {
        trace: {
          name: 'https://app.cboard.io/#/login/googleidtoken/callback?id_token=eyJsecret'
        }
      },
      data: {
        requestHeaders: { 'Ocp-Apim-Subscription-Key': 'az_secret' }
      },
      tags: [{ 'ai.operation.name': '/login/google/callback?code=secret123' }]
    };

    expect(sanitizeTelemetryItem(envelope)).toBe(true);
    expect(envelope.baseData.target).toBe(
      'https://api.app.cboard.io/board/sync/[redacted]'
    );
    expect(envelope.baseData.name).toBe('GET /board/sync/[redacted]');
    expect(envelope.baseData.uri).toBe(
      'https://app.cboard.io/reset/[redacted]'
    );
    expect(envelope.baseData.refUri).toBe(
      'https://app.cboard.io/activate/[redacted]'
    );
    expect(envelope.baseData.data).toBe(
      'https://api.app.cboard.io/access/my-board/[redacted]'
    );
    expect(envelope.ext.trace.name).toBe('https://app.cboard.io/');
    expect(envelope.baseData.properties.requestHeaders).toBeUndefined();
    expect(envelope.baseData.properties.responseHeaders).toBeUndefined();
    expect(envelope.baseData.properties.HttpMethod).toBe('POST');
    expect(envelope.data.requestHeaders).toBeUndefined();
    expect(envelope.tags[0]['ai.operation.name']).toBe(
      '/login/google/callback'
    );
  });
});

describe('Application Insights SDK pipeline integration', () => {
  const createSdkWithCapture = (configOverrides = {}) => {
    const capturedEnvelopes = [];
    const sdk = new ApplicationInsights({
      config: {
        instrumentationKey: '00000000-0000-0000-0000-000000000000',
        disableTelemetry: false,
        disableFetchTracking: false,
        disableAjaxTracking: false,
        enableRequestHeaderTracking: true,
        enableResponseHeaderTracking: false,
        enableAjaxErrorStatusText: false,
        disableExceptionTracking: true,
        disablePageUnloadEvents: ['beforeunload', 'unload', 'pagehide'],
        ...configOverrides
      }
    });

    sdk.addDependencyInitializer(sanitizeDependencyHeaders);
    sdk.loadAppInsights();
    sdk.addTelemetryInitializer(sanitizeTelemetryItem);

    const senderPlugin = sdk.core.getPlugin('AppInsightsChannelPlugin').plugin;
    const SenderCtor = senderPlugin.constructor;
    jest
      .spyOn(senderPlugin, 'processTelemetry')
      .mockImplementation((env, itemCtx) => {
        capturedEnvelopes.push(
          SenderCtor.constructEnvelope(
            env,
            sdk.config.instrumentationKey,
            itemCtx.diagLog()
          )
        );
      });

    return { sdk, capturedEnvelopes };
  };

  it('scrubs headers and URLs through the real fetch path while keeping requestOrigin', async () => {
    const originalFetch = global.fetch;
    global.fetch = jest.fn(() =>
      Promise.resolve({
        status: 200,
        ok: true,
        headers: new Map([['content-type', 'application/json']])
      })
    );

    const { sdk, capturedEnvelopes } = createSdkWithCapture();

    try {
      await global.fetch(
        'https://api.elevenlabs.io/v1/board/sync/alice@example.com?token=secret123',
        {
          method: 'POST',
          headers: {
            'xi-api-key': 'sk_live_elevenlabs_secret',
            requestOrigin: 'Component: PremiumFeature'
          }
        }
      );

      const depEnvelope = capturedEnvelopes.find(
        (e) =>
          e.name ===
          'Microsoft.ApplicationInsights.00000000000000000000000000000000.RemoteDependency'
      );
      expect(depEnvelope).toBeDefined();

      const serialized = JSON.stringify(depEnvelope);
      expect(serialized).not.toContain('sk_live_elevenlabs_secret');
      expect(serialized).not.toContain('alice@example.com');
      expect(serialized).not.toContain('secret123');
      expect(
        depEnvelope.data.baseData.properties.requestHeaders
      ).toBeUndefined();
      expect(
        depEnvelope.data.baseData.properties.responseHeaders
      ).toBeUndefined();
      expect(depEnvelope.data.baseData.properties.requestOrigin).toBe(
        'Component: PremiumFeature'
      );
      expect(depEnvelope.data.baseData.name).toContain('/sync/[redacted]');
    } finally {
      sdk.unload(false);
      global.fetch = originalFetch;
    }
  });

  it('scrubs headers and URLs through the real XHR path while keeping requestOrigin', () => {
    const originalSend = XMLHttpRequest.prototype.send;
    XMLHttpRequest.prototype.send = function () {
      Object.defineProperty(this, 'readyState', {
        value: 4,
        configurable: true
      });
      Object.defineProperty(this, 'status', { value: 200, configurable: true });
      Object.defineProperty(this, 'responseText', {
        value: '{}',
        configurable: true
      });
      this.dispatchEvent(new Event('readystatechange'));
    };

    const { sdk, capturedEnvelopes } = createSdkWithCapture();

    try {
      const xhr = new XMLHttpRequest();
      xhr.open(
        'GET',
        'https://api.app.cboard.io/communicator/byemail/bob@example.org?code=oauth_secret'
      );
      xhr.setRequestHeader('Ocp-Apim-Subscription-Key', 'azure_speech_secret');
      xhr.setRequestHeader('requestOrigin', 'Component: Subscribe');
      xhr.send();

      const depEnvelope = capturedEnvelopes.find(
        (e) =>
          e.name ===
          'Microsoft.ApplicationInsights.00000000000000000000000000000000.RemoteDependency'
      );
      expect(depEnvelope).toBeDefined();

      const serialized = JSON.stringify(depEnvelope);
      expect(serialized).not.toContain('azure_speech_secret');
      expect(serialized).not.toContain('bob@example.org');
      expect(serialized).not.toContain('oauth_secret');
      expect(
        depEnvelope.data.baseData.properties.requestHeaders
      ).toBeUndefined();
      expect(
        depEnvelope.data.baseData.properties.responseHeaders
      ).toBeUndefined();
      expect(depEnvelope.data.baseData.properties.requestOrigin).toBe(
        'Component: Subscribe'
      );
      expect(depEnvelope.data.baseData.name).toContain('/byemail/[redacted]');
    } finally {
      sdk.unload(false);
      XMLHttpRequest.prototype.send = originalSend;
    }
  });

  it('scrubs uri, refUri, and ai.operation.name on real trackPageView envelopes', () => {
    const { sdk, capturedEnvelopes } = createSdkWithCapture();

    try {
      sdk.context.telemetryTrace.name =
        '/login/googleidtoken/callback#id_token=eyJhbGci.secret';

      sdk.trackPageView({
        name: 'Reset',
        uri: 'https://app.cboard.io/reset/user42/reset-secret-token?next=1',
        refUri: 'https://app.cboard.io/activate/activate-secret-token'
      });

      const pvEnvelope = capturedEnvelopes.find(
        (e) =>
          e.name ===
          'Microsoft.ApplicationInsights.00000000000000000000000000000000.Pageview'
      );
      expect(pvEnvelope).toBeDefined();

      const serialized = JSON.stringify(pvEnvelope);
      expect(serialized).not.toContain('eyJhbGci.secret');
      expect(serialized).not.toContain('reset-secret-token');
      expect(serialized).not.toContain('activate-secret-token');
      expect(pvEnvelope.data.baseData.url).toBe(
        'https://app.cboard.io/reset/[redacted]'
      );
      expect(pvEnvelope.data.baseData.properties.refUri).toBe(
        'https://app.cboard.io/activate/[redacted]'
      );
      expect(pvEnvelope.tags['ai.operation.name']).toBe(
        '/login/googleidtoken/callback'
      );
    } finally {
      sdk.unload(false);
    }
  });

  it.each([
    ['a reset link', 'https://app.cboard.io/reset/user42/SECRET'],
    [
      'an OAuth code callback',
      'https://app.cboard.io/login/google/callback?code=SECRET'
    ],
    [
      'a packaged-app token callback',
      'file:///android_asset/www/index.html#/login/googleidtoken/callback?id_token=SECRET'
    ]
  ])(
    'scrubs the page URL from cross-origin script errors on %s',
    (_, pageUrl) => {
      const urlSpy = jest
        .spyOn(document, 'URL', 'get')
        .mockReturnValue(pageUrl);
      const { sdk, capturedEnvelopes } = createSdkWithCapture({
        disableExceptionTracking: false
      });

      try {
        window.dispatchEvent(
          new ErrorEvent('error', {
            message: 'Script error.',
            filename: '',
            lineno: 0,
            colno: 0
          })
        );

        const exceptionEnvelope = capturedEnvelopes.find(
          (e) => e.data.baseType === 'ExceptionData'
        );
        expect(exceptionEnvelope).toBeDefined();
        expect(exceptionEnvelope.data.baseData.properties.url).toBe(
          sanitizeTelemetryUrl(pageUrl)
        );
        expect(JSON.stringify(exceptionEnvelope)).not.toContain('SECRET');
      } finally {
        sdk.unload(false);
        urlSpy.mockRestore();
      }
    }
  );
});

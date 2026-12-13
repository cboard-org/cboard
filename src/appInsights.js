import { ApplicationInsights } from '@microsoft/applicationinsights-web';
import {
  NODE_ENV,
  AZURE_INST_KEY,
  AZURE_APPINSIGHTS_CONNECTION_STRING,
  APP_VERSION
} from './constants';

const EMAIL_RE = /[A-Z0-9._%+-]+@[A-Z0-9.-]+\.[A-Z]{2,}/gi;
const BEARER_RE = /\b(Bearer\s+)[A-Za-z0-9\-._~+/]+=*/gi;
const SENSITIVE_PARAM_RE =
  /([?&](?:token|access_token|refresh_token|id_token|code|key|secret|password|auth)=)[^&#\s]+/gi;

export function scrubTelemetryText(value) {
  if (typeof value !== 'string') return value;
  return value
    .replace(EMAIL_RE, '[redacted-email]')
    .replace(BEARER_RE, '$1[redacted-token]')
    .replace(SENSITIVE_PARAM_RE, '$1[redacted]');
}

export function detectRuntimePlatform() {
  if (typeof window === 'undefined') return 'web';

  const platform = String(
    window.device?.platform ||
      window.cordova?.platformId ||
      window.Capacitor?.getPlatform?.() ||
      ''
  ).toLowerCase();

  if (platform === 'android') return 'android';
  if (platform === 'ios') return 'ios';
  if (
    platform === 'electron' ||
    window.process?.versions?.electron ||
    /electron/i.test(window.navigator?.userAgent || '')
  ) {
    return 'electron';
  }
  if (window.cordova) return 'packaged';

  const isStandalone =
    window.matchMedia?.('(display-mode: standalone)')?.matches ||
    window.navigator?.standalone === true;
  return isStandalone ? 'pwa' : 'web';
}

const telemetryConfig = {
  disableTelemetry: NODE_ENV === 'development',
  enableAutoRouteTracking: true,
  enableUnhandledPromiseRejectionTracking: true,
  loggingLevelTelemetry: 2,
  enableCorsCorrelation: true,
  enableRequestHeaderTracking: true,
  enableResponseHeaderTracking: true,
  enableAjaxErrorStatusText: true,
  correlationHeaderExcludedDomains: [
    '*.google-analytics.com',
    'globalsymbols.com',
    '*.arasaac.org',
    'mulberrysymbols.org',
    'madaportal.org',
    '*.doubleclick.net',
    'pagead2.googlesyndication.com',
    'eastus.tts.speech.microsoft.com',
    'cbuilder.cboard.io',
    'cbuilder.qa.cboard.io',
    'cdn.jsdelivr.net',
    'storage.googleapis.com'
  ]
};

if (AZURE_APPINSIGHTS_CONNECTION_STRING) {
  telemetryConfig.connectionString = AZURE_APPINSIGHTS_CONNECTION_STRING;
} else {
  telemetryConfig.instrumentationKey = AZURE_INST_KEY;
}

export const appInsights = new ApplicationInsights({
  config: telemetryConfig
});

export function telemetryInitializer(item) {
  const platform = detectRuntimePlatform();
  item.data = item.data || {};
  item.data.runtimePlatform = platform;

  const baseData = item.baseData;
  if (!baseData) return;

  baseData.properties = baseData.properties || {};
  baseData.properties.runtimePlatform = platform;

  if (typeof baseData.url === 'string') {
    baseData.url = scrubTelemetryText(baseData.url);
  }
  if (typeof baseData.message === 'string') {
    baseData.message = scrubTelemetryText(baseData.message);
  }
  if (Array.isArray(baseData.exceptions)) {
    for (const ex of baseData.exceptions) {
      if (typeof ex.message === 'string') {
        ex.message = scrubTelemetryText(ex.message);
      }
      if (typeof ex.stack === 'string') {
        ex.stack = scrubTelemetryText(ex.stack);
      }
      if (Array.isArray(ex.parsedStack)) {
        for (const frame of ex.parsedStack) {
          if (typeof frame.fileName === 'string') {
            frame.fileName = scrubTelemetryText(frame.fileName);
          }
        }
      }
    }
  }
}

appInsights.addTelemetryInitializer(telemetryInitializer);

const initializeAppInsights = () => {
  appInsights.loadAppInsights();
  if (APP_VERSION && appInsights.context?.application) {
    appInsights.context.application.ver = APP_VERSION;
  }
  appInsights.trackPageView();
};

// Debug - Register getSubscriber() http request origin
appInsights.addDependencyInitializer((dependencyTelemetry) => {
  const requestOrigin =
    dependencyTelemetry?.item?.properties?.requestHeaders?.requestOrigin;
  if (requestOrigin) {
    dependencyTelemetry.item.properties.requestOrigin = requestOrigin;
  }
});

export { initializeAppInsights };

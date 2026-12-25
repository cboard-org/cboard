import { ApplicationInsights } from '@microsoft/applicationinsights-web';
import {
  APP_VERSION,
  AZURE_APPINSIGHTS_CONNECTION_STRING,
  AZURE_INST_KEY,
  NODE_ENV
} from './constants';
import {
  isAndroid,
  isCordova,
  isElectron,
  isIOS,
  isPackagedApp
} from './cordova-util';

// The SDK puts URLs in these fields, on baseData and on custom properties.
const URL_FIELDS = [
  'uri',
  'refUri',
  'target',
  'name',
  'data',
  'url',
  'errorSrc'
];
const QUERY_OR_HASH_PATTERN = /[?#][^\s]*/g;
const RAW_EMAIL_PATTERN = /[A-Z0-9._%+-]+(?:@|%40)[A-Z0-9.-]+\.[A-Z]{2,}/gi;
const EMBEDDED_URL_PATTERN = /(?:https?|file|app):\/\/[^\s)"'\]}>]+/gi;
const BEARER_TOKEN_PATTERN = /\b(Bearer\s+)[A-Za-z0-9\-._~+/]+=*/gi;
// URL fields hold nothing but a URL, so these redact up to the next separator.
const URL_ROUTE_PATTERNS = [
  [/(\/reset\/)[^\s]*/gi, '$1[redacted]'],
  [/(\/activate\/)[^/?#\s]+/gi, '$1[redacted]'],
  [/(\/byemail\/)[^/?#\s]+/gi, '$1[redacted]'],
  [/(\/sync\/)[^/?#\s]+/gi, '$1[redacted]'],
  [/(\/search\/)[^/?#\s]+/gi, '$1[redacted]'],
  [/(\/access\/[^/?#\s]+\/)[^/?#\s]+/gi, '$1[redacted]']
];
// Free text wraps paths in quotes and brackets, so these also stop at a closing
// delimiter, and leave an earlier "[redacted]" as it is.
const TEXT_ROUTE_PATTERNS = [
  [/(\/reset\/)(?:\[redacted\]|[^\s)"'\]}>]*)/gi, '$1[redacted]'],
  [/(\/activate\/)(?:\[redacted\]|[^/?#\s)"'\]}>]+)/gi, '$1[redacted]'],
  [/(\/byemail\/)(?:\[redacted\]|[^/?#\s)"'\]}>]+)/gi, '$1[redacted]'],
  [/(\/sync\/)(?:\[redacted\]|[^/?#\s)"'\]}>]+)/gi, '$1[redacted]'],
  [/(\/search\/)(?:\[redacted\]|[^/?#\s)"'\]}>]+)/gi, '$1[redacted]'],
  [
    /(\/access\/[^/?#\s)"'\]}>]+\/)(?:\[redacted\]|[^/?#\s)"'\]}>]+)/gi,
    '$1[redacted]'
  ]
];

function scrubSensitiveRoutes(value, patterns) {
  let sanitized = value;
  for (let i = 0; i < patterns.length; i++) {
    const [pattern, replacement] = patterns[i];
    sanitized = sanitized.replace(pattern, replacement);
  }
  return sanitized;
}

export function sanitizeTelemetryUrl(value) {
  if (typeof value !== 'string' || !value) {
    return value;
  }

  let sanitized = value.replace(QUERY_OR_HASH_PATTERN, '');
  sanitized = scrubSensitiveRoutes(sanitized, URL_ROUTE_PATTERNS);
  sanitized = sanitized.replace(RAW_EMAIL_PATTERN, '[redacted-email]');
  return sanitized;
}

export function sanitizeTelemetryText(value) {
  if (typeof value !== 'string' || !value) {
    return value;
  }

  let sanitized = value.replace(EMBEDDED_URL_PATTERN, (match) =>
    sanitizeTelemetryUrl(match)
  );
  sanitized = scrubSensitiveRoutes(sanitized, TEXT_ROUTE_PATTERNS);
  sanitized = sanitized.replace(RAW_EMAIL_PATTERN, '[redacted-email]');
  sanitized = sanitized.replace(BEARER_TOKEN_PATTERN, '$1[redacted-token]');
  return sanitized;
}

export function detectRuntimePlatform() {
  if (isAndroid()) {
    return 'android';
  }
  if (isIOS()) {
    return 'ios';
  }
  if (isElectron()) {
    return 'electron';
  }
  if (isPackagedApp() || isCordova()) {
    return 'packaged';
  }
  if (
    window.matchMedia?.('(display-mode: standalone)')?.matches ||
    window.navigator?.standalone === true
  ) {
    return 'pwa';
  }
  return 'web';
}

function scrubHeadersFromBag(bag) {
  if (!bag || typeof bag !== 'object') {
    return;
  }
  if ('requestHeaders' in bag) {
    delete bag.requestHeaders;
  }
  if ('responseHeaders' in bag) {
    delete bag.responseHeaders;
  }
}

function scrubBag(bag) {
  if (!bag || typeof bag !== 'object') {
    return;
  }
  URL_FIELDS.forEach((field) => {
    if (typeof bag[field] === 'string') {
      bag[field] = sanitizeTelemetryUrl(bag[field]);
    }
  });
  if (typeof bag.message === 'string') {
    bag.message = sanitizeTelemetryText(bag.message);
  }
  if (typeof bag.componentStack === 'string') {
    bag.componentStack = sanitizeTelemetryText(bag.componentStack);
  }
  scrubHeadersFromBag(bag);
}

function sanitizeExceptions(exceptions) {
  if (!Array.isArray(exceptions)) {
    return;
  }
  for (let i = 0; i < exceptions.length; i++) {
    const entry = exceptions[i];
    if (!entry || typeof entry !== 'object') {
      continue;
    }
    if (typeof entry.message === 'string') {
      entry.message = sanitizeTelemetryText(entry.message);
    }
    if (typeof entry.stack === 'string') {
      entry.stack = sanitizeTelemetryText(entry.stack);
    }
    if (Array.isArray(entry.parsedStack)) {
      for (let j = 0; j < entry.parsedStack.length; j++) {
        const frame = entry.parsedStack[j];
        if (!frame || typeof frame !== 'object') {
          continue;
        }
        if (typeof frame.fileName === 'string') {
          frame.fileName = sanitizeTelemetryText(frame.fileName);
        }
        if (typeof frame.assembly === 'string') {
          frame.assembly = sanitizeTelemetryText(frame.assembly);
        }
        if (typeof frame.method === 'string') {
          frame.method = sanitizeTelemetryText(frame.method);
        }
      }
    }
  }
}

function sanitizeTags(tags) {
  if (!tags) {
    return;
  }
  if (Array.isArray(tags)) {
    for (let i = 0; i < tags.length; i++) {
      const entry = tags[i];
      if (entry && typeof entry['ai.operation.name'] === 'string') {
        entry['ai.operation.name'] = sanitizeTelemetryUrl(
          entry['ai.operation.name']
        );
      }
    }
    return;
  }
  if (
    typeof tags === 'object' &&
    typeof tags['ai.operation.name'] === 'string'
  ) {
    tags['ai.operation.name'] = sanitizeTelemetryUrl(tags['ai.operation.name']);
  }
}

export function sanitizeDependencyHeaders(dependencyTelemetry) {
  try {
    const properties = dependencyTelemetry?.item?.properties;
    if (!properties || typeof properties !== 'object') {
      return;
    }

    const requestHeaders = properties.requestHeaders;
    if (requestHeaders && typeof requestHeaders === 'object') {
      const requestOrigin =
        requestHeaders.requestOrigin || requestHeaders.requestorigin;
      if (requestOrigin) {
        properties.requestOrigin = requestOrigin;
      }
    }

    scrubHeadersFromBag(properties);
  } catch (e) {
    // Telemetry sanitization must never interfere with application execution.
  }
}

export function sanitizeTelemetryItem(envelope) {
  if (!envelope || typeof envelope !== 'object') {
    return true;
  }

  try {
    scrubBag(envelope.baseData);
    scrubBag(envelope.baseData?.properties);
    scrubBag(envelope.data);
    sanitizeExceptions(envelope.baseData?.exceptions);

    if (typeof envelope.ext?.trace?.name === 'string') {
      envelope.ext.trace.name = sanitizeTelemetryUrl(envelope.ext.trace.name);
    }

    sanitizeTags(envelope.tags);

    if (
      !envelope.data ||
      typeof envelope.data !== 'object' ||
      Array.isArray(envelope.data)
    ) {
      envelope.data = {};
    }
    envelope.data.runtimePlatform = detectRuntimePlatform();
  } catch (e) {
    // Telemetry sanitization must never interfere with application execution.
  }

  return true;
}

export const TELEMETRY_HOSTS = ['app.cboard.io', 'www.app.cboard.io'];

const connectionString = (AZURE_APPINSIGHTS_CONNECTION_STRING || '').trim();
const instrumentationKey = (AZURE_INST_KEY || '').trim();

export function isTelemetryEnabled({
  location = window.location,
  nodeEnv = NODE_ENV,
  connection = connectionString || instrumentationKey
} = {}) {
  if (nodeEnv === 'development' || !(connection || '').trim()) {
    return false;
  }
  return isPackagedApp(location) || TELEMETRY_HOSTS.includes(location.hostname);
}

const telemetryEnabled = isTelemetryEnabled();

const appInsightsConnectionConfig = connectionString
  ? { connectionString }
  : { instrumentationKey };

export const appInsights = new ApplicationInsights({
  config: {
    disableTelemetry: !telemetryEnabled,
    ...appInsightsConnectionConfig,
    enableAutoRouteTracking: true,
    enableUnhandledPromiseRejectionTracking: true,
    // Keep SDK self-diagnostics off; truncation warnings embed raw unsanitized values.
    loggingLevelTelemetry: 0,
    enableCorsCorrelation: true,
    enableRequestHeaderTracking: true,
    enableResponseHeaderTracking: false,
    enableAjaxErrorStatusText: false,
    correlationHeaderExcludedDomains: [
      '*.google-analytics.com',
      'globalsymbols.com',
      '*.arasaac.org',
      'mulberrysymbols.org',
      'madaportal.org',
      '*.doubleclick.net',
      'pagead2.googlesyndication.com',
      'eastus.tts.speech.microsoft.com',
      'api.elevenlabs.io',
      'cbuilder.cboard.io',
      'cbuilder.qa.cboard.io',
      'cdn.jsdelivr.net',
      'storage.googleapis.com'
    ]
  }
});

// Preserve getSubscriber() requestOrigin while stripping all request/response headers.
appInsights.addDependencyInitializer(sanitizeDependencyHeaders);

const initializeAppInsights = () => {
  if (!telemetryEnabled) {
    return;
  }
  appInsights.loadAppInsights();
  const appVersion = (APP_VERSION || '').trim();
  if (appVersion && appInsights.context?.application) {
    appInsights.context.application.ver = appVersion;
  }
  appInsights.addTelemetryInitializer(sanitizeTelemetryItem);
  appInsights.trackPageView();
};

export { initializeAppInsights };

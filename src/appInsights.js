import { ApplicationInsights } from '@microsoft/applicationinsights-web';
import { NODE_ENV, AZURE_INST_KEY } from './constants';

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
const SENSITIVE_ROUTE_PATTERNS = [
  [/(\/reset\/)[^\s]*/gi, '$1[redacted]'],
  [/(\/activate\/)[^/?#\s]+/gi, '$1[redacted]'],
  [/(\/byemail\/)[^/?#\s]+/gi, '$1[redacted]'],
  [/(\/sync\/)[^/?#\s]+/gi, '$1[redacted]'],
  [/(\/access\/[^/?#\s]+\/)[^/?#\s]+/gi, '$1[redacted]']
];

export function sanitizeTelemetryUrl(value) {
  if (typeof value !== 'string' || !value) {
    return value;
  }

  let sanitized = value.replace(QUERY_OR_HASH_PATTERN, '');
  for (let i = 0; i < SENSITIVE_ROUTE_PATTERNS.length; i++) {
    const [pattern, replacement] = SENSITIVE_ROUTE_PATTERNS[i];
    sanitized = sanitized.replace(pattern, replacement);
  }
  sanitized = sanitized.replace(RAW_EMAIL_PATTERN, '[redacted-email]');
  return sanitized;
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
  scrubHeadersFromBag(bag);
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

    if (typeof envelope.ext?.trace?.name === 'string') {
      envelope.ext.trace.name = sanitizeTelemetryUrl(envelope.ext.trace.name);
    }

    sanitizeTags(envelope.tags);
  } catch (e) {
    // Telemetry sanitization must never interfere with application execution.
  }

  return true;
}

export const appInsights = new ApplicationInsights({
  config: {
    disableTelemetry: NODE_ENV === 'development',
    instrumentationKey: AZURE_INST_KEY,
    enableAutoRouteTracking: true,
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
  appInsights.loadAppInsights();
  appInsights.addTelemetryInitializer(sanitizeTelemetryItem);
  appInsights.trackPageView();
};

export { initializeAppInsights };

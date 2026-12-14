import { appInsights } from '../appInsights';

function toError(err) {
  if (err instanceof Error) {
    return err;
  }
  try {
    return new Error(String(err));
  } catch (_) {
    return new Error('Unknown error');
  }
}

/**
 * Report a caught error to Application Insights.
 * Wrapped in try/catch so telemetry failures never break error recovery.
 */
export function reportError(err, context = {}) {
  try {
    const exception = toError(err);
    const properties =
      context && typeof context === 'object' && !Array.isArray(context)
        ? { ...context }
        : {};
    appInsights.trackException({
      exception,
      properties
    });
  } catch (e) {
    console.error('Error reporting failed:', e);
  }
}

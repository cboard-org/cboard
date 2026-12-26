// Keep the deadline active while consuming the response body, not just
// until fetch receives headers. AbortSignal.timeout is unavailable in the
// Chromium 93 runtime used by the packaged Windows app.
export async function withRequestTimeout<T>(
  timeoutMs: number,
  request: (signal: AbortSignal) => Promise<T>
): Promise<T> {
  const controller = new AbortController();
  const timer = setTimeout(() => controller.abort(), timeoutMs);
  try {
    return await request(controller.signal);
  } finally {
    clearTimeout(timer);
  }
}

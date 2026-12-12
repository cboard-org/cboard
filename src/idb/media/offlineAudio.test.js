import {
  clearOfflineAudioOnLogout,
  getOfflineAudioBlob,
  prefetchSyncedAudio,
  setOfflineAudioOwner
} from './offlineAudio';
import { getCachedImage, putCachedImage } from './imageCache';

jest.mock('./imageCache', () => ({
  getCachedImage: jest.fn(),
  putCachedImage: jest.fn()
}));

const account = { id: 'test-account', email: 'tester@example.invalid' };
const other = { id: 'other-account', email: 'other@example.invalid' };
const src = 'https://cdncboard.azureedge.net/example.wav';
const board = (tiles, email = account.email) => ({ email, tiles });
const tile = (sound) => ({ sound });
const originalFetch = global.fetch;

function response({ status = 200, type = 'audio/wav', length = '3' } = {}) {
  const reader = {
    read: jest
      .fn()
      .mockResolvedValueOnce({ done: false, value: Uint8Array.of(1, 2, 3) })
      .mockResolvedValueOnce({ done: true }),
    cancel: jest.fn().mockResolvedValue(),
    releaseLock: jest.fn()
  };
  return {
    status,
    ok: status >= 200 && status < 300,
    headers: { get: (key) => (key === 'content-type' ? type : length) },
    body: { getReader: jest.fn(() => reader) }
  };
}

describe('synced offline audio', () => {
  const cache = new Map();

  beforeEach(() => {
    cache.clear();
    setOfflineAudioOwner(null);
    setOfflineAudioOwner(account.id);
    jest.clearAllMocks();
    getCachedImage.mockImplementation(async (key) => cache.get(key));
    putCachedImage.mockImplementation(async (record) =>
      cache.set(record.url, record)
    );
    global.fetch = jest.fn().mockResolvedValue(response());
  });

  afterAll(() => {
    setOfflineAudioOwner(null);
    global.fetch = originalFetch;
  });

  test('stores one complete clip for duplicate tiles and scopes reads to the signed-in account', async () => {
    await prefetchSyncedAudio([board([tile(src), tile(src)])], account);
    expect(global.fetch).toHaveBeenCalledTimes(1);
    expect(global.fetch).toHaveBeenCalledWith(
      src,
      expect.objectContaining({
        credentials: 'omit',
        redirect: 'error',
        referrerPolicy: 'no-referrer'
      })
    );
    expect(await getOfflineAudioBlob(src)).toMatchObject({
      size: 3,
      type: 'audio/wav'
    });
    setOfflineAudioOwner(other.id);
    expect(await getOfflineAudioBlob(src)).toBeNull();
  });

  test('ignores other accounts, data URLs and third-party hosts', async () => {
    await prefetchSyncedAudio(
      [
        board([tile(src)], other.email),
        board([
          tile('https://example.invalid/clip.wav'),
          tile('data:audio/wav;base64,AA==')
        ])
      ],
      account
    );
    await prefetchSyncedAudio([board([tile(src)], other.email)], other);
    expect(global.fetch).not.toHaveBeenCalled();
  });

  test.each([
    { status: 206 },
    { status: 503 },
    { type: 'text/html' },
    { length: String(9 * 1024 * 1024) }
  ])('does not retain an unusable response: %o', async (options) => {
    global.fetch.mockResolvedValue(response(options));
    await prefetchSyncedAudio([board([tile(src)])], account);
    expect(putCachedImage).not.toHaveBeenCalled();
    expect(await getOfflineAudioBlob(src)).toBeNull();
  });

  test('retries on a later sync without marking a failed download ready', async () => {
    global.fetch.mockRejectedValueOnce(new Error('offline'));
    await prefetchSyncedAudio([board([tile(src)])], account);
    expect(await getOfflineAudioBlob(src)).toBeNull();
    await prefetchSyncedAudio([board([tile(src)])], account);
    expect(await getOfflineAudioBlob(src)).toMatchObject({ size: 3 });
  });

  test('sign-out aborts a pending download and leaves no late cache read', async () => {
    let finish;
    global.fetch.mockImplementationOnce(
      () =>
        new Promise((resolve) => {
          finish = resolve;
        })
    );
    const request = prefetchSyncedAudio([board([tile(src)])], account);
    for (let i = 0; i < 10 && !finish; i++) await Promise.resolve();
    expect(finish).toBeDefined();
    const clear = jest.fn(async () => cache.clear());
    await clearOfflineAudioOnLogout(clear);
    expect(global.fetch.mock.calls[0][1].signal.aborted).toBe(true);
    finish(response());
    await request;
    expect(clear).toHaveBeenCalledTimes(1);
    expect(putCachedImage).not.toHaveBeenCalled();
    expect(await getOfflineAudioBlob(src)).toBeNull();
  });
});

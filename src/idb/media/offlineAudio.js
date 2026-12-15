import { getCachedImage, putCachedImage } from './imageCache';

const MEDIA_HOSTS = new Set([
  'cdncboard.azureedge.net',
  'cboardgroupdiag483.blob.core.windows.net'
]);
const MAX_CLIP_BYTES = 8 * 1024 * 1024;
const MAX_CONCURRENT = 3;
const DOWNLOAD_TIMEOUT_MS = 15000;
let owner = null;
let generation = 0;
let purge = Promise.resolve();
const jobs = new Map();
const writes = new Set();

export function setOfflineAudioOwner(id) {
  const next = id == null ? null : String(id);
  if (owner === next) return;
  owner = next;
  generation += 1;
  for (const { controller } of jobs.values()) controller.abort();
  jobs.clear();
}

export function clearOfflineAudioOnLogout(clearCachedMedia) {
  setOfflineAudioOwner(null);
  // An IndexedDB write that already started must finish before the purge.
  purge = purge
    .then(() => Promise.allSettled([...writes]))
    .then(clearCachedMedia);
  return purge;
}

function trustedUrl(value) {
  try {
    const url = new URL(value);
    if (url.username || url.password) return null;
    if (
      url.origin === window.location.origin &&
      ['http:', 'https:'].includes(url.protocol)
    )
      return url.href;
    if (url.protocol === 'https:' && !url.port && MEDIA_HOSTS.has(url.hostname))
      return url.href;
  } catch {
    // Data URLs and packaged recordings already have local playback paths.
  }
  return null;
}

function audioKey(id, url) {
  return `offline-audio:${encodeURIComponent(id)}:${url}`;
}

async function boundedBytes(response) {
  const declared = Number(response.headers.get('content-length'));
  if (declared > MAX_CLIP_BYTES || !response.body?.getReader) return null;
  const reader = response.body.getReader();
  const parts = [];
  let length = 0;
  try {
    for (;;) {
      const { done, value } = await reader.read();
      if (done) break;
      length += value.byteLength;
      if (length > MAX_CLIP_BYTES) {
        await reader.cancel();
        return null;
      }
      parts.push(value);
    }
  } finally {
    reader.releaseLock();
  }
  if (!length) return null;
  const data = new Uint8Array(length);
  let offset = 0;
  for (const part of parts) {
    data.set(part, offset);
    offset += part.byteLength;
  }
  return data.buffer;
}

async function download(url, id, epoch) {
  const key = audioKey(id, url);
  if (jobs.has(key)) return jobs.get(key).promise;
  const controller = new AbortController();
  const timer = setTimeout(() => controller.abort(), DOWNLOAD_TIMEOUT_MS);
  const task = (async () => {
    await purge;
    if (
      epoch !== generation ||
      !navigator.onLine ||
      (await getCachedImage(key))
    )
      return;
    if (epoch !== generation) return;
    const response = await fetch(url, {
      credentials: 'omit',
      redirect: 'error',
      referrerPolicy: 'no-referrer',
      signal: controller.signal
    });
    const type = response.headers.get('content-type') || '';
    if (!response.ok || response.status === 206 || !/^audio\//i.test(type)) {
      controller.abort();
      return;
    }
    const data = await boundedBytes(response);
    if (data && epoch === generation && !controller.signal.aborted) {
      const write = putCachedImage({ url: key, type, data });
      writes.add(write);
      try {
        await write;
      } finally {
        writes.delete(write);
      }
    }
  })()
    .catch(() => {
      // A later online sync can retry. Never block board sync on a missing clip.
    })
    .finally(() => {
      clearTimeout(timer);
      if (jobs.get(key)?.controller === controller) jobs.delete(key);
    });
  jobs.set(key, { controller, promise: task });
  return task;
}

export async function prefetchSyncedAudio(boards, user) {
  if (
    user?.id == null ||
    String(user.id) !== owner ||
    !user.email ||
    !navigator.onLine
  )
    return;
  const id = owner;
  const epoch = generation;
  const urls = [
    ...new Set(
      boards.flatMap((board) =>
        board.email === user.email
          ? (board.tiles || [])
              .map((tile) => trustedUrl(tile?.sound))
              .filter(Boolean)
          : []
      )
    )
  ];
  let next = 0;
  await Promise.all(
    Array.from({ length: Math.min(MAX_CONCURRENT, urls.length) }, async () => {
      while (next < urls.length && epoch === generation && navigator.onLine) {
        await download(urls[next++], id, epoch);
      }
    })
  );
}

export async function getOfflineAudioBlob(src) {
  const url = trustedUrl(src);
  if (!owner || !url) return null;
  const epoch = generation;
  const cached = await getCachedImage(audioKey(owner, url));
  if (
    epoch !== generation ||
    !cached?.data?.byteLength ||
    !/^audio\//i.test(cached.type)
  )
    return null;
  return new Blob([cached.data], { type: cached.type });
}

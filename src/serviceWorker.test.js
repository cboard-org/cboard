import vm from 'vm';
import swPrecache from 'sw-precache';

import swConfig from '../sw-precache-config';

const ORIGIN = 'https://cboard.test';
const CHUNK = `${ORIGIN}/static/js/1.4697288a.chunk.js`;

const htmlTypes = ['text/html', 'Text/HTML; charset=UTF-8'];
const html = (type = 'text/html') => new FakeResponse('<!doctype html>', type);
const js = () => new FakeResponse('code', 'application/javascript');

class FakeResponse {
  constructor(body, type) {
    this.body = body;
    this.ok = true;
    this.status = 200;
    this.headers = new Map([['content-type', type]]);
  }
}

async function install({ cached = {}, respond }) {
  const source = await swPrecache.generate({
    templateFilePath: swConfig.templateFilePath,
    dontCacheBustUrlsMatching: swConfig.dontCacheBustUrlsMatching,
    dynamicUrlToDependencies: {
      '/': 'home',
      '/index.html': 'home',
      '/static/js/1.4697288a.chunk.js': 'code'
    },
    logger: () => {}
  });

  const store = new Map(Object.entries(cached));
  const cache = {
    keys: async () => [...store.keys()].map((url) => ({ url })),
    match: async (request) => store.get(request.url || request),
    put: async (url, response) => store.set(url, response),
    delete: async (request) => store.delete(request.url || request)
  };
  const requests = [];
  const listeners = {};
  const self = {
    location: `${ORIGIN}/service-worker.js`,
    skipWaiting: async () => {},
    addEventListener: (type, listener) => (listeners[type] = listener)
  };
  vm.runInNewContext(source, {
    self,
    URL,
    console,
    caches: { open: async () => cache },
    Request: function (url, options) {
      Object.assign(this, options, { url });
    },
    fetch: async (request) => {
      requests.push(request);
      return respond(request.url);
    }
  });

  let installed;
  listeners.install({ waitUntil: (promise) => (installed = promise) });
  return { installed, store, requests };
}

const respondWith = (chunk) => (url) => (url === CHUNK ? chunk() : html());

describe('service worker install', () => {
  it('caches pages and scripts', async () => {
    const { installed, store } = await install({ respond: respondWith(js) });
    await installed;

    expect(store.get(CHUNK).body).toBe('code');
    expect(store.size).toBe(3);
  });

  it.each(htmlTypes)('rejects a script served as %s', async (type) => {
    const { installed, store } = await install({
      respond: respondWith(() => html(type))
    });

    await expect(installed).rejects.toThrow(/HTML/);
    expect(store.has(CHUNK)).toBe(false);
  });

  it.each(htmlTypes)('redownloads a script cached as %s', async (type) => {
    const { installed, store } = await install({
      cached: { [CHUNK]: html(type) },
      respond: respondWith(js)
    });
    await installed;

    expect(store.get(CHUNK).body).toBe('code');
  });

  it('keeps scripts that are already cached', async () => {
    const { installed, requests } = await install({
      cached: { [CHUNK]: js() },
      respond: respondWith(js)
    });
    await installed;

    expect(requests.map(({ url }) => url)).not.toContain(CHUNK);
  });

  it('checks with the server instead of trusting the HTTP cache', async () => {
    const { installed, requests } = await install({
      respond: respondWith(js)
    });
    await installed;

    expect(requests.map(({ cache }) => cache)).toEqual([
      'no-cache',
      'no-cache',
      'no-cache'
    ]);
  });
});

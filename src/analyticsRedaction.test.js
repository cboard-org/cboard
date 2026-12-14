import fs from 'fs';
import path from 'path';

// The script under test is the one index.html ships, not a copy of it.
const html = fs.readFileSync(
  path.join(__dirname, '../public/index.html'),
  'utf8'
);
const script = html.match(
  /<script id="analytics-redaction">([\s\S]*?)<\/script>/
)[1];

const COLLECT = 'https://analytics.google.com/g/collect?v=2&tid=G-TEST';
const page = (url) => encodeURIComponent(`https://app.cboard.io${url}`);

function install({ fetch = jest.fn(), sendBeacon = jest.fn() } = {}) {
  const fakeWindow = { fetch, navigator: { sendBeacon } };
  // eslint-disable-next-line no-new-func
  new Function('window', script)(fakeWindow);
  return fakeWindow;
}

describe('analytics redaction script in index.html', () => {
  it('runs before the Google tag is loaded', () => {
    expect(html.indexOf('id="analytics-redaction"')).toBeGreaterThan(-1);
    expect(html.indexOf('id="analytics-redaction"')).toBeLessThan(
      html.indexOf('googletagmanager.com/gtag/js')
    );
  });

  it.each([
    ['/reset/USERID/SECRET', '/reset/redacted'],
    ['/reset/USERID/SECRET?next=SECRET#SECRET', '/reset/redacted'],
    ['/activate/SECRET', '/activate/redacted'],
    ['/activate/SEC%2FRET?next=SECRET#SECRET', '/activate/redacted'],
    [
      '/login/google/callback?code=SECRET&scope=SECRET',
      '/login/google/callback'
    ],
    ['/login/google/callback/?code=SECRET', '/login/google/callback/'],
    [
      '/login/apple/callback?state=a%23b&id_token=SECRET#SECRET',
      '/login/apple/callback'
    ],
    ['/login/apple/callback#id_token=SECRET', '/login/apple/callback'],
    ['/index.html#/reset/USERID/SECRET', '/index.html#/reset/redacted'],
    [
      '/index.html#/login/google/callback?code=SECRET',
      '/index.html#/login/google/callback'
    ]
  ])('turns the page URL %s into %s', (url, expected) => {
    const nativeFetch = jest.fn();
    const { fetch } = install({ fetch: nativeFetch });

    fetch(`${COLLECT}&dl=${page(url)}&dr=${page(url)}&en=page_view`);

    expect(nativeFetch).toHaveBeenCalledWith(
      `${COLLECT}&dl=${page(expected)}&dr=${page(expected)}&en=page_view`,
      undefined
    );
  });

  it.each([
    '/',
    '/?utm_source=test&utm_medium=email',
    '/board/root',
    '/settings/language',
    '/login-signup',
    '/login/google/callback'
  ])('leaves the page URL %s alone', (url) => {
    const nativeFetch = jest.fn();
    const { fetch } = install({ fetch: nativeFetch });
    const request = `${COLLECT}&dl=${page(url)}&en=page_view`;

    fetch(request);

    expect(nativeFetch).toHaveBeenCalledWith(request, undefined);
  });

  it('redacts every event of a batched request body', () => {
    const nativeFetch = jest.fn();
    const { fetch } = install({ fetch: nativeFetch });
    const init = {
      method: 'POST',
      keepalive: true,
      body: [
        `en=page_view&dl=${page('/settings')}&dr=${page('/reset/USERID/SECRET')}`,
        `en=scroll&dl=${page('/activate/SECRET')}&epn.percent_scrolled=90`
      ].join('\r\n')
    };

    fetch(COLLECT, init);

    expect(nativeFetch).toHaveBeenCalledWith(COLLECT, {
      method: 'POST',
      keepalive: true,
      body: [
        `en=page_view&dl=${page('/settings')}&dr=${page('/reset/redacted')}`,
        `en=scroll&dl=${page('/activate/redacted')}&epn.percent_scrolled=90`
      ].join('\r\n')
    });
    expect(init.body).toContain('SECRET');
  });

  it.each([
    ['raw', (url) => `https://app.cboard.io${url}`],
    ['encoded twice', (url) => encodeURIComponent(page(url))]
  ])('redacts a page URL that is %s', (_, encode) => {
    const nativeFetch = jest.fn();
    const { fetch } = install({ fetch: nativeFetch });

    fetch(`${COLLECT}&top=${encode('/login/google/callback?code=SECRET')}`);
    fetch(`${COLLECT}&top=${encode('/activate/SECRET')}`);
    fetch(`${COLLECT}&top=${encode('/reset/USERID/SECRET')}`);

    expect(nativeFetch.mock.calls).toEqual([
      [`${COLLECT}&top=${encode('/login/google/callback')}`, undefined],
      [`${COLLECT}&top=${encode('/activate/redacted')}`, undefined],
      [`${COLLECT}&top=${encode('/reset/redacted')}`, undefined]
    ]);
  });

  it.each([
    'https://www.google.com/measurement/conversion?url=',
    'https://www.google.co.il/ads/ga-audiences?url=',
    'https://pagead2.googlesyndication.com/pagead?url=',
    'https://region1.google-analytics.com/g/collect?dl=',
    'https://stats.g.doubleclick.net/g/collect?dl='
  ])('redacts requests to %s', (endpoint) => {
    const nativeFetch = jest.fn();
    const { fetch } = install({ fetch: nativeFetch });

    fetch(endpoint + page('/activate/SECRET'));

    expect(nativeFetch).toHaveBeenCalledWith(
      endpoint + page('/activate/redacted'),
      undefined
    );
  });

  it.each([
    'https://api.cboard.io/user/activate/TOKEN',
    'https://api.cboard.io/login/google/callback?code=CODE',
    'https://google.example.com/activate/TOKEN',
    'https://example.com/?next=https://www.google.com/activate/TOKEN',
    '/activate/TOKEN'
  ])('passes the request to %s through untouched', (url) => {
    const nativeFetch = jest.fn();
    const { fetch } = install({ fetch: nativeFetch });
    const init = { method: 'POST', body: '{"url":"/reset/USERID/TOKEN"}' };

    fetch(url, init);

    expect(nativeFetch).toHaveBeenCalledWith(url, init);
    expect(nativeFetch.mock.calls[0][1]).toBe(init);
  });

  it('passes non-string requests and bodies through untouched', () => {
    const nativeFetch = jest.fn();
    const { fetch } = install({ fetch: nativeFetch });
    const request = { url: COLLECT };
    const init = { body: { notAString: true } };

    fetch(request, init);
    fetch(COLLECT, init);

    expect(nativeFetch.mock.calls).toEqual([
      [request, init],
      [COLLECT, init]
    ]);
  });

  it('returns what the browser fetch returns', () => {
    const response = Promise.resolve('response');
    const { fetch } = install({ fetch: jest.fn(() => response) });

    expect(fetch(COLLECT)).toBe(response);
  });

  it('redacts the URL and text body of analytics beacons only', () => {
    const nativeSendBeacon = jest.fn(() => true);
    const { navigator } = install({ sendBeacon: nativeSendBeacon });
    const blob = { notAString: true };

    const sent = navigator.sendBeacon(
      `${COLLECT}&dl=${page('/activate/SECRET')}`,
      `en=scroll&dr=${page('/reset/USERID/SECRET')}`
    );
    navigator.sendBeacon(COLLECT, blob);
    navigator.sendBeacon('https://api.cboard.io/activate/TOKEN', 'TOKEN');

    expect(sent).toBe(true);
    expect(nativeSendBeacon.mock.calls).toEqual([
      [
        `${COLLECT}&dl=${page('/activate/redacted')}`,
        `en=scroll&dr=${page('/reset/redacted')}`
      ],
      [COLLECT, blob],
      ['https://api.cboard.io/activate/TOKEN', 'TOKEN']
    ]);
  });

  it('does nothing where fetch and sendBeacon are missing', () => {
    const fakeWindow = { navigator: {} };

    // eslint-disable-next-line no-new-func
    expect(() => new Function('window', script)(fakeWindow)).not.toThrow();
    expect(fakeWindow).toEqual({ navigator: {} });
  });
});

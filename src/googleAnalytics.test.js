import fs from 'fs';
import { waitFor } from '@testing-library/react';
import offlineWeb from '@redux-beacon/offline-web';
import { createMemoryHistory } from 'history';
import createAnalyticsMiddleware from './analytics';
import { CLICK_OUTPUT } from './components/Board/Board.constants';

const tags = () =>
  document.querySelectorAll('script[src*="googletagmanager.com/gtag/js"]');
const commands = () => window.dataLayer.map((args) => [...args]);
const originalProtocol = window.location.protocol;

function start(...initialEntries) {
  const history = createMemoryHistory({
    initialEntries,
    initialIndex: initialEntries.length - 1
  });
  const store = { getState: () => ({ app: { isConnected: true } }) };
  const next = jest.fn();
  const dispatch = createAnalyticsMiddleware(history)(store)(next);
  return { history, dispatch, next };
}

afterEach(() => {
  jest.restoreAllMocks();
  sessionStorage.clear();
  tags().forEach((script) => script.remove());
  delete window.gtag;
  delete window.cordova;
  delete window.FirebasePlugin;
  window.location.protocol = originalProtocol;
  delete window.dataLayer;
});

it('leaves loading the Google tag to the app', () => {
  const html = fs.readFileSync(require.resolve('../public/index.html'), 'utf8');
  expect(html).not.toContain('googletagmanager.com/gtag/js');
});

it.each(['/?utm_source=email', '/board/root', '/settings', '/login-signup'])(
  'starts analytics immediately on %s',
  (url) => {
    const { history } = start(url);
    expect(tags()[0].src).toContain('id=G-60S79265FY');
    expect(commands()).toContainEqual(['config', 'G-60S79265FY']);
    history.push('/settings/language');
    expect(tags()).toHaveLength(1);
  }
);

it.each([
  '/activate/SECRET',
  '/%61ctivate/SECRET',
  '/reset/user/SECRET',
  '/login/google/callback?code=SECRET',
  '/login/apple/callback/#id_token=SECRET',
  '/login/google/callback/extra?code=SECRET',
  '/access/cafe/SECRET',
  '/index.html#/%61ctivate/SECRET',
  '/index.html#/%ZZ',
  '/index.html#/login/google/callback?code=SECRET'
])('waits for a safe replacement of %s', (url) => {
  const { history } = start(url);
  expect(tags()).toHaveLength(0);
  expect(window.gtag).toBeUndefined();
  history.replace('/login-signup');
  expect(tags()).toHaveLength(1);
  history.replace('/board/root');
  expect(tags()).toHaveLength(1);
});

it('waits through replacements that still contain a token', () => {
  const { history } = start('/login/google/callback?code=SECRET');
  history.replace('/activate/SECRET');
  expect(tags()).toHaveLength(0);
  history.replace('/');
  expect(tags()).toHaveLength(1);
});

it('keeps analytics off if Back can return to a sensitive URL', () => {
  const { history } = start('/access/cafe/SECRET');
  history.push('/');
  history.replace('/board/root');
  history.goBack();
  expect(tags()).toHaveLength(0);
});

it.each(['', 'https://app.cboard.io/reset/user/SECRET'])(
  'keeps analytics off across a reload and Back with initial referrer "%s"',
  (referrer) => {
    const source = jest
      .spyOn(document, 'referrer', 'get')
      .mockReturnValue(referrer);
    const access = '/access/cafe/SECRET';
    start(access).history.push('/login-signup');
    expect(JSON.stringify(sessionStorage)).not.toContain('SECRET');

    source.mockReturnValue('');
    const { history } = start(access, '/login-signup');
    expect(tags()).toHaveLength(0);
    history.goBack();
    expect(history.location.pathname).toBe(access);
    expect(tags()).toHaveLength(0);

    sessionStorage.clear();
    start('/');
    expect(tags()).toHaveLength(1);
  }
);

it('starts on a normal referral after a safe replacement', () => {
  jest
    .spyOn(document, 'referrer', 'get')
    .mockReturnValue('https://example.com/');
  start('/activate/SECRET').history.replace('/login-signup');
  expect(tags()).toHaveLength(1);
});

it('keeps analytics off when session storage is unavailable', () => {
  jest.spyOn(Storage.prototype, 'getItem').mockImplementation(() => {
    throw new Error('Storage blocked');
  });
  start('/');
  expect(tags()).toHaveLength(0);
});

it('allows navigation but skips analytics on reload if storage is full', () => {
  jest.spyOn(Storage.prototype, 'setItem').mockImplementation(() => {
    throw new Error('Storage full');
  });
  const { history } = start('/access/cafe/SECRET');
  history.push('/');
  expect(history.location.pathname).toBe('/');
  start('/');
  expect(tags()).toHaveLength(0);
});

it('preserves offline events and resumes tracking after a safe redirect', async () => {
  await offlineWeb().saveEvents([{ type: 'event', action: 'Saved event' }]);
  const open = jest.spyOn(window.indexedDB, 'open');
  const { history, dispatch, next } = start('/activate/SECRET');
  dispatch({ type: CLICK_OUTPUT });
  expect(next).toHaveBeenCalledTimes(1);
  expect(open).not.toHaveBeenCalled();
  expect(window.dataLayer).toBeUndefined();

  history.replace('/login-signup');
  dispatch({ type: CLICK_OUTPUT });
  expect(next).toHaveBeenCalledTimes(2);
  const events = () => commands().filter(([type]) => type === 'event');
  await waitFor(() => expect(events()).toHaveLength(2));
  expect(events()).toEqual([
    ['event', 'Click Output', expect.any(Object)],
    ['event', 'Saved event', expect.any(Object)]
  ]);
});

it.each([
  'https://app.cboard.io/%72eset/user/SECRET',
  'https://app.cboard.io/%ZZ'
])(
  'keeps analytics off for a sensitive or unreadable referrer %s',
  (referrer) => {
    jest.spyOn(document, 'referrer', 'get').mockReturnValue(referrer);
    start('/').history.replace('/board/root');
    expect(tags()).toHaveLength(0);
  }
);

it.each([
  ['file:', 'android'],
  ['app:', 'ios'],
  ['file:', 'electron']
])('preserves packaged analytics on %s (%s)', (protocol, platformId) => {
  window.location.protocol = protocol;
  const { dispatch } = start('/');
  expect(tags()).toHaveLength(1);
  expect(commands()).toContainEqual(['config', 'G-60S79265FY']);

  window.cordova = { platformId };
  const logEvent = jest.fn();
  window.FirebasePlugin = { logEvent };
  dispatch({ type: CLICK_OUTPUT });
  expect(commands()).toContainEqual([
    'event',
    'Click Output',
    expect.any(Object)
  ]);
  const click = ['click_output', { event_category: 'Speech' }];
  expect(logEvent.mock.calls).toEqual(platformId === 'electron' ? [] : [click]);
});

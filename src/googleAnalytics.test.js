import fs from 'fs';
import path from 'path';
import { createMemoryHistory } from 'history';
import { initializeGoogleAnalytics } from './analytics';
import { CLICK_OUTPUT } from './components/Board/Board.constants';

const tagSelector = 'script[src^="https://www.googletagmanager.com/gtag/js"]';
const tags = () => document.querySelectorAll(tagSelector);
const originalGtag = window.gtag;

function start(url) {
  const history = createMemoryHistory({ initialEntries: [url] });
  initializeGoogleAnalytics(history);
  return history;
}

afterEach(() => {
  tags().forEach((script) => script.remove());
  window.gtag = originalGtag;
  delete window.dataLayer;
  jest.restoreAllMocks();
});

it('leaves loading the Google tag to the app', () => {
  const html = fs.readFileSync(
    path.join(__dirname, '../public/index.html'),
    'utf8'
  );
  expect(html).not.toContain('googletagmanager.com/gtag/js');
});

it.each(['/?utm_source=email', '/board/root', '/settings', '/login-signup'])(
  'starts analytics immediately on %s',
  (url) => {
    const history = start(url);
    history.push('/settings/language');
    expect(tags()).toHaveLength(1);
    expect(tags()[0].src).toContain('id=G-60S79265FY');
    expect(Array.from(window.dataLayer[1])).toEqual(['config', 'G-60S79265FY']);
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
  '/index.html#/login/google/callback?code=SECRET'
])('waits for a safe replacement of %s', (url) => {
  const history = start(url);
  expect(tags()).toHaveLength(0);
  expect(window.dataLayer).toBeUndefined();
  history.replace('/login-signup');
  expect(tags()).toHaveLength(1);
  history.replace('/board/root');
  expect(tags()).toHaveLength(1);
});

it('keeps analytics off if Back can return to a sensitive URL', () => {
  const history = start('/access/cafe/SECRET');
  history.push('/');
  history.replace('/board/root');
  history.goBack();
  expect(tags()).toHaveLength(0);
});

it('waits through replacements that still contain a token', () => {
  const history = start('/login/google/callback?code=SECRET');
  history.replace('/activate/SECRET');
  expect(tags()).toHaveLength(0);
  history.replace('/');
  expect(tags()).toHaveLength(1);
});

it('starts forwarding Redux events only after the sensitive entry is replaced', () => {
  jest.isolateModules(() => {
    const {
      default: middleware,
      initializeGoogleAnalytics
    } = require('./analytics');
    const history = createMemoryHistory({
      initialEntries: ['/activate/SECRET']
    });
    initializeGoogleAnalytics(history);
    const store = { getState: () => ({ app: { isConnected: true } }) };
    const next = jest.fn();
    const dispatch = middleware(store)(next);
    dispatch({ type: CLICK_OUTPUT });
    expect(next).toHaveBeenCalledTimes(1);
    expect(window.dataLayer).toBeUndefined();
    history.replace('/login-signup');
    dispatch({ type: CLICK_OUTPUT });
    expect(Array.from(window.dataLayer[window.dataLayer.length - 1])).toEqual([
      'event',
      'Click Output',
      expect.any(Object)
    ]);
    expect(next).toHaveBeenCalledTimes(2);
  });
});

it('keeps analytics off when the document referrer contains a token', () => {
  jest
    .spyOn(document, 'referrer', 'get')
    .mockReturnValue('https://app.cboard.io/%72eset/user/SECRET');
  const history = start('/');
  history.replace('/board/root');
  expect(tags()).toHaveLength(0);
});

it.each(['file:', 'app:'])('skips the web tag on %s', (protocol) => {
  const originalProtocol = window.location.protocol;
  try {
    window.location.protocol = protocol;
    start('/');
    expect(tags()).toHaveLength(0);
  } finally {
    window.location.protocol = originalProtocol;
  }
});

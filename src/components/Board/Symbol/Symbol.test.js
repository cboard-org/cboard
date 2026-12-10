import React from 'react';
import {
  act,
  fireEvent,
  render,
  screen,
  waitFor
} from '@testing-library/react';
import Symbol from './Symbol';
import { getCachedImage, putCachedImage } from '../../../idb/media/imageCache';

// IndexedDB open + get resolve over several macrotasks, not just microtasks.
// Only used before asserting that something did NOT happen.
const flush = () =>
  act(async () => await new Promise((resolve) => setTimeout(resolve, 50)));

// jsdom implements neither
let blobUrlCount = 0;
global.URL.createObjectURL = () => `blob:test/${++blobUrlCount}`;
global.URL.revokeObjectURL = () => {};

// The symbol image is decorative (alt="") and the only img on screen;
// hidden: true still finds it while it is visibility: hidden.
const queryImage = () => screen.queryByRole('img', { hidden: true });
const getImage = () => screen.getByRole('img', { hidden: true });

const setOnLine = (value) =>
  Object.defineProperty(window.navigator, 'onLine', {
    value,
    configurable: true
  });

afterEach(() => setOnLine(true));

it('renders the label', () => {
  render(<Symbol label="dummy label" type="p" labelpos="Below" />);
  expect(screen.getByText('dummy label')).toBeInTheDocument();
});

it('renders the image from its source path', () => {
  const img = 'path/to/img.svg';
  render(<Symbol label="dummy label" image={img} />);
  expect(getImage()).toHaveAttribute('src', img);
});

it('keeps the url on screen and reads nothing while the image loads', async () => {
  const img = 'https://globalsymbols.com/rendered.png';
  await putCachedImage({
    url: img,
    type: 'image/png',
    data: new ArrayBuffer(8)
  });
  global.fetch = jest.fn();

  render(<Symbol label="dummy label" image={img} />);
  fireEvent.load(getImage());
  await flush();

  // a stored copy exists, but swapping the painted url for it would only flicker
  expect(getImage()).toHaveAttribute('src', img);
  expect(global.fetch).not.toHaveBeenCalled();
});

it('caches remote images in IndexedDB when opted in', async () => {
  const img = 'https://globalsymbols.com/symbol.png';
  global.fetch = jest.fn().mockResolvedValue({
    ok: true,
    headers: { get: () => 'image/png' },
    arrayBuffer: async () => new ArrayBuffer(4)
  });

  const { unmount } = render(
    <Symbol label="dummy label" image={img} cacheRemoteImage />
  );
  fireEvent.load(getImage());

  await waitFor(() => expect(global.fetch).toHaveBeenCalledTimes(1));
  // caching happens off the render path: the painted url never changes
  expect(getImage()).toHaveAttribute('src', img);
  unmount();

  await waitFor(async () =>
    expect(await getCachedImage(img)).toMatchObject({
      url: img,
      type: 'image/png'
    })
  );
});

it('serves the cached copy when the image fails to load', async () => {
  const img = 'https://globalsymbols.com/offline.png';
  await putCachedImage({
    url: img,
    type: 'image/png',
    data: new ArrayBuffer(8)
  });
  global.fetch = jest.fn();

  render(<Symbol label="dummy label" image={img} />);
  expect(getImage()).toHaveAttribute('src', img);

  fireEvent.error(getImage());

  expect(await screen.findByRole('img')).toHaveAttribute(
    'src',
    expect.stringMatching(/^blob:/)
  );
  expect(global.fetch).not.toHaveBeenCalled();
});

it('takes a failed image off screen when nothing is stored', async () => {
  const img = 'https://globalsymbols.com/missing.png';
  global.fetch = jest.fn();

  render(<Symbol label="dummy label" image={img} />);
  fireEvent.error(getImage());
  await flush();

  expect(queryImage()).not.toBeInTheDocument();
});

it('does not hide an image that can reach the network', () => {
  const img = 'https://globalsymbols.com/online.png';

  render(<Symbol label="dummy label" image={img} />);

  expect(getImage()).toBeVisible();
});

it('hides a remote image offline until it loads', () => {
  const img = 'https://globalsymbols.com/offline-hit.png';
  setOnLine(false);

  render(<Symbol label="dummy label" image={img} />);
  expect(getImage()).toHaveAttribute('src', img);
  expect(getImage()).not.toBeVisible();

  fireEvent.load(getImage());

  expect(getImage()).toHaveAttribute('src', img);
  expect(getImage()).toBeVisible();
});

it('never shows a remote image offline that has to come from storage', async () => {
  const img = 'https://globalsymbols.com/offline-miss.png';
  await putCachedImage({
    url: img,
    type: 'image/png',
    data: new ArrayBuffer(8)
  });
  global.fetch = jest.fn();
  setOnLine(false);

  render(<Symbol label="dummy label" image={img} />);
  expect(getImage()).not.toBeVisible();

  fireEvent.error(getImage());

  // findByRole without hidden: true only matches once it is visible
  const image = await screen.findByRole('img');
  expect(image).toHaveAttribute('src', expect.stringMatching(/^blob:/));
  expect(image).toBeVisible();
});

it('takes a failed image off screen offline when nothing is stored', async () => {
  const img = 'https://globalsymbols.com/offline-broken.png';
  global.fetch = jest.fn();
  setOnLine(false);

  render(<Symbol label="dummy label" image={img} />);
  fireEvent.error(getImage());
  await flush();

  expect(queryImage()).not.toBeInTheDocument();
});

it('keeps a local image on screen while offline', () => {
  const img = '/symbols/mulberry/apple.svg';
  setOnLine(false);

  render(<Symbol label="dummy label" image={img} />);

  expect(getImage()).toHaveAttribute('src', img);
  expect(getImage()).toBeVisible();
});

it('does not cache remote images by default', async () => {
  const img = 'https://globalsymbols.com/suggestion.png';
  global.fetch = jest.fn();

  render(<Symbol label="dummy label" image={img} />);
  fireEvent.load(getImage());
  await flush();

  expect(global.fetch).not.toHaveBeenCalled();
  expect(await getCachedImage(img)).toBeUndefined();
  expect(getImage()).toHaveAttribute('src', img);
});

it('drops the cached copy as soon as the image prop changes', async () => {
  const cached = 'https://globalsymbols.com/first.png';
  const next = 'https://globalsymbols.com/second.png';
  await putCachedImage({
    url: cached,
    type: 'image/png',
    data: new ArrayBuffer(8)
  });
  global.fetch = jest.fn();

  const { rerender } = render(<Symbol label="dummy label" image={cached} />);
  fireEvent.error(getImage());
  expect(await screen.findByRole('img')).toHaveAttribute(
    'src',
    expect.stringMatching(/^blob:/)
  );

  rerender(<Symbol label="dummy label" image={next} />);
  expect(getImage()).toHaveAttribute('src', next);
});

it('does not cache captive portal responses', async () => {
  const img = 'https://globalsymbols.com/portal.png';
  global.fetch = jest.fn().mockResolvedValue({
    ok: true,
    headers: { get: () => 'text/html; charset=utf-8' },
    arrayBuffer: async () => new ArrayBuffer(4)
  });

  const { unmount } = render(
    <Symbol label="dummy label" image={img} cacheRemoteImage />
  );
  fireEvent.load(getImage());
  await flush();
  unmount();

  expect(global.fetch).toHaveBeenCalledTimes(1);
  expect(await getCachedImage(img)).toBeUndefined();
});

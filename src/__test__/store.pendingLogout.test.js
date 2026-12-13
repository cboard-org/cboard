import { LOGIN_SUCCESS } from '../components/Account/Login/Login.constants';
import { ADD_BOARDS } from '../components/Board/Board.constants';

// Real store, redux-persist and logout action. Only the IndexedDB layer is
// replaced, so its root read can be made to fail.

jest.mock('../api/api');

const mockIndexedDb = {
  data: {},
  failRootRead: false,
  failWrites: false,
  driver: 'asyncStorage'
};

jest.mock('localforage', () => ({
  __esModule: true,
  default: {
    config: jest.fn(),
    INDEXEDDB: 'asyncStorage',
    driver: () => mockIndexedDb.driver,
    getItem: (key) =>
      key === 'persist:root' && mockIndexedDb.failRootRead
        ? Promise.reject(new Error('IndexedDB read failed'))
        : Promise.resolve(
            key in mockIndexedDb.data ? mockIndexedDb.data[key] : null
          ),
    setItem: (key, value) => {
      if (mockIndexedDb.failWrites) {
        return Promise.reject(new Error('IndexedDB write failed'));
      }
      mockIndexedDb.data[key] = value;
      return Promise.resolve(value);
    },
    removeItem: (key) => {
      delete mockIndexedDb.data[key];
      return Promise.resolve();
    }
  }
}));

const MARKER = 'cboard_pending_logout';
const user = { id: 'u1', email: 'user@example.test', authToken: 'TOKEN' };

const launch = async ({ failRootRead = false } = {}) => {
  jest.resetModules();
  mockIndexedDb.failRootRead = failRootRead;
  const { default: configureStore } = require('../store');
  const { persistor, store } = configureStore();
  await new Promise((resolve) => {
    const done = () => persistor.getState().bootstrapped && resolve();
    persistor.subscribe(done);
    done();
  });
  await persistor.flush();
  return { persistor, store };
};

const profile = ({ loggedIn }) => {
  const reduce = require('../reducers').default();
  let state = reduce(undefined, { type: '@@INIT' });
  if (loggedIn) {
    state = reduce(state, { type: LOGIN_SUCCESS, payload: user });
  }
  state = reduce(state, {
    type: ADD_BOARDS,
    boards: [{ id: 'MY-BOARD', name: 'mine', tiles: [] }]
  });
  const serialized = { _persist: JSON.stringify({ version: 0 }) };
  Object.keys(state)
    .filter((key) => key !== 'language' && key !== '_persist')
    .forEach((key) => {
      serialized[key] = JSON.stringify(state[key]);
    });
  return JSON.stringify(serialized);
};

const isLoggedIn = (store) => Boolean(store.getState().app.userData.authToken);
const hasMyBoard = (store) =>
  store.getState().board.boards.some((board) => board.id === 'MY-BOARD');

const logIn = async ({ store, persistor }, payload) => {
  const { loginSuccess } = require('../components/Account/Login/Login.actions');
  await store.dispatch(loginSuccess(payload));
  await persistor.flush();
};

const logOut = async ({ store, persistor }) => {
  const { logout } = require('../components/Account/Login/Login.actions');
  await store.dispatch(logout());
  await persistor.flush();
};

beforeEach(() => {
  window.localStorage.clear();
  mockIndexedDb.data = {};
  mockIndexedDb.failWrites = false;
  mockIndexedDb.driver = 'asyncStorage';
  jest.spyOn(console, 'warn').mockImplementation(() => {});
  jest.spyOn(console, 'log').mockImplementation(() => {});
  jest.spyOn(console, 'error').mockImplementation(() => {});
});

afterEach(() => {
  jest.restoreAllMocks();
});

describe('logout in a session whose saved state could not be read', () => {
  it.each([
    ['only the legacy copy exists', false],
    ['legacy and IndexedDB copies exist', true]
  ])('stays logged out after restart when %s', async (_, dual) => {
    const saved = profile({ loggedIn: true });
    window.localStorage.setItem('persist:root', saved);
    if (dual) mockIndexedDb.data['persist:root'] = saved;

    const first = await launch({ failRootRead: true });
    expect(isLoggedIn(first.store)).toBe(true);
    await logOut(first);

    // The unread copies are left as they were.
    expect(window.localStorage.getItem('persist:root')).toBe(saved);
    expect(mockIndexedDb.data['persist:root']).toBe(dual ? saved : undefined);

    const second = await launch();
    expect(isLoggedIn(second.store)).toBe(false);
    expect(mockIndexedDb.data['persist:root']).not.toContain('TOKEN');

    // The marker goes once a launch reads the logged-out state.
    const third = await launch();
    expect(isLoggedIn(third.store)).toBe(false);
    expect(window.localStorage.getItem(MARKER)).toBeNull();
  });

  it('stays logged out when saving the repeated logout fails', async () => {
    window.localStorage.setItem('persist:root', profile({ loggedIn: true }));
    await logOut(await launch({ failRootRead: true }));

    // Healthy read, so the legacy copy migrates, but later writes fail.
    const second = await launch();
    mockIndexedDb.failWrites = true;
    second.store.dispatch({ type: 'ANY_CHANGE' });
    await second.persistor.flush();
    expect(isLoggedIn(second.store)).toBe(false);

    mockIndexedDb.failWrites = false;
    mockIndexedDb.data['persist:root'] = profile({ loggedIn: true });
    const third = await launch();
    expect(isLoggedIn(third.store)).toBe(false);
  });

  it('keeps the user logged in when they log in again in the same session', async () => {
    window.localStorage.setItem('persist:root', profile({ loggedIn: true }));

    const first = await launch({ failRootRead: true });
    await logOut(first);
    await logIn(first, user);
    expect(window.localStorage.getItem(MARKER)).toBeNull();

    const second = await launch();
    expect(isLoggedIn(second.store)).toBe(true);
    expect(hasMyBoard(second.store)).toBe(true);
  });

  it('still logs the user out when someone else logs in in the same session', async () => {
    window.localStorage.setItem('persist:root', profile({ loggedIn: true }));

    const first = await launch({ failRootRead: true });
    await logOut(first);
    await logIn(first, { id: 'u2', email: 'other@example.test' });
    expect(window.localStorage.getItem(MARKER)).toBe(user.id);

    const second = await launch();
    expect(isLoggedIn(second.store)).toBe(false);
  });

  it('keeps the marker when the next launch reads a fallback store', async () => {
    window.localStorage.setItem('persist:root', profile({ loggedIn: true }));
    await logOut(await launch({ failRootRead: true }));

    // IndexedDB fails to open: localForage serves an old guest state.
    mockIndexedDb.driver = 'localStorageWrapper';
    const fallbackData = { 'persist:root': profile({ loggedIn: false }) };
    const indexedDbData = mockIndexedDb.data;
    mockIndexedDb.data = fallbackData;
    await launch();
    expect(window.localStorage.getItem(MARKER)).toBe(user.id);

    mockIndexedDb.driver = 'asyncStorage';
    mockIndexedDb.data = indexedDbData;
    const third = await launch();
    expect(isLoggedIn(third.store)).toBe(false);
  });

  it('stays logged out when the next launch cannot read the state either', async () => {
    window.localStorage.setItem('persist:root', profile({ loggedIn: true }));

    await logOut(await launch({ failRootRead: true }));
    const second = await launch({ failRootRead: true });

    expect(isLoggedIn(second.store)).toBe(false);
    expect(window.localStorage.getItem(MARKER)).toBe(user.id);
  });

  it('does not log out a guest whose boards are read on the next launch', async () => {
    window.localStorage.setItem('persist:root', profile({ loggedIn: true }));
    mockIndexedDb.data['persist:root'] = profile({ loggedIn: false });

    await logOut(await launch({ failRootRead: true }));
    const second = await launch();

    expect(hasMyBoard(second.store)).toBe(true);
    expect(window.localStorage.getItem(MARKER)).toBeNull();
  });
});

it('leaves no marker after a logout that is saved normally', async () => {
  mockIndexedDb.data['persist:root'] = profile({ loggedIn: true });

  const first = await launch();
  await logOut(first);

  expect(window.localStorage.getItem(MARKER)).toBeNull();
  const second = await launch();
  expect(isLoggedIn(second.store)).toBe(false);
});

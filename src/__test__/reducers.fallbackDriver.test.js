import { IDBFactory } from 'fake-indexeddb';
import { ADD_BOARDS } from '../components/Board/Board.constants';

// Real localForage and redux-persist. While the app's IndexedDB database
// cannot be opened, localForage falls back to its localStorage driver.

const realOpen = Object.getOwnPropertyDescriptor(IDBFactory.prototype, 'open');
const failIndexedDbOpen = () => {
  IDBFactory.prototype.open = function (name, ...args) {
    if (name !== 'cboard') {
      return realOpen.value.call(this, name, ...args);
    }
    const request = { error: new Error('IndexedDB open failed') };
    setTimeout(() => request.onerror({ preventDefault() {} }), 0);
    return request;
  };
};
const restoreIndexedDbOpen = () =>
  Object.defineProperty(IDBFactory.prototype, 'open', realOpen);

const launch = async () => {
  jest.resetModules();
  const { createStore } = require('redux');
  const { persistStore } = require('redux-persist');
  const localForage = require('localforage');
  const createReducer = require('../reducers').default;
  const store = createStore(createReducer());
  let persistor;
  await new Promise((resolve) => {
    persistor = persistStore(store, null, resolve);
  });
  return { store, persistor, driver: localForage.driver() };
};

const legacyProfile = (padLength) => {
  const reduce = require('../reducers').default();
  const state = reduce(reduce(undefined, { type: '@@INIT' }), {
    type: ADD_BOARDS,
    boards: [
      { id: 'MY-BOARD', name: 'mine', tiles: [], pad: 'p'.repeat(padLength) }
    ]
  });
  const serialized = { _persist: JSON.stringify({ version: 0 }) };
  Object.keys(state)
    .filter((key) => key !== 'language' && key !== '_persist')
    .forEach((key) => {
      serialized[key] = JSON.stringify(state[key]);
    });
  return JSON.stringify(serialized);
};

const hasBoard = (store, id) =>
  store.getState().board.boards.some((board) => board.id === id);

beforeEach(() => {
  window.localStorage.clear();
  global.indexedDB = new IDBFactory();
  jest.spyOn(console, 'warn').mockImplementation(() => {});
  jest.spyOn(console, 'log').mockImplementation(() => {});
});

afterEach(() => {
  restoreIndexedDbOpen();
  jest.restoreAllMocks();
});

const addBoard = async ({ store, persistor }, id) => {
  store.dispatch({ type: ADD_BOARDS, boards: [{ id, name: id, tiles: [] }] });
  await persistor.flush();
};

describe.each([
  ['a small profile', 0],
  ['a 3 MB profile', 3000000]
])('%s that was not migrated yet', (_, padLength) => {
  beforeEach(() => {
    window.localStorage.setItem('persist:root', legacyProfile(padLength));
  });

  it('stays in localStorage, with its changes, while IndexedDB fails to open', async () => {
    failIndexedDbOpen();
    const first = await launch();
    await addBoard(first, 'FIRST-EDIT');

    expect(first.driver).toBe('localStorageWrapper');
    expect(hasBoard(first.store, 'MY-BOARD')).toBe(true);
    expect(window.localStorage.getItem('persist:root')).toContain('FIRST-EDIT');
    expect(
      window.localStorage.getItem('cboard/cboard_store/persist:root')
    ).toBeNull();

    const second = await launch();
    await addBoard(second, 'SECOND-EDIT');

    expect(second.driver).toBe('localStorageWrapper');
    expect(hasBoard(second.store, 'MY-BOARD')).toBe(true);
    expect(hasBoard(second.store, 'FIRST-EDIT')).toBe(true);
    expect(window.localStorage.getItem('persist:root')).toContain(
      'SECOND-EDIT'
    );
  });

  it('migrates, with its changes, once IndexedDB opens again', async () => {
    failIndexedDbOpen();
    await addBoard(await launch(), 'FIRST-EDIT');

    restoreIndexedDbOpen();
    const second = await launch();
    await second.persistor.flush();

    expect(second.driver).toBe('asyncStorage');
    expect(hasBoard(second.store, 'MY-BOARD')).toBe(true);
    expect(hasBoard(second.store, 'FIRST-EDIT')).toBe(true);
    expect(window.localStorage.getItem('persist:root')).toBeNull();

    const third = await launch();
    expect(hasBoard(third.store, 'MY-BOARD')).toBe(true);
    expect(hasBoard(third.store, 'FIRST-EDIT')).toBe(true);
  });
});

import { IDBFactory } from 'fake-indexeddb';
import { ADD_BOARDS } from '../components/Board/Board.constants';

// Real localForage and redux-persist. IndexedDB fails to open on the first
// launch, so localForage falls back to its localStorage driver.

const realOpen = Object.getOwnPropertyDescriptor(IDBFactory.prototype, 'open');
const failIndexedDbOpen = () => {
  IDBFactory.prototype.open = () => {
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

it.each([
  ['a small profile', 0],
  ['a 3 MB profile', 3000000]
])(
  'keeps %s that was not migrated yet when IndexedDB fails to open once',
  async (_, padLength) => {
    const legacy = legacyProfile(padLength);
    window.localStorage.setItem('persist:root', legacy);

    failIndexedDbOpen();
    const first = await launch();
    first.store.dispatch({
      type: ADD_BOARDS,
      boards: [{ id: 'EDIT', name: 'edit', tiles: [] }]
    });
    await first.persistor.flush();

    expect(first.driver).toBe('localStorageWrapper');
    expect(hasBoard(first.store, 'MY-BOARD')).toBe(true);
    expect(window.localStorage.getItem('persist:root')).toBe(legacy);
    expect(
      window.localStorage.getItem('cboard/cboard_store/persist:root')
    ).toBeNull();

    restoreIndexedDbOpen();
    const second = await launch();
    await second.persistor.flush();

    expect(second.driver).toBe('asyncStorage');
    expect(hasBoard(second.store, 'MY-BOARD')).toBe(true);
    expect(window.localStorage.getItem('persist:root')).toBeNull();
  }
);

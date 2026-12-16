import { createStore } from 'redux';
import { persistStore } from 'redux-persist';

jest.mock('localforage', () => {
  const data = {};
  const api = {
    __data: data,
    config: jest.fn(),
    getItem: (key) =>
      new Promise((resolve) =>
        setTimeout(
          () => resolve(key in data ? data[key] : null),
          key === 'persist:root' ? 6000 : 0
        )
      ),
    setItem: (key, value) => {
      data[key] = value;
      return Promise.resolve(value);
    },
    removeItem: (key) => {
      delete data[key];
      return Promise.resolve();
    }
  };
  return { __esModule: true, default: api };
});

const flush = async () => {
  for (let i = 0; i < 20; i++) await Promise.resolve();
};
const advance = async (ms) => {
  for (let t = 0; t < ms; t += 100) {
    jest.advanceTimersByTime(100);
    await flush();
  }
};

it('does not overwrite stored boards when the IndexedDB read takes 6s', async () => {
  jest.useFakeTimers();
  try {
    const localForage = require('localforage').default;
    localForage.__data['persist:root'] = JSON.stringify({
      board: JSON.stringify({
        boards: [{ id: 'REAL-BOARD', name: 'mine', tiles: [] }],
        syncMeta: {}
      }),
      _persist: JSON.stringify({ version: 1, rehydrated: true })
    });

    const createReducer = require('../reducers').default;
    const store = createStore(createReducer());
    persistStore(store);

    await advance(5500);
    expect(localForage.__data['persist:root']).toContain('REAL-BOARD');

    await advance(3000);
    expect(localForage.__data['persist:root']).toContain('REAL-BOARD');
    expect(
      store.getState().board.boards.some((b) => b.id === 'REAL-BOARD')
    ).toBe(true);
  } finally {
    jest.useRealTimers();
  }
});

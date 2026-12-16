import createReducer, {
  createMigratingStorage,
  boardMigrations,
  boardSyncTransform
} from '../reducers';
import {
  LOGIN_SUCCESS,
  LOGOUT
} from '../components/Account/Login/Login.constants';
import { ADD_BOARDS } from '../components/Board/Board.constants';
import { isLogged } from '../components/App/App.selectors';
import { appInsights } from '../appInsights';

describe('reducers', () => {
  it('should create Reducer', () => {
    const red = createReducer();
    expect(red).toBeDefined();
  });
});

describe('root reducer login and logout', () => {
  const reduce = createReducer();
  const initial = reduce(undefined, { type: '@@INIT' });
  const payload = { id: 'u1', authToken: 'tok' };

  it('is not logged in before any login', () => {
    expect(isLogged(initial)).toBe(false);
  });

  it('stores the user on LOGIN_SUCCESS', () => {
    const state = reduce(initial, { type: LOGIN_SUCCESS, payload });
    expect(isLogged(state)).toBe(true);
    expect(state.app.userData).toMatchObject(payload);
  });

  it('clears the user, local boards and syncMeta on LOGOUT', () => {
    let state = reduce(initial, { type: LOGIN_SUCCESS, payload });
    state = reduce(state, {
      type: ADD_BOARDS,
      boards: [{ id: 'local-board', tiles: [] }]
    });
    expect(state.board.syncMeta['local-board']).toBeDefined();

    state = reduce(state, { type: LOGOUT });
    expect(state.app.userData).toEqual({});
    expect(isLogged(state)).toBe(false);
    expect(state.board.boards).toEqual(initial.board.boards);
    expect(state.board.syncMeta).toEqual({});
  });
});

const createMockStorage = () => ({
  getItem: jest.fn(),
  setItem: jest.fn(),
  removeItem: jest.fn()
});

describe('createMigratingStorage', () => {
  let oldStorage, newStorage, storage;

  beforeEach(() => {
    oldStorage = createMockStorage();
    newStorage = createMockStorage();
    storage = createMigratingStorage(oldStorage, newStorage);
  });

  describe('getItem', () => {
    it('returns value from new storage when it exists, without touching old storage', async () => {
      newStorage.getItem.mockResolvedValue('new-data');

      const result = await storage.getItem('persist:root');

      expect(result).toBe('new-data');
      expect(oldStorage.getItem).not.toHaveBeenCalled();
      expect(oldStorage.removeItem).not.toHaveBeenCalled();
    });

    it('migrates from old to new storage when only old has the key', async () => {
      newStorage.getItem.mockResolvedValue(null);
      oldStorage.getItem.mockResolvedValue('legacy-data');
      newStorage.setItem.mockResolvedValue(undefined);
      oldStorage.removeItem.mockResolvedValue(undefined);

      const result = await storage.getItem('persist:root');

      expect(result).toBe('legacy-data');
      expect(newStorage.setItem).toHaveBeenCalledWith(
        'persist:root',
        'legacy-data'
      );
      expect(oldStorage.removeItem).toHaveBeenCalledWith('persist:root');
    });

    it('returns null when neither storage has the key', async () => {
      newStorage.getItem.mockResolvedValue(null);
      oldStorage.getItem.mockResolvedValue(null);

      const result = await storage.getItem('persist:root');

      expect(result).toBeNull();
    });

    it('falls back to old storage without migrating when new storage read fails', async () => {
      newStorage.getItem.mockRejectedValue(new Error('IndexedDB error'));
      oldStorage.getItem.mockResolvedValue('legacy-data');

      const result = await storage.getItem('persist:root');

      expect(result).toBe('legacy-data');
      expect(newStorage.setItem).not.toHaveBeenCalled();
      expect(oldStorage.removeItem).not.toHaveBeenCalled();
    });

    it('keeps both stored copies unchanged when the read failed', async () => {
      const stored = { new: 'indexeddb-boards', old: 'localstorage-boards' };
      newStorage.getItem.mockRejectedValue(new Error('IndexedDB error'));
      oldStorage.getItem.mockImplementation(() => Promise.resolve(stored.old));
      newStorage.setItem.mockImplementation((k, v) => {
        stored.new = v;
        return Promise.resolve();
      });
      oldStorage.removeItem.mockImplementation(() => {
        stored.old = null;
        return Promise.resolve();
      });

      await storage.getItem('persist:root');

      expect(stored).toEqual({
        new: 'indexeddb-boards',
        old: 'localstorage-boards'
      });
    });

    it('returns the old value and keeps it when the migration write never finishes', async () => {
      newStorage.getItem.mockResolvedValue(null);
      oldStorage.getItem.mockResolvedValue('legacy-data');
      newStorage.setItem.mockReturnValue(new Promise(() => {}));
      const blockedStorage = createMigratingStorage(oldStorage, newStorage, {
        readTimeoutMs: 20
      });

      expect(await blockedStorage.getItem('persist:root')).toBe('legacy-data');
      expect(newStorage.setItem).toHaveBeenCalledWith(
        'persist:root',
        'legacy-data'
      );
      expect(oldStorage.removeItem).not.toHaveBeenCalled();
    });

    it('returns old value but does not remove from old storage when migration write fails', async () => {
      newStorage.getItem.mockResolvedValue(null);
      oldStorage.getItem.mockResolvedValue('legacy-data');
      newStorage.setItem.mockRejectedValue(new Error('write failed'));

      const result = await storage.getItem('persist:root');

      expect(result).toBe('legacy-data');
      expect(oldStorage.removeItem).not.toHaveBeenCalled();
    });
  });

  describe('setItem', () => {
    it('delegates to new storage only', async () => {
      newStorage.setItem.mockResolvedValue(undefined);

      await storage.setItem('persist:root', 'data');

      expect(newStorage.setItem).toHaveBeenCalledWith('persist:root', 'data');
      expect(oldStorage.setItem).not.toHaveBeenCalled();
    });
  });

  describe('writes after a read that did not complete', () => {
    it('does not write over stored data when the read failed and nothing else was found', async () => {
      newStorage.getItem.mockRejectedValue(new Error('IndexedDB error'));
      oldStorage.getItem.mockResolvedValue(null);

      expect(await storage.getItem('persist:root')).toBeNull();
      await storage.setItem('persist:root', 'default-boards');

      expect(newStorage.setItem).not.toHaveBeenCalled();
    });

    it('does not write over stored data when the read is slower than the limit, even if it settles later', async () => {
      jest.useFakeTimers();
      try {
        let finishRead;
        newStorage.getItem.mockReturnValue(
          new Promise((resolve) => {
            finishRead = resolve;
          })
        );
        oldStorage.getItem.mockResolvedValue(null);
        const slowStorage = createMigratingStorage(oldStorage, newStorage, {
          readTimeoutMs: 1000
        });

        const read = slowStorage.getItem('persist:root');
        jest.advanceTimersByTime(1000);
        expect(await read).toBeNull();

        finishRead('real-boards');
        await Promise.resolve();
        await slowStorage.setItem('persist:root', 'default-boards');

        expect(newStorage.setItem).not.toHaveBeenCalled();
      } finally {
        jest.useRealTimers();
      }
    });

    it('only blocks the key whose read failed', async () => {
      newStorage.getItem.mockImplementation((key) =>
        key === 'persist:root'
          ? Promise.reject(new Error('IndexedDB error'))
          : Promise.resolve('lang')
      );
      oldStorage.getItem.mockResolvedValue(null);
      newStorage.setItem.mockResolvedValue(undefined);

      await storage.getItem('persist:root');
      await storage.getItem('persist:language');
      await storage.setItem('persist:root', 'x');
      await storage.setItem('persist:language', 'y');

      expect(newStorage.setItem).toHaveBeenCalledTimes(1);
      expect(newStorage.setItem).toHaveBeenCalledWith('persist:language', 'y');
    });

    it('writes normally when the read succeeded with nothing saved (first launch)', async () => {
      newStorage.getItem.mockResolvedValue(null);
      oldStorage.getItem.mockResolvedValue(null);
      newStorage.setItem.mockResolvedValue(undefined);

      await storage.getItem('persist:root');
      await storage.setItem('persist:root', 'data');

      expect(newStorage.setItem).toHaveBeenCalledWith('persist:root', 'data');
    });

    it('does not write over stored data when the IndexedDB read failed but legacy data was found', async () => {
      newStorage.getItem.mockRejectedValue(new Error('IndexedDB error'));
      oldStorage.getItem.mockResolvedValue('legacy-data');

      await storage.getItem('persist:root');
      await storage.setItem('persist:root', 'data');

      expect(newStorage.setItem).not.toHaveBeenCalled();
    });
  });

  describe('when the stored record is lost for good', () => {
    // A stored record that every read rejects with readError until a write
    // replaces it, like a Chromium record whose blob file is missing.
    const deadRecord = (readError) => {
      const record = { value: undefined, dead: true };
      newStorage.getItem.mockImplementation(() =>
        record.dead ? Promise.reject(readError) : Promise.resolve(record.value)
      );
      newStorage.setItem.mockImplementation((key, value) => {
        record.dead = false;
        record.value = value;
        return Promise.resolve();
      });
      oldStorage.getItem.mockResolvedValue(null);
      oldStorage.removeItem.mockResolvedValue(undefined);
    };

    const CHROME_159 =
      'Mozilla/5.0 (Macintosh; Intel Mac OS X 10_15_7) AppleWebKit/537.36 (KHTML, like Gecko) Chrome/159.0.0.0 Safari/537.36';
    const WEBVIEW_130 =
      'Mozilla/5.0 (Linux; Android 10; K; wv) AppleWebKit/537.36 (KHTML, like Gecko) Version/4.0 Chrome/130.0.6723.58 Mobile Safari/537.36';
    const WEBVIEW_129 =
      'Mozilla/5.0 (Linux; Android 10; K; wv) AppleWebKit/537.36 (KHTML, like Gecko) Version/4.0 Chrome/129.0.6668.100 Mobile Safari/537.36';
    const ELECTRON_14 =
      'Mozilla/5.0 (Windows NT 10.0; Win64; x64) AppleWebKit/537.36 (KHTML, like Gecko) Chrome/93.0.4577.82 Electron/14.2.9 Safari/537.36';
    const FIREFOX =
      'Mozilla/5.0 (X11; Linux x86_64; rv:120.0) Gecko/20100101 Firefox/120.0';
    const largeValueReadFailed = (name) =>
      new DOMException('Failed to read large IndexedDB value', name);

    let trackException, userAgent;
    beforeEach(() => {
      trackException = jest
        .spyOn(appInsights, 'trackException')
        .mockImplementation(() => {});
      userAgent = jest.spyOn(window.navigator, 'userAgent', 'get');
    });

    afterEach(() => {
      trackException.mockRestore();
      userAgent.mockRestore();
    });

    describe.each([
      [
        'NotReadableError from Chromium 132',
        new DOMException(
          'Data lost due to missing file. Affected record should be considered irrecoverable',
          'NotReadableError'
        ),
        CHROME_159
      ],
      [
        'NotFoundError from Chromium 130 and 131',
        largeValueReadFailed('NotFoundError'),
        WEBVIEW_130
      ],
      [
        'DataError from Chromium 129',
        largeValueReadFailed('DataError'),
        WEBVIEW_129
      ],
      [
        'DataError from Chromium 93 in the Windows app',
        largeValueReadFailed('DataError'),
        ELECTRON_14
      ]
    ])('as a %s', (_, readError, ua) => {
      beforeEach(() => {
        deadRecord(readError);
        userAgent.mockReturnValue(ua);
      });

      it('starts empty and saves over it, so the next launch reads the new data', async () => {
        expect(await storage.getItem('persist:root')).toBeNull();
        await storage.setItem('persist:root', 'new-boards');

        expect(newStorage.setItem).toHaveBeenCalledWith(
          'persist:root',
          'new-boards'
        );
        const nextLaunch = createMigratingStorage(oldStorage, newStorage);
        expect(await nextLaunch.getItem('persist:root')).toBe('new-boards');
      });

      it('migrates a leftover localStorage copy over it', async () => {
        oldStorage.getItem.mockResolvedValue('legacy-boards');

        expect(await storage.getItem('persist:root')).toBe('legacy-boards');

        expect(newStorage.setItem).toHaveBeenCalledWith(
          'persist:root',
          'legacy-boards'
        );
        expect(oldStorage.removeItem).toHaveBeenCalledWith('persist:root');
      });

      it('reports the read failure as lost', async () => {
        await storage.getItem('persist:root');

        expect(trackException).toHaveBeenCalledWith({
          exception: readError,
          properties: {
            key: 'persist:root',
            step: 'indexeddb_read',
            lost: 'true'
          }
        });
      });
    });

    it.each([
      [
        'the large-value DataError on Chromium 130',
        () => Promise.reject(largeValueReadFailed('DataError')),
        WEBVIEW_130
      ],
      [
        'the large-value DataError when the Chromium version is unknown',
        () => Promise.reject(largeValueReadFailed('DataError')),
        FIREFOX
      ],
      [
        'the large-value UnknownError from Chromium 132',
        () => Promise.reject(largeValueReadFailed('UnknownError')),
        CHROME_159
      ],
      [
        'a NotFoundError with another message',
        () =>
          Promise.reject(
            new DOMException(
              "Failed to execute 'objectStore' on 'IDBTransaction': The specified object store was not found.",
              'NotFoundError'
            )
          ),
        CHROME_159
      ],
      [
        'a DataError with another message',
        () =>
          Promise.reject(
            new DOMException(
              "Failed to execute 'get' on 'IDBObjectStore': No key or key range specified.",
              'DataError'
            )
          ),
        ELECTRON_14
      ],
      [
        'a generic Error',
        () => Promise.reject(new Error('IndexedDB error')),
        CHROME_159
      ],
      ['a timeout', () => new Promise(() => {}), CHROME_159]
    ])(
      'still skips writes and reports not lost after %s',
      async (_, read, ua) => {
        userAgent.mockReturnValue(ua);
        newStorage.getItem.mockImplementation(read);
        oldStorage.getItem.mockResolvedValue(null);
        const timedStorage = createMigratingStorage(oldStorage, newStorage, {
          readTimeoutMs: 20
        });

        expect(await timedStorage.getItem('persist:root')).toBeNull();
        await timedStorage.setItem('persist:root', 'default-boards');

        expect(newStorage.setItem).not.toHaveBeenCalled();
        expect(trackException).toHaveBeenCalledWith(
          expect.objectContaining({
            properties: {
              key: 'persist:root',
              step: 'indexeddb_read',
              lost: 'false'
            }
          })
        );
      }
    );
  });

  describe('when localForage is on a fallback driver', () => {
    beforeEach(() => {
      newStorage.driver = jest.fn(() => 'localStorageWrapper');
      newStorage.getItem.mockResolvedValue(null);
    });

    it('returns the old data without migrating or removing it', async () => {
      oldStorage.getItem.mockResolvedValue('legacy-data');

      const result = await storage.getItem('persist:root');

      expect(result).toBe('legacy-data');
      expect(newStorage.setItem).not.toHaveBeenCalled();
      expect(oldStorage.removeItem).not.toHaveBeenCalled();
    });

    it('keeps saving that key to old storage', async () => {
      oldStorage.getItem.mockResolvedValue('legacy-data');
      oldStorage.setItem.mockResolvedValue(undefined);

      await storage.getItem('persist:root');
      await storage.setItem('persist:root', 'data');

      expect(oldStorage.setItem).toHaveBeenCalledWith('persist:root', 'data');
      expect(newStorage.setItem).not.toHaveBeenCalled();
    });

    it('removes that key from old storage', async () => {
      oldStorage.getItem.mockResolvedValue('legacy-data');
      oldStorage.removeItem.mockResolvedValue(undefined);

      await storage.getItem('persist:root');
      await storage.removeItem('persist:root');

      expect(oldStorage.removeItem).toHaveBeenCalledWith('persist:root');
      expect(newStorage.removeItem).not.toHaveBeenCalled();
    });

    it('only keeps the keys that had old data in old storage', async () => {
      oldStorage.getItem.mockImplementation((key) =>
        Promise.resolve(key === 'persist:root' ? 'legacy-data' : null)
      );
      newStorage.setItem.mockResolvedValue(undefined);

      await storage.getItem('persist:root');
      await storage.getItem('persist:language');
      await storage.setItem('persist:language', 'data');

      expect(newStorage.setItem).toHaveBeenCalledWith(
        'persist:language',
        'data'
      );
      expect(oldStorage.setItem).not.toHaveBeenCalled();
    });

    it('does not save when the read failed, even with old data', async () => {
      newStorage.getItem.mockRejectedValue(new Error('read failed'));
      oldStorage.getItem.mockResolvedValue('legacy-data');

      await storage.getItem('persist:root');
      await storage.setItem('persist:root', 'data');

      expect(oldStorage.setItem).not.toHaveBeenCalled();
      expect(newStorage.setItem).not.toHaveBeenCalled();
    });
  });

  it('migrates when localForage is on the IndexedDB driver', async () => {
    newStorage.driver = jest.fn(() => 'asyncStorage');
    newStorage.getItem.mockResolvedValue(null);
    oldStorage.getItem.mockResolvedValue('legacy-data');
    newStorage.setItem.mockResolvedValue(undefined);
    oldStorage.removeItem.mockResolvedValue(undefined);

    await storage.getItem('persist:root');
    await storage.setItem('persist:root', 'data');

    expect(newStorage.setItem).toHaveBeenCalledWith(
      'persist:root',
      'legacy-data'
    );
    expect(oldStorage.removeItem).toHaveBeenCalledWith('persist:root');
    expect(newStorage.setItem).toHaveBeenLastCalledWith('persist:root', 'data');
    expect(oldStorage.setItem).not.toHaveBeenCalled();
  });

  describe('removeItem', () => {
    it('delegates to new storage only', async () => {
      newStorage.removeItem.mockResolvedValue(undefined);

      await storage.removeItem('persist:root');

      expect(newStorage.removeItem).toHaveBeenCalledWith('persist:root');
      expect(oldStorage.removeItem).not.toHaveBeenCalled();
    });
  });
});

describe('boardSyncTransform', () => {
  it('clears in-flight flags without losing pending board changes on rehydrate', () => {
    const persistedBoard = {
      isSyncing: true,
      isFetching: true,
      isSaving: true,
      boards: [{ id: 'board-1' }],
      syncMeta: { 'board-1': { status: 'PENDING' } }
    };

    const result = boardSyncTransform.out(persistedBoard, 'board');

    expect(result).toEqual({
      ...persistedBoard,
      isSyncing: false,
      isFetching: false,
      isSaving: false
    });
    expect(result.boards).toBe(persistedBoard.boards);
    expect(result.syncMeta).toBe(persistedBoard.syncMeta);
  });

  it('leaves other state slices untouched on rehydrate', () => {
    const persistedApp = { userData: { id: 'user-1' } };

    const result = boardSyncTransform.out(persistedApp, 'app');

    expect(result).toBe(persistedApp);
  });

  it('persists board state unchanged on write', () => {
    const boardState = { isSyncing: true, boards: [] };

    const result = boardSyncTransform.in(boardState, 'board');

    expect(result).toBe(boardState);
  });
});

describe('boardMigrations', () => {
  describe('migration 1 – syncMeta default', () => {
    it('defaults syncMeta to {} when missing from persisted state', () => {
      const state = {
        board: {
          boards: [{ id: 'board-1' }]
        }
      };

      const result = boardMigrations[1](state);

      expect(result.board.syncMeta).toEqual({});
      expect(result.board.boards).toEqual([{ id: 'board-1' }]);
    });

    it('preserves existing syncMeta when present', () => {
      const existingSyncMeta = {
        'board-1': { status: 'PENDING', isDeleted: false }
      };
      const state = {
        board: {
          boards: [{ id: 'board-1' }],
          syncMeta: existingSyncMeta
        }
      };

      const result = boardMigrations[1](state);

      expect(result.board.syncMeta).toEqual(existingSyncMeta);
    });

    it('defaults syncMeta to {} when board state is undefined', () => {
      const state = {};

      const result = boardMigrations[1](state);

      expect(result.board.syncMeta).toEqual({});
    });
  });
});

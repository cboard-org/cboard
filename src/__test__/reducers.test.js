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
import { DEFAULT_BOARDS } from '../helpers';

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
  getItem: rs.fn(),
  setItem: rs.fn(),
  removeItem: rs.fn()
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

    it('logs a failed save and still rejects', async () => {
      const logError = rs.spyOn(console, 'error').mockImplementation(() => {});
      const quotaError = new DOMException('Full', 'QuotaExceededError');
      newStorage.setItem.mockRejectedValue(quotaError);

      await expect(storage.setItem('persist:root', 'data')).rejects.toBe(
        quotaError
      );

      expect(logError).toHaveBeenCalledTimes(1);
      expect(logError).toHaveBeenCalledWith(
        'Cboard: saving persist:root failed',
        quotaError
      );
      logError.mockRestore();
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
      rs.useFakeTimers();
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
        rs.advanceTimersByTime(1000);
        expect(await read).toBeNull();

        finishRead('real-boards');
        await Promise.resolve();
        await slowStorage.setItem('persist:root', 'default-boards');

        expect(newStorage.setItem).not.toHaveBeenCalled();
      } finally {
        rs.useRealTimers();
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
    const largeValueReadFailed = (name) =>
      new DOMException('Failed to read large IndexedDB value', name);

    let trackException;
    beforeEach(() => {
      trackException = rs
        .spyOn(appInsights, 'trackException')
        .mockImplementation(() => {});
      oldStorage.getItem.mockResolvedValue(null);
    });

    afterEach(() => {
      trackException.mockRestore();
    });

    it.each([
      [
        'NotReadableError from Chromium 132',
        new DOMException(
          'Data lost due to missing file. Affected record should be considered irrecoverable',
          'NotReadableError'
        )
      ],
      [
        'NotFoundError from Chromium 130 and 131',
        largeValueReadFailed('NotFoundError')
      ],
      [
        'DataError from older Chromium (the Windows app)',
        largeValueReadFailed('DataError')
      ]
    ])('treats a %s as empty and saves over it', async (_, readError) => {
      newStorage.getItem.mockRejectedValue(readError);

      expect(await storage.getItem('persist:root')).toBeNull();
      await storage.setItem('persist:root', 'new-boards');

      expect(newStorage.setItem).toHaveBeenCalledWith(
        'persist:root',
        'new-boards'
      );
      expect(trackException).toHaveBeenCalledWith({
        exception: readError,
        properties: {
          key: 'persist:root',
          step: 'indexeddb_read',
          lost: 'true'
        }
      });
    });

    it('migrates a leftover localStorage copy over it', async () => {
      newStorage.getItem.mockRejectedValue(largeValueReadFailed('DataError'));
      oldStorage.getItem.mockResolvedValue('legacy-boards');
      newStorage.setItem.mockResolvedValue(undefined);
      oldStorage.removeItem.mockResolvedValue(undefined);

      expect(await storage.getItem('persist:root')).toBe('legacy-boards');

      expect(newStorage.setItem).toHaveBeenCalledWith(
        'persist:root',
        'legacy-boards'
      );
      expect(oldStorage.removeItem).toHaveBeenCalledWith('persist:root');
    });

    it.each([
      [
        'the transient UnknownError from Chromium 132',
        largeValueReadFailed('UnknownError')
      ],
      [
        'a DataError with another message',
        new DOMException(
          "Failed to execute 'get' on 'IDBObjectStore': No key or key range specified.",
          'DataError'
        )
      ]
    ])('still skips writes after %s', async (_, readError) => {
      newStorage.getItem.mockRejectedValue(readError);

      expect(await storage.getItem('persist:root')).toBeNull();
      await storage.setItem('persist:root', 'default-boards');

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
    });
  });

  describe('when localForage is on a fallback driver', () => {
    beforeEach(() => {
      newStorage.driver = rs.fn(() => 'localStorageWrapper');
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

    it('logs a failed save to old storage and still rejects', async () => {
      const logError = rs.spyOn(console, 'error').mockImplementation(() => {});
      const quotaError = new DOMException('Full', 'QuotaExceededError');
      oldStorage.getItem.mockResolvedValue('legacy-data');
      oldStorage.setItem.mockRejectedValue(quotaError);
      await storage.getItem('persist:root');

      await expect(storage.setItem('persist:root', 'data')).rejects.toBe(
        quotaError
      );

      expect(logError).toHaveBeenCalledWith(
        'Cboard: saving persist:root failed',
        quotaError
      );
      logError.mockRestore();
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
    newStorage.driver = rs.fn(() => 'asyncStorage');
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
  it('adds only the picSeePal set in migration 0', () => {
    const saved = { id: 'saved' };

    const { board } = boardMigrations[0]({ board: { boards: [saved] } });

    expect(board.boards).toEqual([saved, ...DEFAULT_BOARDS.picSeePal]);
  });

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

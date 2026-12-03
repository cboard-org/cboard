import createReducer, {
  createMigratingStorage,
  boardMigrations,
  boardSyncTransform
} from '../reducers';

describe('reducers', () => {
  it('should create Reducer', () => {
    const red = createReducer();
    expect(red).toBeDefined();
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

    it('falls back to old storage when new storage read fails', async () => {
      newStorage.getItem.mockRejectedValue(new Error('IndexedDB error'));
      oldStorage.getItem.mockResolvedValue('legacy-data');
      newStorage.setItem.mockResolvedValue(undefined);
      oldStorage.removeItem.mockResolvedValue(undefined);

      const result = await storage.getItem('persist:root');

      expect(result).toBe('legacy-data');
      expect(newStorage.setItem).toHaveBeenCalledWith(
        'persist:root',
        'legacy-data'
      );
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
  it('resets a persisted isSyncing flag on rehydrate', () => {
    const persistedBoard = {
      isSyncing: true,
      boards: [{ id: 'board-1' }],
      syncMeta: { 'board-1': { status: 'SYNCED' } }
    };

    const result = boardSyncTransform.out(persistedBoard, 'board');

    expect(result.isSyncing).toBe(false);
    expect(result.boards).toEqual(persistedBoard.boards);
    expect(result.syncMeta).toEqual(persistedBoard.syncMeta);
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

  describe('migration 0 – picSeePal json removed', () => {
    it('returns the persisted state unchanged', () => {
      const state = {
        board: {
          boards: [{ id: 'root' }, { id: 'jjmlUcQs19' }]
        }
      };

      expect(boardMigrations[0](state)).toBe(state);
    });
  });

  describe('migration 2 – annotate saved starter pack ids', () => {
    it('records Universal Core ids that are already stored, including the root', () => {
      const boards = [
        { id: 'root', name: 'classic' },
        { id: 'jjmlUcQs19', name: 'core' },
        { id: 'bMmp7j1Iof', name: 'people' },
        { id: 'not-a-pack' }
      ];
      const state = { board: { boards, syncMeta: {} } };

      const result = boardMigrations[2](state);

      expect(result.board.boards).toBe(boards);
      expect(result.board.starterPacks.picSeePal).toEqual({
        key: 'picSeePal',
        version: 1,
        boardIds: ['jjmlUcQs19', 'bMmp7j1Iof'],
        rootBoardId: 'jjmlUcQs19'
      });
      expect(result.board.starterPackCatalog).toEqual([]);
    });

    it('does not invent boards that are not saved', () => {
      const boards = [{ id: 'root' }];
      const state = { board: { boards } };

      const result = boardMigrations[2](state);

      expect(result.board.boards).toEqual(boards);
      expect(result.board.starterPacks.picSeePal).toBeUndefined();
    });

    it('keeps a version that was already recorded', () => {
      const boards = [{ id: 'jjmlUcQs19' }];
      const state = {
        board: {
          boards,
          starterPacks: {
            picSeePal: {
              key: 'picSeePal',
              version: 4,
              boardIds: ['jjmlUcQs19'],
              rootBoardId: 'jjmlUcQs19'
            }
          }
        }
      };

      const result = boardMigrations[2](state);

      expect(result.board.starterPacks.picSeePal.version).toBe(4);
      expect(result.board.boards).toBe(boards);
    });
  });
});

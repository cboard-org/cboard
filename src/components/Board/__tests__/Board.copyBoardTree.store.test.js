import { createStore, combineReducers, applyMiddleware } from 'redux';
import thunk from 'redux-thunk';
import API from '../../../api/api';
import boardReducer from '../Board.reducer';
import communicatorReducer from '../../Communicator/Communicator.reducer';
import { SYNC_STATUS } from '../Board.constants';
import {
  copyBoardTree,
  getApiObjects,
  syncBoards,
  getLatestBoard
} from '../Board.actions';
import { sortGrid } from '../../FixedGrid/utils';

rs.mock('../../../api/api', () => ({
  __esModule: true,
  default: {
    getBoard: rs.fn(),
    getBoardsSync: rs.fn(),
    getBoardsByIds: rs.fn(),
    getCommunicators: rs.fn(),
    createBoard: rs.fn(),
    updateBoard: rs.fn(),
    updateCommunicator: rs.fn(),
    createCommunicator: rs.fn(),
    uploadBoardLocalMedia: rs.fn()
  }
}));

rs.mock('../../../appInsights', () => ({
  appInsights: { trackEvent: rs.fn(), trackException: rs.fn() }
}));

const intl = { formatMessage: ({ id }) => `t:${id}` };
const me = { email: 'me@cboard.io', name: 'Me' };
const serverId = (n) => `5f1a2b3c4d5e6f7a8b${n.toString(16).padStart(6, '0')}`;
const clone = (value) => JSON.parse(JSON.stringify(value));

function deepFreeze(value) {
  if (!value || typeof value !== 'object') return value;
  Object.freeze(value);
  Object.keys(value).forEach((key) => {
    deepFreeze(value[key]);
  });
  return value;
}

function httpError(status, message = `HTTP ${status}`) {
  return Object.assign(new Error(message), { response: { status } });
}

function createFakeServer({ rejectNullTilesOnUpdate = false } = {}) {
  const boards = new Map();
  let nextId = 0;

  API.createBoard.mockImplementation(async (board) => {
    const id = serverId(++nextId);
    const saved = { ...clone(board), id, lastEdited: '2026-12-21T00:00:00Z' };
    boards.set(id, saved);
    return clone(saved);
  });

  API.updateBoard.mockImplementation(async (board) => {
    if (
      rejectNullTilesOnUpdate &&
      Array.isArray(board.tiles) &&
      board.tiles.some((tile) => tile == null)
    ) {
      throw httpError(500, 'Null tile rejected on update');
    }
    if (!boards.has(board.id)) {
      throw httpError(404, 'Not found');
    }
    const saved = { ...clone(board), lastEdited: '2026-12-21T00:00:01Z' };
    boards.set(board.id, saved);
    return clone(saved);
  });

  API.uploadBoardLocalMedia.mockImplementation(async (board) => ({
    board,
    hadFailure: false
  }));
  API.getBoardsSync.mockImplementation(async () => ({
    data: Array.from(boards.values()).map(({ id, lastEdited }) => ({
      id,
      lastEdited
    }))
  }));
  API.getBoardsByIds.mockImplementation(async (ids = []) => ({
    data: ids
      .map((id) => boards.get(id))
      .filter(Boolean)
      .map(clone)
  }));
  API.getCommunicators.mockImplementation(async () => ({
    data: []
  }));
  API.updateCommunicator.mockImplementation(async (comm) => clone(comm));
  API.createCommunicator.mockImplementation(async (comm) => clone(comm));

  return { boards };
}

function createRealStore({
  boards = [],
  syncMeta = {},
  userData = {},
  communicator = {
    id: 'comm1',
    email: userData.email || 'guest@cboard.io',
    rootBoard: 'root',
    boards: ['root']
  }
} = {}) {
  const reducer = combineReducers({
    board: boardReducer,
    communicator: communicatorReducer,
    app: (state = { userData }) => state,
    language: (state = { lang: 'en-US' }) => state
  });
  const initial = reducer(undefined, { type: '@@init' });
  return createStore(
    reducer,
    {
      ...initial,
      board: {
        ...initial.board,
        boards,
        syncMeta: clone(syncMeta)
      },
      communicator: {
        ...initial.communicator,
        communicators: [clone(communicator)],
        activeCommunicatorId: communicator.id
      }
    },
    applyMiddleware(thunk)
  );
}

describe('copyBoardTree against real reducers', () => {
  afterEach(() => {
    rs.restoreAllMocks();
    rs.clearAllMocks();
  });

  it('does not mutate frozen source fixtures or store boards across nested trees and back-links', async () => {
    const child = deepFreeze({
      id: 'child',
      name: 'Child',
      tiles: [
        { id: 't-back', loadBoard: 'root' },
        { id: 't-self', loadBoard: 'child' },
        { id: 't-linked', loadBoard: 'shared', linkedBoard: true }
      ]
    });
    const root = deepFreeze({
      id: 'root',
      name: 'Root',
      tiles: [{ id: 't-child', loadBoard: 'child' }]
    });
    const existingParent = deepFreeze({
      id: 'existing-parent',
      name: 'Existing Parent',
      tiles: [{ id: 't-existing', loadBoard: 'root' }]
    });
    const deletedBoard = deepFreeze({
      id: 'deleted-board',
      name: 'Deleted',
      tiles: [{ id: 't-del', loadBoard: 'root' }]
    });

    API.getBoard.mockImplementation(async (id) => {
      if (id === 'child') return child;
      if (id === 'root') return root;
      throw httpError(404);
    });

    const store = createRealStore({
      boards: [existingParent, deletedBoard],
      syncMeta: {
        'deleted-board': { status: SYNC_STATUS.PENDING, isDeleted: true }
      }
    });

    const copiedRoot = await store.dispatch(copyBoardTree(root, intl));

    const state = store.getState();
    const copiedChild = state.board.boards.find(
      (b) => b.name === 'Child' && b.id !== 'child'
    );
    expect(copiedChild).toBeDefined();
    expect(copiedRoot.tiles[0].loadBoard).toBe(copiedChild.id);
    expect(copiedRoot.tiles).not.toBe(root.tiles);
    expect(copiedChild.tiles[0].loadBoard).toBe(copiedRoot.id);
    expect(copiedChild.tiles[1].loadBoard).toBe(copiedChild.id);
    expect(copiedChild.tiles[2].loadBoard).toBe('shared');

    const untouchedParent = state.board.boards.find(
      (b) => b.id === 'existing-parent'
    );
    expect(untouchedParent.tiles[0].loadBoard).toBe('root');
    expect(untouchedParent.tiles).toBe(existingParent.tiles);
    expect(state.board.syncMeta['existing-parent']).toBeUndefined();

    const untouchedDeleted = state.board.boards.find(
      (b) => b.id === 'deleted-board'
    );
    expect(untouchedDeleted.tiles[0].loadBoard).toBe('root');
  });

  it('keeps the first Community copy independent when copying the same board twice as a guest', async () => {
    const publicChild = deepFreeze({
      id: 'pub-child',
      name: 'Animals',
      isPublic: true,
      tiles: [{ id: 't-dog', label: 'Dog' }]
    });
    const publicRoot = deepFreeze({
      id: 'pub-root',
      name: 'Community Root',
      isPublic: true,
      tiles: [{ id: 't-folder', loadBoard: 'pub-child' }]
    });

    API.getBoard.mockImplementation(async (id) => {
      if (id === 'pub-child') return publicChild;
      throw httpError(404);
    });

    const store = createRealStore();

    const firstCopy = await store.dispatch(copyBoardTree(publicRoot, intl));
    const secondCopy = await store.dispatch(copyBoardTree(publicRoot, intl));

    expect(firstCopy.id).not.toBe(secondCopy.id);
    const storedFirst = store
      .getState()
      .board.boards.find((b) => b.id === firstCopy.id);
    const storedSecond = store
      .getState()
      .board.boards.find((b) => b.id === secondCopy.id);

    const firstChildId = storedFirst.tiles[0].loadBoard;
    const secondChildId = storedSecond.tiles[0].loadBoard;
    expect(firstChildId).not.toBe('pub-child');
    expect(secondChildId).not.toBe('pub-child');
    expect(firstChildId).not.toBe(secondChildId);
    expect(publicRoot.tiles[0].loadBoard).toBe('pub-child');
  });

  it('creates an intact child board on the server for both copies when copying twice while logged in', async () => {
    const server = createFakeServer();

    const publicChild = {
      id: 'pub-child',
      name: 'Animals',
      isPublic: true,
      tiles: [{ id: 't-dog', label: 'Dog' }]
    };
    const publicRoot = {
      id: 'pub-root',
      name: 'Community Root',
      isPublic: true,
      tiles: [{ id: 't-folder', label: 'Animals', loadBoard: 'pub-child' }]
    };

    API.getBoard.mockImplementation(async (id) => {
      if (id === 'pub-child') return clone(publicChild);
      if (server.boards.has(id)) return clone(server.boards.get(id));
      throw httpError(404);
    });

    const store = createRealStore({
      userData: me,
      communicator: {
        id: 'comm1',
        email: me.email,
        rootBoard: 'home',
        boards: ['home']
      }
    });

    const firstCopy = await store.dispatch(copyBoardTree(publicRoot, intl));
    const secondCopy = await store.dispatch(copyBoardTree(publicRoot, intl));

    expect(firstCopy.id).toBe(serverId(1));
    expect(secondCopy.id).toBe(serverId(3));

    const firstServerRoot = server.boards.get(firstCopy.id);
    const secondServerRoot = server.boards.get(secondCopy.id);
    const firstServerChild = server.boards.get(
      firstServerRoot.tiles[0].loadBoard
    );
    const secondServerChild = server.boards.get(
      secondServerRoot.tiles[0].loadBoard
    );

    expect(firstServerChild).toBeDefined();
    expect(secondServerChild).toBeDefined();
    expect(firstServerChild.id).toBe(serverId(2));
    expect(secondServerChild.id).toBe(serverId(4));
    expect(firstServerChild.tiles).toEqual([{ id: 't-dog', label: 'Dog' }]);
    expect(secondServerChild.tiles).toEqual([{ id: 't-dog', label: 'Dog' }]);
    expect(publicRoot.tiles[0].loadBoard).toBe('pub-child');
  });

  it('handles local fallback when copying a store board without sharing tiles and marks the copy pending sync', async () => {
    const ownChild = deepFreeze({
      id: 'own-child',
      name: 'Own Child',
      tiles: [{ id: 't-c', label: 'Hi' }]
    });
    const ownRoot = deepFreeze({
      id: 'own-root',
      name: 'Own Root',
      tiles: [{ id: 't-f', loadBoard: 'own-child' }]
    });

    API.getBoard.mockRejectedValue(httpError(404));

    const store = createRealStore({ boards: [ownRoot, ownChild] });

    const copied = await store.dispatch(copyBoardTree(ownRoot, intl));

    const state = store.getState();
    const copiedChild = state.board.boards.find(
      (b) => b.name === 'Own Child' && b.id !== 'own-child'
    );
    expect(copiedChild).toBeDefined();
    expect(copied.tiles[0].loadBoard).toBe(copiedChild.id);
    expect(copied.tiles).not.toBe(ownRoot.tiles);
    expect(state.board.syncMeta[copied.id]?.status).toBe(SYNC_STATUS.PENDING);
    expect(state.board.syncMeta[copiedChild.id]?.status).toBe(
      SYNC_STATUS.PENDING
    );
  });

  it('normalizes missing and null tiles while keeping fixed-grid positions intact', async () => {
    const child = deepFreeze({
      id: 'child-norm',
      name: 'Child Norm',
      tiles: undefined
    });
    const fixedRoot = deepFreeze({
      id: 'fixed-root',
      name: 'Fixed Root',
      isFixed: true,
      grid: {
        rows: 2,
        columns: 2,
        order: [
          ['t1', null],
          [null, 't2']
        ]
      },
      tiles: [
        { id: 't1', label: 'One' },
        null,
        { id: 't2', label: 'Two', loadBoard: 'child-norm' },
        undefined
      ]
    });

    API.getBoard.mockImplementation(async (id) => {
      if (id === 'child-norm') return child;
      throw httpError(404);
    });

    const store = createRealStore();

    const copied = await store.dispatch(copyBoardTree(fixedRoot, intl));

    expect(copied.tiles).toHaveLength(2);
    expect(copied.tiles.every((t) => t != null)).toBe(true);
    expect(copied.grid).toEqual(fixedRoot.grid);
    expect(copied.grid).not.toBe(fixedRoot.grid);
    expect(copied.grid.order).not.toBe(fixedRoot.grid.order);

    const copiedChild = store
      .getState()
      .board.boards.find((b) => b.name === 'Child Norm');
    expect(copiedChild.tiles).toEqual([]);
    expect(copied.tiles[1].loadBoard).toBe(copiedChild.id);

    const sorted = sortGrid({
      columns: copied.grid.columns,
      rows: copied.grid.rows,
      order: copied.grid.order,
      items: copied.tiles
    });
    expect(sorted[0][0].id).toBe('t1');
    expect(sorted[0][1]).toBeUndefined();
    expect(sorted[1][0]).toBeUndefined();
    expect(sorted[1][1].id).toBe('t2');
  });

  it('ignores null tiles in visible store boards and in CREATE_API_BOARD_SUCCESS when logged in', async () => {
    const server = createFakeServer({ rejectNullTilesOnUpdate: true });

    const remoteChild = deepFreeze({
      id: 'pub-c',
      name: 'Remote Child',
      tiles: [{ id: 'tc', label: 'Child' }]
    });
    const remoteRoot = deepFreeze({
      id: 'pub-r',
      name: 'Remote Root',
      tiles: [null, { id: 'tr', label: 'Folder', loadBoard: 'pub-c' }]
    });
    const localBoardWithNull = deepFreeze({
      id: 'local-null',
      name: 'Local With Null',
      tiles: [null, { id: 'tl', loadBoard: 'pub-r' }]
    });

    API.getBoard.mockImplementation(async (id) => {
      if (id === 'pub-c') return remoteChild;
      throw httpError(404);
    });

    const store = createRealStore({
      boards: [localBoardWithNull],
      userData: me,
      communicator: {
        id: 'comm1',
        email: me.email,
        rootBoard: 'local-null',
        boards: ['local-null']
      }
    });

    const copied = await store.dispatch(copyBoardTree(remoteRoot, intl));

    expect(copied.id).toBe(serverId(1));
    expect(copied.tiles).toHaveLength(1);
    expect(copied.tiles[0].loadBoard).toBe(serverId(2));

    expect(server.boards.get(serverId(1)).tiles).toEqual([
      { id: 'tr', label: 'Folder', loadBoard: serverId(2) }
    ]);
    expect(server.boards.get(serverId(2)).id).toBe(serverId(2));

    const untouchedLocal = store
      .getState()
      .board.boards.find((b) => b.id === 'local-null');
    expect(untouchedLocal.tiles[1].loadBoard).toBe('pub-r');
    expect(server.boards.has('local-null')).toBe(false);
  });

  it('uploads rewritten back-links and self-links when logged in and returns final server ids', async () => {
    const server = createFakeServer();

    const child = deepFreeze({
      id: 'orig-child',
      name: 'Child',
      tiles: [
        { id: 't-back', loadBoard: 'orig-root' },
        { id: 't-self', loadBoard: 'orig-child' }
      ]
    });
    const root = deepFreeze({
      id: 'orig-root',
      name: 'Root',
      tiles: [{ id: 't-child', loadBoard: 'orig-child' }]
    });

    API.getBoard.mockImplementation(async (id) => {
      if (id === 'orig-child') return child;
      if (id === 'orig-root') return root;
      throw new Error('Network error');
    });

    const store = createRealStore({
      userData: me,
      communicator: {
        id: 'comm1',
        email: me.email,
        rootBoard: 'orig-root',
        boards: ['orig-root']
      }
    });

    const copied = await store.dispatch(copyBoardTree(root, intl));

    expect(copied.id).toBe(serverId(1));
    expect(copied.tiles[0].loadBoard).toBe(serverId(2));

    const serverRoot = server.boards.get(serverId(1));
    const serverChild = server.boards.get(serverId(2));
    expect(serverRoot.tiles[0].loadBoard).toBe(serverId(2));
    expect(serverChild.tiles[0].loadBoard).toBe(serverId(1));

    // In the Redux store, CREATE_API_BOARD_SUCCESS updates both back-link and self-link to server ids
    const storedChild = store
      .getState()
      .board.boards.find((b) => b.id === serverId(2));
    expect(storedChild.tiles[0].loadBoard).toBe(serverId(1));
    expect(storedChild.tiles[1].loadBoard).toBe(serverId(2));

    // Verify API.createBoard for child received the rewritten back-link to serverId(1)
    expect(API.createBoard.mock.calls[1][0].tiles[0].loadBoard).toBe(
      serverId(1)
    );
  });

  it('keeps the user Home and local boards unchanged when copying a public board', async () => {
    const publicChild = deepFreeze({
      id: 'pub-child',
      name: 'Public Child',
      isPublic: true,
      tiles: [{ id: 't-back', loadBoard: 'pub-root' }]
    });
    const publicRoot = deepFreeze({
      id: 'pub-root',
      name: 'Public Root',
      isPublic: true,
      tiles: [{ id: 't-child', loadBoard: 'pub-child' }]
    });
    const home = deepFreeze({
      id: 'home',
      name: 'Home',
      tiles: [{ id: 't-home-pub', loadBoard: 'pub-root' }]
    });
    const localBoard = deepFreeze({
      id: 'local-other',
      name: 'Local Other',
      tiles: [{ id: 't-other-pub', loadBoard: 'pub-child' }]
    });

    API.getBoard.mockImplementation(async (id) => {
      if (id === 'pub-child') return publicChild;
      throw httpError(404);
    });

    const store = createRealStore({
      boards: [home, localBoard],
      communicator: {
        id: 'comm1',
        email: 'guest@cboard.io',
        rootBoard: 'home',
        boards: ['home']
      }
    });

    const copiedRoot = await store.dispatch(copyBoardTree(publicRoot, intl));

    const state = store.getState();
    const copiedChild = state.board.boards.find(
      (b) => b.name === 'Public Child' && b.id !== 'pub-child'
    );
    expect(copiedChild).toBeDefined();
    expect(copiedRoot.tiles[0].loadBoard).toBe(copiedChild.id);
    expect(copiedChild.tiles[0].loadBoard).toBe(copiedRoot.id);

    const storedHome = state.board.boards.find((b) => b.id === 'home');
    const storedLocal = state.board.boards.find((b) => b.id === 'local-other');
    expect(storedHome).toBe(home);
    expect(storedHome.tiles[0].loadBoard).toBe('pub-root');
    expect(storedLocal).toBe(localBoard);
    expect(storedLocal.tiles[0].loadBoard).toBe('pub-child');
    expect(state.board.syncMeta.home).toBeUndefined();
    expect(state.board.syncMeta['local-other']).toBeUndefined();

    expect(state.communicator.communicators[0].boards).toEqual([
      'home',
      copiedRoot.id
    ]);
  });

  it('clones a board tree without adding to communicator or repointing originals', async () => {
    const server = createFakeServer();

    const ownChild = deepFreeze({
      id: 'own-child',
      name: 'Drinks',
      email: me.email,
      tiles: [{ id: 't-back', loadBoard: 'own-root' }]
    });
    const ownRoot = deepFreeze({
      id: 'own-root',
      name: 'Food',
      email: me.email,
      tiles: [{ id: 't-child', loadBoard: 'own-child' }]
    });
    const home = deepFreeze({
      id: 'home',
      name: 'Home',
      email: me.email,
      tiles: [{ id: 't-food', loadBoard: 'own-root' }]
    });

    API.getBoard.mockImplementation(async (id) => {
      if (id === 'own-child') return clone(ownChild);
      if (server.boards.has(id)) return clone(server.boards.get(id));
      throw httpError(404);
    });

    const store = createRealStore({
      boards: [home, ownRoot, ownChild],
      userData: me,
      communicator: {
        id: 'comm1',
        email: me.email,
        rootBoard: 'home',
        boards: ['home', 'own-root']
      }
    });

    const clonedRoot = await store.dispatch(
      copyBoardTree(ownRoot, intl, {
        addToCommunicator: false,
        formatClonedName: (name) => `Copy of ${name}`
      })
    );

    const state = store.getState();
    expect(clonedRoot.id).toBe(serverId(1));
    expect(clonedRoot.name).toBe('Copy of Food');
    const clonedChild = state.board.boards.find((b) => b.id === serverId(2));
    expect(clonedChild).toBeDefined();
    expect(clonedChild.name).toBe('Drinks');
    expect(clonedRoot.tiles[0].loadBoard).toBe(clonedChild.id);
    expect(clonedChild.tiles[0].loadBoard).toBe(clonedRoot.id);

    expect(state.communicator.communicators[0].boards).toEqual([
      'home',
      'own-root'
    ]);
    expect(state.board.boards.find((b) => b.id === 'home')).toBe(home);
    expect(state.board.boards.find((b) => b.id === 'own-root')).toBe(ownRoot);
    expect(state.board.boards.find((b) => b.id === 'own-child')).toBe(ownChild);
  });

  it.each([
    ['createCommunicator', 'comm1', () => API.createCommunicator],
    ['updateCommunicator', serverId(99), () => API.updateCommunicator]
  ])(
    'rewrites copied folder tiles when %s fails once after parent board creation',
    async (_, commId, getCommMethod) => {
      const server = createFakeServer();
      getCommMethod().mockRejectedValueOnce(httpError(500, 'Comm failed'));

      const child = deepFreeze({
        id: 'orig-child',
        name: 'Child',
        email: me.email,
        tiles: [{ id: 't-dog', label: 'Dog' }]
      });
      const root = deepFreeze({
        id: 'orig-root',
        name: 'Root',
        email: me.email,
        tiles: [{ id: 't-folder', label: 'Child', loadBoard: 'orig-child' }]
      });

      API.getBoard.mockImplementation(async (id) => {
        if (id === 'orig-child') return clone(child);
        if (server.boards.has(id)) return clone(server.boards.get(id));
        throw httpError(404);
      });

      const store = createRealStore({
        boards: [root, child],
        userData: me,
        communicator: {
          id: commId,
          email: me.email,
          rootBoard: 'orig-root',
          boards: ['orig-root']
        }
      });

      const copiedRoot = await store.dispatch(
        copyBoardTree(root, intl, {
          addToCommunicator: false,
          formatClonedName: (name) => `Copy of ${name}`
        })
      );

      expect(copiedRoot.id).toBe(serverId(1));
      expect(copiedRoot.tiles[0].loadBoard).toBe(serverId(2));
      expect(server.boards.get(serverId(1)).tiles[0].loadBoard).toBe(
        serverId(2)
      );
      expect(server.boards.get(serverId(2)).name).toBe('Child');
      expect(
        store.getState().board.boards.find((b) => b.id === 'orig-root')
      ).toBe(root);
    }
  );

  it('rewrites both folder tiles when createBoard rejects once for the parent and succeeds later in the copy', async () => {
    const server = createFakeServer();
    const defaultCreateBoard = API.createBoard.getMockImplementation();
    let failedParentOnce = false;
    API.createBoard.mockImplementation(async (board) => {
      if (!failedParentOnce && board.name === 'Copy of Parent') {
        failedParentOnce = true;
        throw httpError(500, 'Parent create failed once');
      }
      return defaultCreateBoard(board);
    });

    const sub1 = deepFreeze({
      id: 'sub-1',
      name: 'Sub 1',
      email: me.email,
      tiles: [{ id: 't-1', label: 'One' }]
    });
    const sub2 = deepFreeze({
      id: 'sub-2',
      name: 'Sub 2',
      email: me.email,
      tiles: [{ id: 't-2', label: 'Two' }]
    });
    const parent = deepFreeze({
      id: 'orig-parent',
      name: 'Parent',
      email: me.email,
      tiles: [
        { id: 't-f1', label: 'Sub 1', loadBoard: 'sub-1' },
        { id: 't-f2', label: 'Sub 2', loadBoard: 'sub-2' }
      ]
    });

    API.getBoard.mockImplementation(async (id) => {
      if (id === 'sub-1') return clone(sub1);
      if (id === 'sub-2') return clone(sub2);
      if (server.boards.has(id)) return clone(server.boards.get(id));
      throw httpError(404);
    });

    const store = createRealStore({
      boards: [parent, sub1, sub2],
      userData: me,
      communicator: {
        id: 'comm1',
        email: me.email,
        rootBoard: 'orig-parent',
        boards: ['orig-parent']
      }
    });

    const clonedParent = await store.dispatch(
      copyBoardTree(parent, intl, {
        addToCommunicator: false,
        formatClonedName: (name) => `Copy of ${name}`
      })
    );

    const clonedSub1 = Array.from(server.boards.values()).find(
      (b) => b.name === 'Sub 1'
    );
    const clonedSub2 = Array.from(server.boards.values()).find(
      (b) => b.name === 'Sub 2'
    );
    expect(clonedSub1).toBeDefined();
    expect(clonedSub2).toBeDefined();
    expect(clonedParent.id).not.toBe('orig-parent');
    expect(clonedParent.tiles[0].loadBoard).toBe(clonedSub1.id);
    expect(clonedParent.tiles[1].loadBoard).toBe(clonedSub2.id);

    const serverParent = server.boards.get(clonedParent.id);
    expect(serverParent).toBeDefined();
    expect(serverParent.tiles[0].loadBoard).toBe(clonedSub1.id);
    expect(serverParent.tiles[1].loadBoard).toBe(clonedSub2.id);
    expect(
      store.getState().board.boards.find((b) => b.id === 'orig-parent')
    ).toBe(parent);
  });

  it('keeps copied folder tiles linked when an independent syncBoards creates the parent mid-clone', async () => {
    const server = createFakeServer();
    const defaultCreateBoard = API.createBoard.getMockImplementation();
    let failedParentOnce = false;
    let releaseChildCreate;
    let notifyChildCreateHeld;
    const childCreateHeld = new Promise((resolve) => {
      notifyChildCreateHeld = resolve;
    });
    let heldChildOnce = false;
    API.createBoard.mockImplementation(async (board) => {
      if (!failedParentOnce && board.name === 'Copy of Parent') {
        failedParentOnce = true;
        throw httpError(503, 'Parent create failed with 503');
      }
      if (!heldChildOnce && board.name === 'Child') {
        heldChildOnce = true;
        notifyChildCreateHeld();
        await new Promise((resolve) => {
          releaseChildCreate = resolve;
        });
      }
      return defaultCreateBoard(board);
    });

    const origChild = deepFreeze({
      id: serverId(101),
      name: 'Child',
      email: me.email,
      lastEdited: '2026-12-21T00:00:00Z',
      tiles: [{ id: 't-dog', label: 'Dog' }]
    });
    const origParent = deepFreeze({
      id: serverId(100),
      name: 'Parent',
      email: me.email,
      lastEdited: '2026-12-21T00:00:00Z',
      tiles: [{ id: 't-folder', label: 'Child', loadBoard: origChild.id }]
    });
    server.boards.set(origParent.id, clone(origParent));
    server.boards.set(origChild.id, clone(origChild));

    API.getBoard.mockImplementation(async (id) => {
      if (id === origChild.id) return clone(origChild);
      if (server.boards.has(id)) return clone(server.boards.get(id));
      throw httpError(404);
    });

    const store = createRealStore({
      boards: [origParent, origChild],
      syncMeta: {
        [origParent.id]: { status: SYNC_STATUS.SYNCED },
        [origChild.id]: { status: SYNC_STATUS.SYNCED }
      },
      userData: me,
      communicator: {
        id: serverId(99),
        email: me.email,
        rootBoard: origParent.id,
        boards: [origParent.id, origChild.id]
      }
    });

    const clonePromise = store.dispatch(
      copyBoardTree(origParent, intl, {
        addToCommunicator: false,
        formatClonedName: (name) => `Copy of ${name}`
      })
    );

    await childCreateHeld;

    const initialManifest = [origParent, origChild].map(
      ({ id, lastEdited }) => ({
        id,
        lastEdited
      })
    );
    await store.dispatch(syncBoards(initialManifest));

    releaseChildCreate();
    const clonedParent = await clonePromise;

    const updatedManifest = Array.from(server.boards.values()).map(
      ({ id, lastEdited }) => ({ id, lastEdited })
    );
    await store.dispatch(syncBoards(updatedManifest));

    const clonedChild = Array.from(server.boards.values()).find(
      (b) => b.name === 'Child' && b.id !== origChild.id
    );
    expect(clonedChild).toBeDefined();
    expect(clonedParent.id).toBe(serverId(1));
    expect(clonedParent.tiles[0].loadBoard).toBe(clonedChild.id);

    const serverClonedParent = server.boards.get(clonedParent.id);
    expect(serverClonedParent).toBeDefined();
    expect(serverClonedParent.tiles[0].loadBoard).toBe(clonedChild.id);
    expect(
      store.getState().board.boards.find((b) => b.id === origParent.id)
    ).toBe(origParent);
  });

  it('does not create a duplicate parent when getApiObjects runs while createBoard for a clone is pending', async () => {
    const server = createFakeServer();
    const defaultCreateBoard = API.createBoard.getMockImplementation();

    const origChild = deepFreeze({
      id: serverId(101),
      name: 'Child',
      email: me.email,
      lastEdited: '2026-12-21T00:00:00Z',
      tiles: [{ id: 't-dog', label: 'Dog' }]
    });
    const origParent = deepFreeze({
      id: serverId(100),
      name: 'Parent',
      email: me.email,
      lastEdited: '2026-12-21T00:00:00Z',
      tiles: [{ id: 't-folder', label: 'Child', loadBoard: origChild.id }]
    });
    const offlineBoard = deepFreeze({
      id: 'offline-1',
      name: 'Offline Board',
      email: me.email,
      lastEdited: '2026-12-21T00:00:00Z',
      tiles: [{ id: 't-off', label: 'Off' }]
    });
    server.boards.set(origParent.id, clone(origParent));
    server.boards.set(origChild.id, clone(origChild));

    let releaseParentCreate;
    let notifyParentCreateStarted;
    const parentCreateStarted = new Promise((resolve) => {
      notifyParentCreateStarted = resolve;
    });
    let heldParentOnce = false;
    API.createBoard.mockImplementation(async (board) => {
      if (!heldParentOnce && board.name === 'Copy of Parent') {
        heldParentOnce = true;
        notifyParentCreateStarted();
        await new Promise((resolve) => {
          releaseParentCreate = resolve;
        });
      }
      return defaultCreateBoard(board);
    });

    API.getBoard.mockImplementation(async (id) => {
      if (id === origChild.id) return clone(origChild);
      if (server.boards.has(id)) return clone(server.boards.get(id));
      throw httpError(404);
    });

    const store = createRealStore({
      boards: [origParent, origChild, offlineBoard],
      syncMeta: {
        [origParent.id]: { status: SYNC_STATUS.SYNCED },
        [origChild.id]: { status: SYNC_STATUS.SYNCED },
        [offlineBoard.id]: { status: SYNC_STATUS.PENDING }
      },
      userData: me,
      communicator: {
        id: serverId(99),
        email: me.email,
        rootBoard: origParent.id,
        boards: [origParent.id, origChild.id]
      }
    });

    const clonePromise = store.dispatch(
      copyBoardTree(origParent, intl, {
        addToCommunicator: false,
        formatClonedName: (name) => `Copy of ${name}`
      })
    );

    await parentCreateStarted;

    // Independent sync while Copy of Parent's POST /board is still in flight
    await store.dispatch(getApiObjects('manual'));

    // Unrelated offline board was pushed; Copy of Parent was NOT posted a second time
    const uploadedOffline = Array.from(server.boards.values()).find(
      (b) => b.name === 'Offline Board'
    );
    expect(uploadedOffline).toBeDefined();
    expect(
      Array.from(server.boards.values()).filter(
        (b) => b.name === 'Copy of Parent'
      )
    ).toHaveLength(0);

    releaseParentCreate();
    const clonedParent = await clonePromise;
    await store.dispatch(getApiObjects('manual'));

    const clonedParentsOnServer = Array.from(server.boards.values()).filter(
      (b) => b.name === 'Copy of Parent'
    );
    const clonedChildrenOnServer = Array.from(server.boards.values()).filter(
      (b) => b.name === 'Child' && b.id !== origChild.id
    );
    expect(clonedParentsOnServer).toHaveLength(1);
    expect(clonedChildrenOnServer).toHaveLength(1);

    const clonedChild = clonedChildrenOnServer[0];
    expect(clonedParent.id).toBe(clonedParentsOnServer[0].id);
    expect(clonedParent.tiles[0].loadBoard).toBe(clonedChild.id);
    expect(clonedParentsOnServer[0].tiles[0].loadBoard).toBe(clonedChild.id);

    const reduxParents = store
      .getState()
      .board.boards.filter((b) => b.name === 'Copy of Parent');
    expect(reduxParents).toHaveLength(1);
    expect(reduxParents[0].tiles[0].loadBoard).toBe(clonedChild.id);
  });

  it('keeps two simultaneous clones isolated when getApiObjects runs while both parent creates are pending', async () => {
    const server = createFakeServer();
    const defaultCreateBoard = API.createBoard.getMockImplementation();

    const origChild = deepFreeze({
      id: serverId(101),
      name: 'Child',
      email: me.email,
      lastEdited: '2026-12-21T00:00:00Z',
      tiles: [{ id: 't-dog', label: 'Dog' }]
    });
    const origParent = deepFreeze({
      id: serverId(100),
      name: 'Parent',
      email: me.email,
      lastEdited: '2026-12-21T00:00:00Z',
      tiles: [{ id: 't-folder', label: 'Child', loadBoard: origChild.id }]
    });
    server.boards.set(origParent.id, clone(origParent));
    server.boards.set(origChild.id, clone(origChild));

    const parentCreateResolvers = [];
    let notifyBothStarted;
    const bothStarted = new Promise((resolve) => {
      notifyBothStarted = resolve;
    });
    API.createBoard.mockImplementation(async (board) => {
      if (board.name === 'Copy of Parent') {
        await new Promise((resolve) => {
          parentCreateResolvers.push(resolve);
          if (parentCreateResolvers.length === 2) {
            notifyBothStarted();
          }
        });
      }
      return defaultCreateBoard(board);
    });

    API.getBoard.mockImplementation(async (id) => {
      if (id === origChild.id) return clone(origChild);
      if (server.boards.has(id)) return clone(server.boards.get(id));
      throw httpError(404);
    });

    const store = createRealStore({
      boards: [origParent, origChild],
      syncMeta: {
        [origParent.id]: { status: SYNC_STATUS.SYNCED },
        [origChild.id]: { status: SYNC_STATUS.SYNCED }
      },
      userData: me,
      communicator: {
        id: serverId(99),
        email: me.email,
        rootBoard: origParent.id,
        boards: [origParent.id, origChild.id]
      }
    });

    const cloneOpts = {
      addToCommunicator: false,
      formatClonedName: (name) => `Copy of ${name}`
    };
    const p1 = store.dispatch(copyBoardTree(origParent, intl, cloneOpts));
    const p2 = store.dispatch(copyBoardTree(origParent, intl, cloneOpts));

    await bothStarted;
    await store.dispatch(getApiObjects('manual'));

    parentCreateResolvers.forEach((resolve) => resolve());
    const [cloned1, cloned2] = await Promise.all([p1, p2]);
    await store.dispatch(getApiObjects('manual'));

    const clonedParents = Array.from(server.boards.values()).filter(
      (b) => b.name === 'Copy of Parent'
    );
    const clonedChildren = Array.from(server.boards.values()).filter(
      (b) => b.name === 'Child' && b.id !== origChild.id
    );
    expect(clonedParents).toHaveLength(2);
    expect(clonedChildren).toHaveLength(2);
    expect(cloned1.id).not.toBe(cloned2.id);
    expect(cloned1.tiles[0].loadBoard).not.toBe(origChild.id);
    expect(cloned2.tiles[0].loadBoard).not.toBe(origChild.id);
    expect(cloned1.tiles[0].loadBoard).not.toBe(cloned2.tiles[0].loadBoard);
    expect(server.boards.get(cloned1.id).tiles[0].loadBoard).toBe(
      cloned1.tiles[0].loadBoard
    );
    expect(server.boards.get(cloned2.id).tiles[0].loadBoard).toBe(
      cloned2.tiles[0].loadBoard
    );
  });

  it('keeps both folders linked when sync uploads the second unuploaded sub-board while API.getBoard is loading the first', async () => {
    const server = createFakeServer();

    const sub1 = deepFreeze({
      id: serverId(101),
      name: 'Sub 1',
      email: me.email,
      lastEdited: '2026-12-21T00:00:00Z',
      tiles: [{ id: 't-1', label: 'One' }]
    });
    const localSub2 = deepFreeze({
      id: 'loc-sub-2',
      name: 'Sub 2',
      email: me.email,
      tiles: [{ id: 't-2', label: 'Two' }]
    });
    const parent = deepFreeze({
      id: serverId(100),
      name: 'Parent',
      email: me.email,
      lastEdited: '2026-12-21T00:00:00Z',
      tiles: [
        { id: 't-f1', label: 'Sub 1', loadBoard: sub1.id },
        { id: 't-f2', label: 'Sub 2', loadBoard: localSub2.id }
      ]
    });
    server.boards.set(parent.id, clone(parent));
    server.boards.set(sub1.id, clone(sub1));

    let releaseFirstGet;
    let notifyFirstGetHeld;
    const firstGetHeld = new Promise((resolve) => {
      notifyFirstGetHeld = resolve;
    });
    let heldSub1Once = false;
    API.getBoard.mockImplementation((id) => {
      if (id === sub1.id && !heldSub1Once) {
        heldSub1Once = true;
        notifyFirstGetHeld();
        return new Promise((resolve) => {
          releaseFirstGet = () => resolve(clone(sub1));
        });
      }
      if (id === sub1.id) return Promise.resolve(clone(sub1));
      if (server.boards.has(id)) {
        return Promise.resolve(clone(server.boards.get(id)));
      }
      return Promise.reject(httpError(404));
    });

    const store = createRealStore({
      boards: [parent, sub1, localSub2],
      syncMeta: {
        [parent.id]: { status: SYNC_STATUS.SYNCED },
        [sub1.id]: { status: SYNC_STATUS.SYNCED },
        [localSub2.id]: { status: SYNC_STATUS.PENDING }
      },
      userData: me,
      communicator: {
        id: serverId(99),
        email: me.email,
        rootBoard: parent.id,
        boards: [parent.id, sub1.id, localSub2.id]
      }
    });

    const clonePromise = store.dispatch(
      copyBoardTree(parent, intl, {
        addToCommunicator: false,
        formatClonedName: (name) => `Copy of ${name}`
      })
    );

    await firstGetHeld;
    await store.dispatch(getApiObjects('manual'));
    releaseFirstGet();

    const clonedParent = await clonePromise;
    await store.dispatch(getApiObjects('manual'));

    const allBoards = Array.from(server.boards.values());
    const clonedParents = allBoards.filter((b) => b.name === 'Copy of Parent');
    const clonedSub1 = allBoards.find(
      (b) => b.name === 'Sub 1' && b.id !== sub1.id
    );
    const serverOrigParent = server.boards.get(parent.id);
    const origSub2ServerId = serverOrigParent.tiles[1].loadBoard;
    const clonedSub2 = allBoards.find(
      (b) => b.name === 'Sub 2' && b.id !== origSub2ServerId
    );
    expect(clonedParents).toHaveLength(1);
    expect(clonedSub1).toBeDefined();
    expect(clonedSub2).toBeDefined();

    expect(clonedParent.tiles[0].loadBoard).toBe(clonedSub1.id);
    expect(clonedParent.tiles[1].loadBoard).toBe(clonedSub2.id);
    expect(clonedParents[0].tiles[0].loadBoard).toBe(clonedSub1.id);
    expect(clonedParents[0].tiles[1].loadBoard).toBe(clonedSub2.id);
  });

  it('repairs the second folder to its cloned sub-board after reloading during the first sub-board upload', async () => {
    const server = createFakeServer();
    const defaultCreateBoard = API.createBoard.getMockImplementation();

    const sub1 = deepFreeze({
      id: serverId(101),
      name: 'Sub 1',
      email: me.email,
      lastEdited: '2026-12-21T00:00:00Z',
      tiles: [{ id: 't-1', label: 'One' }]
    });
    const sub2 = deepFreeze({
      id: serverId(102),
      name: 'Sub 2',
      email: me.email,
      lastEdited: '2026-12-21T00:00:00Z',
      tiles: [{ id: 't-2', label: 'Two' }]
    });
    const parent = deepFreeze({
      id: serverId(100),
      name: 'Parent',
      email: me.email,
      lastEdited: '2026-12-21T00:00:00Z',
      tiles: [
        { id: 't-f1', label: 'Sub 1', loadBoard: sub1.id },
        { id: 't-f2', label: 'Sub 2', loadBoard: sub2.id }
      ]
    });
    server.boards.set(parent.id, clone(parent));
    server.boards.set(sub1.id, clone(sub1));
    server.boards.set(sub2.id, clone(sub2));

    let rejectSub1Upload;
    let notifySub1Started;
    const sub1Started = new Promise((resolve) => {
      notifySub1Started = resolve;
    });
    let abortPreReload = false;
    API.createBoard.mockImplementation((board) => {
      if (abortPreReload) {
        return Promise.reject(httpError(503, 'Aborted on reload'));
      }
      if (board.name === 'Sub 1') {
        abortPreReload = true;
        notifySub1Started();
        return new Promise((_, reject) => {
          rejectSub1Upload = reject;
        });
      }
      return defaultCreateBoard(board);
    });

    API.getBoard.mockImplementation(async (id) => {
      if (id === sub1.id) return clone(sub1);
      if (id === sub2.id) return clone(sub2);
      if (server.boards.has(id)) return clone(server.boards.get(id));
      throw httpError(404);
    });

    const storeBeforeReload = createRealStore({
      boards: [parent, sub1, sub2],
      syncMeta: {
        [parent.id]: { status: SYNC_STATUS.SYNCED },
        [sub1.id]: { status: SYNC_STATUS.SYNCED },
        [sub2.id]: { status: SYNC_STATUS.SYNCED }
      },
      userData: me,
      communicator: {
        id: serverId(99),
        email: me.email,
        rootBoard: parent.id,
        boards: [parent.id, sub1.id, sub2.id]
      }
    });

    const clonePromise = storeBeforeReload.dispatch(
      copyBoardTree(parent, intl, {
        addToCommunicator: false,
        formatClonedName: (name) => `Copy of ${name}`
      })
    );

    // Halt at the first sub-board's upload to simulate a page reload mid-clone
    await sub1Started;
    const persisted = clone(storeBeforeReload.getState().board);
    const persistedCopyParent = persisted.boards.find(
      (b) => b.name === 'Copy of Parent'
    );
    expect(persistedCopyParent.tiles[0].loadBoard).not.toBe(sub1.id);
    expect(persistedCopyParent.tiles[1].loadBoard).not.toBe(sub2.id);

    // Drain the pre-reload copy without touching the server, then sync in a fresh store
    rejectSub1Upload(httpError(503, 'Aborted on reload'));
    await clonePromise;

    API.createBoard.mockImplementation(defaultCreateBoard);
    const storeAfterReload = createRealStore({
      boards: persisted.boards,
      syncMeta: persisted.syncMeta,
      userData: me,
      communicator: {
        id: serverId(99),
        email: me.email,
        rootBoard: parent.id,
        boards: [parent.id, sub1.id, sub2.id]
      }
    });

    await storeAfterReload.dispatch(getApiObjects('manual'));

    const allBoards = Array.from(server.boards.values());
    const clonedParent = allBoards.find((b) => b.name === 'Copy of Parent');
    const clonedSub1 = allBoards.find(
      (b) => b.name === 'Sub 1' && b.id !== sub1.id
    );
    const clonedSub2 = allBoards.find(
      (b) => b.name === 'Sub 2' && b.id !== sub2.id
    );
    expect(clonedSub1).toBeDefined();
    expect(clonedSub2).toBeDefined();
    expect(clonedParent.tiles[0].loadBoard).toBe(clonedSub1.id);
    expect(clonedParent.tiles[1].loadBoard).toBe(clonedSub2.id);

    const reduxParent = storeAfterReload
      .getState()
      .board.boards.find((b) => b.id === clonedParent.id);
    expect(reduxParent.tiles[0].loadBoard).toBe(clonedSub1.id);
    expect(reduxParent.tiles[1].loadBoard).toBe(clonedSub2.id);
  });

  it('does not upload a clone twice via updateApiMarkedBoards when both boards are unsynced, sub-board is first, and POST is slow while sync runs', async () => {
    const server = createFakeServer();
    const defaultCreateBoard = API.createBoard.getMockImplementation();

    const unsyncedChild = deepFreeze({
      id: 'loc-child-1',
      name: 'Unsynced Child',
      email: me.email,
      tiles: [{ id: 't-dog', label: 'Dog' }]
    });
    const unsyncedParent = deepFreeze({
      id: 'loc-parent-2',
      name: 'Unsynced Parent',
      email: me.email,
      tiles: [{ id: 't-folder', label: 'Child', loadBoard: unsyncedChild.id }]
    });

    let releaseClonedParentPost;
    let notifyClonedParentStarted;
    const clonedParentPostStarted = new Promise((resolve) => {
      notifyClonedParentStarted = resolve;
    });
    let heldOnce = false;
    let clonedParentCreateCount = 0;
    API.createBoard.mockImplementation(async (board) => {
      if (board.name === 'Copy of Unsynced Parent') {
        clonedParentCreateCount += 1;
        if (!heldOnce) {
          heldOnce = true;
          notifyClonedParentStarted();
          await new Promise((resolve) => {
            releaseClonedParentPost = resolve;
          });
        }
      }
      return defaultCreateBoard(board);
    });

    API.getBoard.mockRejectedValue(httpError(404));

    // Sub-board appears before parent in store.board.boards
    const store = createRealStore({
      boards: [unsyncedChild, unsyncedParent],
      syncMeta: {
        [unsyncedChild.id]: { status: SYNC_STATUS.PENDING },
        [unsyncedParent.id]: { status: SYNC_STATUS.PENDING }
      },
      userData: me,
      communicator: {
        id: serverId(99),
        email: me.email,
        rootBoard: unsyncedParent.id,
        boards: [unsyncedChild.id, unsyncedParent.id]
      }
    });

    const clonePromise = store.dispatch(
      copyBoardTree(unsyncedParent, intl, {
        addToCommunicator: false,
        formatClonedName: (name) => `Copy of ${name}`
      })
    );

    await clonedParentPostStarted;
    await store.dispatch(getApiObjects('manual'));

    releaseClonedParentPost();
    const clonedParent = await clonePromise;
    await store.dispatch(getApiObjects('manual'));

    expect(clonedParentCreateCount).toBe(1);
    const allBoards = Array.from(server.boards.values());
    const clonedParents = allBoards.filter(
      (b) => b.name === 'Copy of Unsynced Parent'
    );
    expect(clonedParents).toHaveLength(1);
    const origParentOnServer = allBoards.find(
      (b) => b.name === 'Unsynced Parent'
    );
    const clonedChild = allBoards.find(
      (b) =>
        b.name === 'Unsynced Child' &&
        b.id !== origParentOnServer.tiles[0].loadBoard
    );
    expect(clonedChild).toBeDefined();
    expect(clonedParent.tiles[0].loadBoard).toBe(clonedChild.id);
    expect(clonedParents[0].tiles[0].loadBoard).toBe(clonedChild.id);
  });

  it('does not upload a clone twice when sync uploads a board it links to while its POST is slow', async () => {
    const server = createFakeServer();
    const defaultCreateBoard = API.createBoard.getMockImplementation();

    const unsyncedLinked = deepFreeze({
      id: 'loc-linked-1',
      name: 'Unsynced Linked',
      email: me.email,
      tiles: [{ id: 't-dog', label: 'Dog' }]
    });
    // A linked board is not copied, so the clone points at the original.
    const unsyncedParent = deepFreeze({
      id: 'loc-parent-2',
      name: 'Unsynced Parent',
      email: me.email,
      tiles: [
        {
          id: 't-link',
          label: 'Linked',
          loadBoard: unsyncedLinked.id,
          linkedBoard: true
        }
      ]
    });

    let releaseClonePost;
    const clonePostReleased = new Promise((resolve) => {
      releaseClonePost = resolve;
    });
    let notifyClonePostStarted;
    const clonePostStarted = new Promise((resolve) => {
      notifyClonePostStarted = resolve;
    });
    let cloneCreateCount = 0;
    API.createBoard.mockImplementation(async (board) => {
      if (board.name === 'Copy of Unsynced Parent') {
        cloneCreateCount += 1;
        if (cloneCreateCount === 1) {
          notifyClonePostStarted();
          await clonePostReleased;
        }
      }
      return defaultCreateBoard(board);
    });

    const store = createRealStore({
      boards: [unsyncedLinked, unsyncedParent],
      syncMeta: {
        [unsyncedLinked.id]: { status: SYNC_STATUS.PENDING },
        [unsyncedParent.id]: { status: SYNC_STATUS.PENDING }
      },
      userData: me,
      communicator: {
        id: serverId(99),
        email: me.email,
        rootBoard: unsyncedParent.id,
        boards: [unsyncedLinked.id, unsyncedParent.id]
      }
    });

    const clonePromise = store.dispatch(
      copyBoardTree(unsyncedParent, intl, {
        addToCommunicator: false,
        formatClonedName: (name) => `Copy of ${name}`
      })
    );

    // Sync uploads the linked board while the clone is still on its way. That
    // marks the boards that link to it for upload, the clone included.
    await clonePostStarted;
    await store.dispatch(getApiObjects('manual'));

    releaseClonePost();
    await clonePromise;

    expect(cloneCreateCount).toBe(1);
    // The clone's link on the server is not checked: in this race it keeps
    // the linked board's old id.
    const namesOnServer = Array.from(server.boards.values(), (b) => b.name);
    expect(namesOnServer.sort()).toEqual([
      'Copy of Unsynced Parent',
      'Unsynced Linked',
      'Unsynced Parent'
    ]);
  });

  it('clones the edited local sub-board when an edit has not synced yet', async () => {
    const server = createFakeServer();

    const serverChild = deepFreeze({
      id: serverId(101),
      name: 'Child',
      email: me.email,
      lastEdited: '2026-12-21T00:00:00Z',
      tiles: [{ id: 't-old', label: 'Old Server Tile' }]
    });
    const editedLocalChild = deepFreeze({
      id: serverId(101),
      name: 'Child',
      email: me.email,
      lastEdited: '2026-12-21T01:00:00Z',
      tiles: [{ id: 't-new', label: 'Edited Local Tile' }]
    });
    const parent = deepFreeze({
      id: serverId(100),
      name: 'Parent',
      email: me.email,
      lastEdited: '2026-12-21T00:00:00Z',
      tiles: [{ id: 't-folder', label: 'Child', loadBoard: serverChild.id }]
    });
    server.boards.set(parent.id, clone(parent));
    server.boards.set(serverChild.id, clone(serverChild));

    API.getBoard.mockImplementation(async (id) => {
      if (id === serverChild.id) return clone(serverChild);
      if (server.boards.has(id)) return clone(server.boards.get(id));
      throw httpError(404);
    });

    const store = createRealStore({
      boards: [parent, editedLocalChild],
      syncMeta: {
        [parent.id]: { status: SYNC_STATUS.SYNCED },
        [editedLocalChild.id]: { status: SYNC_STATUS.PENDING }
      },
      userData: me,
      communicator: {
        id: serverId(99),
        email: me.email,
        rootBoard: parent.id,
        boards: [parent.id, editedLocalChild.id]
      }
    });

    const clonedParent = await store.dispatch(
      copyBoardTree(parent, intl, {
        addToCommunicator: false,
        formatClonedName: (name) => `Copy of ${name}`
      })
    );

    const clonedChild = server.boards.get(clonedParent.tiles[0].loadBoard);
    expect(clonedChild).toBeDefined();
    expect(clonedChild.id).not.toBe(serverChild.id);
    expect(clonedChild.tiles).toEqual([
      { id: 't-new', label: 'Edited Local Tile' }
    ]);
  });

  it('keeps the folders when cloning from a list loaded before the boards were uploaded', async () => {
    const server = createFakeServer();
    API.getBoard.mockImplementation(async (id) => {
      if (server.boards.has(id)) return clone(server.boards.get(id));
      throw httpError(404);
    });

    const child = {
      id: 'child',
      name: 'Child',
      email: me.email,
      tiles: [{ id: 't-word', label: 'Word' }]
    };
    const parent = {
      id: 'parent',
      name: 'Parent',
      email: me.email,
      tiles: [{ id: 't-folder', label: 'Child', loadBoard: child.id }]
    };
    const store = createRealStore({
      boards: [parent, child],
      syncMeta: {
        [parent.id]: { status: SYNC_STATUS.PENDING },
        [child.id]: { status: SYNC_STATUS.PENDING }
      },
      userData: me
    });

    await store.dispatch(syncBoards([]));
    const original = Array.from(server.boards.values()).find(
      ({ name }) => name === 'Parent'
    );

    const clonedParent = await store.dispatch(
      copyBoardTree(parent, intl, { addToCommunicator: false })
    );

    const clonedChild = server.boards.get(
      server.boards.get(clonedParent.id).tiles[0].loadBoard
    );
    expect(clonedChild).toMatchObject({ name: 'Child', tiles: child.tiles });
    expect(clonedChild.id).not.toBe(original.tiles[0].loadBoard);
    expect(server.boards.size).toBe(4);
  });

  it('clones the chosen board while its old ID is still in the store', async () => {
    createFakeServer();
    const builtIn = { id: 'root', name: 'Built-in', tiles: [] };
    const store = createRealStore({
      boards: [{ ...builtIn, name: 'Edited', email: me.email }],
      syncMeta: { root: { status: SYNC_STATUS.PENDING } },
      userData: me
    });
    await store.dispatch(syncBoards([]));
    store.dispatch({ type: 'cboard/Board/ADD_BOARDS', boards: [builtIn] });

    const clonedBoard = await store.dispatch(
      copyBoardTree(builtIn, intl, { addToCommunicator: false })
    );

    expect(clonedBoard.name).toBe('Built-in');
  });
});

describe('getLatestBoard', () => {
  const child = { id: 'child', name: 'Child', email: me.email, tiles: [] };
  const uploadWith = async (parent) => {
    const server = createFakeServer();
    const store = createRealStore({
      boards: [parent, child],
      syncMeta: {
        [parent.id]: { status: SYNC_STATUS.PENDING },
        [child.id]: { status: SYNC_STATUS.PENDING }
      },
      userData: me
    });
    // An already uploaded parent has to exist on the server too.
    if (parent.id === serverId(900)) server.boards.set(parent.id, parent);
    await store.dispatch(syncBoards(Array.from(server.boards.values())));
    const find = (name) =>
      store.getState().board.boards.find((b) => b.name === name);
    return { store, find };
  };

  it('gives a board uploaded meanwhile its new ID and folder links', async () => {
    const parent = {
      id: 'parent',
      name: 'Parent',
      email: me.email,
      tiles: [{ id: 't-folder', loadBoard: child.id }, null]
    };
    const { store, find } = await uploadWith(parent);
    const { email, ...withoutEmail } = parent;

    const current = store.dispatch(getLatestBoard(withoutEmail));

    expect(current).toMatchObject({
      id: find('Parent').id,
      name: 'Parent',
      email,
      tiles: [{ id: 't-folder', loadBoard: find('Child').id }, null]
    });
    expect(current.id).not.toBe(parent.id);
    expect(store.dispatch(getLatestBoard(current))).toEqual(current);
  });

  it('changes only the link of a newer board when only its folder was uploaded meanwhile', async () => {
    const parent = {
      id: serverId(900),
      name: 'Parent',
      email: me.email,
      tiles: [{ id: 't-folder', loadBoard: child.id }]
    };
    const { store, find } = await uploadWith(parent);

    const addedOnAnotherDevice = { id: 't-new', label: 'New' };
    const newer = {
      ...parent,
      lastEdited: '2026-12-22T00:00:00Z',
      tiles: [...parent.tiles, addedOnAnotherDevice]
    };

    const current = store.dispatch(getLatestBoard(newer));

    expect(find('Child').id).not.toBe(child.id);
    expect(current).toEqual({
      ...newer,
      tiles: [
        { id: 't-folder', loadBoard: find('Child').id },
        addedOnAnotherDevice
      ]
    });
  });

  it.each([
    ['a sync updated it', '2026-12-21T00:00:00Z'],
    ['its last edit is not on the server yet', '2026-12-20T00:00:00Z']
  ])('returns the stored board when %s', (_, lastEdited) => {
    const listed = {
      id: serverId(900),
      name: 'Parent',
      email: me.email,
      tiles: [{ id: 't-yes' }, null],
      grid: { rows: 1, columns: 2, order: [['t-yes', null]] },
      lastEdited: '2026-12-20T00:00:00Z'
    };
    const stored = {
      ...listed,
      name: 'Renamed',
      tiles: [{ id: 't-yes' }, { id: 't-no' }],
      grid: { rows: 1, columns: 2, order: [['t-yes', 't-no']] },
      lastEdited
    };
    const store = createRealStore({ boards: [stored], userData: me });

    expect(store.dispatch(getLatestBoard(listed))).toEqual(stored);
  });
});

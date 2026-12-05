import { createStore, combineReducers, applyMiddleware } from 'redux';
import thunk from 'redux-thunk';
import boardReducer from '../Board.reducer';
import communicatorReducer from '../../Communicator/Communicator.reducer';
import appReducer from '../../App/App.reducer';
import { copyBoardTree } from '../Board.actions';
import { SYNC_STATUS } from '../Board.constants';
import API from '../../../api/api';

jest.mock('../../../api/api');

const deepFreeze = (value) => {
  if (value && typeof value === 'object' && !Object.isFrozen(value)) {
    Object.freeze(value);
    Object.values(value).forEach(deepFreeze);
  }
  return value;
};

const intl = { formatMessage: ({ id }) => `t:${id}` };

const USER = { name: 'Ana', email: 'ana@cboard.io' };

const serverId = (n) => String(n).padStart(24, '0');

const defaultCommunicator = {
  id: 'comm1',
  email: 'support@cboard.io',
  rootBoard: 'root',
  boards: ['root']
};

const buildStore = ({
  boards = [],
  syncMeta = {},
  userData = {},
  communicator = defaultCommunicator
} = {}) =>
  createStore(
    combineReducers({
      board: boardReducer,
      communicator: communicatorReducer,
      app: appReducer
    }),
    {
      board: {
        boards: deepFreeze(boards),
        syncMeta,
        navHistory: [],
        activeBoardId: null
      },
      communicator: {
        activeCommunicatorId: communicator.id,
        communicators: [{ ...communicator, boards: [...communicator.boards] }]
      },
      app: { userData }
    },
    applyMiddleware(thunk)
  );

const boardsOf = (store) => store.getState().board.boards;

const findBoard = (store, id) => boardsOf(store).find((b) => b.id === id);

const copiesOf = (store, original) =>
  boardsOf(store).filter(
    (b) => b.name === original.name && b.id !== original.id
  );

const commBoards = (store) => {
  const { communicators, activeCommunicatorId } = store.getState().communicator;
  return communicators.find((c) => c.id === activeCommunicatorId).boards;
};

const folder = (id, loadBoard, extra = {}) => ({
  id,
  label: id,
  loadBoard,
  ...extra
});

const board = (id, name, tiles = []) => deepFreeze({ id, name, tiles });

const serveFromApi = (boards) =>
  API.getBoard.mockImplementation(async (id) => {
    if (boards[id]) return boards[id];
    throw { response: { status: 404 } };
  });

describe('copyBoardTree with the real store', () => {
  beforeEach(() => {
    jest
      .spyOn(API, 'getBoard')
      .mockRejectedValue({ response: { status: 404 } });
  });

  afterEach(() => {
    jest.restoreAllMocks();
  });

  describe('logged out', () => {
    it('copies a folder tree and points the parent copy at the child copy', async () => {
      const child = board('child', 'Child');
      const root = board('root', 'Root', [folder('t1', 'child')]);
      serveFromApi({ child });
      const store = buildStore();

      await store.dispatch(copyBoardTree(root, intl));

      expect(copiesOf(store, root)).toHaveLength(1);
      expect(copiesOf(store, child)).toHaveLength(1);
      const [rootCopy] = copiesOf(store, root);
      const [childCopy] = copiesOf(store, child);
      expect(rootCopy.tiles[0].loadBoard).toBe(childCopy.id);
      expect(commBoards(store)).toContain(rootCopy.id);
      expect(commBoards(store)).not.toContain(childCopy.id);
    });

    it('stops at a child that links back to the root', async () => {
      const root = board('root', 'Root', [folder('t1', 'child')]);
      const child = board('child', 'Child', [folder('t2', 'root')]);
      serveFromApi({ root, child });
      const store = buildStore();

      await store.dispatch(copyBoardTree(root, intl));

      expect(boardsOf(store)).toHaveLength(2);
      const [rootCopy] = copiesOf(store, root);
      const [childCopy] = copiesOf(store, child);
      expect(rootCopy.tiles[0].loadBoard).toBe(childCopy.id);
      expect(childCopy.tiles[0].loadBoard).toBe(rootCopy.id);
    });

    it('copies a board that links to itself once', async () => {
      const self = board('self', 'Self', [folder('t1', 'self')]);
      serveFromApi({ self });
      const store = buildStore();

      await store.dispatch(copyBoardTree(self, intl));

      expect(copiesOf(store, self)).toHaveLength(1);
      const [selfCopy] = copiesOf(store, self);
      expect(selfCopy.tiles[0].loadBoard).toBe(selfCopy.id);
    });

    it('copies a board reached from two folders once', async () => {
      const shared = board('x', 'Shared');
      const a = board('a', 'Ay', [folder('ta', 'x')]);
      const b = board('b', 'Bee', [folder('tb', 'x')]);
      const root = board('root', 'Root', [
        folder('t1', 'a'),
        folder('t2', 'b')
      ]);
      serveFromApi({ a, b, x: shared });
      const store = buildStore();

      await store.dispatch(copyBoardTree(root, intl));

      expect(copiesOf(store, shared)).toHaveLength(1);
      const [sharedCopy] = copiesOf(store, shared);
      const [aCopy] = copiesOf(store, a);
      const [bCopy] = copiesOf(store, b);
      expect(aCopy.tiles[0].loadBoard).toBe(sharedCopy.id);
      expect(bCopy.tiles[0].loadBoard).toBe(sharedCopy.id);
    });

    it('repoints two tiles that open the same child', async () => {
      const child = board('child', 'Child');
      const root = board('root', 'Root', [
        folder('t1', 'child'),
        folder('t2', 'child')
      ]);
      serveFromApi({ child });
      const store = buildStore();

      await store.dispatch(copyBoardTree(root, intl));

      expect(copiesOf(store, child)).toHaveLength(1);
      const [rootCopy] = copiesOf(store, root);
      const [childCopy] = copiesOf(store, child);
      expect(rootCopy.tiles.map((t) => t.loadBoard)).toEqual([
        childCopy.id,
        childCopy.id
      ]);
    });

    it('neither copies nor repoints a linked board tile', async () => {
      const root = board('root', 'Root', [
        folder('t1', 'child', { linkedBoard: true })
      ]);
      const store = buildStore();

      await store.dispatch(copyBoardTree(root, intl));

      expect(API.getBoard).not.toHaveBeenCalled();
      const [rootCopy] = copiesOf(store, root);
      expect(rootCopy.tiles[0].loadBoard).toBe('child');
    });

    it.each([
      ['a 404', { response: { status: 404 } }],
      ['a 401', { response: { status: 401 } }],
      ['a 500', { response: { status: 500 } }],
      ['a network error', new Error('Network Error')]
    ])(
      'copies the local board when the API fails with %s',
      async (_, error) => {
        API.getBoard.mockRejectedValue(error);
        const child = board('child', 'Child');
        const root = board('root', 'Root', [folder('t1', 'child')]);
        const store = buildStore({ boards: [child] });

        await store.dispatch(copyBoardTree(root, intl));

        expect(copiesOf(store, child)).toHaveLength(1);
        const [rootCopy] = copiesOf(store, root);
        const [childCopy] = copiesOf(store, child);
        expect(rootCopy.tiles[0].loadBoard).toBe(childCopy.id);
      }
    );

    it('keeps the original link when no local board exists', async () => {
      const root = board('root', 'Root', [folder('t1', 'child')]);
      const store = buildStore();

      await store.dispatch(copyBoardTree(root, intl));

      expect(boardsOf(store)).toHaveLength(1);
      expect(boardsOf(store)[0].tiles[0].loadBoard).toBe('child');
    });

    it('skips a child the API resolves as undefined', async () => {
      API.getBoard.mockResolvedValue(undefined);
      const root = board('root', 'Root', [folder('t1', 'child')]);
      const store = buildStore();

      await store.dispatch(copyBoardTree(root, intl));

      expect(boardsOf(store)).toHaveLength(1);
      expect(boardsOf(store)[0].tiles[0].loadBoard).toBe('child');
    });

    it('repoints a visible board that opened the original and marks it pending', async () => {
      const parent = board('parent', 'Parent', [folder('tp', 'root')]);
      const root = board('root', 'Root');
      const store = buildStore({
        boards: [parent],
        syncMeta: { parent: { status: SYNC_STATUS.SYNCED } }
      });

      await store.dispatch(copyBoardTree(root, intl));

      const [rootCopy] = copiesOf(store, root);
      expect(findBoard(store, 'parent').tiles[0].loadBoard).toBe(rootCopy.id);
      expect(store.getState().board.syncMeta.parent.status).toBe(
        SYNC_STATUS.PENDING
      );
    });

    it('copies an own store board and repoints the original and its copy', async () => {
      const a = board('a', 'Ay', [folder('ta', 'b')]);
      const b = board('b', 'Bee');
      const store = buildStore({ boards: [a, b] });

      await store.dispatch(copyBoardTree(findBoard(store, 'a'), intl));

      const [aCopy] = copiesOf(store, a);
      const [bCopy] = copiesOf(store, b);
      const storedA = findBoard(store, 'a');
      expect(storedA.tiles[0].loadBoard).toBe(bCopy.id);
      expect(aCopy.tiles[0].loadBoard).toBe(bCopy.id);
      expect(storedA.tiles).not.toBe(aCopy.tiles);
      const { syncMeta } = store.getState().board;
      expect(syncMeta.a.status).toBe(SYNC_STATUS.PENDING);
      expect(syncMeta[aCopy.id].status).toBe(SYNC_STATUS.PENDING);
    });

    it('leaves a deleted board alone', async () => {
      const parent = board('parent', 'Parent', [folder('tp', 'root')]);
      const root = board('root', 'Root');
      const store = buildStore({
        boards: [parent],
        syncMeta: {
          parent: { status: SYNC_STATUS.SYNCED, isDeleted: true }
        }
      });

      await store.dispatch(copyBoardTree(root, intl));

      expect(findBoard(store, 'parent')).toBe(parent);
      expect(parent.tiles[0].loadBoard).toBe('root');
    });

    it('copies through null tiles and boards without tiles', async () => {
      const root = board('root', 'Root', [null, folder('t1', 'child')]);
      const child = board('child', 'Child', [null, folder('t2', 'd')]);
      const leaf = deepFreeze({ id: 'd', name: 'Leaf' });
      const visible = deepFreeze({ id: 'v', name: 'Visible' });
      serveFromApi({ child, d: leaf });
      const store = buildStore({ boards: [visible] });

      await expect(
        store.dispatch(copyBoardTree(root, intl))
      ).resolves.toBeDefined();

      expect(copiesOf(store, root)).toHaveLength(1);
      expect(copiesOf(store, child)).toHaveLength(1);
      expect(copiesOf(store, leaf)).toHaveLength(1);
      const [rootCopy] = copiesOf(store, root);
      const [childCopy] = copiesOf(store, child);
      const [leafCopy] = copiesOf(store, leaf);
      expect(rootCopy.tiles[0]).toBeNull();
      expect(rootCopy.tiles[1].loadBoard).toBe(childCopy.id);
      expect(childCopy.tiles[1].loadBoard).toBe(leafCopy.id);
      expect('tiles' in leafCopy).toBe(false);
    });

    it('keeps the copies already made when a child fails', async () => {
      const root = board('root', 'Root', [
        folder('t1', 'child'),
        folder('t2', 'd')
      ]);
      const child = { id: 'child', name: 'Child' };
      Object.defineProperty(child, 'tiles', {
        enumerable: true,
        get() {
          throw new Error('boom');
        }
      });
      serveFromApi({ child, d: board('d', 'Dee') });
      const store = buildStore();

      await expect(store.dispatch(copyBoardTree(root, intl))).rejects.toThrow(
        'boom'
      );

      const [rootCopy] = copiesOf(store, root);
      expect(rootCopy).toBeDefined();
      expect(commBoards(store)).toContain(rootCopy.id);
      expect(API.getBoard).not.toHaveBeenCalledWith('d');
    });

    it('repoints a board that opens both the copied board and an earlier original', async () => {
      const root = board('root', 'Root', [folder('t1', 'child')]);
      const child = board('child', 'Child', [
        folder('t2', 'child'),
        folder('t3', 'root')
      ]);
      serveFromApi({ root, child });
      const store = buildStore();

      await store.dispatch(copyBoardTree(root, intl));

      const [rootCopy] = copiesOf(store, root);
      const [childCopy] = copiesOf(store, child);
      expect(childCopy.tiles.map((t) => t.loadBoard)).toEqual([
        childCopy.id,
        rootCopy.id
      ]);
    });

    it('makes a second full copy on a retry and leaves the first one alone', async () => {
      const child = board('child', 'Child');
      const root = board('root', 'Root', [folder('t1', 'child')]);
      serveFromApi({ child });
      const store = buildStore();

      await store.dispatch(copyBoardTree(root, intl));
      await store.dispatch(copyBoardTree(root, intl));

      expect(copiesOf(store, root)).toHaveLength(2);
      expect(copiesOf(store, child)).toHaveLength(2);
      const [firstRoot, secondRoot] = copiesOf(store, root);
      const [firstChild, secondChild] = copiesOf(store, child);
      expect(firstRoot.tiles[0].loadBoard).toBe(firstChild.id);
      expect(secondRoot.tiles[0].loadBoard).toBe(secondChild.id);
    });

    it('repoints a linked tile that opens a board copied through another tile', async () => {
      const child = board('child', 'Child');
      const root = board('root', 'Root', [
        folder('t1', 'child'),
        folder('t2', 'child', { linkedBoard: true })
      ]);
      serveFromApi({ child });
      const store = buildStore();

      await store.dispatch(copyBoardTree(root, intl));

      expect(copiesOf(store, child)).toHaveLength(1);
      const [rootCopy] = copiesOf(store, root);
      const [childCopy] = copiesOf(store, child);
      expect(rootCopy.tiles.map((t) => t.loadBoard)).toEqual([
        childCopy.id,
        childCopy.id
      ]);
    });
  });

  describe('logged in', () => {
    const ownCommunicator = {
      id: serverId(0),
      email: USER.email,
      rootBoard: 'root',
      boards: ['root']
    };
    let n;

    const buildLoggedStore = (options = {}) =>
      buildStore({ userData: USER, communicator: ownCommunicator, ...options });

    beforeEach(() => {
      n = 0;
      jest
        .spyOn(API, 'createBoard')
        .mockImplementation(async (b) => ({ ...b, id: serverId(++n) }));
      jest.spyOn(API, 'updateBoard').mockImplementation(async (b) => b);
      jest
        .spyOn(API, 'createCommunicator')
        .mockImplementation(async (c) => ({ ...c, id: serverId(++n) }));
      jest.spyOn(API, 'updateCommunicator').mockImplementation(async (c) => c);
    });

    it('swaps in server ids and uploads the copies already pointing at each other', async () => {
      const root = board('root', 'Root', [folder('t1', 'child')]);
      const child = board('child', 'Child', [folder('t2', 'root')]);
      serveFromApi({ root, child });
      const store = buildLoggedStore();

      await store.dispatch(copyBoardTree(root, intl));

      const [rootCopy] = copiesOf(store, root);
      const [childCopy] = copiesOf(store, child);
      expect(rootCopy.id).toHaveLength(24);
      expect(childCopy.id).toHaveLength(24);
      expect(rootCopy.tiles[0].loadBoard).toBe(childCopy.id);
      expect(childCopy.tiles[0].loadBoard).toBe(rootCopy.id);
      expect(commBoards(store)).toEqual(['root', rootCopy.id]);
      expect(API.createBoard.mock.calls[1][0].tiles[0].loadBoard).toBe(
        rootCopy.id
      );
      expect(API.updateBoard).toHaveBeenCalledWith(
        expect.objectContaining({
          id: rootCopy.id,
          tiles: [expect.objectContaining({ loadBoard: childCopy.id })]
        })
      );
    });

    it('uploads a self-linked copy pointing at itself', async () => {
      const self = board('self', 'Self', [folder('t1', 'self')]);
      serveFromApi({ self });
      const store = buildLoggedStore();

      await store.dispatch(copyBoardTree(self, intl));

      const [payload] = API.createBoard.mock.calls[0];
      expect(payload.tiles[0].loadBoard).toBe(payload.id);
      const [selfCopy] = copiesOf(store, self);
      expect(selfCopy.id).toHaveLength(24);
      expect(selfCopy.tiles[0].loadBoard).toBe(selfCopy.id);
    });

    it('keeps copying locally when the upload fails', async () => {
      API.createBoard.mockRejectedValue(new Error('offline'));
      const child = board('child', 'Child');
      const root = board('root', 'Root', [folder('t1', 'child')]);
      serveFromApi({ child });
      const store = buildLoggedStore();

      await store.dispatch(copyBoardTree(root, intl));

      const [rootCopy] = copiesOf(store, root);
      const [childCopy] = copiesOf(store, child);
      expect(rootCopy.id.length).toBeLessThan(15);
      expect(childCopy.id.length).toBeLessThan(15);
      const { syncMeta } = store.getState().board;
      expect(syncMeta[rootCopy.id].status).toBe(SYNC_STATUS.PENDING);
      expect(syncMeta[childCopy.id].status).toBe(SYNC_STATUS.PENDING);
      expect(rootCopy.tiles[0].loadBoard).toBe(childCopy.id);
      expect(commBoards(store)).toContain(rootCopy.id);
    });

    it('copies an own local board with a null tile when logged in', async () => {
      const a = deepFreeze({
        id: 'a',
        name: 'Ay',
        email: USER.email,
        tiles: [null, folder('ta', 'b')]
      });
      const b = deepFreeze({
        id: 'b',
        name: 'Bee',
        email: USER.email,
        tiles: []
      });
      const store = buildLoggedStore({ boards: [a, b] });

      await store.dispatch(copyBoardTree(findBoard(store, 'a'), intl));

      const [bCopy] = copiesOf(store, b);
      expect(bCopy.id).toHaveLength(24);
      const ayBoards = boardsOf(store).filter((x) => x.name === 'Ay');
      expect(ayBoards).toHaveLength(2);
      ayBoards.forEach((x) => expect(x.tiles[1].loadBoard).toBe(bCopy.id));
    });

    it('marks the copy of an own server board for sync when a child upload fails', async () => {
      const a = deepFreeze({
        id: serverId(90),
        name: 'Ay',
        email: USER.email,
        tiles: [folder('ta', serverId(91))]
      });
      const b = deepFreeze({
        id: serverId(91),
        name: 'Bee',
        email: USER.email,
        tiles: []
      });
      API.createBoard
        .mockImplementationOnce(async (x) => ({ ...x, id: serverId(++n) }))
        .mockRejectedValueOnce(new Error('offline'));
      const store = buildLoggedStore({ boards: [a, b] });

      await store.dispatch(copyBoardTree(findBoard(store, a.id), intl));

      const [aCopy] = copiesOf(store, a);
      const [bCopy] = copiesOf(store, b);
      expect(aCopy.tiles[0].loadBoard).toBe(bCopy.id);
      expect(store.getState().board.syncMeta[aCopy.id].status).toBe(
        SYNC_STATUS.PENDING
      );
    });

    it('creates a new communicator when the active one belongs to another user', async () => {
      const root = board('root', 'Root');
      const store = buildLoggedStore({
        communicator: {
          id: 'cboard_default',
          email: 'support@cboard.io',
          rootBoard: 'root',
          boards: ['root']
        }
      });

      await store.dispatch(copyBoardTree(root, intl));

      const [rootCopy] = copiesOf(store, root);
      const { communicators, activeCommunicatorId } =
        store.getState().communicator;
      const active = communicators.find((c) => c.id === activeCommunicatorId);
      expect(active.email).toBe(USER.email);
      expect(active.id).toHaveLength(24);
      expect(active.boards).toContain(rootCopy.id);
      const original = communicators.find((c) => c.id === 'cboard_default');
      expect(original.boards).not.toContain(rootCopy.id);
    });
  });
});

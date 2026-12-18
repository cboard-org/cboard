import { createStore, combineReducers, applyMiddleware } from 'redux';
import thunk from 'redux-thunk';
import shortid from 'shortid';
import API from '../../../api/api';
import boardReducer from '../Board.reducer';
import communicatorReducer from '../../Communicator/Communicator.reducer';
import { syncBoards } from '../Board.actions';
import { SYNC_STATUS } from '../Board.constants';

// Only the endpoints the fake server answers exist. A call to any other one
// throws instead of getting a canned reply from the shared API mock. Sync
// catches some of those errors and only logs them, so the test also checks
// that nothing was logged.
jest.mock('../../../api/api', () => ({
  __esModule: true,
  default: {
    createBoard: jest.fn(),
    updateBoard: jest.fn(),
    updateCommunicator: jest.fn(),
    uploadBoardLocalMedia: jest.fn()
  }
}));
// Sync reports telemetry; the real SDK takes ~300 ms to start on first use.
jest.mock('../../../appInsights', () => ({
  appInsights: { trackEvent: jest.fn(), trackException: jest.fn() }
}));

const me = 'me@cboard.io';
// 24 hex characters, like the ids the server assigns.
const serverId = (n) => `5f1a2b3c4d5e6f7a8b${n.toString(16).padStart(6, '0')}`;
// Plain-data clone so neither the fake server nor the store shares references
// with test fixtures (Communicator.reducer mutates in place).
const clone = (value) => JSON.parse(JSON.stringify(value));

// A server that keeps what it is sent, and answers 404 for an update to
// something it does not have. It stands in for the network boundary only: the
// thunks, reducers and store above it are the real ones.
function fakeServer({ communicators: alreadySaved = [] } = {}) {
  const boards = new Map();
  const communicators = new Map(
    alreadySaved.map((communicator) => [communicator.id, clone(communicator)])
  );
  let saves = 0;
  let nextBoardId = 0;
  const save = (collection, body, id = body.id) => {
    const saved = {
      ...clone(body),
      id,
      lastEdited: new Date(Date.UTC(2026, 1, 1, 0, 0, ++saves)).toISOString()
    };
    collection.set(id, saved);
    return clone(saved);
  };
  const notFound = () =>
    Object.assign(new Error('Not found'), { response: { status: 404 } });

  API.createBoard.mockImplementation(async (board) =>
    save(boards, board, serverId(++nextBoardId))
  );
  API.updateBoard.mockImplementation(async (board) => {
    if (!boards.has(board.id)) throw notFound();
    return save(boards, board);
  });
  API.updateCommunicator.mockImplementation(async (communicator) => {
    if (!communicators.has(communicator.id)) throw notFound();
    return save(communicators, communicator);
  });
  // No board here has local media, so there is nothing to upload.
  API.uploadBoardLocalMedia.mockImplementation(async (board) => ({
    board,
    hadFailure: false
  }));

  return { boards, communicators };
}

// The real board and communicator reducers behind the real thunk middleware.
function storeWith({ boards, syncMeta, communicator }) {
  const reducer = combineReducers({
    board: boardReducer,
    communicator: communicatorReducer,
    app: (state = { userData: { email: me, name: 'Me' } }) => state,
    language: (state = { lang: 'en-US' }) => state
  });
  const initial = reducer(undefined, { type: '@@init' });
  return createStore(
    reducer,
    {
      ...initial,
      board: {
        ...initial.board,
        boards: clone(boards),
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

afterEach(() => jest.restoreAllMocks());

describe('syncBoards against the real reducers and a server that keeps state', () => {
  it('creates a parent and its child board and links them by server id on both sides', async () => {
    const childId = shortid.generate();
    const parentId = shortid.generate();
    const dogTile = { id: shortid.generate(), label: 'dog' };
    const child = {
      id: childId,
      name: 'Animals',
      email: me,
      tiles: [dogTile],
      lastEdited: '2026-01-01T00:00:00Z'
    };
    const yesTile = { id: shortid.generate(), label: 'yes' };
    const folderTile = {
      id: shortid.generate(),
      label: 'Animals',
      loadBoard: childId
    };
    const parent = {
      id: parentId,
      name: 'Home',
      email: me,
      tiles: [yesTile, folderTile],
      lastEdited: '2026-01-01T00:00:00Z'
    };
    // Already on the server, so sync updates it instead of creating it.
    const mine = {
      id: serverId(99),
      name: 'Mine',
      email: me,
      rootBoard: parentId,
      boards: [parentId, childId],
      lastEdited: '2026-01-01T00:00:00Z'
    };
    const server = fakeServer({ communicators: [mine] });
    // Sync logs the errors it catches, most with console.error and one with
    // console.log, so a clean run must log nothing.
    jest.spyOn(console, 'error');
    jest.spyOn(console, 'log');
    // The parent comes first, as it does when a folder is added to a board, so
    // it reaches the server while its folder still points at a local id.
    const store = storeWith({
      boards: [parent, child],
      syncMeta: {
        [parentId]: { status: SYNC_STATUS.PENDING },
        [childId]: { status: SYNC_STATUS.PENDING }
      },
      communicator: mine
    });

    const result = await store.dispatch(syncBoards([]));

    expect(result).toEqual({ success: true });
    expect(console.error).not.toHaveBeenCalled();
    expect(console.log).not.toHaveBeenCalled();
    const linkOf = (board) =>
      board.tiles.find((tile) => tile.id === folderTile.id).loadBoard;
    const { boards, syncMeta } = store.getState().board;
    const [savedParent, savedChild] = boards;

    // The store: both boards moved to server ids and the folder followed.
    expect(boards.map((b) => b.name)).toEqual(['Home', 'Animals']);
    expect(savedParent.id).toMatch(/^[0-9a-f]{24}$/);
    expect(savedChild.id).toMatch(/^[0-9a-f]{24}$/);
    expect(savedChild.id).not.toBe(savedParent.id);
    expect(linkOf(savedParent)).toBe(savedChild.id);
    expect(savedParent.tiles).toEqual([
      yesTile,
      { ...folderTile, loadBoard: savedChild.id }
    ]);
    expect(savedChild.tiles).toEqual([dogTile]);

    // The server: the same two boards, with the same link and tiles.
    expect([...server.boards.keys()].sort()).toEqual(
      [savedParent.id, savedChild.id].sort()
    );
    expect(server.boards.get(savedParent.id).name).toBe('Home');
    expect(server.boards.get(savedChild.id).name).toBe('Animals');
    expect(linkOf(server.boards.get(savedParent.id))).toBe(savedChild.id);
    expect(server.boards.get(savedParent.id).tiles).toEqual(savedParent.tiles);
    expect(server.boards.get(savedChild.id).tiles).toEqual(savedChild.tiles);

    // Nothing is left waiting for another sync.
    expect(syncMeta).toEqual({
      [savedParent.id]: { status: SYNC_STATUS.SYNCED },
      [savedChild.id]: { status: SYNC_STATUS.SYNCED }
    });

    // The communicator lists the boards by the same server ids on both sides.
    const [communicator] = store.getState().communicator.communicators;
    expect(communicator.rootBoard).toBe(savedParent.id);
    expect(communicator.boards).toEqual([savedParent.id, savedChild.id]);
    expect(server.communicators.get(communicator.id)).toMatchObject({
      rootBoard: savedParent.id,
      boards: [savedParent.id, savedChild.id]
    });
  });

  it('keeps both server ids when a parent links to a child and its grandchild', async () => {
    const board = { email: me, lastEdited: '2026-01-01T00:00:00Z' };
    const folder = ({ id, name }) => ({
      id: shortid.generate(),
      label: name,
      loadBoard: id
    });
    const animals = {
      ...board,
      id: shortid.generate(),
      name: 'Animals',
      tiles: [{ id: shortid.generate(), label: 'dog' }]
    };
    const words = {
      ...board,
      id: shortid.generate(),
      name: 'Words',
      tiles: [folder(animals)]
    };
    const home = {
      ...board,
      id: serverId(80),
      name: 'Home',
      tiles: [folder(animals), folder(words)]
    };
    const mine = {
      ...board,
      id: serverId(99),
      name: 'Mine',
      rootBoard: home.id,
      boards: [home.id, words.id, animals.id]
    };
    const server = fakeServer({ communicators: [mine] });
    server.boards.set(home.id, clone(home));
    // Creating Animals marks both Words and Home. Saving Words then changes
    // the second folder in Home before the first pass reaches it.
    const store = storeWith({
      boards: [animals, words, home],
      syncMeta: {
        [animals.id]: { status: SYNC_STATUS.PENDING },
        [words.id]: { status: SYNC_STATUS.PENDING },
        [home.id]: { status: SYNC_STATUS.SYNCED }
      },
      communicator: mine
    });

    const result = await store.dispatch(syncBoards([clone(home)]));

    expect(result).toEqual({ success: true });
    const saved = [...server.boards.values()];
    const savedAnimals = saved.find((b) => b.name === 'Animals');
    const savedWords = saved.find((b) => b.name === 'Words');
    expect(
      server.boards.get(home.id).tiles.map((tile) => tile.loadBoard)
    ).toEqual([savedAnimals.id, savedWords.id]);
  });
});

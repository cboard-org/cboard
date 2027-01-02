import shortid from 'shortid';
import {
  me,
  serverId,
  clone,
  fakeServer,
  storeWith
} from '../../../__test__/support/boardHarness';
import API from '../../../api/api';
import defaultCommunicators from '../../../api/communicators';
import history from '../../../history';
import { importTranslation } from '../../../i18n';
import { syncCommunicators } from '../../Communicator/Communicator.actions';
import {
  changeBoard,
  createTile,
  deleteBoard,
  syncBoards,
  updateApiObjectsNoChild
} from '../Board.actions';
import { SYNC_STATUS } from '../Board.constants';

// Only the endpoints the fake server answers exist. A call to any other one
// throws instead of getting a canned reply from the shared API mock. Sync
// catches some of those errors and only logs them, so the test also checks
// that nothing was logged.
rs.mock('../../../api/api', () => ({
  __esModule: true,
  default: {
    createBoard: rs.fn(),
    updateBoard: rs.fn(),
    getBoardsByIds: rs.fn(),
    createCommunicator: rs.fn(),
    updateCommunicator: rs.fn(),
    uploadBoardLocalMedia: rs.fn()
  }
}));
// Sync reports telemetry; the real SDK takes ~300 ms to start on first use.
rs.mock('../../../appInsights', () => ({
  appInsights: { trackEvent: rs.fn(), trackException: rs.fn() }
}));

afterEach(() => rs.restoreAllMocks());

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
    rs.spyOn(console, 'error');
    rs.spyOn(console, 'log');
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
    // Both have the edit time the server gave them. With an older one, the
    // next sync would see the server's copy as newer and download it again.
    expect(boards.map((board) => board.lastEdited)).toEqual(
      boards.map((board) => server.boards.get(board.id).lastEdited)
    );

    // The communicator lists the boards by the same server ids on both sides.
    const [communicator] = store.getState().communicator.communicators;
    expect(communicator.rootBoard).toBe(savedParent.id);
    expect(communicator.boards).toEqual([savedParent.id, savedChild.id]);
    expect(server.communicators.get(communicator.id)).toMatchObject({
      rootBoard: savedParent.id,
      boards: [savedParent.id, savedChild.id]
    });
  });

  it('keeps tile sizes and positions when a board is uploaded and then downloaded on another device', async () => {
    const board = {
      id: serverId(1),
      name: 'Sizes',
      email: me,
      isFixed: true,
      grid: {
        rows: 3,
        columns: 5,
        order: [
          ['yes', null, null, null, null],
          ['big', null, null, null, 'no'],
          [null, null, null, null, null]
        ]
      },
      tiles: [
        { id: 'yes', label: 'yes' },
        { id: 'big', label: 'big', rowSpan: 2, colSpan: 4 },
        { id: 'no', label: 'no' }
      ],
      lastEdited: '2026-01-02T00:00:00Z'
    };
    const older = {
      ...board,
      tiles: board.tiles.map(({ id, label }) => ({ id, label })),
      lastEdited: '2026-01-01T00:00:00Z'
    };
    const mine = {
      id: serverId(99),
      name: 'Mine',
      email: me,
      rootBoard: board.id,
      boards: [board.id],
      lastEdited: '2026-01-01T00:00:00Z'
    };
    const server = fakeServer({ boards: [older], communicators: [mine] });
    API.getBoardsByIds.mockImplementation(async (ids) => ({
      data: ids.map((id) => clone(server.boards.get(id)))
    }));
    const manifest = () =>
      [...server.boards.values()].map(({ id, lastEdited }) => ({
        id,
        lastEdited
      }));
    const editor = storeWith({
      boards: [board],
      syncMeta: { [board.id]: { status: SYNC_STATUS.PENDING } },
      communicator: mine
    });
    const otherDevice = storeWith({
      boards: [older],
      syncMeta: { [board.id]: { status: SYNC_STATUS.SYNCED } },
      communicator: mine
    });

    await editor.dispatch(syncBoards(manifest()));
    await otherDevice.dispatch(syncBoards(manifest()));

    [
      server.boards.get(board.id),
      editor.getState().board.boards[0],
      otherDevice.getState().board.boards[0]
    ].forEach(({ tiles, grid }) => {
      expect(tiles).toEqual(board.tiles);
      expect(grid).toEqual(board.grid);
    });
  });

  it('saves the default boards that link to a new board with their translated names', async () => {
    await importTranslation('es-ES');
    const child = {
      id: shortid.generate(),
      name: 'Animals',
      email: me,
      tiles: []
    };
    const people = {
      id: shortid.generate(),
      nameKey: 'cboard.symbol.people',
      email: 'support@cboard.io',
      tiles: [{ id: shortid.generate(), loadBoard: child.id }]
    };
    const mine = {
      id: serverId(99),
      email: me,
      rootBoard: child.id,
      boards: [child.id]
    };
    const server = fakeServer({ communicators: [mine] });
    const store = storeWith({
      boards: [child, people],
      syncMeta: { [child.id]: { status: SYNC_STATUS.PENDING } },
      communicator: mine,
      lang: 'es-ES'
    });

    await store.dispatch(syncBoards([]));

    const names = ['Animals', 'gente'];
    expect(store.getState().board.boards.map((b) => b.name)).toEqual(names);
    expect([...server.boards.values()].map((b) => b.name)).toEqual(names);
  });

  it('does not recreate a parent deleted offline when its child gets a server id', async () => {
    const child = {
      id: shortid.generate(),
      name: 'Animals',
      email: me,
      tiles: []
    };
    const parent = {
      id: shortid.generate(),
      name: 'Words',
      email: me,
      tiles: [{ id: shortid.generate(), loadBoard: child.id }]
    };
    const mine = {
      id: serverId(99),
      email: me,
      rootBoard: child.id,
      boards: [child.id]
    };
    const server = fakeServer({ communicators: [mine] });
    const store = storeWith({
      boards: [parent, child],
      syncMeta: { [child.id]: { status: SYNC_STATUS.PENDING } },
      communicator: mine
    });

    store.dispatch(deleteBoard(parent.id));
    const result = await store.dispatch(syncBoards([]));

    expect(result).toEqual({ success: true });
    expect([...server.boards.values()]).toMatchObject([{ name: child.name }]);
    expect(store.getState().board.boards).toMatchObject([{ name: child.name }]);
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

  it('saves a parent once for its uploaded folder, not again after each later upload', async () => {
    const animals = {
      id: shortid.generate(),
      name: 'Animals',
      email: me,
      tiles: []
    };
    const colors = {
      id: shortid.generate(),
      name: 'Colors',
      email: me,
      tiles: []
    };
    const home = {
      id: serverId(80),
      name: 'Home',
      email: me,
      tiles: [
        { id: shortid.generate(), label: 'Animals', loadBoard: animals.id }
      ],
      lastEdited: '2026-01-01T00:00:00Z'
    };
    const mine = {
      id: serverId(99),
      email: me,
      rootBoard: home.id,
      boards: [home.id, animals.id, colors.id]
    };
    fakeServer({ boards: [home], communicators: [mine] });
    // Boards are uploaded in this order. Colors has to come after Animals, so
    // that it is uploaded once Home has already been saved for its folder.
    const store = storeWith({
      boards: [home, animals, colors],
      syncMeta: {
        [home.id]: { status: SYNC_STATUS.SYNCED },
        [animals.id]: { status: SYNC_STATUS.PENDING },
        [colors.id]: { status: SYNC_STATUS.PENDING }
      },
      communicator: mine
    });

    const result = await store.dispatch(syncBoards([clone(home)]));

    expect(result).toEqual({ success: true });
    // Home is saved for its folder's new id. Colors has nothing to do with it.
    const savesOfHome = API.updateBoard.mock.calls.filter(
      ([board]) => board.id === home.id
    );
    expect(savesOfHome).toHaveLength(1);
  });

  it('keeps a tile added while a newer copy of its board is being downloaded', async () => {
    const yesTile = { id: shortid.generate(), label: 'yes' };
    const remoteTile = { id: shortid.generate(), label: 'no' };
    const newTile = { id: shortid.generate(), label: 'dog' };
    const home = {
      id: serverId(80),
      name: 'Home',
      email: me,
      tiles: [yesTile],
      lastEdited: '2026-01-01T00:00:00Z'
    };
    const newerHome = {
      ...home,
      tiles: [yesTile, remoteTile],
      lastEdited: '2026-01-02T00:00:00Z'
    };
    const mine = {
      id: serverId(99),
      email: me,
      rootBoard: home.id,
      boards: [home.id]
    };
    const server = fakeServer({ boards: [newerHome], communicators: [mine] });
    const store = storeWith({
      boards: [home],
      syncMeta: { [home.id]: { status: SYNC_STATUS.SYNCED } },
      communicator: mine
    });
    // The person adds the tile after sync asks for the board and before the
    // server's copy arrives.
    API.getBoardsByIds.mockImplementation(async (ids) => {
      const data = ids.map((id) => clone(server.boards.get(id)));
      store.dispatch(createTile(newTile, home.id));
      return { data };
    });

    const result = await store.dispatch(
      syncBoards([{ id: home.id, lastEdited: newerHome.lastEdited }])
    );

    expect(result).toEqual({ success: true });
    expect(API.getBoardsByIds).toHaveBeenCalledTimes(1);
    // The last write wins, so the server's extra tile is not merged in.
    const tiles = [yesTile, newTile];
    expect(store.getState().board.boards[0].tiles).toEqual(tiles);
    expect(server.boards.get(home.id).tiles).toEqual(tiles);
  });

  it('repairs a self-link on the server on the next sync after a failed update without creating another board (issue #2766)', async () => {
    const homeId = shortid.generate();
    const home = {
      id: homeId,
      name: 'Home',
      email: me,
      tiles: [{ id: shortid.generate(), label: 'Self', loadBoard: homeId }],
      lastEdited: '2026-01-01T00:00:00Z'
    };
    const mine = {
      id: serverId(99),
      name: 'Mine',
      email: me,
      rootBoard: homeId,
      boards: [homeId],
      lastEdited: '2026-01-01T00:00:00Z'
    };
    const server = fakeServer({ communicators: [mine] });
    const defaultUpdateBoard = API.updateBoard.getMockImplementation();
    API.updateBoard
      .mockRejectedValueOnce(
        Object.assign(new Error('HTTP 503'), { response: { status: 503 } })
      )
      .mockImplementation(defaultUpdateBoard);
    rs.spyOn(console, 'error').mockImplementation(() => {});

    const store = storeWith({
      boards: [home],
      syncMeta: { [homeId]: { status: SYNC_STATUS.PENDING } },
      communicator: mine
    });

    await store.dispatch(updateApiObjectsNoChild(home, true));

    expect(API.createBoard).toHaveBeenCalledTimes(1);
    expect(API.updateBoard).not.toHaveBeenCalled();
    expect(server.boards.size).toBe(1);
    const [saved] = [...server.boards.values()];
    expect(saved.tiles[0].loadBoard).toBe(homeId);
    expect(store.getState().board.syncMeta[saved.id]).toEqual({
      status: SYNC_STATUS.PENDING
    });
    expect(
      store.getState().board.boards.find((b) => b.id === saved.id).markToUpdate
    ).toBeUndefined();

    const firstSync = await store.dispatch(
      syncBoards([{ id: saved.id, lastEdited: saved.lastEdited }])
    );

    expect(firstSync).toEqual({ success: true });
    expect(API.createBoard).toHaveBeenCalledTimes(1);
    expect(API.updateBoard).toHaveBeenCalledTimes(1);
    expect(server.boards.get(saved.id).tiles[0].loadBoard).toBe(homeId);
    expect(store.getState().board.syncMeta[saved.id]).toEqual({
      status: SYNC_STATUS.PENDING
    });

    const secondSync = await store.dispatch(
      syncBoards([{ id: saved.id, lastEdited: saved.lastEdited }])
    );

    expect(secondSync).toEqual({ success: true });
    expect(API.createBoard).toHaveBeenCalledTimes(1);
    expect(API.updateBoard).toHaveBeenCalledTimes(2);
    expect(server.boards.size).toBe(1);
    expect(server.boards.get(saved.id).tiles[0].loadBoard).toBe(saved.id);
    expect(store.getState().board.syncMeta).toEqual({
      [saved.id]: { status: SYNC_STATUS.SYNCED }
    });
  });

  it('repairs a self-linked board on the next sync while leaving a board without a self-link unchanged (issue #2766)', async () => {
    const selfId = shortid.generate();
    const selfBoard = {
      id: selfId,
      name: 'Self',
      email: me,
      tiles: [{ id: shortid.generate(), label: 'Self', loadBoard: selfId }],
      lastEdited: '2026-01-01T00:00:00Z'
    };
    const plainId = shortid.generate();
    const plainBoard = {
      id: plainId,
      name: 'Plain',
      email: me,
      tiles: [{ id: shortid.generate(), label: 'Dog' }],
      lastEdited: '2026-01-01T00:00:00Z'
    };
    const mine = {
      id: serverId(99),
      name: 'Mine',
      email: me,
      rootBoard: selfId,
      boards: [selfId, plainId],
      lastEdited: '2026-01-01T00:00:00Z'
    };
    const server = fakeServer({ communicators: [mine] });
    const store = storeWith({
      boards: [selfBoard, plainBoard],
      syncMeta: {
        [selfId]: { status: SYNC_STATUS.PENDING },
        [plainId]: { status: SYNC_STATUS.PENDING }
      },
      communicator: mine
    });

    const uploadedSelfId = await store.dispatch(
      updateApiObjectsNoChild(selfBoard, true)
    );
    expect(API.createBoard).toHaveBeenCalledTimes(1);
    expect(API.updateBoard).not.toHaveBeenCalled();
    expect(server.boards.get(uploadedSelfId).tiles[0].loadBoard).toBe(selfId);
    expect(store.getState().board.syncMeta[uploadedSelfId]).toEqual({
      status: SYNC_STATUS.PENDING
    });
    expect(
      store.getState().board.boards.find((b) => b.id === uploadedSelfId)
        .markToUpdate
    ).toBeUndefined();

    const uploadedPlainId = await store.dispatch(
      updateApiObjectsNoChild(plainBoard, true)
    );
    expect(API.createBoard).toHaveBeenCalledTimes(2);
    expect(API.updateBoard).not.toHaveBeenCalled();
    expect(store.getState().board.syncMeta[uploadedPlainId]).toEqual({
      status: SYNC_STATUS.SYNCED
    });
    expect(
      store.getState().board.boards.find((b) => b.id === uploadedPlainId)
        .markToUpdate
    ).toBeUndefined();

    const manifest = [uploadedSelfId, uploadedPlainId].map((id) => ({
      id,
      lastEdited: server.boards.get(id).lastEdited
    }));
    const result = await store.dispatch(syncBoards(manifest));

    expect(result).toEqual({ success: true });
    expect(API.createBoard).toHaveBeenCalledTimes(2);
    expect(API.updateBoard).toHaveBeenCalledTimes(1);
    expect(server.boards.get(uploadedSelfId).tiles[0].loadBoard).toBe(
      uploadedSelfId
    );
    expect(store.getState().board.syncMeta).toEqual({
      [uploadedSelfId]: { status: SYNC_STATUS.SYNCED },
      [uploadedPlainId]: { status: SYNC_STATUS.SYNCED }
    });
  });
});

describe('what follows a board to its server id when syncBoards first uploads it', () => {
  // Default boards exist only on the device, under ids every device shares.
  const defaultHome = {
    id: 'root',
    name: 'Home',
    email: 'support@cboard.io',
    tiles: []
  };
  const savedAs = (server, name) =>
    [...server.boards.values()].find((board) => board.name === name);

  it('the open board, the back history and the address', async () => {
    const home = {
      id: serverId(80),
      name: 'Home',
      email: me,
      tiles: [],
      lastEdited: '2026-01-01T00:00:00Z'
    };
    const words = {
      id: shortid.generate(),
      name: 'Words',
      email: me,
      tiles: []
    };
    const mine = {
      id: serverId(99),
      email: me,
      rootBoard: home.id,
      boards: [home.id, words.id]
    };
    const server = fakeServer({ boards: [home], communicators: [mine] });
    const store = storeWith({
      boards: [home, words],
      syncMeta: {
        [home.id]: { status: SYNC_STATUS.SYNCED },
        [words.id]: { status: SYNC_STATUS.PENDING }
      },
      communicator: mine,
      activeBoardId: home.id
    });
    store.dispatch(changeBoard(words.id));
    history.replace(`/board/${words.id}`);

    const result = await store.dispatch(syncBoards([clone(home)]));

    expect(result).toEqual({ success: true });
    const { id } = savedAs(server, 'Words');
    expect(store.getState().board.activeBoardId).toBe(id);
    expect(store.getState().board.navHistory).toEqual([home.id, id]);
    expect(history.location.pathname).toBe(`/board/${id}`);
  });

  it('the open default board and the back history, when it is uploaded because its folder was', async () => {
    const animals = {
      id: shortid.generate(),
      name: 'Animals',
      email: me,
      tiles: []
    };
    const home = {
      ...defaultHome,
      tiles: [
        { id: shortid.generate(), label: 'Animals', loadBoard: animals.id }
      ]
    };
    const mine = {
      id: serverId(99),
      email: me,
      rootBoard: home.id,
      boards: [home.id, animals.id]
    };
    const server = fakeServer({ communicators: [mine] });
    // Only the folder is waiting. Once it is uploaded, the default board that
    // links to it is saved as the user's own board too.
    const store = storeWith({
      boards: [home, animals],
      syncMeta: { [animals.id]: { status: SYNC_STATUS.PENDING } },
      communicator: mine,
      activeBoardId: home.id
    });

    const result = await store.dispatch(syncBoards([]));

    expect(result).toEqual({ success: true });
    const { id } = savedAs(server, 'Home');
    expect(store.getState().board.activeBoardId).toBe(id);
    expect(store.getState().board.navHistory).toEqual([id]);
    // The address is not checked: in this case sync leaves it on the old id.
  });

  it('a board set whose home board it is, on the device and the server', async () => {
    const mine = {
      id: serverId(99),
      email: me,
      rootBoard: defaultHome.id,
      boards: [defaultHome.id],
      defaultBoardsIncluded: [
        { nameOnJSON: 'advanced', homeBoard: defaultHome.id },
        { nameOnJSON: 'picSeePal', homeBoard: 'jjmlUcQs19' }
      ]
    };
    const server = fakeServer({ communicators: [mine] });
    // Edited offline, so it is waiting to be saved as the user's own board.
    const store = storeWith({
      boards: [defaultHome],
      syncMeta: { [defaultHome.id]: { status: SYNC_STATUS.PENDING } },
      communicator: mine
    });

    const result = await store.dispatch(syncBoards([]));

    expect(result).toEqual({ success: true });
    const boardSets = [
      { nameOnJSON: 'advanced', homeBoard: savedAs(server, 'Home').id },
      { nameOnJSON: 'picSeePal', homeBoard: 'jjmlUcQs19' }
    ];
    const [communicator] = store.getState().communicator.communicators;
    expect(communicator.defaultBoardsIncluded).toEqual(boardSets);
    expect(server.communicators.get(mine.id).defaultBoardsIncluded).toEqual(
      boardSets
    );
  });

  it('a communicator whose save failed, once the next sync sends it', async () => {
    const home = {
      id: serverId(80),
      name: 'Home',
      email: me,
      tiles: [],
      lastEdited: '2026-01-01T00:00:00Z'
    };
    const words = {
      id: shortid.generate(),
      name: 'Words',
      email: me,
      tiles: []
    };
    const mine = {
      id: serverId(99),
      email: me,
      rootBoard: home.id,
      boards: [home.id, words.id],
      lastEdited: '2026-01-01T00:00:00Z'
    };
    const server = fakeServer({ boards: [home], communicators: [mine] });
    const store = storeWith({
      boards: [home, words],
      syncMeta: {
        [home.id]: { status: SYNC_STATUS.SYNCED },
        [words.id]: { status: SYNC_STATUS.PENDING }
      },
      communicator: mine
    });
    // The board is uploaded, but saving the communicator that lists it fails.
    API.updateCommunicator.mockRejectedValueOnce(new Error('Network Error'));
    rs.spyOn(console, 'error').mockImplementation(() => {});
    await store.dispatch(syncBoards([clone(home)]));
    const onServer = clone(server.communicators.get(mine.id));
    expect(onServer.boards).toEqual([home.id, words.id]);

    await store.dispatch(syncCommunicators([onServer]));

    const boards = [home.id, savedAs(server, 'Words').id];
    const [communicator] = store.getState().communicator.communicators;
    expect(communicator.boards).toEqual(boards);
    expect(server.communicators.get(mine.id).boards).toEqual(boards);
  });

  it('the communicator a new user gets, and not the built-in one it was made from', async () => {
    const [builtIn] = defaultCommunicators;
    const server = fakeServer();
    // Signed in, still on the built-in communicator, home board edited offline.
    const store = storeWith({
      boards: [defaultHome],
      syncMeta: { [defaultHome.id]: { status: SYNC_STATUS.PENDING } },
      communicator: builtIn
    });

    const result = await store.dispatch(syncBoards([]));

    expect(result).toEqual({ success: true });
    const { id } = savedAs(server, 'Home');
    const [stillBuiltIn, own] = store.getState().communicator.communicators;
    expect(own).toMatchObject({ email: me, rootBoard: id, boards: [id] });
    expect(stillBuiltIn).toEqual(builtIn);
  });
});

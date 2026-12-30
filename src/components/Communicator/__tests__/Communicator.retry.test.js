import shortid from 'shortid';
import { renderHook } from '../../../common/renderHook';
import {
  me,
  serverId,
  clone,
  fakeServer,
  storeWith
} from '../../../__test__/support/boardHarness';
import API from '../../../api/api';
import {
  deleteApiBoard,
  deleteBoard,
  getApiObjects,
  updateApiObjects,
  updateApiObjectsNoChild
} from '../../Board/Board.actions';
import { LOGOUT } from '../../Account/Login/Login.constants';
import { SYNC_STATUS } from '../../Board/Board.constants';
import {
  editCommunicator,
  pushCommunicator,
  removeBoardFromCommunicators,
  upsertApiCommunicator
} from '../Communicator.actions';
import { hasPendingSyncCommunicators } from '../Communicator.selectors';
import useBoardCrud from '../CommunicatorDialog/hooks/useBoardCrud';

rs.mock('../../../api/api', () => ({
  __esModule: true,
  default: {
    getBoardsSync: rs.fn(),
    getBoardsByIds: rs.fn(),
    createBoard: rs.fn(),
    updateBoard: rs.fn(),
    deleteBoard: rs.fn(),
    getCommunicators: rs.fn(),
    createCommunicator: rs.fn(),
    updateCommunicator: rs.fn(),
    uploadBoardLocalMedia: rs.fn()
  }
}));
rs.mock('../../../appInsights', () => ({
  appInsights: { trackEvent: rs.fn(), trackException: rs.fn() }
}));

const january = '2026-01-01T00:00:00Z';
const { PENDING, SYNCED } = SYNC_STATUS;
const board = (id, extra) => ({
  id,
  name: id,
  email: me,
  tiles: [],
  lastEdited: january,
  ...extra
});
const communicator = (id, boards, extra) => ({
  id,
  name: id,
  email: me,
  rootBoard: boards[0],
  boards,
  lastEdited: january,
  ...extra
});

// The fake server, plus the reads and the delete that a full sync makes.
function serverWith(saved) {
  const server = fakeServer(saved);
  API.getBoardsSync.mockImplementation(async () => ({
    data: [...server.boards.values()].map(({ id, lastEdited }) => ({
      id,
      lastEdited
    }))
  }));
  API.getBoardsByIds.mockImplementation(async (ids) =>
    ids
      .filter((id) => server.boards.has(id))
      .map((id) => clone(server.boards.get(id)))
  );
  API.deleteBoard.mockImplementation(async (id) => {
    server.boards.delete(id);
    return { id };
  });
  API.getCommunicators.mockImplementation(async () => ({
    data: clone([...server.communicators.values()])
  }));
  return server;
}

// Fails every call to these endpoints until the returned function is called.
function breakEndpoints(...names) {
  const working = names.map((name) => API[name].getMockImplementation());
  names.forEach((name) =>
    API[name].mockRejectedValue(new Error('Network Error'))
  );
  return () =>
    names.forEach((name, i) => API[name].mockImplementation(working[i]));
}

const sync = (store) => store.dispatch(getApiObjects('test'));
const statusOf = (store, id) =>
  store.getState().communicator.syncMeta[id]?.status;
const localCopy = (store, id) =>
  store.getState().communicator.communicators.find((c) => c.id === id);
const allSynced = (ids) =>
  Object.fromEntries(ids.map((id) => [id, { status: SYNCED }]));

beforeEach(() => {
  rs.spyOn(console, 'error').mockImplementation(() => {});
  rs.spyOn(console, 'log').mockImplementation(() => {});
});
afterEach(() => {
  rs.restoreAllMocks();
  Object.values(API).forEach((endpoint) => endpoint.mockReset());
});

describe('a communicator save that fails', () => {
  const home = board(serverId(80));

  it('is sent by the next sync, with no board left to upload', async () => {
    const words = board(shortid.generate(), { name: 'Words' });
    const mine = communicator(serverId(99), [home.id, words.id]);
    const server = serverWith({ boards: [home], communicators: [mine] });
    const store = storeWith({
      boards: [home, words],
      syncMeta: allSynced([home.id]),
      communicator: mine
    });
    const repair = breakEndpoints('updateCommunicator');

    const wordsId = await store.dispatch(updateApiObjectsNoChild(words, true));

    expect(server.boards.get(wordsId).name).toBe('Words');
    expect(server.communicators.get(mine.id).boards).toContain(words.id);
    expect(statusOf(store, mine.id)).toBe(PENDING);
    expect(hasPendingSyncCommunicators(store.getState())).toBe(true);

    // Still failing: it keeps waiting.
    await sync(store);
    expect(statusOf(store, mine.id)).toBe(PENDING);

    repair();
    API.createBoard.mockClear();
    await sync(store);

    expect(API.createBoard).not.toHaveBeenCalled();
    expect(server.communicators.get(mine.id).boards).toEqual([
      home.id,
      wordsId
    ]);
    expect(statusOf(store, mine.id)).toBe(SYNCED);
    expect(hasPendingSyncCommunicators(store.getState())).toBe(false);

    // Nothing is sent again once it is saved.
    API.updateCommunicator.mockClear();
    await sync(store);
    expect(API.updateCommunicator).not.toHaveBeenCalled();
  });

  it.each([
    ['a board', 0],
    ['a folder and the board that links to it', 1]
  ])(
    'does not stop the other boards from being updated after %s is created',
    async (_, withFolder) => {
      const words = board(shortid.generate(), { name: 'Words' });
      // Already on the server, linking to the new board by its local id.
      const parent = board(serverId(81), {
        name: 'Parent',
        tiles: [{ id: shortid.generate(), loadBoard: words.id }]
      });
      const mine = communicator(serverId(99), [parent.id, words.id]);
      const server = serverWith({
        boards: [home, parent],
        communicators: [mine]
      });
      const store = storeWith({
        boards: [home, parent, words],
        syncMeta: allSynced([home.id, parent.id]),
        communicator: mine
      });
      breakEndpoints('updateCommunicator');

      await store.dispatch(
        withFolder
          ? updateApiObjects(words, home)
          : updateApiObjectsNoChild(words, true)
      );

      const [created] = [...server.boards.values()].filter(
        ({ name }) => name === 'Words'
      );
      await rs.waitFor(() =>
        expect(server.boards.get(parent.id).tiles[0].loadBoard).toBe(created.id)
      );
      expect(statusOf(store, mine.id)).toBe(PENDING);
    }
  );

  it('is retried for a communicator that is not active, after deleting its board offline', async () => {
    const featured = board(serverId(81));
    const a = communicator(serverId(98), [home.id]);
    const b = communicator(serverId(99), [home.id, featured.id], {
      defaultBoardsIncluded: [
        { nameOnJSON: 'advanced', homeBoard: home.id },
        { nameOnJSON: 'picSeePal', homeBoard: featured.id }
      ]
    });
    const server = serverWith({
      boards: [home, featured],
      communicators: [a, b]
    });
    const store = storeWith({
      boards: [home, featured],
      syncMeta: allSynced([home.id, featured.id]),
      communicators: [a, b]
    });
    const reconnect = breakEndpoints('updateCommunicator', 'deleteBoard');

    // What My Boards does when a board is deleted.
    store.dispatch(deleteBoard(featured.id));
    await expect(
      store.dispatch(
        pushCommunicator(
          {
            ...b,
            boards: [home.id],
            defaultBoardsIncluded: [b.defaultBoardsIncluded[0]]
          },
          { changeActive: false }
        )
      )
    ).rejects.toThrow('Network Error');
    expect(hasPendingSyncCommunicators(store.getState())).toBe(true);

    reconnect();
    await sync(store);

    const expected = {
      boards: [home.id],
      defaultBoardsIncluded: [{ nameOnJSON: 'advanced', homeBoard: home.id }]
    };
    expect(server.communicators.get(b.id)).toMatchObject(expected);
    expect(localCopy(store, b.id)).toMatchObject(expected);
    expect(server.boards.has(featured.id)).toBe(false);
    expect(store.getState().communicator.activeCommunicatorId).toBe(a.id);
    expect(server.communicators.get(a.id)).toEqual(a);
    expect(hasPendingSyncCommunicators(store.getState())).toBe(false);

    // Another device that still has B as it was gets the change.
    const other = storeWith({
      boards: [home, featured],
      syncMeta: allSynced([home.id, featured.id]),
      communicator: b
    });
    await sync(other);
    expect(localCopy(other, b.id)).toMatchObject(expected);
  });

  it('is retried for a communicator the server has never had, and creates it once', async () => {
    const mine = communicator(shortid.generate(), [home.id]);
    const server = serverWith({ boards: [home] });
    const store = storeWith({
      boards: [home],
      syncMeta: allSynced([home.id]),
      communicator: mine
    });
    const repair = breakEndpoints('createCommunicator');
    await expect(store.dispatch(pushCommunicator(mine))).rejects.toThrow();
    repair();

    await sync(store);
    await sync(store);

    const [saved, ...others] = server.communicators.values();
    expect(others).toEqual([]);
    expect(saved.boards).toEqual([home.id]);
    const state = store.getState().communicator;
    expect(state.communicators.map((c) => c.id)).toEqual([saved.id]);
    expect(state.activeCommunicatorId).toBe(saved.id);
    expect(state.syncMeta).toEqual({ [saved.id]: { status: SYNCED } });
  });

  it('gives way to a newer copy saved from another device', async () => {
    const mine = communicator(serverId(99), [home.id]);
    const server = serverWith({ boards: [home], communicators: [mine] });
    const store = storeWith({
      boards: [home],
      syncMeta: allSynced([home.id]),
      communicator: mine
    });
    store.dispatch(editCommunicator({ ...mine, name: 'Edited here' }));
    const newer = { ...mine, name: 'Edited later', lastEdited: '2999-01-01' };
    server.communicators.set(mine.id, newer);

    await sync(store);

    expect(API.updateCommunicator).not.toHaveBeenCalled();
    expect(localCopy(store, mine.id)).toEqual(newer);
    expect(statusOf(store, mine.id)).toBe(SYNCED);
  });
});

// Like hold(), but the server has already saved what it was sent.
function holdAnswer(name) {
  const working = API[name].getMockImplementation();
  let release;
  const released = new Promise((resolve) => {
    release = resolve;
  });
  API[name].mockImplementationOnce(async (body) => {
    const saved = await working(body);
    await released;
    return saved;
  });
  return release;
}

describe('a communicator save that is still in progress', () => {
  const home = board(serverId(80));

  // Holds the next call to an endpoint until the returned function is called.
  function hold(name, fails = false) {
    const working = API[name].getMockImplementation();
    let release;
    let holding = false;
    const released = new Promise((resolve) => {
      release = resolve;
    });
    API[name].mockImplementationOnce(async (body) => {
      const sent = clone(body);
      holding = true;
      await released;
      if (fails) throw new Error('Network Error');
      return working(sent);
    });
    return Object.assign(release, { isHolding: () => holding });
  }

  it('does not hide an edit made meanwhile', async () => {
    const mine = communicator(serverId(99), [home.id]);
    const server = serverWith({ boards: [home], communicators: [mine] });
    const store = storeWith({
      boards: [home],
      syncMeta: allSynced([home.id]),
      communicator: mine
    });
    const release = hold('updateCommunicator');

    const saving = store.dispatch(pushCommunicator({ ...mine, name: 'First' }));
    store.dispatch(editCommunicator({ ...mine, name: 'Second' }));
    release();
    await saving;

    expect(server.communicators.get(mine.id).name).toBe('First');
    expect(statusOf(store, mine.id)).toBe(PENDING);

    await sync(store);

    expect(server.communicators.get(mine.id).name).toBe('Second');
    expect(localCopy(store, mine.id).name).toBe('Second');
    expect(statusOf(store, mine.id)).toBe(SYNCED);
  });

  it.each([
    ['in order', [0, 1]],
    ['out of order', [1, 0]]
  ])(
    'never overwrites a later edit, when two saves are answered %s',
    async (_, order) => {
      const mine = communicator(serverId(99), [home.id]);
      const server = serverWith({ boards: [home], communicators: [mine] });
      const store = storeWith({
        boards: [home],
        syncMeta: allSynced([home.id]),
        communicator: mine
      });
      const releases = [];
      const saves = [];
      for (const name of ['First', 'Second']) {
        releases.push(hold('updateCommunicator'));
        saves.push(store.dispatch(pushCommunicator({ ...mine, name })));
      }

      for (const i of order) {
        releases[i]();
        // Long enough for a save that is already on its way to be answered.
        await new Promise((resolve) => setTimeout(resolve));
      }
      await Promise.all(saves);

      expect(statusOf(store, mine.id)).toBe(SYNCED);
      await sync(store);
      expect(server.communicators.get(mine.id).name).toBe('Second');
      expect(localCopy(store, mine.id).name).toBe('Second');
    }
  );

  it.each([
    ['works', false, ['First', 'Third']],
    ['fails', true, ['Third']]
  ])(
    'sends the edits made meanwhile once, when it %s',
    async (_, fails, savedNames) => {
      const mine = communicator(serverId(99), [home.id]);
      const server = serverWith({ boards: [home], communicators: [mine] });
      const store = storeWith({
        boards: [home],
        syncMeta: allSynced([home.id]),
        communicator: mine
      });
      const names = [];
      const update = API.updateCommunicator.getMockImplementation();
      API.updateCommunicator.mockImplementation(async (body) => {
        const saved = await update(body);
        names.push(saved.name);
        return saved;
      });
      const release = hold('updateCommunicator', fails);

      const saves = ['First', 'Second', 'Third'].map((name) =>
        store.dispatch(pushCommunicator({ ...mine, name }))
      );
      release();
      const results = await Promise.allSettled(saves);

      expect(results.map(({ status }) => status)).toEqual([
        fails ? 'rejected' : 'fulfilled',
        'fulfilled',
        'fulfilled'
      ]);
      expect(names).toEqual(savedNames);
      expect(server.communicators.get(mine.id).name).toBe('Third');
      expect(statusOf(store, mine.id)).toBe(SYNCED);
    }
  );

  it('does not bring back a board removed while a sync retries the save', async () => {
    const featured = board(serverId(81));
    const homeSet = { nameOnJSON: 'advanced', homeBoard: home.id };
    const a = communicator(serverId(98), [home.id]);
    const b = communicator(serverId(99), [home.id, featured.id], {
      defaultBoardsIncluded: [
        homeSet,
        { nameOnJSON: 'picSeePal', homeBoard: featured.id }
      ]
    });
    const saved = { boards: [home, featured], communicators: [a, b] };
    const server = serverWith(saved);
    const device = {
      ...saved,
      syncMeta: allSynced([home.id, featured.id])
    };
    const store = storeWith(device);
    const save = (changes) =>
      store.dispatch(
        pushCommunicator({ ...b, ...changes }, { changeActive: false })
      );
    const repair = breakEndpoints('updateCommunicator');
    await expect(save({ name: 'Renamed' })).rejects.toThrow('Network Error');
    repair();

    const release = hold('updateCommunicator');
    const retrying = sync(store);
    await rs.waitFor(() => expect(release.isHolding()).toBe(true));
    const removed = {
      name: 'Renamed',
      boards: [home.id],
      defaultBoardsIncluded: [homeSet]
    };
    const removing = save(removed);
    release();
    await Promise.all([retrying, removing]);
    await sync(store);

    expect(server.communicators.get(b.id)).toMatchObject(removed);
    expect(localCopy(store, b.id)).toMatchObject(removed);
    const other = storeWith(device);
    await sync(other);
    expect(localCopy(other, b.id)).toMatchObject(removed);
  });

  it('does not let a sync replace a later edit with what was just saved', async () => {
    const mine = communicator(serverId(99), [home.id]);
    const server = serverWith({ boards: [home], communicators: [mine] });
    const store = storeWith({
      boards: [home],
      syncMeta: allSynced([home.id]),
      communicator: mine
    });
    // Stored with a later time than the second edit, but not answered yet.
    let answer;
    API.updateCommunicator.mockImplementationOnce((body) => {
      const saved = { ...clone(body), lastEdited: '2999-01-01' };
      server.communicators.set(mine.id, saved);
      return new Promise((resolve) => {
        answer = () => resolve(clone(saved));
      });
    });

    const saving = store.dispatch(pushCommunicator({ ...mine, name: 'First' }));
    store.dispatch(editCommunicator({ ...mine, name: 'Second' }));
    await sync(store);
    expect(localCopy(store, mine.id).name).toBe('Second');

    answer();
    await saving;
    await sync(store);
    expect(server.communicators.get(mine.id).name).toBe('Second');
    expect(localCopy(store, mine.id).name).toBe('Second');
  });

  it('is not repeated by an edit, which would create the communicator twice', async () => {
    const mine = communicator(shortid.generate(), [home.id]);
    const server = serverWith({ boards: [home] });
    const store = storeWith({
      boards: [home],
      syncMeta: allSynced([home.id]),
      communicator: mine
    });
    const release = hold('createCommunicator');

    const saves = ['First', 'Second'].map((name) =>
      store.dispatch(pushCommunicator({ ...mine, name }))
    );
    release();
    await Promise.all(saves);

    const [saved, ...others] = server.communicators.values();
    expect(others).toEqual([]);
    expect(saved.name).toBe('Second');
    expect(statusOf(store, saved.id)).toBe(SYNCED);
  });

  it('is not started again by a sync, which would create the communicator twice', async () => {
    const mine = communicator(shortid.generate(), [home.id]);
    const server = serverWith({ boards: [home] });
    const store = storeWith({
      boards: [home],
      syncMeta: allSynced([home.id]),
      communicator: mine
    });
    store.dispatch(editCommunicator(mine));
    const release = hold('createCommunicator');

    const saving = store.dispatch(
      upsertApiCommunicator(localCopy(store, mine.id))
    );
    await sync(store);
    release();
    await saving;
    await sync(store);

    expect(API.createCommunicator).toHaveBeenCalledTimes(1);
    expect(server.communicators.size).toBe(1);
    expect(hasPendingSyncCommunicators(store.getState())).toBe(false);
  });

  it('leaves one copy when a sync gets the new communicator before the answer', async () => {
    const [a, b] = [81, 82].map((n) => board(serverId(n)));
    const mine = communicator(shortid.generate(), [home.id, a.id]);
    const boards = [home, a, b];
    const server = serverWith({ boards });
    const boardsSynced = allSynced(boards.map(({ id }) => id));
    const store = storeWith({
      boards,
      syncMeta: boardsSynced,
      communicator: mine
    });
    const release = holdAnswer('createCommunicator');

    const saves = [
      [home.id, a.id],
      [home.id, a.id, b.id]
    ].map((ids) => store.dispatch(pushCommunicator({ ...mine, boards: ids })));
    await sync(store);
    release();
    await Promise.all(saves);
    await sync(store);

    const [saved, ...others] = server.communicators.values();
    expect(others).toEqual([]);
    expect(saved.boards).toEqual([home.id, a.id, b.id]);
    const state = store.getState().communicator;
    expect(state.communicators.map(({ id }) => id)).toEqual([saved.id]);
    expect(state.activeCommunicatorId).toBe(saved.id);

    await store.dispatch(removeBoardFromCommunicators(a.id));
    await sync(store);
    const other = storeWith({
      boards,
      syncMeta: boardsSynced,
      communicator: saved
    });
    await sync(other);

    const expected = [home.id, b.id];
    expect(server.communicators.get(saved.id).boards).toEqual(expected);
    expect(localCopy(store, saved.id).boards).toEqual(expected);
    expect(localCopy(other, saved.id).boards).toEqual(expected);
  });

  it.each([
    ['first save', 'createCommunicator', shortid.generate()],
    ['update', 'updateCommunicator', serverId(99)]
  ])(
    'leaves nothing behind when the user logs out before the answer to the %s',
    async (_, endpoint, id) => {
      const mine = communicator(id, [home.id]);
      serverWith({ boards: [home], communicators: [mine] });
      const store = storeWith({ boards: [home], communicator: mine });
      const release = holdAnswer(endpoint);

      const saving = store.dispatch(pushCommunicator(mine));
      store.dispatch({ type: LOGOUT });
      const loggedOut = clone(store.getState().communicator);
      release();
      await saving;

      expect(store.getState().communicator).toEqual({
        ...loggedOut,
        isFetching: false
      });
    }
  );
});

describe('a board deleted from My Boards', () => {
  const [home, a, b] = [80, 81, 82].map((n) => board(serverId(n)));
  const boards = [home, a, b];
  const boardsSynced = allSynced(boards.map(({ id }) => id));

  // Deletes a board with the hook of the dialog, connected to the store.
  function deleteMyBoard(store, deleted) {
    const { result } = renderHook(useBoardCrud, {
      initialProps: {
        intl: { formatMessage: ({ id }) => id },
        userData: store.getState().app.userData,
        deleteBoard: (id) => store.dispatch(deleteBoard(id)),
        deleteApiBoard: (id) => store.dispatch(deleteApiBoard(id)),
        removeBoardFromCommunicators: (id) =>
          store.dispatch(removeBoardFromCommunicators(id)),
        removeBoardFromList: rs.fn(),
        showNotification: rs.fn()
      }
    });
    return result.current.deleteMyBoard(deleted);
  }

  it('is taken out of every communicator, without changing the active one', async () => {
    const mine = communicator(serverId(98), [home.id, b.id]);
    const withBoard = communicator(serverId(99), [home.id, a.id]);
    const withDefault = communicator(serverId(97), [home.id], {
      defaultBoardsIncluded: [
        { nameOnJSON: 'advanced', homeBoard: home.id },
        { nameOnJSON: 'basic', homeBoard: a.id }
      ]
    });
    const communicators = [mine, withBoard, withDefault];
    const server = serverWith({ boards, communicators });
    const store = storeWith({ boards, syncMeta: boardsSynced, communicators });

    await deleteMyBoard(store, a);

    expect(API.updateCommunicator).toHaveBeenCalledTimes(2);
    expect(server.communicators.get(withBoard.id).boards).toEqual([home.id]);
    expect(
      server.communicators.get(withDefault.id).defaultBoardsIncluded
    ).toEqual([{ nameOnJSON: 'advanced', homeBoard: home.id }]);
    expect(store.getState().communicator.activeCommunicatorId).toBe(mine.id);
  });

  it('is taken out of a communicator that a sync creates before the answer', async () => {
    const mine = communicator(shortid.generate(), [home.id, a.id, b.id]);
    const server = serverWith({ boards });
    const store = storeWith({
      boards,
      syncMeta: boardsSynced,
      communicator: mine
    });
    const repair = breakEndpoints('createCommunicator');
    await store.dispatch(pushCommunicator(mine)).catch(() => {});
    expect(statusOf(store, mine.id)).toBe(PENDING);
    repair();
    API.createCommunicator.mockClear();

    const release = holdAnswer('deleteBoard');
    const deleting = deleteMyBoard(store, a);
    await sync(store);
    release();
    await deleting;
    await sync(store);

    expect(API.createCommunicator).toHaveBeenCalledTimes(1);
    const [saved, ...others] = server.communicators.values();
    expect(others).toEqual([]);
    expect(saved.boards).toEqual([home.id, b.id]);
    const { communicators } = store.getState().communicator;
    expect(communicators.map(({ id }) => id)).toEqual([saved.id]);
    expect(communicators[0].boards).toEqual([home.id, b.id]);
    expect(hasPendingSyncCommunicators(store.getState())).toBe(false);
  });

  it('does not undo a change from another device that a sync gets before the answer', async () => {
    const mine = communicator(serverId(99), [home.id, a.id]);
    const newer = {
      ...mine,
      boards: [home.id, a.id, b.id],
      lastEdited: '2026-01-02T00:00:00Z'
    };
    const server = serverWith({ boards, communicators: [newer] });
    const store = storeWith({
      boards,
      syncMeta: boardsSynced,
      communicator: mine
    });

    const release = holdAnswer('deleteBoard');
    const deleting = deleteMyBoard(store, a);
    await sync(store);
    release();
    await deleting;
    await sync(store);

    const expected = [home.id, b.id];
    expect(server.communicators.get(mine.id).boards).toEqual(expected);
    expect(localCopy(store, mine.id).boards).toEqual(expected);
  });
});

describe('hasPendingSyncCommunicators', () => {
  const builtIn = communicator('cboard_default', ['root'], {
    email: 'support@cboard.io'
  });

  it.each([
    ['is logged in', { email: me, name: 'Me' }],
    ['is logged out', {}]
  ])(
    'ignores an edited built-in communicator when the user %s',
    async (_, userData) => {
      serverWith({});
      const store = storeWith({
        boards: [],
        communicator: builtIn,
        userData
      });

      store.dispatch(editCommunicator({ ...builtIn, name: 'Edited' }));

      expect(statusOf(store, builtIn.id)).toBe(PENDING);
      expect(hasPendingSyncCommunicators(store.getState())).toBe(false);
      await sync(store);
      expect(API.createCommunicator).not.toHaveBeenCalled();
    }
  );

  it('accepts state saved before communicators had syncMeta', () => {
    const mine = communicator(serverId(99), ['root']);
    const store = storeWith({ boards: [], communicator: mine });
    const state = store.getState();
    const { syncMeta, ...older } = state.communicator;

    expect(hasPendingSyncCommunicators({ ...state, communicator: older })).toBe(
      false
    );
  });
});

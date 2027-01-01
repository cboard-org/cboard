import {
  me,
  serverId,
  clone,
  fakeServer,
  storeWith
} from '../../../__test__/support/boardHarness';
import API from '../../../api/api';
import defaultCommunicators from '../../../api/communicators';
import { DEFAULT_BOARDS } from '../../../helpers';
import history from '../../../history';
import { syncCommunicators } from '../../Communicator/Communicator.actions';
import {
  changeDefaultBoard,
  deleteBoard,
  syncBoards,
  updateBoard
} from '../Board.actions';
import { SYNC_STATUS } from '../Board.constants';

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
rs.mock('../../../appInsights', () => ({
  appInsights: { trackEvent: rs.fn(), trackException: rs.fn() }
}));

const { advanced, picSeePal } = DEFAULT_BOARDS;
const [newHome, ...newChildren] = picSeePal;
const [defaultCommunicator] = defaultCommunicators;
const guest = {};
const mine = {
  id: serverId(99),
  email: me,
  name: 'Mine',
  rootBoard: 'root',
  boards: ['root'],
  defaultBoardsIncluded: [{ nameOnJSON: 'advanced', homeBoard: 'root' }],
  lastEdited: '2026-01-01T00:00:00Z'
};
// Boards saved before the Universal Core set existed.
const beforeTheSet = { boards: advanced, activeBoardId: 'root' };

const boardsIn = (store) => store.getState().board.boards;
const metaIn = (store) => store.getState().board.syncMeta;
const activeCommunicator = (store) => {
  const { communicators, activeCommunicatorId } = store.getState().communicator;
  return communicators.find(({ id }) => id === activeCommunicatorId);
};
const homeOfSet = (store, setName) =>
  activeCommunicator(store).defaultBoardsIncluded.find(
    ({ nameOnJSON }) => nameOnJSON === setName
  )?.homeBoard;

beforeEach(() => history.replace('/board/root'));
afterEach(() => rs.restoreAllMocks());

describe('choosing a set whose boards are not saved', () => {
  it.each([
    { who: 'a guest', userData: guest, communicator: defaultCommunicator },
    { who: 'a logged-in user', communicator: mine }
  ])('adds them and opens its home board, for $who', (options) => {
    const store = storeWith({ ...beforeTheSet, ...options });

    store.dispatch(changeDefaultBoard('picSeePal'));

    expect(boardsIn(store)).toEqual([...advanced, ...picSeePal]);
    expect(store.getState().board.activeBoardId).toBe(newHome.id);
    expect(history.location.pathname).toBe(`/board/${newHome.id}`);
    expect(activeCommunicator(store)).toMatchObject({
      rootBoard: newHome.id,
      boards: ['root', newHome.id]
    });
    expect(homeOfSet(store, 'picSeePal')).toBe(newHome.id);
  });

  it('does not upload them on the next sync', async () => {
    const server = fakeServer({ communicators: [mine] });
    const store = storeWith({ ...beforeTheSet, communicator: mine });
    store.dispatch(changeDefaultBoard('picSeePal'));

    await store.dispatch(syncBoards([]));

    expect(metaIn(store)).toEqual({});
    expect(server.boards.size).toBe(0);
    expect(boardsIn(store)).toEqual([...advanced, ...picSeePal]);
  });

  it('keeps the ones already saved as they are', () => {
    const edited = { ...newChildren[0], name: 'My words', tiles: [] };
    const store = storeWith({
      boards: [...advanced, edited],
      syncMeta: { [edited.id]: { status: SYNC_STATUS.PENDING } },
      communicator: mine
    });

    store.dispatch(changeDefaultBoard('picSeePal'));

    expect(boardsIn(store).filter(({ id }) => id === edited.id)).toEqual([
      edited
    ]);
    expect(boardsIn(store)).toHaveLength(advanced.length + picSeePal.length);
    expect(metaIn(store)).toEqual({
      [edited.id]: { status: SYNC_STATUS.PENDING }
    });
  });

  it('never changes the bundled boards when an added one is edited', () => {
    const store = storeWith({ ...beforeTheSet, communicator: mine });

    store.dispatch(changeDefaultBoard('picSeePal'));

    const added = boardsIn(store).find(({ id }) => id === newHome.id);
    expect(added).not.toBe(newHome);
    expect(added.tiles[0]).not.toBe(newHome.tiles[0]);
  });
});

describe('choosing a set that was deleted', () => {
  // A guest never syncs, so a deleted board stays marked as deleted.
  it('brings it back for a guest', () => {
    const store = storeWith({
      boards: [...advanced, ...picSeePal],
      communicator: defaultCommunicator,
      userData: guest
    });
    store.dispatch(deleteBoard(newHome.id));

    store.dispatch(changeDefaultBoard('picSeePal'));

    expect(boardsIn(store)).toHaveLength(advanced.length + picSeePal.length);
    expect(boardsIn(store)).toContainEqual(newHome);
    expect(metaIn(store)).toEqual({});
    expect(store.getState().board.activeBoardId).toBe(newHome.id);
  });

  it('keeps it when a sync that was going to delete it is under way', async () => {
    const mySavedBoard = {
      id: serverId(1),
      name: 'Mine',
      email: me,
      tiles: [],
      lastEdited: '2026-01-01T00:00:00Z'
    };
    fakeServer({ boards: [mySavedBoard], communicators: [mine] });
    const store = storeWith({
      boards: [...advanced, ...picSeePal, mySavedBoard],
      syncMeta: { [mySavedBoard.id]: { status: SYNC_STATUS.PENDING } },
      communicator: mine
    });
    store.dispatch(deleteBoard(newHome.id));

    const upload = API.updateBoard.getMockImplementation();
    API.updateBoard.mockImplementation((board) => {
      store.dispatch(changeDefaultBoard('picSeePal'));
      return upload(board);
    });

    await store.dispatch(syncBoards([mySavedBoard]));

    expect(API.updateBoard).toHaveBeenCalledTimes(1);
    expect(boardsIn(store)).toContainEqual(newHome);
  });
});

describe('choosing a set that is saved', () => {
  it("opens the user's copy, and adds nothing", () => {
    const myCopy = { ...newHome, id: serverId(1), email: me };
    const store = storeWith({
      boards: [...advanced, myCopy],
      communicator: {
        ...mine,
        defaultBoardsIncluded: [
          ...mine.defaultBoardsIncluded,
          { nameOnJSON: 'picSeePal', homeBoard: myCopy.id }
        ]
      }
    });

    store.dispatch(changeDefaultBoard('picSeePal'));

    expect(boardsIn(store)).toEqual([...advanced, myCopy]);
    expect(store.getState().board.activeBoardId).toBe(myCopy.id);
  });

  it("keeps listing the user's copy when the bundled one is edited", async () => {
    const myCopy = { ...newHome, id: serverId(50), email: me };
    fakeServer({ boards: [myCopy], communicators: [mine] });
    const store = storeWith({
      boards: [...advanced, ...picSeePal, myCopy],
      syncMeta: { [myCopy.id]: { status: SYNC_STATUS.SYNCED } },
      communicator: {
        ...mine,
        defaultBoardsIncluded: [
          ...mine.defaultBoardsIncluded,
          { nameOnJSON: 'picSeePal', homeBoard: myCopy.id }
        ]
      }
    });
    store.dispatch(updateBoard({ ...newHome, name: 'Another home' }));

    await store.dispatch(syncBoards([myCopy]));

    expect(boardsIn(store).some(({ id }) => id === newHome.id)).toBe(false);
    expect(homeOfSet(store, 'picSeePal')).toBe(myCopy.id);
  });

  it('does not bring back a folder the user deleted from it', () => {
    const [, ...remaining] = newChildren;
    const boards = [...advanced, newHome, ...remaining];
    const store = storeWith({ boards, communicator: mine });

    store.dispatch(changeDefaultBoard('picSeePal'));

    expect(boardsIn(store)).toEqual(boards);
  });

  describe('when the copy it lists is not here', () => {
    const lostCopy = { nameOnJSON: 'picSeePal', homeBoard: serverId(50) };
    const communicator = {
      ...mine,
      defaultBoardsIncluded: [...mine.defaultBoardsIncluded, lostCopy]
    };

    it('keeps listing a copy that is waiting to be downloaded', async () => {
      const boards = ['root', lostCopy.homeBoard];
      fakeServer({ communicators: [mine] });
      const store = storeWith({
        ...beforeTheSet,
        communicator: { ...communicator, boards }
      });

      store.dispatch(changeDefaultBoard('picSeePal'));
      expect(store.getState().board.activeBoardId).toBe(newHome.id);
      store.dispatch(updateBoard({ ...newHome, name: 'My home' }));
      await store.dispatch(syncBoards([]));

      expect(homeOfSet(store, 'picSeePal')).toBe(lostCopy.homeBoard);
    });

    it('lists the bundled one, once edited, if the copy was deleted', async () => {
      fakeServer({ communicators: [mine] });
      const store = storeWith({ ...beforeTheSet, communicator });
      store.dispatch(changeDefaultBoard('picSeePal'));
      store.dispatch(updateBoard({ ...newHome, name: 'My home' }));
      await store.dispatch(syncBoards([]));
      const myHome = boardsIn(store).find(({ name }) => name === 'My home');
      const boardCount = boardsIn(store).length;

      store.dispatch(changeDefaultBoard('advanced'));
      store.dispatch(changeDefaultBoard('picSeePal'));

      expect(myHome.id).not.toBe(newHome.id);
      expect(homeOfSet(store, 'picSeePal')).toBe(myHome.id);
      expect(store.getState().board.activeBoardId).toBe(myHome.id);
      expect(boardsIn(store)).toHaveLength(boardCount);
    });
  });
});

describe('a set chosen on another device', () => {
  const listingTheSet = (homeBoard = newHome.id) => ({
    defaultBoardsIncluded: [
      ...mine.defaultBoardsIncluded,
      { nameOnJSON: 'picSeePal', homeBoard }
    ]
  });
  const fromOtherDevice = (changes) => ({
    ...clone(mine),
    ...changes,
    lastEdited: '2026-02-01T00:00:00Z'
  });

  it('is added when its home board is the home board here', async () => {
    const store = storeWith({ ...beforeTheSet, communicator: mine });

    await store.dispatch(
      syncCommunicators([
        fromOtherDevice({
          rootBoard: newHome.id,
          boards: ['root', newHome.id]
        })
      ])
    );

    expect(boardsIn(store)).toEqual([...advanced, ...picSeePal]);
    expect(metaIn(store)).toEqual({});
    // Sync does not move the user off the board they are using.
    expect(store.getState().board.activeBoardId).toBe('root');
  });

  it('is added when its home board is in Quick access', async () => {
    const store = storeWith({ ...beforeTheSet, communicator: mine });

    await store.dispatch(
      syncCommunicators([
        fromOtherDevice({ ...listingTheSet(), boards: ['root', newHome.id] })
      ])
    );

    expect(boardsIn(store)).toEqual([...advanced, ...picSeePal]);
  });

  it('gets its home board back when that is the home board here', async () => {
    const [child, ...others] = newChildren;
    const saved = [{ ...child, name: 'My words' }, ...others];
    const store = storeWith({
      boards: [...advanced, ...saved],
      communicator: mine
    });

    await store.dispatch(
      syncCommunicators([fromOtherDevice({ rootBoard: newHome.id })])
    );

    expect(boardsIn(store)).toEqual([...advanced, ...saved, newHome]);
  });

  it('is added when an edited copy of its home board links to it', async () => {
    const editedHome = { ...newHome, id: serverId(1), email: me };
    const store = storeWith({
      boards: [...advanced, editedHome],
      communicator: mine
    });

    await store.dispatch(
      syncCommunicators([
        fromOtherDevice({
          ...listingTheSet(editedHome.id),
          rootBoard: editedHome.id,
          boards: ['root', editedHome.id]
        })
      ])
    );

    expect(boardsIn(store)).toEqual([...advanced, editedHome, ...picSeePal]);
  });

  it('is added before opening it, on a device that had no communicator', async () => {
    const store = storeWith({
      ...beforeTheSet,
      communicator: defaultCommunicator
    });
    let hadHomeWhenOpened;
    rs.spyOn(history, 'replace').mockImplementation(() => {
      hadHomeWhenOpened = boardsIn(store).some(({ id }) => id === newHome.id);
    });

    await store.dispatch(
      syncCommunicators([fromOtherDevice({ rootBoard: newHome.id })])
    );

    expect(store.getState().board.activeBoardId).toBe(newHome.id);
    expect(hadHomeWhenOpened).toBe(true);
  });

  it('is not added when nothing here uses it', async () => {
    const store = storeWith({ ...beforeTheSet, communicator: mine });

    // A new account lists every set, chosen or not.
    await store.dispatch(
      syncCommunicators([
        fromOtherDevice({
          defaultBoardsIncluded: defaultCommunicator.defaultBoardsIncluded
        })
      ])
    );

    expect(boardsIn(store)).toEqual(advanced);
  });

  it('does not bring back a set the user deleted, even if a tile links to it', async () => {
    const folder = { id: 'my-folder', loadBoard: newHome.id };
    const boards = [
      ...advanced,
      { id: serverId(1), email: me, tiles: [folder] }
    ];
    const store = storeWith({ boards, communicator: mine });

    await store.dispatch(syncCommunicators([fromOtherDevice()]));

    expect(boardsIn(store)).toEqual(boards);
  });

  it('does not bring back a folder the user deleted', async () => {
    const linked = advanced[0].tiles.find(({ loadBoard }) => loadBoard);
    const boards = advanced.filter(({ id }) => id !== linked.loadBoard);
    const store = storeWith({ boards, communicator: mine });

    await store.dispatch(syncCommunicators([fromOtherDevice()]));

    expect(boardsIn(store)).toEqual(boards);
  });
});

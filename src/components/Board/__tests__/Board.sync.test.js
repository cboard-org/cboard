import { createStore, combineReducers, applyMiddleware } from 'redux';
import thunk from 'redux-thunk';
import API from '../../../api/api';
import boardReducer from '../Board.reducer';
import communicatorReducer from '../../Communicator/Communicator.reducer';
import { syncBoards } from '../Board.actions';
import { SYNC_STATUS } from '../Board.constants';

rs.mock('../../../api/api');
// Sync reports telemetry; the real SDK takes ~300 ms to start on first use.
rs.mock('../../../appInsights', () => ({
  appInsights: { trackEvent: rs.fn(), trackException: rs.fn() }
}));

const me = 'me@cboard.io';
// 24 hex characters: sync treats the board as already on the server.
const serverId = (n) => `5f1a2b3c4d5e6f7a8b9c0d${n}`;
const board = (id, extra) => ({
  id,
  name: id,
  email: me,
  tiles: [],
  lastEdited: '2026-01-01T00:00:00Z',
  ...extra
});
const manifestEntry = ({ id, lastEdited }) => ({ id, lastEdited });

// The real board and communicator reducers behind the real thunk middleware,
// so each test can assert the boards a sync leaves behind.
function storeWith({ boards = [], syncMeta = {} }) {
  const reducer = combineReducers({
    board: boardReducer,
    communicator: communicatorReducer,
    app: (state = { userData: { email: me, name: 'Me' } }) => state,
    language: (state = { lang: 'en-US' }) => state
  });
  const initial = reducer(undefined, { type: '@@init' });
  return createStore(
    reducer,
    { ...initial, board: { ...initial.board, boards, syncMeta } },
    applyMiddleware(thunk)
  );
}

afterEach(() => rs.restoreAllMocks());

describe('syncBoards against the real reducers', () => {
  it('adds a board that exists only on the server', async () => {
    const remote = board(serverId('01'));
    rs.spyOn(API, 'getBoardsByIds').mockResolvedValue({ data: [remote] });
    const store = storeWith({});

    await store.dispatch(syncBoards([manifestEntry(remote)]));

    const { boards, syncMeta } = store.getState().board;
    expect(boards).toEqual([remote]);
    expect(syncMeta[remote.id]).toEqual({ status: SYNC_STATUS.SYNCED });
  });

  it('creates a local board on the server and adopts its server id', async () => {
    const local = board('local1');
    rs.spyOn(API, 'createBoard').mockResolvedValue({
      ...local,
      id: serverId('02')
    });
    const store = storeWith({
      boards: [local],
      syncMeta: { [local.id]: { status: SYNC_STATUS.PENDING } }
    });

    await store.dispatch(syncBoards([]));

    const { boards, syncMeta } = store.getState().board;
    expect(boards.map((b) => b.id)).toEqual([serverId('02')]);
    expect(syncMeta).toEqual({
      [serverId('02')]: { status: SYNC_STATUS.SYNCED }
    });
  });

  it('keeps a pending board when the push fails', async () => {
    const edited = board(serverId('03'));
    rs.spyOn(console, 'error').mockImplementation(() => {});
    rs.spyOn(API, 'updateBoard').mockRejectedValue(new Error('offline'));
    const store = storeWith({
      boards: [edited],
      syncMeta: { [edited.id]: { status: SYNC_STATUS.PENDING } }
    });

    await store.dispatch(syncBoards([manifestEntry(edited)]));

    expect(API.updateBoard).toHaveBeenCalledWith(
      expect.objectContaining({ id: edited.id })
    );
    const { boards, syncMeta } = store.getState().board;
    expect(boards).toEqual([edited]);
    expect(syncMeta[edited.id].status).toBe(SYNC_STATUS.PENDING);
  });

  it('removes a synced board that was deleted on the server', async () => {
    const gone = board(serverId('04'));
    rs.spyOn(API, 'getBoardsByIds').mockResolvedValue({ data: [] });
    const store = storeWith({
      boards: [gone],
      syncMeta: { [gone.id]: { status: SYNC_STATUS.SYNCED } }
    });

    await store.dispatch(syncBoards([]));

    expect(store.getState().board.boards).toEqual([]);
  });

  describe('when some boards fail', () => {
    beforeEach(() => {
      rs.spyOn(console, 'error').mockImplementation(() => {});
    });

    it('reports the boards that failed and still saves the others', async () => {
      const broken = board(serverId('05'));
      const deleted = board(serverId('06'));
      const edited = board(serverId('07'));
      rs.spyOn(API, 'updateBoard').mockImplementation(async (b) => {
        if (b.id === broken.id) throw new Error('too large');
        return b;
      });
      rs.spyOn(API, 'deleteBoard').mockRejectedValue(new Error('offline'));
      const store = storeWith({
        boards: [broken, deleted, edited],
        syncMeta: {
          [broken.id]: { status: SYNC_STATUS.PENDING },
          [deleted.id]: { status: SYNC_STATUS.PENDING, isDeleted: true },
          [edited.id]: { status: SYNC_STATUS.PENDING }
        }
      });

      await store.dispatch(
        syncBoards([broken, deleted, edited].map(manifestEntry))
      );

      const { syncMeta, syncError, syncWarnings } = store.getState().board;
      expect(syncWarnings).toEqual([
        { boardId: broken.id, phase: 'pushBoard', error: 'too large' },
        { boardId: deleted.id, phase: 'deleteBoard', error: 'offline' }
      ]);
      expect(syncError).toBeNull();
      expect(syncMeta).toEqual({
        [broken.id]: { status: SYNC_STATUS.PENDING },
        [deleted.id]: { status: SYNC_STATUS.PENDING, isDeleted: true },
        [edited.id]: { status: SYNC_STATUS.SYNCED }
      });
    });

    it('reports the boards it could not download and still saves local edits', async () => {
      const added = board(serverId('08'));
      const edited = board(serverId('09'));
      rs.spyOn(API, 'getBoardsByIds').mockRejectedValue(new Error('offline'));
      rs.spyOn(API, 'updateBoard').mockImplementation(async (b) => b);
      const store = storeWith({
        boards: [edited],
        syncMeta: { [edited.id]: { status: SYNC_STATUS.PENDING } }
      });

      await store.dispatch(syncBoards([added, edited].map(manifestEntry)));

      const { syncMeta, syncWarnings } = store.getState().board;
      expect(syncWarnings).toEqual([
        { boardId: added.id, phase: 'pullBulkFetch', error: 'offline' }
      ]);
      expect(syncMeta[edited.id]).toEqual({ status: SYNC_STATUS.SYNCED });
    });

    it('reports a new board by its server id when a step after its upload fails', async () => {
      const child = board('local2');
      const parent = board(serverId('10'), {
        tiles: [{ id: 'folder', loadBoard: child.id }]
      });
      rs.spyOn(API, 'createBoard').mockResolvedValue({
        ...child,
        id: serverId('11')
      });
      // The parent is saved once with the local id of its folder. Saving it
      // again with the server id fails.
      rs.spyOn(API, 'updateBoard')
        .mockImplementationOnce(async (b) => b)
        .mockRejectedValue(new Error('offline'));
      const store = storeWith({
        boards: [parent, child],
        syncMeta: {
          [parent.id]: { status: SYNC_STATUS.PENDING },
          [child.id]: { status: SYNC_STATUS.PENDING }
        }
      });

      await store.dispatch(syncBoards([manifestEntry(parent)]));

      expect(store.getState().board.syncWarnings).toEqual([
        { boardId: serverId('11'), phase: 'pushBoard', error: 'offline' }
      ]);
    });

    it('clears the report once the next sync works', async () => {
      const edited = board(serverId('12'));
      rs.spyOn(API, 'updateBoard')
        .mockRejectedValueOnce(new Error('offline'))
        .mockImplementation(async (b) => b);
      const store = storeWith({
        boards: [edited],
        syncMeta: { [edited.id]: { status: SYNC_STATUS.PENDING } }
      });
      await store.dispatch(syncBoards([manifestEntry(edited)]));
      expect(store.getState().board.syncWarnings).toHaveLength(1);

      await store.dispatch(syncBoards([manifestEntry(edited)]));

      expect(store.getState().board.syncWarnings).toEqual([]);
    });
  });
});

import { createStore, combineReducers, applyMiddleware } from 'redux';
import thunk from 'redux-thunk';
import API from '../../../api/api';
import boardReducer from '../Board.reducer';
import communicatorReducer from '../../Communicator/Communicator.reducer';
import { syncBoards } from '../Board.actions';
import { SYNC_STATUS } from '../Board.constants';

jest.mock('../../../api/api');
// Sync reports telemetry; the real SDK takes ~300 ms to start on first use.
jest.mock('../../../appInsights', () => ({
  appInsights: { trackEvent: jest.fn(), trackException: jest.fn() }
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

afterEach(() => jest.restoreAllMocks());

describe('syncBoards against the real reducers', () => {
  it('adds a board that exists only on the server', async () => {
    const remote = board(serverId('01'));
    jest.spyOn(API, 'getBoardsByIds').mockResolvedValue({ data: [remote] });
    const store = storeWith({});

    await store.dispatch(syncBoards([manifestEntry(remote)]));

    const { boards, syncMeta } = store.getState().board;
    expect(boards).toEqual([remote]);
    expect(syncMeta[remote.id]).toEqual({ status: SYNC_STATUS.SYNCED });
  });

  it('creates a local board on the server and adopts its server id', async () => {
    const local = board('local1');
    jest
      .spyOn(API, 'createBoard')
      .mockResolvedValue({ ...local, id: serverId('02') });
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
    jest.spyOn(console, 'error').mockImplementation(() => {});
    jest.spyOn(API, 'updateBoard').mockRejectedValue(new Error('offline'));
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
    jest.spyOn(API, 'getBoardsByIds').mockResolvedValue({ data: [] });
    const store = storeWith({
      boards: [gone],
      syncMeta: { [gone.id]: { status: SYNC_STATUS.SYNCED } }
    });

    await store.dispatch(syncBoards([]));

    expect(store.getState().board.boards).toEqual([]);
  });
});

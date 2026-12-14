import { createStore, combineReducers, applyMiddleware } from 'redux';
import thunk from 'redux-thunk';
import API from '../../../api/api';
import boardReducer from '../../Board/Board.reducer';
import communicatorReducer from '../Communicator.reducer';
import { syncCommunicators } from '../Communicator.actions';

jest.mock('../../../api/api');

const older = '2026-01-01T00:00:00Z';
const newer = '2026-02-01T00:00:00Z';
const communicator = (id, extra) => ({
  id,
  name: id,
  rootBoard: 'root',
  boards: ['root'],
  lastEdited: older,
  ...extra
});

// The real board and communicator reducers behind the real thunk middleware,
// so each test can assert the communicators a sync leaves behind.
function storeWith(communicators, activeCommunicatorId) {
  const reducer = combineReducers({
    board: boardReducer,
    communicator: communicatorReducer
  });
  const initial = reducer(undefined, { type: '@@init' });
  return createStore(
    reducer,
    {
      ...initial,
      communicator: {
        ...initial.communicator,
        communicators,
        activeCommunicatorId
      }
    },
    applyMiddleware(thunk)
  );
}
const saved = (store) => store.getState().communicator;

afterEach(() => jest.restoreAllMocks());

describe('syncCommunicators', () => {
  it('takes the server copy when it is newer', async () => {
    const store = storeWith([communicator('c1')], 'c1');
    const remote = communicator('c1', {
      name: 'from server',
      lastEdited: newer
    });

    await store.dispatch(syncCommunicators([remote]));

    expect(saved(store).communicators).toEqual([remote]);
  });

  it("sends a newer active communicator to the server and keeps the server's reply", async () => {
    const local = communicator('c1', {
      name: 'edited here',
      lastEdited: newer
    });
    const store = storeWith([local], 'c1');
    const fromServer = { ...local, lastEdited: '2026-03-01T00:00:00Z' };
    jest.spyOn(API, 'updateCommunicator').mockResolvedValue(fromServer);

    await store.dispatch(syncCommunicators([communicator('c1')]));

    expect(API.updateCommunicator).toHaveBeenCalledWith(local);
    expect(saved(store).communicators).toEqual([fromServer]);
  });

  it('keeps a newer local communicator that is not active without sending it', async () => {
    const local = communicator('c2', { lastEdited: newer });
    const store = storeWith([communicator('c1'), local], 'c1');
    jest.spyOn(API, 'updateCommunicator');

    await store.dispatch(
      syncCommunicators([communicator('c1'), communicator('c2')])
    );

    expect(API.updateCommunicator).not.toHaveBeenCalled();
    expect(saved(store).communicators[1]).toEqual(local);
  });

  it('adds a communicator that exists only on the server', async () => {
    const store = storeWith([communicator('c1')], 'c1');

    // The server-only communicator comes first: sync reads the first one as
    // the candidate to switch to.
    await store.dispatch(
      syncCommunicators([communicator('c2'), communicator('c1')])
    );

    expect(saved(store).communicators.map((c) => c.id)).toEqual(['c1', 'c2']);
    expect(saved(store).activeCommunicatorId).toBe('c1');
  });

  it("switches from the default communicator to the account's and opens its home board", async () => {
    const store = storeWith([communicator('cboard_default')], 'cboard_default');

    await store.dispatch(
      syncCommunicators([communicator('c1', { rootBoard: 'home1' })])
    );

    expect(saved(store).activeCommunicatorId).toBe('c1');
    expect(store.getState().board.activeBoardId).toBe('home1');
  });
});

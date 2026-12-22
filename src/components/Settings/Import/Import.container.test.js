import { createStore, combineReducers, applyMiddleware } from 'redux';
import thunk from 'redux-thunk';
import API from '../../../api/api';
import { addBoards, syncBoards } from '../../Board/Board.actions';
import boardReducer from '../../Board/Board.reducer';
import { SYNC_STATUS } from '../../Board/Board.constants';
import communicatorReducer from '../../Communicator/Communicator.reducer';
import { ImportContainer } from './Import.container';

jest.mock('../../../api/api', () => ({
  __esModule: true,
  default: {
    createBoard: jest.fn(),
    updateBoard: jest.fn(),
    updateCommunicator: jest.fn(),
    uploadBoardLocalMedia: jest.fn()
  }
}));

jest.mock('../../../appInsights', () => ({
  appInsights: { trackEvent: jest.fn(), trackException: jest.fn() }
}));

const intl = { locale: 'en-US', formatMessage: ({ id }) => id };

function createSyncStore(initialBoards, initialSyncMeta, userData) {
  const communicator = {
    id: '5f1a2b3c4d5e6f7a8b000099',
    name: 'Mine',
    email: userData.email,
    rootBoard: initialBoards[0].id,
    boards: initialBoards.map((b) => b.id),
    lastEdited: '2026-01-01T00:00:00Z'
  };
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
        boards: initialBoards,
        syncMeta: initialSyncMeta
      },
      communicator: {
        ...initial.communicator,
        communicators: [communicator],
        activeCommunicatorId: communicator.id
      }
    },
    applyMiddleware(thunk)
  );
}

describe('ImportContainer logged-out import', () => {
  afterEach(() => {
    jest.clearAllMocks();
  });

  it('clears a foreign email so the board syncs after login instead of staying PENDING', async () => {
    const importedBoard = {
      id: '507f1f77bcf86cd799439011',
      name: 'Shared Board',
      email: 'other@example.com',
      author: 'Other User',
      tiles: [{ id: 't1', label: 'Hello' }],
      lastEdited: '2026-01-01T00:00:00Z'
    };
    const props = {
      intl,
      boards: [],
      userData: {},
      currentCommunicator: { id: 'local-comm', boards: [] },
      addBoards: jest.fn(),
      pushCommunicator: jest.fn(),
      verifyAndUpsertCommunicator: jest.fn(),
      switchBoard: jest.fn(),
      showNotification: jest.fn()
    };

    await new ImportContainer(props).syncBoardsWithAPI([importedBoard], 'json');

    expect(props.addBoards).toHaveBeenCalledTimes(1);
    const [preparedBoards] = props.addBoards.mock.calls[0];
    expect(preparedBoards).toHaveLength(1);
    expect(preparedBoards[0].email).toBe('');
    expect(preparedBoards[0].prevId).toBe(importedBoard.id);
    expect(preparedBoards[0].id).not.toBe(importedBoard.id);

    const addedState = boardReducer(undefined, addBoards(preparedBoards));
    expect(addedState.syncMeta[preparedBoards[0].id]).toEqual({
      status: SYNC_STATUS.PENDING
    });

    const userData = { email: 'me@cboard.io', name: 'Me' };
    const serverBoardId = '5f1a2b3c4d5e6f7a8b000001';
    API.uploadBoardLocalMedia.mockImplementation(async (board) => ({
      board,
      hadFailure: false
    }));
    API.createBoard.mockImplementation(async (board) => ({
      ...board,
      id: serverBoardId,
      lastEdited: '2026-01-02T00:00:00Z'
    }));
    API.updateCommunicator.mockImplementation(async (comm) => comm);

    const store = createSyncStore(
      preparedBoards,
      addedState.syncMeta,
      userData
    );
    const result = await store.dispatch(syncBoards([]));

    expect(result).toEqual({ success: true });
    expect(API.createBoard).toHaveBeenCalledTimes(1);
    expect(API.createBoard).toHaveBeenCalledWith(
      expect.objectContaining({
        name: 'Shared Board',
        email: userData.email,
        author: userData.name,
        isPublic: false
      })
    );
    expect(store.getState().board.syncMeta).toEqual({
      [serverBoardId]: { status: SYNC_STATUS.SYNCED }
    });
  });

  it('preserves the signed-in user email on local fallback when upload fails', async () => {
    const importedBoard = {
      id: 'foreign-board-id',
      name: 'Foreign',
      email: 'other@example.com',
      tiles: [{ id: 't1', label: 'Photo', image: 'data:image/png;base64,AA==' }]
    };
    const props = {
      intl,
      boards: [],
      userData: { email: 'me@cboard.io', name: 'Me' },
      currentCommunicator: { id: 'comm-1', boards: [] },
      addBoards: jest.fn(),
      pushCommunicator: jest.fn(),
      verifyAndUpsertCommunicator: jest.fn(),
      switchBoard: jest.fn(),
      showNotification: jest.fn()
    };

    await new ImportContainer(props).syncBoardsWithAPI([importedBoard], 'obz');

    const [preparedBoards] = props.addBoards.mock.calls[0];
    expect(preparedBoards[0].email).toBe('me@cboard.io');
    expect(preparedBoards[0].author).toBe('Me');
    expect(API.createBoard).not.toHaveBeenCalled();
  });
});

import * as actions from '../Board.actions';
import * as types from '../Board.constants';
import { classifyRemoteBoards } from '../Board.utils';
import configureMockStore from 'redux-mock-store';
import thunk from 'redux-thunk';
import API from '../../../api/api';
import {
  EDIT_COMMUNICATOR,
  REPLACE_BOARD_COMMUNICATOR
} from '../../Communicator/Communicator.constants';

jest.mock('../../../api/api');

const mockStore = configureMockStore([thunk]);

const mockBoard = {
  name: 'tewt',
  id: '12345678901234567',
  tiles: [{ id: '1234567890123456', loadBoard: '456456456456456456456' }],
  isPublic: false,
  email: 'asd@qwe.com',
  markToUpdate: true
};
const mockComm = {
  id: 'cboard_default',
  name: "Cboard's Communicator",
  description: "Cboard's default communicator",
  author: 'Cboard Team',
  email: 'support@cboard.io',
  rootBoard: '12345678901234567',
  boards: ['root', '12345678901234567']
};

// Thunks like updateApiObjects mutate the communicator they read from state,
// so tests that dispatch them need their own copy of the fixtures.
const createInitialState = () => ({
  board: {
    boards: [{ ...mockBoard, tiles: mockBoard.tiles.map((t) => ({ ...t })) }],
    syncMeta: {},
    output: [],
    activeBoardId: null,
    navHistory: [],
    isFetching: false
  },
  communicator: {
    activeCommunicatorId: mockComm.id,
    communicators: [{ ...mockComm, boards: [...mockComm.boards] }]
  },
  app: {
    userData: {
      email: 'asd@qwe.com'
    },
    navigationSettings: {
      improvePhraseActive: false
    }
  }
});
const initialState = createInitialState();

describe('actions', () => {
  it('should create an action to add boards', () => {
    const boards = {};
    const expectedAction = {
      type: types.ADD_BOARDS,
      boards
    };
    expect(actions.addBoards(boards)).toEqual(expectedAction);
  });

  it('should create an action to replace a board', () => {
    const prev = {};
    const current = {};

    const expectedAction = {
      type: types.REPLACE_BOARD,
      payload: { prev, current }
    };

    expect(actions.replaceBoard(prev, current)).toEqual(expectedAction);
  });

  it('should create an action to create a board', () => {
    const boardData = {};
    const expectedAction = {
      type: types.CREATE_BOARD,
      boardData
    };
    expect(actions.createBoard(boardData)).toEqual(expectedAction);
  });

  it('should create an action to UPDATE_BOARD with fromRemote default false', () => {
    const boardData = {};
    const expectedAction = {
      type: types.UPDATE_BOARD,
      boardData,
      fromRemote: false
    };
    expect(actions.updateBoard(boardData)).toEqual(expectedAction);
  });

  it('should create an action to UPDATE_BOARD with fromRemote true', () => {
    const boardData = {};
    const expectedAction = {
      type: types.UPDATE_BOARD,
      boardData,
      fromRemote: true
    };
    expect(actions.updateBoard(boardData, true)).toEqual(expectedAction);
  });

  it('should create an action to delete a board', () => {
    const boardId = '123';
    const expectedAction = {
      type: types.DELETE_BOARD,
      boardId
    };
    expect(actions.deleteBoard(boardId)).toEqual(expectedAction);
  });

  it('should create an action to switch board', () => {
    const boardId = '123';
    const expectedAction = {
      type: types.SWITCH_BOARD,
      boardId
    };
    expect(actions.switchBoard(boardId)).toEqual(expectedAction);
  });

  it('should create an action to change board', () => {
    const boardId = '123';
    const expectedAction = {
      type: types.CHANGE_BOARD,
      boardId
    };
    expect(actions.changeBoard(boardId)).toEqual(expectedAction);
  });

  it('should dispatch PREVIOUS_BOARD action', () => {
    const store = mockStore(() => initialState);
    const expectedAction = {
      type: types.PREVIOUS_BOARD
    };
    store.dispatch(actions.previousBoard());
    const dispatchedActions = store.getActions();
    expect(dispatchedActions).toEqual([expectedAction]);
  });

  it('should dispatch TO_ROOT_BOARD action', () => {
    const store = mockStore(() => initialState);
    const expectedActions = [{ type: types.TO_ROOT_BOARD }];
    store.dispatch(actions.toRootBoard());
    const dispatchedActions = store.getActions();
    expect(dispatchedActions).toEqual(expectedActions);
  });

  it('should create an action to remove a board from history', () => {
    const boardId = '123';
    const expectedAction = {
      type: types.HISTORY_REMOVE_BOARD,
      removedBoardId: boardId
    };
    expect(actions.historyRemoveBoard(boardId)).toEqual(expectedAction);
  });

  it('should create an action to unmark a board', () => {
    const boardId = '123';
    const expectedAction = {
      type: types.UNMARK_BOARD,
      boardId
    };
    expect(actions.unmarkBoard(boardId)).toEqual(expectedAction);
  });

  it('should create an action to create a tile', () => {
    const tile = {};
    const boardId = '123';
    const expectedAction = {
      type: types.CREATE_TILE,
      tile,
      boardId
    };
    expect(actions.createTile(tile, boardId)).toEqual(expectedAction);
  });

  it('should create an action to delete tiles', () => {
    const tiles = [{}, {}];
    const boardId = '123';
    const expectedAction = {
      type: types.DELETE_TILES,
      tiles,
      boardId
    };
    expect(actions.deleteTiles(tiles, boardId)).toEqual(expectedAction);
  });

  it('should create an action to edit tiles', () => {
    const tiles = [{}, {}];
    const boardId = '123';
    const expectedAction = {
      type: types.EDIT_TILES,
      tiles,
      boardId
    };
    expect(actions.editTiles(tiles, boardId)).toEqual(expectedAction);
  });

  it('should create an action to focus a tile', () => {
    const tileId = '10';
    const boardId = '123';
    const expectedAction = {
      type: types.FOCUS_TILE,
      tileId,
      boardId
    };
    expect(actions.focusTile(tileId, boardId)).toEqual(expectedAction);
  });

  it('should dispatch CHANGE_OUTPUT action', () => {
    const output = [{}, {}];
    const expectedActions = [
      {
        type: types.CHANGE_OUTPUT,
        output
      }
    ];

    const store = mockStore(initialState);
    store.dispatch(actions.changeOutput(output));
    const dispatchedActions = store.getActions();
    expect(dispatchedActions).toEqual(expectedActions);
  });

  it('should create an action for get API boards success', () => {
    const boards = [{}];
    const expectedAction = {
      type: types.GET_API_MY_BOARDS_SUCCESS,
      boards
    };
    expect(actions.getApiMyBoardsSuccess(boards)).toEqual(expectedAction);
  });

  it('should create an action for get API boards started', () => {
    const expectedAction = {
      type: types.GET_API_MY_BOARDS_STARTED
    };
    expect(actions.getApiMyBoardsStarted()).toEqual(expectedAction);
  });

  it('should create an action for get API boards failure', () => {
    const message = 'dummy message';
    const expectedAction = {
      type: types.GET_API_MY_BOARDS_FAILURE,
      message
    };
    expect(actions.getApiMyBoardsFailure(message)).toEqual(expectedAction);
  });

  it('should create an action for create API board success', () => {
    const board = {};
    const expectedAction = {
      type: types.CREATE_API_BOARD_SUCCESS,
      board
    };
    expect(actions.createApiBoardSuccess(board)).toEqual(expectedAction);
  });
  it('should create an action to UPDATE_API_BOARD_SUCCESS', () => {
    const board = { isLocalUpdateNeeded: false, name: 'test' };
    const store = mockStore(initialState);

    const expectedActions = [
      {
        type: types.UPDATE_API_BOARD_SUCCESS,
        boardData: { name: 'test' }
      }
    ];

    store.dispatch(actions.updateApiBoardSuccess(board));
    const dispatchedActions = store.getActions();
    expect(dispatchedActions).toEqual(expectedActions);
  });
  it('should dispatch UPDATE_BOARD and UPDATE_API_BOARD_SUCCESS when isLocalUpdateNeeded is true', () => {
    const board = { isLocalUpdateNeeded: true, name: 'test' };
    const store = mockStore(initialState);

    const expectedActions = [
      {
        type: types.UPDATE_BOARD,
        boardData: { name: 'test' },
        fromRemote: true
      },
      {
        type: types.UPDATE_API_BOARD_SUCCESS,
        boardData: { name: 'test' }
      }
    ];

    store.dispatch(actions.updateApiBoardSuccess(board));
    const dispatchedActions = store.getActions();
    expect(dispatchedActions).toEqual(expectedActions);
  });
  it('should create an action for update API board started', () => {
    const expectedAction = {
      type: types.UPDATE_API_BOARD_STARTED
    };
    expect(actions.updateApiBoardStarted()).toEqual(expectedAction);
  });
  it('should create an action for update API board failure', () => {
    const message = 'dummy message';
    const expectedAction = {
      type: types.UPDATE_API_BOARD_FAILURE,
      message
    };
    expect(actions.updateApiBoardFailure(message)).toEqual(expectedAction);
  });
  it('should create an action for delete API board success', () => {
    const board = {};
    const expectedAction = {
      type: types.DELETE_API_BOARD_SUCCESS,
      board
    };
    expect(actions.deleteApiBoardSuccess(board)).toEqual(expectedAction);
  });
  it('should create an action for delete API board started', () => {
    const expectedAction = {
      type: types.DELETE_API_BOARD_STARTED
    };
    expect(actions.deleteApiBoardStarted()).toEqual(expectedAction);
  });
  it('should create an action for delete API board failure', () => {
    const message = {};
    const expectedAction = {
      type: types.DELETE_API_BOARD_FAILURE,
      message
    };
    expect(actions.deleteApiBoardFailure(message)).toEqual(expectedAction);
  });
  it('createApiBoard dispatches success with the local board id', async () => {
    const store = mockStore(createInitialState());
    await store.dispatch(actions.createApiBoard(mockBoard, 'localBoardId'));
    expect(store.getActions()).toEqual([
      { type: types.CREATE_API_BOARD_STARTED },
      {
        type: types.CREATE_API_BOARD_SUCCESS,
        board: mockBoard,
        boardId: 'localBoardId'
      }
    ]);
  });
  it('createApiBoard rejects and dispatches failure when the API fails', async () => {
    const store = mockStore(createInitialState());
    await expect(
      store.dispatch(actions.createApiBoard({ error: 'error' }, 'localBoardId'))
    ).rejects.toThrow('not found');
    expect(store.getActions()).toEqual([
      { type: types.CREATE_API_BOARD_STARTED },
      { type: types.CREATE_API_BOARD_FAILURE, message: 'not found' }
    ]);
  });
  it('updateApiBoard dispatches success', async () => {
    const store = mockStore(createInitialState());
    await store.dispatch(actions.updateApiBoard(mockBoard));
    expect(store.getActions()).toEqual([
      { type: types.UPDATE_API_BOARD_STARTED },
      { type: types.UPDATE_API_BOARD_SUCCESS, boardData: mockBoard }
    ]);
  });
  it('updateApiBoard rejects and dispatches failure when the API fails', async () => {
    const store = mockStore(createInitialState());
    await expect(
      store.dispatch(actions.updateApiBoard({ error: 'error' }))
    ).rejects.toThrow('not found');
    expect(store.getActions()).toEqual([
      { type: types.UPDATE_API_BOARD_STARTED },
      { type: types.UPDATE_API_BOARD_FAILURE, message: 'not found' }
    ]);
  });
  it('deleteApiBoard dispatches success', async () => {
    const store = mockStore(createInitialState());
    await store.dispatch(actions.deleteApiBoard('12345678901234567'));
    expect(store.getActions()).toEqual([
      { type: types.DELETE_API_BOARD_STARTED },
      { type: types.DELETE_API_BOARD_SUCCESS, board: mockBoard }
    ]);
  });
  it('deleteApiBoard rejects and dispatches failure when the API fails', async () => {
    const store = mockStore(createInitialState());
    await expect(
      store.dispatch(actions.deleteApiBoard('error'))
    ).rejects.toThrow('not found');
    expect(store.getActions()).toEqual([
      { type: types.DELETE_API_BOARD_STARTED },
      { type: types.DELETE_API_BOARD_FAILURE, message: 'not found' }
    ]);
  });
  it('updateApiObjectsNoChild updates an existing parent board', async () => {
    const store = mockStore(createInitialState());
    await store.dispatch(actions.updateApiObjectsNoChild(mockBoard));
    const dispatched = store.getActions().map((a) => a.type);
    expect(dispatched.slice(0, 2)).toEqual([
      types.UPDATE_API_BOARD_STARTED,
      types.UPDATE_API_BOARD_SUCCESS
    ]);
    expect(dispatched).not.toContain(REPLACE_BOARD_COMMUNICATOR);
  });
});

describe('updateApiObjects with local board ids', () => {
  const localParent = { ...mockBoard, id: 'localParent', tiles: [] };
  const localChild = { ...mockBoard, id: 'localChild', tiles: [] };
  const serverId = (localId) => `server_${localId}`;

  // Root the active communicator at the local parent so the root-board
  // update path runs. Hold only local boards: updateApiObjects doesn't await
  // updateApiMarkedBoards, so a board marked for update would still be
  // syncing after the test ends.
  const createLocalState = () => {
    const state = createInitialState();
    state.board.boards = [localParent, localChild];
    state.communicator.communicators[0].rootBoard = localParent.id;
    state.communicator.communicators[0].boards = [
      localParent.id,
      localChild.id
    ];
    return state;
  };

  beforeEach(() => {
    jest
      .spyOn(API, 'createBoard')
      .mockImplementation((board) =>
        Promise.resolve({ ...board, id: serverId(board.id) })
      );
  });

  afterEach(() => {
    jest.restoreAllMocks();
  });

  it('updateApiObjectsNoChild swaps a created parent board to its server id', async () => {
    const store = mockStore(createLocalState());

    const id = await store.dispatch(
      actions.updateApiObjectsNoChild(localParent, true)
    );

    expect(id).toBe(serverId(localParent.id));
    expect(store.getActions()).toContainEqual({
      type: REPLACE_BOARD_COMMUNICATOR,
      prevBoardId: localParent.id,
      nextBoardId: serverId(localParent.id)
    });
    expect(store.getActions()).toContainEqual({
      type: EDIT_COMMUNICATOR,
      payload: expect.objectContaining({ rootBoard: serverId(localParent.id) })
    });
  });

  it('updateApiObjects creates a local child and updates an existing parent', async () => {
    jest.spyOn(API, 'updateBoard');
    const serverParent = {
      ...mockBoard,
      tiles: [{ id: 'tile1', loadBoard: localChild.id }]
    };
    const store = mockStore(createLocalState());

    const id = await store.dispatch(
      actions.updateApiObjects(localChild, serverParent)
    );

    expect(id).toBe(serverParent.id);
    expect(API.createBoard).toHaveBeenCalledTimes(1);
    expect(API.createBoard.mock.calls[0][0].id).toBe(localChild.id);
    expect(API.updateBoard).toHaveBeenCalledTimes(1);
    expect(API.updateBoard.mock.calls[0][0].id).toBe(serverParent.id);
    const replaced = store
      .getActions()
      .filter((a) => a.type === REPLACE_BOARD_COMMUNICATOR);
    expect(replaced).toEqual([
      {
        type: REPLACE_BOARD_COMMUNICATOR,
        prevBoardId: localChild.id,
        nextBoardId: serverId(localChild.id)
      }
    ]);
  });

  it('updateApiObjects points the parent tile at the created child and swaps both ids', async () => {
    const parent = {
      ...localParent,
      tiles: [{ id: 'tile1', loadBoard: localChild.id }]
    };
    const store = mockStore(createLocalState());

    const id = await store.dispatch(
      actions.updateApiObjects(localChild, parent, true)
    );

    expect(id).toBe(serverId(parent.id));
    const parentPayload = API.createBoard.mock.calls[1][0];
    expect(parentPayload.tiles[0].loadBoard).toBe(serverId(localChild.id));
    expect(store.getActions()).toEqual(
      expect.arrayContaining([
        {
          type: REPLACE_BOARD_COMMUNICATOR,
          prevBoardId: localChild.id,
          nextBoardId: serverId(localChild.id)
        },
        {
          type: REPLACE_BOARD_COMMUNICATOR,
          prevBoardId: parent.id,
          nextBoardId: serverId(parent.id)
        }
      ])
    );
    expect(store.getActions()).toContainEqual({
      type: EDIT_COMMUNICATOR,
      payload: expect.objectContaining({ rootBoard: serverId(parent.id) })
    });
  });
});

describe('syncBoardsStarted', () => {
  it('should create an action to SYNC_BOARDS_STARTED', () => {
    const expectedAction = {
      type: types.SYNC_BOARDS_STARTED
    };
    expect(actions.syncBoardsStarted()).toEqual(expectedAction);
  });
});

describe('syncBoardsSuccess', () => {
  it('should create an action to SYNC_BOARDS_SUCCESS', () => {
    const expectedAction = {
      type: types.SYNC_BOARDS_SUCCESS
    };
    expect(actions.syncBoardsSuccess()).toEqual(expectedAction);
  });
});

describe('syncBoardsFailure', () => {
  it('should create an action to SYNC_BOARDS_FAILURE with error message', () => {
    const error = new Error('Network error');
    const expectedAction = {
      type: types.SYNC_BOARDS_FAILURE,
      error: 'Network error'
    };
    expect(actions.syncBoardsFailure(error)).toEqual(expectedAction);
  });

  it('should create an action to SYNC_BOARDS_FAILURE with string error', () => {
    const error = 'Network error';
    const expectedAction = {
      type: types.SYNC_BOARDS_FAILURE,
      error: 'Network error'
    };
    expect(actions.syncBoardsFailure(error)).toEqual(expectedAction);
  });
});

describe('syncStarted', () => {
  it('should create an action to SYNC_STARTED', () => {
    expect(actions.syncStarted()).toEqual({ type: types.SYNC_STARTED });
  });
});

describe('syncFinished', () => {
  it('should create an action to SYNC_FINISHED', () => {
    expect(actions.syncFinished()).toEqual({ type: types.SYNC_FINISHED });
  });
});

describe('getApiObjects concurrency guard', () => {
  const buildState = (isSyncing) => ({
    ...initialState,
    board: { ...initialState.board, isSyncing }
  });

  afterEach(() => {
    jest.restoreAllMocks();
  });

  it('no-ops without dispatching when a sync is already in progress', async () => {
    const store = mockStore(buildState(true));
    const getBoardsSync = jest.spyOn(API, 'getBoardsSync');

    await store.dispatch(actions.getApiObjects());

    expect(getBoardsSync).not.toHaveBeenCalled();
    expect(store.getActions()).toEqual([]);
  });

  it('raises SYNC_STARTED then clears it with SYNC_FINISHED on a successful run', async () => {
    const store = mockStore(buildState(false));

    await store.dispatch(actions.getApiObjects());

    const dispatched = store.getActions().map((action) => action.type);
    expect(dispatched[0]).toBe(types.SYNC_STARTED);
    expect(dispatched).toContain(types.SYNC_FINISHED);
  });

  it('clears SYNC_FINISHED on the failure path (stuck-flag guard)', async () => {
    const store = mockStore(buildState(false));
    jest
      .spyOn(API, 'getBoardsSync')
      .mockRejectedValueOnce(new Error('network down'));

    await store.dispatch(actions.getApiObjects());

    const dispatched = store.getActions().map((action) => action.type);
    expect(dispatched[0]).toBe(types.SYNC_STARTED);
    expect(dispatched).toContain(types.SYNC_FINISHED);
  });

  it('clears SYNC_FINISHED when the boards response is not an array', async () => {
    const store = mockStore(buildState(false));
    jest
      .spyOn(API, 'getBoardsSync')
      .mockResolvedValueOnce({ total: 0, data: null });

    await store.dispatch(actions.getApiObjects());

    const dispatched = store.getActions().map((action) => action.type);
    expect(dispatched[0]).toBe(types.SYNC_STARTED);
    expect(dispatched).toContain(types.SYNC_FINISHED);
  });
});

describe('classifyRemoteBoards', () => {
  it('should classify new remote boards', () => {
    const localBoards = [{ id: '1', name: 'Local Board' }];
    const remoteBoards = [{ id: '2', name: 'Remote Board' }];
    const result = classifyRemoteBoards(localBoards, remoteBoards);

    expect(result.boardsToAdd).toHaveLength(1);
    expect(result.boardsToAdd).toContainEqual({
      id: '2',
      name: 'Remote Board'
    });
    expect(result.boardsToUpdate).toHaveLength(0);
    expect(result.boardIdsToVerifyDeletion).toHaveLength(0);
  });

  it('should classify remote-newer boards when remote has newer timestamp', () => {
    const localBoards = [
      { id: '1', name: 'Local', lastEdited: '2024-01-01T00:00:00Z' }
    ];
    const remoteBoards = [
      { id: '1', name: 'Remote', lastEdited: '2024-01-02T00:00:00Z' }
    ];
    const result = classifyRemoteBoards(localBoards, remoteBoards);

    expect(result.boardsToAdd).toHaveLength(0);
    expect(result.boardsToUpdate).toHaveLength(1);
    expect(result.boardsToUpdate[0].name).toBe('Remote');
  });

  it('should not classify as remote-newer when local has newer timestamp', () => {
    const localBoards = [
      { id: '1', name: 'Local', lastEdited: '2024-01-02T00:00:00Z' }
    ];
    const remoteBoards = [
      { id: '1', name: 'Remote', lastEdited: '2024-01-01T00:00:00Z' }
    ];
    const result = classifyRemoteBoards(localBoards, remoteBoards);

    expect(result.boardsToAdd).toHaveLength(0);
    expect(result.boardsToUpdate).toHaveLength(0);
  });

  it('should not classify as remote-newer when timestamps are equal', () => {
    const localBoards = [
      { id: '1', name: 'Local', lastEdited: '2024-01-01T00:00:00Z' }
    ];
    const remoteBoards = [
      { id: '1', name: 'Remote', lastEdited: '2024-01-01T00:00:00Z' }
    ];
    const result = classifyRemoteBoards(localBoards, remoteBoards);

    expect(result.boardsToAdd).toHaveLength(0);
    expect(result.boardsToUpdate).toHaveLength(0);
  });

  it('should handle empty remote boards', () => {
    const localBoards = [{ id: '1', name: 'Local Board' }];
    const remoteBoards = [];
    const result = classifyRemoteBoards(localBoards, remoteBoards);

    expect(result.boardsToAdd).toHaveLength(0);
    expect(result.boardsToUpdate).toHaveLength(0);
  });

  it('should handle empty local boards', () => {
    const localBoards = [];
    const remoteBoards = [{ id: '1', name: 'Remote Board' }];
    const result = classifyRemoteBoards(localBoards, remoteBoards);

    expect(result.boardsToAdd).toHaveLength(1);
    expect(result.boardsToUpdate).toHaveLength(0);
  });

  it('should classify manifest-absent server boards as deletion candidates (boardIdsToVerifyDeletion)', () => {
    const localBoards = [
      {
        id: '12345678901234567890',
        name: 'Server Board',
        lastEdited: '2024-01-01T00:00:00Z'
      }
    ];
    const syncMeta = {
      '12345678901234567890': { status: types.SYNC_STATUS.SYNCED }
    };
    const remoteBoards = [
      { id: '09876543210987654321', lastEdited: '2024-01-02T00:00:00Z' }
    ];
    const result = classifyRemoteBoards(localBoards, remoteBoards, syncMeta);

    expect(result.boardIdsToVerifyDeletion).toHaveLength(1);
    expect(result.boardIdsToVerifyDeletion).toContain('12345678901234567890');
  });

  it('should classify absent boards as deletion candidates even when the manifest is empty', () => {
    const localBoards = [
      {
        id: '12345678901234567890',
        name: 'Server Board',
        lastEdited: '2024-01-01T00:00:00Z'
      }
    ];
    const syncMeta = {
      '12345678901234567890': { status: types.SYNC_STATUS.SYNCED }
    };
    const result = classifyRemoteBoards(localBoards, [], syncMeta);

    expect(result.boardIdsToVerifyDeletion).toHaveLength(1);
    expect(result.boardIdsToVerifyDeletion).toContain('12345678901234567890');
  });

  it('should not classify short ID boards as deletion candidates', () => {
    const localBoards = [
      { id: 'short123', name: 'Local Board' } // short ID = local only board
    ];
    const remoteBoards = [];
    const result = classifyRemoteBoards(localBoards, remoteBoards);

    expect(result.boardIdsToVerifyDeletion).toHaveLength(0);
  });

  it('should not classify untracked boards (no syncStatus) as deletion candidates', () => {
    const localBoards = [
      { id: '12345678901234567890', name: 'Untracked Board' } // no syncStatus
    ];
    const remoteBoards = [];
    const result = classifyRemoteBoards(localBoards, remoteBoards);

    expect(result.boardIdsToVerifyDeletion).toHaveLength(0);
  });

  it('should not classify locally deleted boards as deletion candidates', () => {
    const localBoards = [{ id: '12345678901234567890', name: 'Board' }];
    const syncMeta = {
      '12345678901234567890': {
        status: types.SYNC_STATUS.PENDING,
        isDeleted: true
      }
    };
    const remoteBoards = [];
    const result = classifyRemoteBoards(localBoards, remoteBoards, syncMeta);

    expect(result.boardIdsToVerifyDeletion).toHaveLength(0);
  });
});

describe('pushLocalChangesToApi', () => {
  it('should push boards with syncMeta status PENDING', async () => {
    const boardWithPendingSync = { ...mockBoard, id: '12345678901234567890' };
    const boardWithSyncedStatus = { ...mockBoard, id: '12345678901234567891' };
    const storeWithBoards = mockStore({
      ...initialState,
      board: {
        ...initialState.board,
        boards: [boardWithPendingSync, boardWithSyncedStatus],
        syncMeta: {
          '12345678901234567890': { status: types.SYNC_STATUS.PENDING },
          '12345678901234567891': { status: types.SYNC_STATUS.SYNCED }
        }
      }
    });

    await storeWithBoards.dispatch(actions.pushLocalChangesToApi());
    const actionTypes = storeWithBoards.getActions().map((a) => a.type);

    // Should only dispatch for boardWithPendingSync
    expect(actionTypes).toContain(types.UPDATE_API_BOARD_STARTED);
  });

  it('should use updateApiObjectsNoChild for short ID boards', async () => {
    const localCreatedBoard = { ...mockBoard, id: 'short123' };
    const storeWithBoards = mockStore({
      ...initialState,
      board: {
        ...initialState.board,
        boards: [localCreatedBoard],
        syncMeta: { short123: { status: types.SYNC_STATUS.PENDING } }
      }
    });

    await storeWithBoards.dispatch(actions.pushLocalChangesToApi());
    const actionTypes = storeWithBoards.getActions().map((a) => a.type);

    // Should dispatch CREATE_API_BOARD_STARTED for short ID boards
    expect(actionTypes).toContain(types.CREATE_API_BOARD_STARTED);
  });

  it('should not push any boards when none have syncMeta status PENDING', async () => {
    const board = { ...mockBoard };
    const storeWithBoards = mockStore({
      ...initialState,
      board: {
        ...initialState.board,
        boards: [board],
        syncMeta: { [board.id]: { status: types.SYNC_STATUS.SYNCED } }
      }
    });

    await storeWithBoards.dispatch(actions.pushLocalChangesToApi());
    const actionTypes = storeWithBoards.getActions().map((a) => a.type);

    expect(actionTypes).not.toContain(types.UPDATE_API_BOARD_STARTED);
    expect(actionTypes).not.toContain(types.CREATE_API_BOARD_STARTED);
  });

  it('should not push boards marked as deleted in syncMeta, and delete them from server', async () => {
    const deletedBoard = { ...mockBoard, id: '12345678901234567890' };
    const storeWithBoards = mockStore({
      ...initialState,
      board: {
        ...initialState.board,
        boards: [deletedBoard],
        syncMeta: {
          '12345678901234567890': {
            status: types.SYNC_STATUS.PENDING,
            isDeleted: true
          }
        }
      }
    });

    await storeWithBoards.dispatch(actions.pushLocalChangesToApi());
    const actionTypes = storeWithBoards.getActions().map((a) => a.type);

    // Should dispatch DELETE_API_BOARD_STARTED instead of UPDATE
    expect(actionTypes).toContain(types.DELETE_API_BOARD_STARTED);
    expect(actionTypes).not.toContain(types.UPDATE_API_BOARD_STARTED);
  });

  it('should hard delete local-only boards marked as deleted without API call', async () => {
    const deletedLocalBoard = { ...mockBoard, id: 'short123' };
    const storeWithBoards = mockStore({
      ...initialState,
      board: {
        ...initialState.board,
        boards: [deletedLocalBoard],
        syncMeta: {
          short123: { status: types.SYNC_STATUS.PENDING, isDeleted: true }
        }
      }
    });

    await storeWithBoards.dispatch(actions.pushLocalChangesToApi());
    const actionTypes = storeWithBoards.getActions().map((a) => a.type);

    // Should dispatch DELETE_API_BOARD_SUCCESS directly (hard delete)
    expect(actionTypes).toContain(types.DELETE_API_BOARD_SUCCESS);
    expect(actionTypes).not.toContain(types.DELETE_API_BOARD_STARTED);
  });

  it('should push untracked board that is newer than remote version', async () => {
    const untrackedBoard = {
      ...mockBoard,
      id: '12345678901234567890',
      email: 'asd@qwe.com',
      lastEdited: '2025-06-01T00:00:00.000Z'
      // no syncStatus
    };
    const remoteBoards = [
      { id: '12345678901234567890', lastEdited: '2025-01-01T00:00:00.000Z' }
    ];
    const storeWithBoards = mockStore({
      ...initialState,
      board: { ...initialState.board, boards: [untrackedBoard] }
    });

    await storeWithBoards.dispatch(actions.pushLocalChangesToApi(remoteBoards));
    const actionTypes = storeWithBoards.getActions().map((a) => a.type);

    expect(actionTypes).toContain(types.UPDATE_API_BOARD_STARTED);
  });

  it('should graduate untracked board to SYNCED when older than remote version', async () => {
    const untrackedBoard = {
      ...mockBoard,
      id: '12345678901234567890',
      email: 'asd@qwe.com',
      lastEdited: '2025-01-01T00:00:00.000Z'
      // no syncStatus
    };
    const remoteBoards = [
      { id: '12345678901234567890', lastEdited: '2025-06-01T00:00:00.000Z' }
    ];
    const storeWithBoards = mockStore({
      ...initialState,
      board: { ...initialState.board, boards: [untrackedBoard] }
    });

    await storeWithBoards.dispatch(actions.pushLocalChangesToApi(remoteBoards));
    const actionTypes = storeWithBoards.getActions().map((a) => a.type);

    // Should not push to API
    expect(actionTypes).not.toContain(types.UPDATE_API_BOARD_STARTED);
    expect(actionTypes).not.toContain(types.CREATE_API_BOARD_STARTED);

    // Should graduate to SYNCED via a single batched MARK_BOARDS_SYNCED action
    expect(actionTypes).toContain(types.MARK_BOARDS_SYNCED);
    const markAction = storeWithBoards
      .getActions()
      .find((a) => a.type === types.MARK_BOARDS_SYNCED);
    expect(markAction.boardIds).toContain('12345678901234567890');
  });

  it('should push untracked board that does not exist on server', async () => {
    const untrackedBoard = {
      ...mockBoard,
      id: 'short123', // short ID = local only
      email: 'asd@qwe.com'
      // no syncStatus
    };
    const remoteBoards = []; // not on server
    const storeWithBoards = mockStore({
      ...initialState,
      board: { ...initialState.board, boards: [untrackedBoard] }
    });

    await storeWithBoards.dispatch(actions.pushLocalChangesToApi(remoteBoards));
    const actionTypes = storeWithBoards.getActions().map((a) => a.type);

    expect(actionTypes).toContain(types.CREATE_API_BOARD_STARTED);
  });

  it('should not push untracked board belonging to a different user', async () => {
    const untrackedBoard = {
      ...mockBoard,
      id: '12345678901234567890',
      email: 'other@user.com',
      lastEdited: '2025-06-01T00:00:00.000Z'
      // no syncStatus
    };
    const remoteBoards = [
      { id: '12345678901234567890', lastEdited: '2025-01-01T00:00:00.000Z' }
    ];
    const storeWithBoards = mockStore({
      ...initialState,
      board: { ...initialState.board, boards: [untrackedBoard] }
    });

    await storeWithBoards.dispatch(actions.pushLocalChangesToApi(remoteBoards));
    const actionTypes = storeWithBoards.getActions().map((a) => a.type);

    expect(actionTypes).not.toContain(types.UPDATE_API_BOARD_STARTED);
    expect(actionTypes).not.toContain(types.CREATE_API_BOARD_STARTED);
  });

  it('should not delete boards without a syncMeta entry', async () => {
    const untrackedBoard = { ...mockBoard, id: '12345678901234567890' };
    const storeWithBoards = mockStore({
      ...initialState,
      board: { ...initialState.board, boards: [untrackedBoard], syncMeta: {} }
    });

    await storeWithBoards.dispatch(actions.pushLocalChangesToApi());
    const actionTypes = storeWithBoards.getActions().map((a) => a.type);

    expect(actionTypes).not.toContain(types.DELETE_API_BOARD_STARTED);
    expect(actionTypes).not.toContain(types.DELETE_API_BOARD_SUCCESS);
  });

  it('should return early when no user email is available', async () => {
    const pendingBoard = { ...mockBoard, id: '12345678901234567890' };
    const storeWithBoards = mockStore({
      ...initialState,
      app: { ...initialState.app, userData: {} },
      board: {
        ...initialState.board,
        boards: [pendingBoard],
        syncMeta: {
          '12345678901234567890': { status: types.SYNC_STATUS.PENDING }
        }
      }
    });

    await storeWithBoards.dispatch(actions.pushLocalChangesToApi());
    const actionTypes = storeWithBoards.getActions().map((a) => a.type);

    expect(actionTypes).not.toContain(types.UPDATE_API_BOARD_STARTED);
    expect(actionTypes).not.toContain(types.CREATE_API_BOARD_STARTED);
  });

  it('should not push PENDING boards owned by a different user', async () => {
    const otherUserBoard = {
      ...mockBoard,
      id: '12345678901234567890',
      email: 'other@user.com'
    };
    const storeWithBoards = mockStore({
      ...initialState,
      board: {
        ...initialState.board,
        boards: [otherUserBoard],
        syncMeta: {
          '12345678901234567890': { status: types.SYNC_STATUS.PENDING }
        }
      }
    });

    await storeWithBoards.dispatch(actions.pushLocalChangesToApi());
    const actionTypes = storeWithBoards.getActions().map((a) => a.type);

    expect(actionTypes).not.toContain(types.UPDATE_API_BOARD_STARTED);
    expect(actionTypes).not.toContain(types.CREATE_API_BOARD_STARTED);
  });

  it('should transform and push PENDING default boards (support@cboard.io)', async () => {
    const defaultBoard = {
      ...mockBoard,
      id: '12345678901234567890',
      email: 'support@cboard.io'
    };
    const storeWithBoards = mockStore({
      ...initialState,
      board: {
        ...initialState.board,
        boards: [defaultBoard],
        syncMeta: {
          '12345678901234567890': { status: types.SYNC_STATUS.PENDING }
        }
      }
    });

    await storeWithBoards.dispatch(actions.pushLocalChangesToApi());
    const allActions = storeWithBoards.getActions();
    const actionTypes = allActions.map((a) => a.type);

    // Should transform the board (update local state with user's email)
    expect(actionTypes).toContain(types.UPDATE_BOARD);
    const updateAction = allActions.find((a) => a.type === types.UPDATE_BOARD);
    expect(updateAction.boardData.email).toBe('asd@qwe.com');
    expect(updateAction.boardData.isPublic).toBe(false);

    // Should CREATE on API (transformed boards are created, not updated)
    expect(actionTypes).toContain(types.CREATE_API_BOARD_STARTED);
  });

  it('should transform and push PENDING boards with empty email (created while logged out)', async () => {
    const offlineBoard = {
      ...mockBoard,
      id: '12345678901234567890',
      email: ''
    };
    const storeWithBoards = mockStore({
      ...initialState,
      board: {
        ...initialState.board,
        boards: [offlineBoard],
        syncMeta: {
          '12345678901234567890': { status: types.SYNC_STATUS.PENDING }
        }
      }
    });

    await storeWithBoards.dispatch(actions.pushLocalChangesToApi());
    const allActions = storeWithBoards.getActions();
    const actionTypes = allActions.map((a) => a.type);

    // Should transform the board (update local state with user's email)
    expect(actionTypes).toContain(types.UPDATE_BOARD);
    const updateAction = allActions.find((a) => a.type === types.UPDATE_BOARD);
    expect(updateAction.boardData.email).toBe('asd@qwe.com');

    // Should CREATE on API (transformed boards are created, not updated)
    expect(actionTypes).toContain(types.CREATE_API_BOARD_STARTED);
  });

  it('should transform and push untracked boards with empty email (created while logged out, no syncMeta)', async () => {
    const offlineBoard = {
      ...mockBoard,
      id: '12345678901234567890',
      email: ''
    };
    const storeWithBoards = mockStore({
      ...initialState,
      board: {
        ...initialState.board,
        boards: [offlineBoard],
        syncMeta: {} // No syncMeta entry - this is an untracked board
      }
    });

    await storeWithBoards.dispatch(actions.pushLocalChangesToApi());
    const allActions = storeWithBoards.getActions();
    const actionTypes = allActions.map((a) => a.type);

    // Should transform the board (update local state with user's email)
    expect(actionTypes).toContain(types.UPDATE_BOARD);
    const updateAction = allActions.find((a) => a.type === types.UPDATE_BOARD);
    expect(updateAction.boardData.email).toBe('asd@qwe.com');

    // Should CREATE on API (transformed boards are created, not updated)
    expect(actionTypes).toContain(types.CREATE_API_BOARD_STARTED);
  });

  it('should skip untracked known default boards (known defaults without syncMeta)', async () => {
    // Known default boards without syncMeta should NOT be synced — they are unmodified
    const defaultBoard = {
      ...mockBoard,
      id: 'root', // a known default board ID
      email: 'support@cboard.io'
    };
    const storeWithBoards = mockStore({
      ...initialState,
      board: {
        ...initialState.board,
        boards: [defaultBoard],
        syncMeta: {} // No syncMeta entry - this is an untracked board
      }
    });

    await storeWithBoards.dispatch(actions.pushLocalChangesToApi());
    const allActions = storeWithBoards.getActions();
    const actionTypes = allActions.map((a) => a.type);

    // Should NOT transform or sync the board
    expect(actionTypes).not.toContain(types.UPDATE_BOARD);
    expect(actionTypes).not.toContain(types.CREATE_API_BOARD_STARTED);
  });

  it('should sync and transform untracked boards with support@cboard.io but unknown ID (user-created while unlogged)', async () => {
    // Boards with support@cboard.io email but not a known default board ID
    // were created by the user while logged out — they should be synced
    const userCreatedBoard = {
      ...mockBoard,
      id: '12345678901234567890', // not a known default board ID
      email: 'support@cboard.io'
    };
    const storeWithBoards = mockStore({
      ...initialState,
      board: {
        ...initialState.board,
        boards: [userCreatedBoard],
        syncMeta: {} // No syncMeta entry - this is an untracked board
      }
    });

    await storeWithBoards.dispatch(actions.pushLocalChangesToApi());
    const allActions = storeWithBoards.getActions();
    const actionTypes = allActions.map((a) => a.type);

    // Should transform the board (update local state with user's email)
    expect(actionTypes).toContain(types.UPDATE_BOARD);
    const updateAction = allActions.find((a) => a.type === types.UPDATE_BOARD);
    expect(updateAction.boardData.email).toBe('asd@qwe.com');

    // Should CREATE on API (transformed boards are created, not updated)
    expect(actionTypes).toContain(types.CREATE_API_BOARD_STARTED);
  });

  describe('push 404 hard delete', () => {
    const serverBoardId = '123456789012345678901234';

    afterEach(() => {
      jest.restoreAllMocks();
    });

    const runPush404 = async ({
      board,
      syncMeta,
      remoteBoards,
      serverBoards
    }) => {
      const notFound = Object.assign(
        new Error('Request failed with status code 404'),
        { response: { status: 404 } }
      );
      jest.spyOn(API, 'updateBoard').mockRejectedValue(notFound);
      const getBoardsByIds = jest
        .spyOn(API, 'getBoardsByIds')
        .mockResolvedValue({ total: serverBoards.length, data: serverBoards });
      const store = mockStore({
        ...initialState,
        board: { ...initialState.board, boards: [board], syncMeta }
      });

      await store.dispatch(actions.pushLocalChangesToApi(remoteBoards));

      return {
        deleteSuccess: store
          .getActions()
          .find((a) => a.type === types.DELETE_API_BOARD_SUCCESS),
        getBoardsByIds
      };
    };

    it('should hard delete an untracked server board when its update returns 404 and the server confirms', async () => {
      // An untracked board with a server ID that is absent from the manifest
      // is pushed via updateApiBoard (PUT). If the server 404s the PUT and the
      // by-ids confirmation omits the board, it was deleted on another device
      // — hard delete it locally so it stops re-pushing forever instead of
      // becoming a sync zombie.
      const { deleteSuccess } = await runPush404({
        board: { ...mockBoard, id: serverBoardId, email: 'asd@qwe.com' },
        syncMeta: {}, // no entry -> untracked
        remoteBoards: [], // absent from manifest
        serverBoards: [] // absent from the confirmation read
      });

      expect(deleteSuccess).toBeDefined();
      expect(deleteSuccess.board.id).toBe(serverBoardId);
    });

    it('should hard delete a tracked PENDING board on 404 when the server confirms it is gone', async () => {
      // Edit-vs-delete conflict: the board was edited locally (PENDING) but
      // deleted on another device. The PUT 404, manifest absence and by-ids
      // absence confirm the server deletion, so delete wins — otherwise the
      // board would re-push and 404 forever.
      const { deleteSuccess } = await runPush404({
        board: {
          ...mockBoard,
          id: serverBoardId,
          email: 'asd@qwe.com',
          lastEdited: '2024-01-03T00:00:00Z'
        },
        syncMeta: { [serverBoardId]: { status: types.SYNC_STATUS.PENDING } },
        remoteBoards: [
          {
            id: '098765432109876543210987',
            lastEdited: '2024-01-02T00:00:00Z'
          }
        ],
        serverBoards: []
      });

      expect(deleteSuccess).toBeDefined();
      expect(deleteSuccess.board.id).toBe(serverBoardId);
    });

    it('should not hard delete an untracked board on 404 when the manifest still lists it', async () => {
      // A 404 that contradicts the manifest (board listed as existing) signals
      // a transient server problem, not a real deletion — keep the board
      // without even asking the server.
      const { deleteSuccess, getBoardsByIds } = await runPush404({
        board: {
          ...mockBoard,
          id: serverBoardId,
          email: 'asd@qwe.com',
          lastEdited: '2024-01-02T00:00:00Z'
        },
        syncMeta: {},
        remoteBoards: [
          { id: serverBoardId, lastEdited: '2024-01-01T00:00:00Z' }
        ],
        serverBoards: []
      });

      expect(deleteSuccess).toBeUndefined();
      expect(getBoardsByIds).not.toHaveBeenCalled();
    });

    it('should not hard delete a board on a spurious 404 when the server still has it', async () => {
      // The PUT 404s and the board is absent from the manifest, but the by-ids
      // confirmation still returns it — the 404 was transient, keep the board
      // (and its pending local edit) for the next sync.
      const { deleteSuccess, getBoardsByIds } = await runPush404({
        board: {
          ...mockBoard,
          id: serverBoardId,
          email: 'asd@qwe.com',
          lastEdited: '2024-01-03T00:00:00Z'
        },
        syncMeta: { [serverBoardId]: { status: types.SYNC_STATUS.PENDING } },
        remoteBoards: [],
        serverBoards: [{ id: serverBoardId, name: 'Still on server' }]
      });

      expect(deleteSuccess).toBeUndefined();
      expect(getBoardsByIds).toHaveBeenCalledWith([serverBoardId]);
    });
  });
});

describe('applyRemoteChangesToState', () => {
  it('should fetch full bodies in one request and dispatch addBoards for new remote boards', async () => {
    const API = require('../../../api/api').default;
    const fullBoards = {
      'new-board-1': { id: 'new-board-1', name: 'New Board', tiles: [] },
      'new-board-2': {
        id: 'new-board-2',
        name: 'Another New Board',
        tiles: []
      }
    };
    // A single bulk request returns every requested body.
    API.getBoardsByIds = jest.fn((ids) =>
      Promise.resolve({ data: ids.map((id) => fullBoards[id]) })
    );

    const store = mockStore(initialState);
    // Manifest entries only carry { id, lastEdited }.
    const boardsToAdd = [{ id: 'new-board-1' }, { id: 'new-board-2' }];

    await store.dispatch(
      actions.applyRemoteChangesToState({
        boardsToAdd,
        boardsToUpdate: [],
        boardIdsToDelete: []
      })
    );
    const addAction = store
      .getActions()
      .find((a) => a.type === types.ADD_BOARDS);

    expect(API.getBoardsByIds).toHaveBeenCalledTimes(1);
    expect(API.getBoardsByIds).toHaveBeenCalledWith([
      'new-board-1',
      'new-board-2'
    ]);
    expect(addAction).toBeDefined();
    expect(addAction.boards).toEqual([
      fullBoards['new-board-1'],
      fullBoards['new-board-2']
    ]);
  });

  it('should fetch full bodies in one request and dispatch updateBoard for each changed board', async () => {
    const API = require('../../../api/api').default;
    const fullBoards = {
      1: { id: '1', name: 'Updated Board 1', tiles: [] },
      2: { id: '2', name: 'Updated Board 2', tiles: [] }
    };
    API.getBoardsByIds = jest.fn((ids) =>
      Promise.resolve({ data: ids.map((id) => fullBoards[id]) })
    );

    const store = mockStore(initialState);
    const boardsToUpdate = [{ id: '1' }, { id: '2' }];

    await store.dispatch(
      actions.applyRemoteChangesToState({
        boardsToAdd: [],
        boardsToUpdate,
        boardIdsToDelete: []
      })
    );
    const updateActions = store
      .getActions()
      .filter((a) => a.type === types.UPDATE_BOARD);

    expect(API.getBoardsByIds).toHaveBeenCalledTimes(1);
    expect(updateActions).toHaveLength(2);
  });

  it('should not dispatch addBoards when boardsToAdd is empty', async () => {
    const store = mockStore(initialState);

    await store.dispatch(
      actions.applyRemoteChangesToState({
        boardsToAdd: [],
        boardsToUpdate: [],
        boardIdsToDelete: []
      })
    );
    const actionTypes = store.getActions().map((a) => a.type);

    expect(actionTypes).not.toContain(types.ADD_BOARDS);
  });

  it('should dispatch deleteApiBoardSuccess for boards missing from the manifest, without fetching them', async () => {
    const API = require('../../../api/api').default;
    const boardId = '12345678901234567890';
    // Received boardIdsToDelete are already server-confirmed (syncBoards), so
    // they are removed without any further verification fetch.
    API.getBoard = jest.fn();

    const store = mockStore(initialState);

    await store.dispatch(
      actions.applyRemoteChangesToState({
        boardsToAdd: [],
        boardsToUpdate: [],
        boardIdsToDelete: [boardId]
      })
    );
    const dispatchedActions = store.getActions();

    expect(API.getBoard).not.toHaveBeenCalled();
    expect(dispatchedActions).toContainEqual({
      type: types.DELETE_API_BOARD_SUCCESS,
      board: { id: boardId }
    });
  });

  it('should delete a board missing from the manifest, not update it, even if the server still has it', async () => {
    const API = require('../../../api/api').default;
    const boardId = '12345678901234567890';
    // Confirmation already happened in syncBoards; this function trusts the
    // received list and never consults the server again.
    API.getBoard = jest
      .fn()
      .mockResolvedValue({ id: boardId, name: 'Server Board' });

    const store = mockStore(initialState);

    await store.dispatch(
      actions.applyRemoteChangesToState({
        boardsToAdd: [],
        boardsToUpdate: [],
        boardIdsToDelete: [boardId]
      })
    );
    const dispatchedActions = store.getActions();

    expect(API.getBoard).not.toHaveBeenCalled();
    expect(
      dispatchedActions.filter((a) => a.type === types.UPDATE_BOARD)
    ).toHaveLength(0);
    expect(dispatchedActions).toContainEqual({
      type: types.DELETE_API_BOARD_SUCCESS,
      board: { id: boardId }
    });
  });

  it('should still apply deletions and not throw when the bulk body fetch fails', async () => {
    const API = require('../../../api/api').default;
    API.getBoardsByIds = jest.fn().mockRejectedValue(new Error('network down'));

    const store = mockStore(initialState);

    await expect(
      store.dispatch(
        actions.applyRemoteChangesToState({
          boardsToAdd: [{ id: 'new-board-1' }],
          boardsToUpdate: [],
          boardIdsToDelete: ['12345678901234567890']
        })
      )
    ).resolves.toBeUndefined();

    const dispatchedActions = store.getActions();
    // Deletions are manifest-authoritative: applied regardless of the fetch.
    expect(dispatchedActions).toContainEqual({
      type: types.DELETE_API_BOARD_SUCCESS,
      board: { id: '12345678901234567890' }
    });
    // Adds/updates are deferred to the next sync, not partially applied.
    expect(dispatchedActions.map((a) => a.type)).not.toContain(
      types.ADD_BOARDS
    );
  });
});

describe('syncBoards', () => {
  it('should dispatch syncBoardsStarted and syncBoardsSuccess on success', async () => {
    const store = mockStore(initialState);
    const remoteBoards = [];

    await store.dispatch(actions.syncBoards(remoteBoards));
    const actionTypes = store.getActions().map((a) => a.type);

    expect(actionTypes[0]).toBe(types.SYNC_BOARDS_STARTED);
    expect(actionTypes).toContain(types.SYNC_BOARDS_SUCCESS);
    expect(actionTypes).not.toContain(types.SYNC_BOARDS_FAILURE);
  });

  it('should apply remote changes and push local changes', async () => {
    const API = require('../../../api/api').default;
    const remoteBoard = { id: 'new-remote-board', name: 'From Server' };
    // PULL fetches the full bodies for new/changed manifest entries in bulk.
    API.getBoardsByIds = jest.fn().mockResolvedValue({ data: [remoteBoard] });
    const store = mockStore(initialState);

    await store.dispatch(
      actions.syncBoards([
        { id: remoteBoard.id, lastEdited: '2024-01-01T00:00:00Z' }
      ])
    );
    const actionTypes = store.getActions().map((a) => a.type);

    // PULL: should add the new remote board
    expect(actionTypes).toContain(types.ADD_BOARDS);
    // Should complete sync
    expect(actionTypes).toContain(types.SYNC_BOARDS_SUCCESS);
  });

  it('should return success: true on successful sync', async () => {
    const store = mockStore(initialState);

    const result = await store.dispatch(actions.syncBoards([]));

    expect(result).toEqual({ success: true });
  });

  it('should update local boards when remote is newer (PULL)', async () => {
    const localBoard = {
      ...mockBoard,
      id: '12345678901234567890',
      lastEdited: '2024-01-01T00:00:00Z'
    };
    const store = mockStore({
      ...initialState,
      board: {
        ...initialState.board,
        boards: [localBoard],
        syncMeta: {
          '12345678901234567890': { status: types.SYNC_STATUS.SYNCED }
        }
      }
    });
    const updatedRemote = {
      ...localBoard,
      name: 'Updated',
      lastEdited: '2024-01-02T00:00:00Z'
    };
    const API = require('../../../api/api').default;
    API.getBoardsByIds = jest.fn().mockResolvedValue({ data: [updatedRemote] });
    // Manifest entry: id + newer lastEdited triggers the update.
    const remoteBoards = [
      { id: localBoard.id, lastEdited: '2024-01-02T00:00:00Z' }
    ];

    await store.dispatch(actions.syncBoards(remoteBoards));
    const updateActions = store
      .getActions()
      .filter((a) => a.type === types.UPDATE_BOARD);

    expect(updateActions).toHaveLength(1);
  });

  it('should delete local boards missing from the manifest when the server confirms (PULL)', async () => {
    const API = require('../../../api/api').default;
    // Absent from the manifest AND from a fresh by-ids read => deleted.
    API.getBoardsByIds = jest.fn().mockResolvedValue({ total: 0, data: [] });

    const localBoard = {
      ...mockBoard,
      id: '123456789012345678901234',
      lastEdited: '2024-01-01T00:00:00Z'
    };
    const store = mockStore({
      ...initialState,
      board: {
        ...initialState.board,
        boards: [localBoard],
        syncMeta: {
          '123456789012345678901234': { status: types.SYNC_STATUS.SYNCED }
        }
      }
    });

    await store.dispatch(actions.syncBoards([]));
    const dispatchedActions = store.getActions();

    expect(API.getBoardsByIds).toHaveBeenCalledWith([
      '123456789012345678901234'
    ]);
    expect(dispatchedActions).toContainEqual({
      type: types.DELETE_API_BOARD_SUCCESS,
      board: { id: '123456789012345678901234' }
    });
  });

  it('should keep a board absent from the manifest when the server still has it (PULL)', async () => {
    const API = require('../../../api/api').default;
    // A stale manifest snapshot can omit a board that still exists; the fresh
    // by-ids confirmation returns it, so the board is kept.
    API.getBoardsByIds = jest.fn().mockResolvedValue({
      total: 1,
      data: [{ id: '123456789012345678901234', name: 'Still on server' }]
    });

    const localBoard = {
      ...mockBoard,
      id: '123456789012345678901234',
      lastEdited: '2024-01-01T00:00:00Z'
    };
    const store = mockStore({
      ...initialState,
      board: {
        ...initialState.board,
        boards: [localBoard],
        syncMeta: {
          '123456789012345678901234': { status: types.SYNC_STATUS.SYNCED }
        }
      }
    });

    await store.dispatch(actions.syncBoards([]));
    const dispatchedActions = store.getActions();

    expect(API.getBoardsByIds).toHaveBeenCalledWith([
      '123456789012345678901234'
    ]);
    expect(
      dispatchedActions.filter((a) => a.type === types.DELETE_API_BOARD_SUCCESS)
    ).toHaveLength(0);
  });

  it('should keep a deletion candidate when the confirmation request fails (PULL)', async () => {
    const API = require('../../../api/api').default;
    // A failing /board/byids confirms nothing: the board is kept and the
    // candidacy retries next cycle.
    API.getBoardsByIds = jest
      .fn()
      .mockRejectedValue(new Error('Network Error'));

    const localBoard = {
      ...mockBoard,
      id: '123456789012345678901234',
      lastEdited: '2024-01-01T00:00:00Z'
    };
    const store = mockStore({
      ...initialState,
      board: {
        ...initialState.board,
        boards: [localBoard],
        syncMeta: {
          '123456789012345678901234': { status: types.SYNC_STATUS.SYNCED }
        }
      }
    });

    await store.dispatch(actions.syncBoards([]));
    const dispatchedActions = store.getActions();

    expect(API.getBoardsByIds).toHaveBeenCalledWith([
      '123456789012345678901234'
    ]);
    expect(
      dispatchedActions.filter((a) => a.type === types.DELETE_API_BOARD_SUCCESS)
    ).toHaveLength(0);
    expect(
      dispatchedActions.find((a) => a.type === types.SYNC_BOARDS_SUCCESS)
    ).toBeDefined();
  });

  it('should keep a deletion candidate when the confirmation response has an unexpected shape (PULL)', async () => {
    const API = require('../../../api/api').default;
    // A response without a data array proves nothing about the candidate, so
    // it is kept and retried next cycle, and the cycle still succeeds.
    API.getBoardsByIds = jest.fn().mockResolvedValue({ data: null });

    const localBoard = {
      ...mockBoard,
      id: '123456789012345678901234',
      lastEdited: '2024-01-01T00:00:00Z'
    };
    const store = mockStore({
      ...initialState,
      board: {
        ...initialState.board,
        boards: [localBoard],
        syncMeta: {
          '123456789012345678901234': { status: types.SYNC_STATUS.SYNCED }
        }
      }
    });

    await store.dispatch(actions.syncBoards([]));
    const dispatchedActions = store.getActions();

    expect(API.getBoardsByIds).toHaveBeenCalledWith([
      '123456789012345678901234'
    ]);
    expect(
      dispatchedActions.filter((a) => a.type === types.DELETE_API_BOARD_SUCCESS)
    ).toHaveLength(0);
    expect(
      dispatchedActions.find((a) => a.type === types.SYNC_BOARDS_SUCCESS)
    ).toBeDefined();
  });

  it('should never confirm a candidate whose id is not a valid ObjectId (PULL)', async () => {
    const API = require('../../../api/api').default;
    // The server filters non-ObjectIds from the by-ids query, so their absence
    // from the response proves nothing — they are excluded before the request.
    API.getBoardsByIds = jest.fn().mockResolvedValue({ total: 0, data: [] });

    const localBoard = {
      ...mockBoard,
      id: '12345678901234567890', // 20 chars: passes isServerBoard, not an ObjectId
      lastEdited: '2024-01-01T00:00:00Z'
    };
    const store = mockStore({
      ...initialState,
      board: {
        ...initialState.board,
        boards: [localBoard],
        syncMeta: {
          '12345678901234567890': { status: types.SYNC_STATUS.SYNCED }
        }
      }
    });

    await store.dispatch(actions.syncBoards([]));
    const dispatchedActions = store.getActions();

    expect(API.getBoardsByIds).not.toHaveBeenCalled();
    expect(
      dispatchedActions.filter((a) => a.type === types.DELETE_API_BOARD_SUCCESS)
    ).toHaveLength(0);
  });

  it('should chunk the confirmation request to the by-ids cap (PULL)', async () => {
    const API = require('../../../api/api').default;
    API.getBoardsByIds = jest.fn().mockResolvedValue({ total: 0, data: [] });

    const ids = Array.from({ length: 3001 }, (_, i) =>
      i.toString(16).padStart(24, '0')
    );
    const store = mockStore({
      ...initialState,
      board: {
        ...initialState.board,
        boards: ids.map((id) => ({
          ...mockBoard,
          id,
          lastEdited: '2024-01-01T00:00:00Z'
        })),
        syncMeta: ids.reduce((meta, id) => {
          meta[id] = { status: types.SYNC_STATUS.SYNCED };
          return meta;
        }, {})
      }
    });

    await store.dispatch(actions.syncBoards([]));

    expect(API.getBoardsByIds).toHaveBeenCalledTimes(2);
    expect(API.getBoardsByIds.mock.calls[0][0]).toHaveLength(3000);
    expect(API.getBoardsByIds.mock.calls[1][0]).toHaveLength(1);
    const deletions = store
      .getActions()
      .filter((a) => a.type === types.DELETE_API_BOARD_SUCCESS);
    expect(deletions).toHaveLength(3001);
  });

  it('should push locally modified boards with syncMeta PENDING (PUSH)', async () => {
    const pendingBoard = { ...mockBoard, id: '12345678901234567890' };
    const store = mockStore({
      ...initialState,
      board: {
        ...initialState.board,
        boards: [pendingBoard],
        syncMeta: {
          '12345678901234567890': { status: types.SYNC_STATUS.PENDING }
        }
      }
    });

    await store.dispatch(actions.syncBoards([pendingBoard]));
    const actionTypes = store.getActions().map((a) => a.type);

    expect(actionTypes).toContain(types.UPDATE_API_BOARD_STARTED);
  });

  it('should create server boards for short ID pending boards (PUSH)', async () => {
    const localBoard = { ...mockBoard, id: 'short123' };
    const store = mockStore({
      ...initialState,
      board: {
        ...initialState.board,
        boards: [localBoard],
        syncMeta: { short123: { status: types.SYNC_STATUS.PENDING } }
      }
    });

    await store.dispatch(actions.syncBoards([]));
    const actionTypes = store.getActions().map((a) => a.type);

    expect(actionTypes).toContain(types.CREATE_API_BOARD_STARTED);
  });

  it('should delete locally deleted boards from server (PUSH)', async () => {
    const deletedBoard = { ...mockBoard, id: '12345678901234567890' };
    const store = mockStore({
      ...initialState,
      board: {
        ...initialState.board,
        boards: [deletedBoard],
        syncMeta: {
          '12345678901234567890': {
            status: types.SYNC_STATUS.PENDING,
            isDeleted: true
          }
        }
      }
    });

    await store.dispatch(actions.syncBoards([]));
    const actionTypes = store.getActions().map((a) => a.type);

    expect(actionTypes).toContain(types.DELETE_API_BOARD_STARTED);
  });

  it('should dispatch syncBoardsFailure and return failure on error', async () => {
    const result = await mockStore(initialState).dispatch(
      actions.syncBoards(null)
    );
    expect(result.success).toBe(false);
  });

  it('should execute PULL before PUSH in correct order', async () => {
    const pendingBoard = { ...mockBoard, id: '12345678901234567890' };
    const newRemoteBoard = { id: 'new-remote-board', name: 'From Server' };
    const API = require('../../../api/api').default;
    // PULL fetches the full bodies for new/changed manifest entries in bulk.
    API.getBoardsByIds = jest
      .fn()
      .mockResolvedValue({ data: [newRemoteBoard] });
    const store = mockStore({
      ...initialState,
      board: {
        ...initialState.board,
        boards: [pendingBoard],
        syncMeta: {
          '12345678901234567890': { status: types.SYNC_STATUS.PENDING }
        }
      }
    });

    await store.dispatch(actions.syncBoards([newRemoteBoard]));
    const actionTypes = store.getActions().map((a) => a.type);

    const addBoardsIndex = actionTypes.indexOf(types.ADD_BOARDS);
    const pushIndex = actionTypes.indexOf(types.UPDATE_API_BOARD_STARTED);

    // PULL (ADD_BOARDS) should happen before PUSH (UPDATE_API_BOARD_STARTED)
    expect(addBoardsIndex).toBeGreaterThan(-1);
    expect(pushIndex).toBeGreaterThan(-1);
    expect(addBoardsIndex).toBeLessThan(pushIndex);
  });
});

describe('getApiMyBoards', () => {
  it('should trigger syncBoards when the sync manifest returns a data array', async () => {
    const API = require('../../../api/api').default;
    API.getBoardsSync = jest.fn().mockResolvedValue({
      total: 1,
      data: [{ id: 'remote-board-1', lastEdited: '2020-01-01T00:00:00.000Z' }]
    });

    const store = mockStore(initialState);
    await store.dispatch(actions.getApiMyBoards());
    const actionTypes = store.getActions().map((a) => a.type);

    expect(actionTypes).toContain(types.SYNC_BOARDS_STARTED);
  });

  it('should not trigger syncBoards when the sync manifest returns data: null', async () => {
    const API = require('../../../api/api').default;
    API.getBoardsSync = jest.fn().mockResolvedValue({ data: null });

    const store = mockStore(initialState);
    await store.dispatch(actions.getApiMyBoards());
    const actionTypes = store.getActions().map((a) => a.type);

    expect(actionTypes).not.toContain(types.SYNC_BOARDS_STARTED);
  });
});

describe('sanitizeBoardMedia', () => {
  afterEach(() => {
    jest.restoreAllMocks();
  });

  it('dispatches updateBoard with the sanitized board', async () => {
    const sanitized = {
      id: 'b1',
      tiles: [{ id: 't1', image: 'https://cdn.example.com/a.png' }]
    };
    API.uploadBoardLocalMedia = jest
      .fn()
      .mockResolvedValue({ board: sanitized, hadFailure: false });
    const store = mockStore({});

    const result = await store.dispatch(
      actions.sanitizeBoardMedia({ id: 'b1', tiles: [] })
    );

    expect(result).toBe(sanitized);
    expect(store.getActions()).toContainEqual({
      type: types.UPDATE_BOARD,
      boardData: sanitized,
      fromRemote: false
    });
  });

  it('commits partial successes then rethrows on hadFailure', async () => {
    const sanitized = {
      id: 'b1',
      tiles: [{ id: 't1', image: 'data:image/png;base64,AAAA' }]
    };
    API.uploadBoardLocalMedia = jest
      .fn()
      .mockResolvedValue({ board: sanitized, hadFailure: true });
    const store = mockStore({});

    await expect(
      store.dispatch(actions.sanitizeBoardMedia({ id: 'b1', tiles: [] }))
    ).rejects.toThrow('media upload failed');

    expect(store.getActions()).toContainEqual({
      type: types.UPDATE_BOARD,
      boardData: sanitized,
      fromRemote: false
    });
  });

  it('dispatches updateBoard with the sanitized sound', async () => {
    const sanitized = {
      id: 'b1',
      tiles: [{ id: 't1', sound: 'https://cdn.example.com/sound.mp3' }]
    };
    API.uploadBoardLocalMedia = jest
      .fn()
      .mockResolvedValue({ board: sanitized, hadFailure: false });
    const store = mockStore({});

    const result = await store.dispatch(
      actions.sanitizeBoardMedia({ id: 'b1', tiles: [] })
    );

    expect(result).toBe(sanitized);
    expect(store.getActions()).toContainEqual({
      type: types.UPDATE_BOARD,
      boardData: sanitized,
      fromRemote: false
    });
  });
});

describe('createApiBoard sanitization', () => {
  afterEach(() => {
    jest.restoreAllMocks();
  });

  it('sends url-only tiles to createBoard for a board with local images', async () => {
    const sanitized = {
      id: 'b1',
      isPublic: false,
      tiles: [{ id: 't1', image: 'https://cdn.example.com/a.png' }]
    };
    API.uploadBoardLocalMedia = jest
      .fn()
      .mockResolvedValue({ board: sanitized, hadFailure: false });
    API.createBoard = jest.fn().mockResolvedValue(sanitized);
    const store = mockStore({});

    await store.dispatch(
      actions.createApiBoard(
        {
          id: 'b1',
          tiles: [{ id: 't1', image: 'data:image/png;base64,AAAA' }]
        },
        'b1'
      )
    );

    expect(API.createBoard).toHaveBeenCalledWith(sanitized);
    const payload = API.createBoard.mock.calls[0][0];
    payload.tiles.forEach((tile) => {
      expect(tile.image.startsWith('data:')).toBe(false);
      expect(/^(file|cdvfile):/i.test(tile.image)).toBe(false);
    });
    expect(store.getActions()).toContainEqual(
      expect.objectContaining({ type: types.CREATE_API_BOARD_SUCCESS })
    );
  });

  it('does not call createBoard when sanitization fails', async () => {
    const sanitized = {
      id: 'b1',
      isPublic: false,
      tiles: [{ id: 't1', image: 'data:image/png;base64,AAAA' }]
    };
    API.uploadBoardLocalMedia = jest
      .fn()
      .mockResolvedValue({ board: sanitized, hadFailure: true });
    API.createBoard = jest.fn();
    const store = mockStore({});

    await expect(
      store.dispatch(
        actions.createApiBoard(
          {
            id: 'b1',
            tiles: [{ id: 't1', image: 'data:image/png;base64,AAAA' }]
          },
          'b1'
        )
      )
    ).rejects.toThrow('media upload failed');

    expect(API.createBoard).not.toHaveBeenCalled();
  });
});

describe('changeDefaultBoard', () => {
  const pack = {
    key: 'picSeePal',
    version: 3,
    label: 'Universal Core',
    rootBoardId: 'jjmlUcQs19',
    boards: [
      {
        id: 'jjmlUcQs19',
        name: 'Universal Core 11x6',
        email: 'support@cboard.io',
        tiles: []
      },
      {
        id: 'bMmp7j1Iof',
        name: 'People',
        email: 'support@cboard.io',
        tiles: []
      }
    ]
  };

  const communicator = {
    id: 'cboard_default',
    name: "Cboard's Communicator",
    email: 'support@cboard.io',
    rootBoard: 'root',
    boards: ['root'],
    defaultBoardsIncluded: [{ nameOnJSON: 'advanced', homeBoard: 'root' }]
  };

  function packState(extra = {}) {
    return {
      board: {
        boards: extra.boards || [{ id: 'root', email: 'support@cboard.io' }],
        starterPacks: extra.starterPacks || {},
        starterPackCatalog: extra.starterPackCatalog || [],
        syncMeta: {},
        activeBoardId: 'root'
      },
      communicator: {
        activeCommunicatorId: communicator.id,
        communicators: [communicator]
      },
      app: {
        userData: { email: 'support@cboard.io' }
      }
    };
  }

  beforeEach(() => {
    const API = require('../../../api/api').default;
    API.getStarterPack = jest.fn();
    API.getStarterPacks = jest.fn();
  });

  it('fetches a pack that is not saved and switches to its root board', async () => {
    const API = require('../../../api/api').default;
    API.getStarterPack.mockResolvedValue(pack);
    const store = mockStore(packState());

    await store.dispatch(actions.changeDefaultBoard('picSeePal'));

    const dispatched = store.getActions();
    expect(API.getStarterPack).toHaveBeenCalledTimes(1);
    expect(API.getStarterPack).toHaveBeenCalledWith('picSeePal');
    expect(
      dispatched.find((action) => action.type === types.IMPORT_STARTER_PACK)
        .pack
    ).toEqual(pack);
    expect(
      dispatched.find((action) => action.type === types.SWITCH_BOARD)
    ).toEqual({
      type: types.SWITCH_BOARD,
      boardId: 'jjmlUcQs19'
    });
  });

  it('does not fetch a pack whose boards are already saved, even if the server version is newer', async () => {
    const API = require('../../../api/api').default;
    const edited = {
      ...pack.boards[0],
      name: 'edited by family'
    };
    const store = mockStore(
      packState({
        boards: [edited, pack.boards[1]],
        starterPacks: {
          picSeePal: {
            key: 'picSeePal',
            version: 1,
            boardIds: ['jjmlUcQs19', 'bMmp7j1Iof'],
            rootBoardId: 'jjmlUcQs19'
          }
        },
        starterPackCatalog: [
          {
            key: 'picSeePal',
            version: 3,
            label: 'Universal Core',
            rootBoardId: 'jjmlUcQs19'
          }
        ]
      })
    );

    await store.dispatch(actions.changeDefaultBoard('picSeePal'));

    const dispatched = store.getActions();
    expect(API.getStarterPack).not.toHaveBeenCalled();
    expect(
      dispatched.find((action) => action.type === types.IMPORT_STARTER_PACK)
    ).toBeUndefined();
    expect(
      dispatched.find((action) => action.type === types.SWITCH_BOARD).boardId
    ).toBe('jjmlUcQs19');
  });

  it('uses bundled Classic without calling the API', async () => {
    const API = require('../../../api/api').default;
    const store = mockStore(packState());

    await store.dispatch(actions.changeDefaultBoard('advanced'));

    expect(API.getStarterPack).not.toHaveBeenCalled();
    expect(
      store.getActions().find((action) => action.type === types.SWITCH_BOARD)
        .boardId
    ).toBe('root');
  });

  it('does not switch boards when the pack request fails', async () => {
    const API = require('../../../api/api').default;
    API.getStarterPack.mockResolvedValue(null);
    const store = mockStore(packState());

    await store.dispatch(actions.changeDefaultBoard('picSeePal'));

    expect(store.getActions()).toEqual([]);
  });
});

describe('fetchStarterPackCatalog', () => {
  it('stores the list without tiles', async () => {
    const API = require('../../../api/api').default;
    API.getStarterPacks = jest.fn().mockResolvedValue([
      {
        key: 'picSeePal',
        version: 2,
        label: 'Universal Core',
        rootBoardId: 'jjmlUcQs19',
        boards: [{ id: 'secret', tiles: [{ id: 'tile' }] }]
      }
    ]);
    const store = mockStore({ board: {} });

    await store.dispatch(actions.fetchStarterPackCatalog());

    expect(store.getActions()).toEqual([
      {
        type: types.SET_STARTER_PACK_CATALOG,
        catalog: [
          {
            key: 'picSeePal',
            version: 2,
            label: 'Universal Core',
            rootBoardId: 'jjmlUcQs19'
          }
        ]
      }
    ]);
  });

  it('keeps the saved list when the network fails', async () => {
    const API = require('../../../api/api').default;
    API.getStarterPacks = jest.fn().mockResolvedValue(null);
    const store = mockStore({ board: {} });

    await store.dispatch(actions.fetchStarterPackCatalog());

    expect(store.getActions()).toEqual([]);
  });
});

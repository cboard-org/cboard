import communicatorReducer from '../Communicator.reducer';
import defaultCommunicators from '../../../api/communicators.json';
import {
  IMPORT_COMMUNICATOR,
  CREATE_COMMUNICATOR,
  EDIT_COMMUNICATOR,
  DELETE_COMMUNICATOR,
  CHANGE_COMMUNICATOR,
  ADD_BOARD_COMMUNICATOR,
  REPLACE_BOARD_COMMUNICATOR,
  ADD_DEFAULT_BOARD_INCLUDED,
  UPDATE_DEFAULT_BOARDS_INCLUDED,
  CREATE_API_COMMUNICATOR_SUCCESS,
  UPDATE_API_COMMUNICATOR_SUCCESS
} from '../Communicator.constants';
import { SYNC_STATUS } from '../../Board/Board.constants';
import { LOGIN_SUCCESS, LOGOUT } from '../../Account/Login/Login.constants';
import moment from 'moment';

let mockComm, localComm, defaultCommunicatorID, initialState;
describe('reducer', () => {
  // moment().format() has one-second resolution; freeze time so the
  // reducer and the test fixtures always read the same second.
  beforeEach(() => {
    rs.useFakeTimers('modern');
    rs.setSystemTime(new Date('2026-01-15T10:00:00Z'));
    mockComm = {
      author: 'martin bedouret',
      boards: ['1', '2', '3'],
      description: "Cboard's default communicator",
      email: 'anything@cboard.io',
      id: '123',
      name: "Cboard's Communicator",
      rootBoard: '1',
      lastEdited: moment().format()
    };
    localComm = { id: 'local1', name: 'Local', boards: ['1'], rootBoard: '1' };
    defaultCommunicatorID = 'cboard_default';
    initialState = {
      communicators: defaultCommunicators,
      activeCommunicatorId: defaultCommunicatorID,
      syncMeta: {}
    };
  });

  afterEach(() => {
    rs.useRealTimers();
  });

  it('should return the initial state', () => {
    expect(communicatorReducer(undefined, {})).toEqual(initialState);
  });
  it("activates the account's last communicator on login", () => {
    const login = {
      type: LOGIN_SUCCESS,
      payload: { communicators: [{ ...mockComm, id: '122' }, mockComm] }
    };
    const result = communicatorReducer(
      {
        ...initialState,
        communicators: [...defaultCommunicators, localComm]
      },
      login
    );
    expect(result.activeCommunicatorId).toBe('123');
    expect(result.communicators.map((c) => c.id)).toEqual([
      'cboard_default',
      'local1',
      '122',
      '123'
    ]);
  });
  it('replaces a local communicator with the same id on login', () => {
    const login = {
      type: LOGIN_SUCCESS,
      payload: { communicators: [mockComm] }
    };
    const result = communicatorReducer(
      {
        ...initialState,
        communicators: [...defaultCommunicators, { ...mockComm, name: 'stale' }]
      },
      login
    );
    expect(result.communicators.filter((c) => c.id === '123')).toEqual([
      mockComm
    ]);
  });
  it('drops local communicators on login when local changes are discarded', () => {
    const login = {
      type: LOGIN_SUCCESS,
      payload: { communicators: [mockComm], discardLocalChanges: true }
    };
    const result = communicatorReducer(
      {
        ...initialState,
        communicators: [...defaultCommunicators, localComm]
      },
      login
    );
    expect(result.communicators.map((c) => c.id)).toEqual([
      'cboard_default',
      '123'
    ]);
  });
  it('keeps the state on login when the account has no communicators', () => {
    const state = {
      communicators: [...defaultCommunicators, localComm],
      activeCommunicatorId: 'local1',
      syncMeta: { local1: { status: SYNC_STATUS.PENDING } }
    };
    expect(
      communicatorReducer(state, { type: LOGIN_SUCCESS, payload: {} })
    ).toEqual(state);
  });
  it('resets to the default communicator on logout', () => {
    const logout = {
      type: LOGOUT
    };
    expect(
      communicatorReducer(
        {
          communicators: [...defaultCommunicators, mockComm],
          activeCommunicatorId: '123',
          syncMeta: { 123: { status: SYNC_STATUS.PENDING } }
        },
        logout
      )
    ).toEqual({
      communicators: defaultCommunicators,
      activeCommunicatorId: 'cboard_default',
      syncMeta: {}
    });
  });

  it('should apply server email and author on CREATE_API_COMMUNICATOR_SUCCESS', () => {
    const localId = 'shortLocalId';
    const serverComm = {
      id: 'mongoServerId123456789',
      email: 'user@example.com',
      author: 'Real User',
      lastEdited: moment().format()
    };
    const stateWithLocal = {
      ...initialState,
      communicators: [
        ...initialState.communicators,
        {
          ...mockComm,
          id: localId,
          email: 'support@cboard.io',
          author: 'Cboard Team'
        }
      ],
      activeCommunicatorId: localId
    };

    const action = {
      type: CREATE_API_COMMUNICATOR_SUCCESS,
      communicator: serverComm,
      communicatorId: localId
    };

    const result = communicatorReducer(stateWithLocal, action);

    const updated = result.communicators.find((c) => c.id === serverComm.id);
    expect(updated).toBeDefined();
    expect(updated.email).toBe(serverComm.email);
    expect(updated.author).toBe(serverComm.author);
    expect(updated.lastEdited).toBe(serverComm.lastEdited);
    // boards and other local fields are preserved
    expect(updated.boards).toEqual(mockComm.boards);
    // activeCommunicatorId follows the new server id
    expect(result.activeCommunicatorId).toBe(serverComm.id);
    expect(result.isFetching).toBe(false);
  });
  it('stores the server lastEdited after an update', () => {
    const updateApiCommunicatorSuccess = {
      type: UPDATE_API_COMMUNICATOR_SUCCESS,
      communicator: { id: '123', lastEdited: '2030-01-01T00:00:00Z' }
    };
    const result = communicatorReducer(
      {
        ...initialState,
        communicators: [
          ...defaultCommunicators,
          { ...mockComm, lastEdited: 'old' }
        ]
      },
      updateApiCommunicatorSuccess
    );
    expect(result.communicators.find((c) => c.id === '123')).toEqual({
      ...mockComm,
      lastEdited: '2030-01-01T00:00:00Z'
    });
    expect(result.communicators[0]).toEqual(defaultCommunicators[0]);
  });
  it('should handle replaceBoardCommunicator', () => {
    const replaceBoardCommunicator = {
      type: REPLACE_BOARD_COMMUNICATOR,
      prevBoardId: '1',
      nextBoardId: '2'
    };
    expect(
      communicatorReducer(
        {
          ...initialState,
          communicators: [...initialState.communicators, mockComm],
          activeCommunicatorId: '123'
        },
        replaceBoardCommunicator
      )
    ).toEqual({
      ...initialState,
      activeCommunicatorId: '123',
      syncMeta: { 123: { status: SYNC_STATUS.PENDING } },
      communicators: [
        ...initialState.communicators,
        {
          ...mockComm,
          boards: ['2', '2', '3']
        }
      ]
    });
  });
  it('should handle addBoardCommunicator', () => {
    const addBoardCommunicator = {
      type: ADD_BOARD_COMMUNICATOR,
      boardId: '4'
    };
    expect(
      communicatorReducer(
        {
          ...initialState,
          communicators: [...initialState.communicators, mockComm],
          activeCommunicatorId: '123'
        },
        addBoardCommunicator
      )
    ).toEqual({
      ...initialState,
      activeCommunicatorId: '123',
      syncMeta: { 123: { status: SYNC_STATUS.PENDING } },
      communicators: [
        ...initialState.communicators,
        {
          ...mockComm,
          boards: ['1', '2', '3', '4']
        }
      ]
    });
  });
  it('should handle changeCommunicator', () => {
    const addBoardCommunicator = {
      type: CHANGE_COMMUNICATOR,
      payload: 'cboard_default'
    };
    expect(
      communicatorReducer(
        {
          ...initialState,
          communicators: [...initialState.communicators, mockComm],
          activeCommunicatorId: '123'
        },
        addBoardCommunicator
      )
    ).toEqual({
      ...initialState,
      activeCommunicatorId: 'cboard_default',
      communicators: [...initialState.communicators, mockComm]
    });
  });
  it('should handle deleteCommunicator', () => {
    const deleteCommunicator = {
      type: DELETE_COMMUNICATOR,
      payload: 'cboard_default'
    };
    expect(
      communicatorReducer(
        {
          ...initialState,
          communicators: [...initialState.communicators, mockComm],
          activeCommunicatorId: '123'
        },
        deleteCommunicator
      )
    ).toEqual({
      ...initialState,
      activeCommunicatorId: '123',
      communicators: [mockComm]
    });
  });
  it('replaces the edited communicator and stamps lastEdited', () => {
    const editCommunicator = {
      type: EDIT_COMMUNICATOR,
      payload: { ...mockComm, name: 'Renamed', lastEdited: 'old' }
    };
    const result = communicatorReducer(
      {
        ...initialState,
        communicators: [
          ...defaultCommunicators,
          { ...mockComm, lastEdited: 'old' }
        ],
        activeCommunicatorId: '123'
      },
      editCommunicator
    );
    expect(result).toEqual({
      ...initialState,
      activeCommunicatorId: '123',
      syncMeta: { 123: { status: SYNC_STATUS.PENDING } },
      communicators: [
        ...defaultCommunicators,
        { ...mockComm, name: 'Renamed', lastEdited: moment().format() }
      ]
    });
  });
  it('should handle createCommunicator', () => {
    const createCommunicator = {
      type: CREATE_COMMUNICATOR,
      payload: mockComm
    };
    expect(communicatorReducer(initialState, createCommunicator)).toEqual({
      ...initialState,
      syncMeta: { 123: { status: SYNC_STATUS.PENDING } },
      communicators: [...initialState.communicators, mockComm]
    });
  });
  it('should handle importCommunicator', () => {
    const importCommunicator = {
      type: IMPORT_COMMUNICATOR,
      payload: mockComm
    };
    expect(communicatorReducer(initialState, importCommunicator)).toEqual({
      ...initialState,
      communicators: [...initialState.communicators, mockComm]
    });
  });

  describe('syncMeta', () => {
    const pending = { status: SYNC_STATUS.PENDING };
    const homeBoard = { nameOnJSON: 'picSeePal', homeBoard: '1' };

    it.each([
      [
        'a board set is added',
        { type: ADD_DEFAULT_BOARD_INCLUDED, defaultBoardData: homeBoard }
      ],
      [
        'the board sets change',
        {
          type: UPDATE_DEFAULT_BOARDS_INCLUDED,
          defaultBoardsIncluded: [homeBoard]
        }
      ]
    ])('marks the active communicator pending when %s', (_, action) => {
      const state = {
        ...initialState,
        communicators: [mockComm, localComm],
        activeCommunicatorId: '123'
      };
      expect(communicatorReducer(state, action).syncMeta).toEqual({
        123: pending
      });
    });

    it('does not mark a communicator when the replaced board is not in it', () => {
      const state = {
        ...initialState,
        communicators: [mockComm],
        activeCommunicatorId: '123'
      };
      const action = {
        type: REPLACE_BOARD_COMMUNICATOR,
        prevBoardId: 'other',
        nextBoardId: '2'
      };
      expect(communicatorReducer(state, action).syncMeta).toEqual({});
    });

    it('forgets a deleted communicator', () => {
      const state = {
        ...initialState,
        communicators: [mockComm, localComm],
        syncMeta: { 123: pending, local1: pending }
      };
      const action = { type: DELETE_COMMUNICATOR, payload: '123' };
      expect(communicatorReducer(state, action).syncMeta).toEqual({
        local1: pending
      });
    });

    it.each([
      ['keeps local communicators', undefined, { local1: pending }],
      ['discards local changes', true, {}]
    ])(
      'only keeps what is still local when login %s',
      (_, discardLocalChanges, expected) => {
        const state = {
          ...initialState,
          communicators: [mockComm, localComm],
          syncMeta: { 123: pending, local1: pending }
        };
        const action = {
          type: LOGIN_SUCCESS,
          payload: { communicators: [mockComm], discardLocalChanges }
        };
        expect(communicatorReducer(state, action).syncMeta).toEqual(expected);
      }
    );
  });
});

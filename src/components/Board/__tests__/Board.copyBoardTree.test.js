import configureMockStore from 'redux-mock-store';
import thunk from 'redux-thunk';
import { copyBoardTree } from '../Board.actions';
import { CREATE_BOARD, UPDATE_BOARD } from '../Board.constants';
import { ADD_BOARD_COMMUNICATOR } from '../../Communicator/Communicator.constants';
import API from '../../../api/api';

jest.mock('../../../api/api');

const mockStore = configureMockStore([thunk]);

const intl = { formatMessage: ({ id }) => `t:${id}` };

const communicator = {
  id: 'comm1',
  email: 'support@cboard.io',
  rootBoard: 'root',
  boards: ['root']
};

const buildStore = ({ boards = [], userData = {} } = {}) =>
  mockStore({
    board: { boards, syncMeta: {} },
    communicator: {
      activeCommunicatorId: communicator.id,
      communicators: [communicator]
    },
    app: { userData }
  });

const actionsOfType = (store, type) =>
  store.getActions().filter((action) => action.type === type);

describe('copyBoardTree', () => {
  afterEach(() => {
    jest.restoreAllMocks();
  });

  it('creates a private copy with a new id and adds it to the communicator', async () => {
    const store = buildStore();
    const board = {
      id: 'orig',
      name: 'Food',
      isPublic: true,
      hidden: true,
      author: 'Someone',
      email: 'someone@cboard.io',
      tiles: []
    };

    const copied = await store.dispatch(copyBoardTree(board, intl));

    const [created] = actionsOfType(store, CREATE_BOARD);
    expect(created.boardData).toEqual(
      expect.objectContaining({
        name: 'Food',
        isPublic: false,
        hidden: false,
        author: '',
        email: ''
      })
    );
    expect(created.boardData.id).not.toBe('orig');
    expect(copied.id).toBe(created.boardData.id);
    expect(actionsOfType(store, ADD_BOARD_COMMUNICATOR)).toEqual([
      { type: ADD_BOARD_COMMUNICATOR, boardId: created.boardData.id }
    ]);
  });

  it('names an untitled copy from its nameKey', async () => {
    const store = buildStore();

    await store.dispatch(
      copyBoardTree({ id: 'orig', nameKey: 'board.food', tiles: [] }, intl)
    );

    const [created] = actionsOfType(store, CREATE_BOARD);
    expect(created.boardData.name).toBe('t:board.food');
  });

  it('copies boards reached through folder tiles but not linked boards', async () => {
    const store = buildStore();
    const child = { id: 'child', name: 'Child', tiles: [] };
    const getBoard = jest.spyOn(API, 'getBoard').mockResolvedValueOnce(child);
    const board = {
      id: 'orig',
      name: 'Root',
      tiles: [
        { id: 't1', loadBoard: 'child' },
        { id: 't2', loadBoard: 'shared', linkedBoard: true }
      ]
    };

    await store.dispatch(copyBoardTree(board, intl));

    expect(getBoard).toHaveBeenCalledTimes(1);
    expect(getBoard).toHaveBeenCalledWith('child');
    const names = actionsOfType(store, CREATE_BOARD).map(
      (action) => action.boardData.name
    );
    expect(names).toEqual(['Root', 'Child']);
    expect(actionsOfType(store, ADD_BOARD_COMMUNICATOR)).toHaveLength(1);
  });

  it('falls back to the local board when the API cannot return it', async () => {
    const localChild = { id: 'child', name: 'Local child', tiles: [] };
    const store = buildStore({ boards: [localChild] });
    jest
      .spyOn(API, 'getBoard')
      .mockRejectedValueOnce({ response: { status: 404 } });
    const board = {
      id: 'orig',
      name: 'Root',
      tiles: [{ id: 't1', loadBoard: 'child' }]
    };

    await store.dispatch(copyBoardTree(board, intl));

    const names = actionsOfType(store, CREATE_BOARD).map(
      (action) => action.boardData.name
    );
    expect(names).toEqual(['Root', 'Local child']);
  });

  it('points existing tiles that opened the original board to the copy', async () => {
    const parent = {
      id: 'parent',
      name: 'Parent',
      tiles: [{ id: 'tp', loadBoard: 'orig' }]
    };
    const store = buildStore({ boards: [parent] });

    const copied = await store.dispatch(
      copyBoardTree({ id: 'orig', name: 'Food', tiles: [] }, intl)
    );

    const updated = actionsOfType(store, UPDATE_BOARD).find(
      (action) => action.boardData.id === 'parent'
    );
    expect(updated.boardData.tiles[0].loadBoard).toBe(copied.id);
  });

  it('stops when a child board links back to its parent', async () => {
    const store = buildStore();
    const root = {
      id: 'root',
      name: 'Root',
      tiles: [{ id: 't1', loadBoard: 'child' }]
    };
    const child = {
      id: 'child',
      name: 'Child',
      tiles: [{ id: 't2', loadBoard: 'root' }]
    };
    jest
      .spyOn(API, 'getBoard')
      .mockResolvedValue(undefined)
      .mockResolvedValueOnce(child)
      .mockResolvedValueOnce(root)
      .mockResolvedValueOnce(child);

    await store.dispatch(copyBoardTree(root, intl));

    const names = actionsOfType(store, CREATE_BOARD).map(
      (action) => action.boardData.name
    );
    expect(names).toEqual(['Root', 'Child']);
  });

  it('copies a board that links to itself once', async () => {
    const store = buildStore();
    const board = {
      id: 'self',
      name: 'Self',
      tiles: [{ id: 't1', loadBoard: 'self' }]
    };
    jest
      .spyOn(API, 'getBoard')
      .mockResolvedValue(undefined)
      .mockResolvedValueOnce(board);

    await store.dispatch(copyBoardTree(board, intl));

    expect(actionsOfType(store, CREATE_BOARD)).toHaveLength(1);
  });

  it('copies a board reached from two folders once', async () => {
    const store = buildStore();
    const remote = {
      a: { id: 'a', name: 'A', tiles: [{ id: 'ta', loadBoard: 'shared' }] },
      b: { id: 'b', name: 'B', tiles: [{ id: 'tb', loadBoard: 'shared' }] },
      shared: { id: 'shared', name: 'Shared', tiles: [] }
    };
    jest.spyOn(API, 'getBoard').mockImplementation(async (id) => remote[id]);
    const root = {
      id: 'root',
      name: 'Root',
      tiles: [
        { id: 't1', loadBoard: 'a' },
        { id: 't2', loadBoard: 'b' }
      ]
    };

    await store.dispatch(copyBoardTree(root, intl));

    const names = actionsOfType(store, CREATE_BOARD).map(
      (action) => action.boardData.name
    );
    expect(names).toEqual(['Root', 'A', 'Shared', 'B']);
  });

  it('reports sub-boards that could not be loaded', async () => {
    jest.spyOn(API, 'getBoard').mockRejectedValue(new Error('private'));
    const failed = [];

    await buildStore().dispatch(
      copyBoardTree(
        {
          id: 'orig',
          name: 'Root',
          tiles: [{ id: 't1', loadBoard: 'private' }]
        },
        intl,
        failed
      )
    );

    expect(failed).toEqual(['private']);
  });

  it('does not report a board it already copied', async () => {
    const child = {
      id: 'child',
      name: 'Child',
      tiles: [{ id: 'back', loadBoard: 'orig' }]
    };
    jest
      .spyOn(API, 'getBoard')
      .mockResolvedValueOnce(child)
      .mockRejectedValue(new Error('private'));
    const failed = [];

    await buildStore().dispatch(
      copyBoardTree(
        {
          id: 'orig',
          name: 'Root',
          tiles: [{ id: 't1', loadBoard: 'child' }]
        },
        intl,
        failed
      )
    );

    expect(failed).toEqual([]);
  });

  it('does not report a board that loads through a later tile', async () => {
    jest
      .spyOn(API, 'getBoard')
      .mockRejectedValueOnce(new Error('offline'))
      .mockResolvedValueOnce({ id: 'shared', name: 'Shared', tiles: [] });
    const failed = [];

    await buildStore().dispatch(
      copyBoardTree(
        {
          id: 'orig',
          name: 'Root',
          tiles: [
            { id: 't1', loadBoard: 'shared' },
            { id: 't2', loadBoard: 'shared' }
          ]
        },
        intl,
        failed
      )
    );

    expect(failed).toEqual([]);
  });
});

import React from 'react';
import { Provider } from 'react-redux';
import { IntlProvider } from 'react-intl';
import { Route, Router } from 'react-router-dom';
import {
  act,
  fireEvent,
  render,
  screen,
  waitFor,
  waitForElementToBeRemoved
} from '@testing-library/react';
import {
  fakeServer,
  me,
  serverId,
  storeWith
} from '../../../__test__/support/boardHarness';
import API from '../../../api/api';
import defaultCommunicators from '../../../api/communicators.json';
import history from '../../../history';
import { showNotification } from '../../Notifications/Notifications.actions';
import BoardContainer from '../Board.container';
import messages from '../Board.messages';

// Calling any other endpoint throws.
rs.mock('../../../api/api', () => ({
  __esModule: true,
  default: {
    createBoard: rs.fn(),
    updateBoard: rs.fn(),
    createCommunicator: rs.fn(),
    updateCommunicator: rs.fn(),
    uploadBoardLocalMedia: rs.fn(),
    uploadFile: rs.fn()
  }
}));
rs.mock('../../../appInsights', () => ({
  appInsights: { trackEvent: rs.fn(), trackException: rs.fn() }
}));
rs.mock('../../Notifications/Notifications.actions', () => ({
  showNotification: rs.fn(),
  hideNotification: rs.fn()
}));

let mockBoard;
rs.mock('../Board.component', () =>
  require('react').forwardRef((props, ref) => {
    mockBoard = props;
    return null;
  })
);
rs.mock('../TileEditor', () => () => null);

const yes = { id: 'tile-yes', label: 'yes', type: 'button' };
const no = { id: 'tile-no', label: 'no', type: 'button' };
const more = { id: 'tile-more', label: 'more', type: 'button' };
const bigYes = { ...yes, rowSpan: 2, colSpan: 2 };

const byMe = { author: 'Me', email: me };
const byCboard = { author: 'Cboard', email: 'support@cboard.io' };
const serverBoard = {
  ...byMe,
  id: serverId(700),
  name: 'Mine',
  isFixed: true,
  tiles: [yes, no],
  grid: {
    rows: 2,
    columns: 3,
    order: [
      [yes.id, null, null],
      [null, null, no.id]
    ]
  }
};
const bigTileBoard = { ...serverBoard, tiles: [bigYes, no] };

const [defaultCommunicator] = defaultCommunicators;
const myCommunicator = {
  ...defaultCommunicator,
  ...byMe,
  id: serverId(800),
  boards: ['root', serverBoard.id]
};

function openBoard(board, { otherBoards = [], userData } = {}) {
  const isGuest = Boolean(userData);
  const communicator = isGuest ? defaultCommunicator : myCommunicator;
  const boards = [board, ...otherBoards];
  const server = fakeServer({
    boards: boards.filter(({ id }) => id === serverBoard.id),
    communicators: isGuest ? [] : [communicator]
  });
  showNotification.mockImplementation(() => ({ type: 'notification' }));
  const store = storeWith({
    boards,
    communicator,
    activeBoardId: board.id,
    userData
  });
  history.replace(`/board/${board.id}`);
  render(
    <Provider store={store}>
      <IntlProvider locale="en">
        <Router history={history}>
          <Route path="/board/:id" component={BoardContainer} />
        </Router>
      </IntlProvider>
    </Provider>
  );
  return { server, store };
}

const trigger = (handler, ...args) =>
  act(() => {
    handler(...args);
  });
const resize = (tile, rowSpan, colSpan) =>
  trigger(mockBoard.onTileResize, tile.id, { rowSpan, colSpan });
const drop = (tile, position) =>
  trigger(mockBoard.onTileDrop, { id: tile.id, type: 'grid-item' }, position);
const changeRows = (isAdd) => trigger(mockBoard.onAddRemoveRow, isAdd);
const changeColumns = (isAdd) => trigger(mockBoard.onAddRemoveColumn, isAdd);
const clickDialogButton = ({ defaultMessage }) =>
  fireEvent.click(screen.getByRole('button', { name: defaultMessage }));
const copyAndPaste = (tile) => {
  trigger(mockBoard.onSelectClick);
  trigger(mockBoard.onTileClick, tile);
  trigger(mockBoard.onCopyTiles);
  trigger(mockBoard.onPasteTiles);
};

const activeBoard = (store) => {
  const { activeBoardId, boards } = store.getState().board;
  return boards.find(({ id }) => id === activeBoardId);
};
async function save(edit) {
  edit();
  expect(mockBoard.isSaving).toBe(true);
  await waitFor(() => expect(mockBoard.isSaving).toBe(false));
}
async function savesNothing(store, edit) {
  const before = store.getState().board;
  edit();
  // Lets a late server call show up.
  await act(async () => {});
  const calls = [API.createBoard, API.updateBoard].flatMap(
    (endpoint) => endpoint.mock.calls
  );
  return store.getState().board === before && calls.length === 0;
}
const tilesAndGrid = ({ tiles, grid }) => ({ tiles, grid });

afterEach(() => rs.restoreAllMocks());

describe('resizing a tile', () => {
  const resized = { tiles: [bigYes, no], grid: serverBoard.grid };

  it('saves a server board', async () => {
    const { server, store } = openBoard(serverBoard);

    await save(() => resize(yes, 2, 2));

    expect(API.updateBoard).toHaveBeenCalledTimes(1);
    expect(API.createBoard).not.toHaveBeenCalled();
    expect(tilesAndGrid(server.boards.get(serverBoard.id))).toEqual(
      tilesAndGrid(resized)
    );
    expect(tilesAndGrid(activeBoard(store))).toEqual(tilesAndGrid(resized));
  });

  it('keeps the change on the device for a guest', async () => {
    const { store } = openBoard(serverBoard, { userData: {} });

    resize(yes, 2, 2);
    await act(async () => {});

    Object.values(API).forEach((endpoint) =>
      expect(endpoint).not.toHaveBeenCalled()
    );
    expect(tilesAndGrid(activeBoard(store))).toEqual(tilesAndGrid(resized));
    expect(mockBoard.isSaving).toBe(false);
  });

  it.each([
    { name: "the user's own local board", owner: byMe },
    { name: 'a default board', owner: byCboard }
  ])('creates $name once on the server', async ({ owner }) => {
    const { server, store } = openBoard({
      ...serverBoard,
      ...owner,
      id: 'root'
    });

    await save(() => resize(yes, 2, 2));

    expect(API.createBoard).toHaveBeenCalledTimes(1);
    expect(API.updateBoard).not.toHaveBeenCalled();
    const [id] = [...server.boards.keys()];
    expect(server.boards.size).toBe(1);
    expect(store.getState().board.boards.map((board) => board.id)).toEqual([
      id
    ]);
    expect(activeBoard(store)).toMatchObject({ id, ...byMe });
    expect(tilesAndGrid(server.boards.get(id))).toEqual(tilesAndGrid(resized));
    expect(tilesAndGrid(activeBoard(store))).toEqual(tilesAndGrid(resized));
    expect(history.location.pathname).toBe(`/board/${id}`);
  });

  it.each([
    ['a needed cell is occupied', () => resize(yes, 2, 3)],
    ['it would go off the board', () => resize(yes, 3, 1)],
    ['it already has that size', () => resize(yes, 1, 1)],
    ['the size is not valid', () => resize(yes, 0, 1)]
  ])('saves nothing when %s', async (_, edit) => {
    const { store } = openBoard(serverBoard);

    expect(await savesNothing(store, edit)).toBe(true);
  });

  it('is ignored while another save is running', async () => {
    const { server, store } = openBoard({
      ...serverBoard,
      ...byCboard,
      id: 'root'
    });

    await save(() => {
      resize(yes, 2, 2);
      resize(yes, 1, 2);
    });

    expect(API.createBoard).toHaveBeenCalledTimes(1);
    expect(API.updateBoard).not.toHaveBeenCalled();
    expect(server.boards.size).toBe(1);
    expect(tilesAndGrid(activeBoard(store))).toEqual(tilesAndGrid(resized));
  });

  it('keeps tiles without a saved place where they are shown', async () => {
    // Shown as yes, more / free, no.
    const board = {
      ...serverBoard,
      tiles: [yes, no, more],
      grid: {
        rows: 2,
        columns: 2,
        order: [
          [null, null],
          [null, no.id]
        ]
      }
    };
    const { store } = openBoard(board);

    await save(() => resize(yes, 2, 1));

    expect(tilesAndGrid(activeBoard(store))).toEqual({
      tiles: [{ ...yes, rowSpan: 2, colSpan: 1 }, no, more],
      grid: {
        ...board.grid,
        order: [
          [yes.id, more.id],
          [null, no.id]
        ]
      }
    });
  });
});

describe('dropping a tile on a board with a big tile', () => {
  it('swaps two tiles', async () => {
    const board = {
      ...bigTileBoard,
      tiles: [bigYes, no, more],
      grid: {
        ...bigTileBoard.grid,
        order: [
          [yes.id, null, more.id],
          [null, null, no.id]
        ]
      }
    };
    const { server, store } = openBoard(board);

    await save(() => drop(no, { row: 0, column: 2 }));

    const swapped = {
      tiles: board.tiles,
      grid: {
        ...board.grid,
        order: [
          [yes.id, null, no.id],
          [null, null, more.id]
        ]
      }
    };
    expect(API.updateBoard).toHaveBeenCalledTimes(1);
    expect(tilesAndGrid(server.boards.get(board.id))).toEqual(
      tilesAndGrid(swapped)
    );
    expect(tilesAndGrid(activeBoard(store))).toEqual(tilesAndGrid(swapped));
  });

  it('swaps with a tile on page 2', async () => {
    const other = { id: 'tile-other', label: 'other' };
    const { store } = openBoard({
      ...bigTileBoard,
      tiles: [bigYes, no, more, other]
    });

    await save(() => drop(no, { page: 1, row: 0, column: 0 }));

    // Page 1 has no saved place for `more`, which fills its free cell.
    expect(activeBoard(store).grid.order).toEqual([
      [yes.id, null, more.id],
      [null, null, other.id],
      [no.id, null, null],
      [null, null, null]
    ]);
  });

  it.each([
    ['on the big tile', () => drop(no, { row: 1, column: 1 })],
    ['of the big tile on another tile', () => drop(yes, { row: 0, column: 1 })],
    ['where the tile already is', () => drop(no, { row: 1, column: 2 })]
  ])('saves nothing for a drop %s', async (_, edit) => {
    const { store } = openBoard(bigTileBoard);

    expect(await savesNothing(store, edit)).toBe(true);
  });
});

describe('changing the rows and columns of a board with a big tile', () => {
  it.each([
    ['row', () => changeRows(false)],
    ['column', () => changeColumns(false)]
  ])('explains why it cannot remove a %s', async (_, edit) => {
    const { store } = openBoard({
      ...bigTileBoard,
      tiles: [bigYes],
      grid: { rows: 2, columns: 2, order: [[yes.id, null]] }
    });

    expect(await savesNothing(store, edit)).toBe(true);

    expect(showNotification).toHaveBeenCalledTimes(1);
    expect(showNotification).toHaveBeenCalledWith(
      messages.bigTileInTheWay.defaultMessage
    );
  });

  it.each([
    {
      name: 'adds a row',
      edit: () => changeRows(true),
      grid: {
        rows: 3,
        columns: 3,
        order: [...serverBoard.grid.order, [null, null, null]]
      }
    },
    {
      name: 'adds a column',
      edit: () => changeColumns(true),
      grid: {
        rows: 2,
        columns: 4,
        order: serverBoard.grid.order.map((row) => [...row, null])
      }
    }
  ])('$name', async ({ edit, grid }) => {
    const { server, store } = openBoard(bigTileBoard);

    await save(edit);

    const changed = { tiles: bigTileBoard.tiles, grid };
    expect(API.updateBoard).toHaveBeenCalledTimes(1);
    expect(tilesAndGrid(server.boards.get(bigTileBoard.id))).toEqual(
      tilesAndGrid(changed)
    );
    expect(tilesAndGrid(activeBoard(store))).toEqual(tilesAndGrid(changed));
    expect(showNotification).not.toHaveBeenCalled();
  });

  it.each([
    ['adds no more than 12 rows', 12, () => changeRows(true)],
    ['keeps the last row', 1, () => changeRows(false)]
  ])('%s', async (_, rows, edit) => {
    const { store } = openBoard({
      ...bigTileBoard,
      grid: { ...bigTileBoard.grid, rows }
    });

    expect(await savesNothing(store, edit)).toBe(true);
    expect(showNotification).not.toHaveBeenCalled();
  });
});

describe('pasting', () => {
  it('pastes a big tile as one cell', async () => {
    const { server, store } = openBoard(bigTileBoard);

    await save(() => copyAndPaste(bigYes));

    const tiles = [bigYes, no, { ...yes, id: expect.any(String) }];
    await waitFor(() =>
      expect(server.boards.get(bigTileBoard.id).tiles).toEqual(tiles)
    );
    expect(activeBoard(store).tiles).toEqual(tiles);
    const { order } = activeBoard(store).grid;
    expect(order).toEqual([
      [yes.id, null, activeBoard(store).tiles[2].id],
      [null, null, no.id]
    ]);
    expect(server.boards.get(bigTileBoard.id).grid.order).toEqual(order);
  });

  it('pastes a big folder as one cell, and keeps the sizes in its board', async () => {
    const folder = { ...bigYes, type: 'folder', loadBoard: 'local-food' };
    const foodBoard = {
      ...bigTileBoard,
      ...byCboard,
      id: folder.loadBoard,
      name: 'Food'
    };
    const { store } = openBoard(
      { ...bigTileBoard, tiles: [folder, no] },
      { otherBoards: [foodBoard] }
    );

    await save(() => copyAndPaste(folder));

    await waitFor(() => expect(activeBoard(store).tiles).toHaveLength(3));
    const pasted = activeBoard(store).tiles[2];
    expect(pasted).toEqual({
      ...yes,
      id: expect.any(String),
      type: 'folder',
      loadBoard: expect.any(String)
    });
    expect(pasted.loadBoard).not.toBe(foodBoard.id);
    const copy = store
      .getState()
      .board.boards.find(({ id }) => id === pasted.loadBoard);
    expect(tilesAndGrid(copy)).toEqual(tilesAndGrid(foodBoard));
  });
});

describe('a board without big tiles', () => {
  // Shown as more, yes, free / free, free, no.
  const board = {
    ...serverBoard,
    tiles: [no, more, yes],
    grid: {
      rows: 2,
      columns: 3,
      order: [
        [null, yes.id, null],
        [null, null, no.id]
      ]
    }
  };

  it.each([
    {
      name: 'a drop on a tile with no saved place swaps them',
      edit: () => drop(yes, { row: 0, column: 0 }),
      tiles: board.tiles,
      grid: {
        rows: 2,
        columns: 3,
        order: [
          [yes.id, more.id, null],
          [null, null, no.id]
        ]
      }
    },
    {
      name: 'adding a row saves the places shown',
      edit: () => changeRows(true),
      tiles: board.tiles,
      grid: {
        rows: 3,
        columns: 3,
        order: [
          [more.id, yes.id, null],
          [null, null, no.id],
          [null, null, null]
        ]
      }
    },
    {
      name: 'removing a row moves its tile to a free cell',
      edit: () => {
        changeRows(false);
        clickDialogButton(messages.moveTilesAccept);
      },
      tiles: board.tiles,
      grid: { rows: 1, columns: 3, order: [[more.id, yes.id, no.id]] }
    },
    {
      name: 'removing a column moves its tile to a free cell',
      edit: () => {
        changeColumns(false);
        clickDialogButton(messages.moveTilesAccept);
      },
      tiles: board.tiles,
      grid: {
        rows: 2,
        columns: 2,
        order: [
          [more.id, yes.id],
          [no.id, null]
        ]
      }
    }
  ])('$name', async ({ edit, tiles, grid }) => {
    const { server } = openBoard(board);

    await save(edit);

    expect(API.updateBoard).toHaveBeenCalledTimes(1);
    expect(tilesAndGrid(server.boards.get(board.id))).toEqual({ tiles, grid });
    expect(showNotification).not.toHaveBeenCalled();
  });

  it('asks before it removes a column with tiles', async () => {
    const { store } = openBoard(board);

    expect(await savesNothing(store, () => changeColumns(false))).toBe(true);
    screen.getByText(messages.moveTilesDesc.defaultMessage);

    expect(
      await savesNothing(store, () =>
        clickDialogButton(messages.boardCopyCancel)
      )
    ).toBe(true);
    await waitForElementToBeRemoved(() => screen.queryByRole('dialog'));
  });

  it('removes a row without tiles right away', async () => {
    const { store } = openBoard({
      ...board,
      tiles: [more],
      grid: { ...board.grid, order: [[more.id, null, null]] }
    });

    await save(() => changeRows(false));

    expect(screen.queryByRole('dialog')).toBeNull();
    expect(activeBoard(store).grid).toEqual({
      rows: 1,
      columns: 3,
      order: [[more.id, null, null]]
    });
  });

  it('saves nothing for a drop where the tile already is', async () => {
    const { store } = openBoard(board);

    expect(
      await savesNothing(store, () => drop(yes, { row: 0, column: 1 }))
    ).toBe(true);
  });

  const deleteTile = (tile) => {
    trigger(mockBoard.onSelectClick);
    trigger(mockBoard.onTileClick, tile);
    trigger(mockBoard.onDeleteClick);
  };
  // Page 1 is no, more. Page 2 is yes.
  const twoPageBoard = {
    ...board,
    grid: { rows: 1, columns: 2, order: [[no.id, more.id]] }
  };

  it('leaves the cell of a deleted tile empty, also on the server', async () => {
    const { server, store } = openBoard(twoPageBoard);

    await save(() => deleteTile(no));

    const { order } = activeBoard(store).grid;
    expect(order).toEqual([
      [null, more.id],
      [yes.id, null]
    ]);
    expect(server.boards.get(board.id).grid.order).toEqual(order);
  });

  it('leaves the cell of a deleted tile empty for a guest', async () => {
    const { store } = openBoard(twoPageBoard, { userData: {} });

    deleteTile(no);
    await act(async () => {});

    expect(activeBoard(store).grid.order).toEqual([
      [null, more.id],
      [yes.id, null]
    ]);
  });
});

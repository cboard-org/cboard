import React from 'react';
import { Provider } from 'react-redux';
import { IntlProvider } from 'react-intl';
import { Route, Router } from 'react-router-dom';
import {
  act,
  fireEvent,
  render,
  screen,
  waitFor
} from '@testing-library/react';
import {
  clone,
  fakeServer,
  me,
  serverId,
  storeWith
} from '../../../__test__/support/boardHarness';
import API from '../../../api/api';
import defaultCommunicators from '../../../api/communicators';
import history from '../../../history';
import { changeBoard, previousBoard } from '../Board.actions';
import BoardContainer from '../Board.container';
import { SYNC_STATUS } from '../Board.constants';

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

let mockBoard;
let mockEditor;
let mockSubmitted;
rs.mock('../Board.component', () =>
  require('react').forwardRef((props, ref) => {
    mockBoard = props;
    return null;
  })
);
// Submits from a click, like the real editor, so React batches the updates.
rs.mock('../TileEditor', () => (props) => {
  mockEditor = props;
  return (
    <>
      <button onClick={() => props.onAddSubmit(mockSubmitted)}>Add</button>
      <button onClick={() => props.onEditSubmit([mockSubmitted])}>Edit</button>
    </>
  );
});

const yes = { id: 'tile-yes', label: 'yes', type: 'button' };
const no = { id: 'tile-no', label: 'no', type: 'button' };
const more = { id: 'tile-more', label: 'more', type: 'button' };
const newFolder = {
  id: 'tile-animals',
  label: 'Animals',
  labelKey: 'symbol.animals',
  image: '/symbols/animals.svg',
  type: 'folder',
  loadBoard: 'animals'
};
const newBoardTile = {
  id: 'tile-zoo',
  label: 'Zoo',
  type: 'board',
  loadBoard: 'zoo'
};

const byCboard = { author: 'Cboard', email: 'support@cboard.io' };
const byMe = { author: 'Me', email: me };
const savedByMe = { ...byMe, hidden: false, locale: 'en-US' };

// Default boards exist only on the device. A local id has at most 13 characters.
const homeBoard = { ...byCboard, id: 'root', name: 'Home', tiles: [yes, no] };
const foodBoard = {
  ...byCboard,
  id: 'local-food-id',
  nameKey: 'symbol.food',
  hidden: true,
  tiles: [yes, no]
};
const foodFolder = {
  id: 'tile-food',
  label: 'Food',
  type: 'folder',
  loadBoard: foodBoard.id
};
const myServerBoard = {
  ...byMe,
  id: serverId(700),
  name: 'Mine',
  tiles: [yes, no]
};
const myFixedBoard = {
  ...myServerBoard,
  isFixed: true,
  grid: { rows: 1, columns: 2, order: [[yes.id, no.id]] }
};
const parents = [
  { place: 'local', parent: homeBoard },
  { place: 'server', parent: myServerBoard }
];

const [defaultCommunicator] = defaultCommunicators;
// What a guest has after choosing another default board as home.
const otherHomeCommunicator = {
  ...defaultCommunicator,
  rootBoard: foodBoard.id,
  boards: ['root', foodBoard.id]
};
const myCommunicator = {
  ...defaultCommunicator,
  ...byMe,
  id: serverId(800),
  boards: ['root', myServerBoard.id]
};

function openBoard(board, { communicator = myCommunicator, userData } = {}) {
  const boards = [homeBoard, foodBoard, myServerBoard].map((b) =>
    b.id === board.id ? board : b
  );
  const server = fakeServer({
    boards: boards.filter(({ id }) => id === myServerBoard.id),
    communicators: [communicator].filter(({ email }) => email === me)
  });
  const store = storeWith({
    boards,
    communicator,
    activeBoardId: board.id,
    userData
  });
  history.replace(`/board/${board.id}`);
  render(
    <Provider store={store}>
      <IntlProvider locale="en" messages={{ [foodBoard.nameKey]: 'Food' }}>
        <Router history={history}>
          <Route path="/board/:id" component={BoardContainer} />
        </Router>
      </IntlProvider>
    </Provider>
  );
  return { server, store };
}

const rename = (name) =>
  act(() => {
    mockBoard.editBoardTitle(name);
  });
const submit = (button, tile) => {
  mockSubmitted = clone(tile);
  fireEvent.click(screen.getByText(button));
};
const addTile = (tile) => submit('Add', tile);
const editTile = (tile) => submit('Edit', tile);
// After an image upload, the editor submits outside the click: no batching.
const addTileAfterUpload = (tile) => mockEditor.onAddSubmit(clone(tile));
const selectTile = (tile) => {
  act(() => mockBoard.onSelectClick());
  act(() => mockBoard.onTileClick(tile));
};
const deleteTile = (tile) => {
  selectTile(tile);
  act(() => mockBoard.onDeleteClick());
};
const copyAndPasteTile = (tile) => {
  selectTile(tile);
  act(() => mockBoard.onCopyTiles());
  act(() => {
    mockBoard.onPasteTiles();
  });
};
// Batches the updates, as React does for a click but not for a drag.
const trigger = (handler, ...args) =>
  act(() => {
    handler(...args);
  });
const publish = () => trigger(mockBoard.publishBoard);
const toggleFixed = () => trigger(mockBoard.onBoardTypeChange);
const addRow = () => trigger(mockBoard.onAddRemoveRow, true);
const removeColumn = () => trigger(mockBoard.onAddRemoveColumn, false);
const dragTile = (tile, position) =>
  trigger(mockBoard.onTileDrop, tile, position);
// The grid lists the tiles in their old order, with their new places.
const swapTiles = () =>
  trigger(mockBoard.onLayoutChange, [
    { i: yes.id, x: 1, y: 0 },
    { i: no.id, x: 0, y: 0 }
  ]);

const isSaving = (store) => ({
  board: mockBoard.isSaving,
  store: store.getState().board.isSaving
});
async function save(store, edit) {
  edit();
  expect(isSaving(store)).toEqual({ board: true, store: true });
  await waitFor(() =>
    expect(isSaving(store)).toEqual({ board: false, store: false })
  );
}

const boardsIn = (store) => store.getState().board.boards;
const activeBoard = (store) => {
  const { activeBoardId, boards } = store.getState().board;
  return boards.find((board) => board.id === activeBoardId);
};
const activeCommunicator = (store) => {
  const { activeCommunicatorId, communicators } = store.getState().communicator;
  return communicators.find(({ id }) => id === activeCommunicatorId);
};
const url = () => history.location.pathname;

async function browserBack() {
  // setupTests stubs window.location. Let history read jsdom's real
  // pathname during the popstate event.
  const location = window.location;
  window.location = document.location;
  try {
    await act(async () => {
      const popped = new Promise((resolve) => {
        window.addEventListener('popstate', resolve, { once: true });
      });
      history.goBack();
      await popped;
    });
  } finally {
    window.location = location;
  }
}

afterEach(() => rs.restoreAllMocks());

it('keeps the new tile open when the first communicator save fails', async () => {
  const { server, store } = openBoard(homeBoard, {
    communicator: defaultCommunicator
  });
  API.createCommunicator.mockRejectedValueOnce(new Error('Network Error'));

  await save(store, () => addTile(more));

  expect(API.createCommunicator).toHaveBeenCalledTimes(1);
  const [, id] = [...server.boards.keys()];
  expect(activeBoard(store)).toMatchObject({ id, tiles: [yes, no, more] });
  expect(store.getState().board.navHistory).toEqual([id]);
  expect(url()).toBe(`/board/${id}`);
});

it('does not leave Settings when the board finishes uploading', async () => {
  const { store } = openBoard(homeBoard);

  addTile(more);
  act(() => history.push('/settings'));
  await waitFor(() => expect(store.getState().board.isSaving).toBe(false));

  expect(API.updateCommunicator).toHaveBeenCalledTimes(1);
  expect(url()).toBe('/settings');
});

it.each([
  ['in-app', true],
  ['in-app', false],
  ['browser', true],
  ['browser', false]
])(
  'keeps %s Back working after leaving an uploading board (communicator save fails: %s)',
  async (back, fails) => {
    const { server, store } = openBoard(homeBoard);
    if (fails) {
      API.updateCommunicator.mockRejectedValueOnce(new Error('Network Error'));
    }

    addTile(more);
    act(() => {
      store.dispatch(changeBoard(myServerBoard.id));
      history.push(`/board/${myServerBoard.id}`);
    });
    await waitFor(() => expect(store.getState().board.isSaving).toBe(false));

    expect(API.updateCommunicator).toHaveBeenCalledTimes(1);
    const [, id] = [...server.boards.keys()];
    expect(activeBoard(store).id).toBe(myServerBoard.id);
    expect(url()).toBe(`/board/${myServerBoard.id}`);
    expect(store.getState().board.navHistory).toEqual([id, myServerBoard.id]);

    if (back === 'browser') {
      await browserBack();
    } else {
      act(() => {
        store.dispatch(previousBoard());
      });
    }
    expect(activeBoard(store)).toMatchObject({ id, tiles: [yes, no, more] });
    expect(store.getState().board.navHistory).toEqual([id]);
    expect(url()).toBe(`/board/${id}`);
  }
);

describe('renaming a board', () => {
  it('updates a board that is already on the server', async () => {
    const { server, store } = openBoard(myServerBoard);

    await save(store, () => rename('New name'));

    expect(API.updateBoard).toHaveBeenCalledTimes(1);
    expect([...server.boards.keys()]).toEqual([myServerBoard.id]);
    expect(server.boards.get(myServerBoard.id)).toMatchObject({
      ...myServerBoard,
      ...savedByMe,
      name: 'New name'
    });
    expect(activeBoard(store)).toMatchObject({
      ...myServerBoard,
      name: 'New name'
    });
    expect(url()).toBe(`/board/${myServerBoard.id}`);
  });

  it('saves a default board as a new one, and uses its new id everywhere', async () => {
    const { server, store } = openBoard(homeBoard);

    await save(store, () => rename('New name'));

    const [, id] = [...server.boards.keys()];
    const renamed = {
      ...homeBoard,
      ...savedByMe,
      id,
      name: 'New name',
      isPublic: false
    };
    expect([...server.boards.keys()]).toEqual([myServerBoard.id, id]);
    expect(server.boards.get(id)).toMatchObject(renamed);
    expect(activeBoard(store)).toMatchObject(renamed);
    expect(boardsIn(store).map((board) => board.id)).toEqual([
      id,
      foodBoard.id,
      myServerBoard.id
    ]);
    const listed = { rootBoard: id, boards: [id, myServerBoard.id] };
    expect(activeCommunicator(store)).toMatchObject(listed);
    expect([...server.communicators.values()]).toEqual([
      expect.objectContaining({ id: myCommunicator.id, ...listed })
    ]);
    expect(store.getState().board.navHistory).toEqual([id]);
    expect(url()).toBe(`/board/${id}`);
  });

  it.each([
    {
      name: 'the home board',
      board: homeBoard,
      communicator: defaultCommunicator,
      listing: (id) => ({ rootBoard: id, boards: [id] })
    },
    {
      name: 'another board',
      board: foodBoard,
      communicator: defaultCommunicator,
      listing: (id) => ({ rootBoard: 'root', boards: ['root', id] })
    },
    {
      name: 'the home board they chose',
      board: foodBoard,
      communicator: otherHomeCommunicator,
      listing: (id) => ({ rootBoard: id, boards: ['root', id] })
    },
    {
      name: 'a board other than the home they chose',
      board: homeBoard,
      communicator: otherHomeCommunicator,
      listing: (id) => ({
        rootBoard: foodBoard.id,
        boards: [id, foodBoard.id]
      })
    }
  ])(
    'creates a communicator for a user who has none, for $name',
    async ({ board, communicator, listing }) => {
      const { server, store } = openBoard(board, { communicator });

      await save(store, () => rename('New name'));

      const [created] = [...server.communicators.values()];
      const expected = {
        ...listing(activeBoard(store).id),
        ...byMe,
        id: created.id
      };
      expect(created).toMatchObject(expected);
      expect(server.communicators.size).toBe(1);
      expect(activeCommunicator(store)).toMatchObject(expected);
      expect(store.getState().communicator.communicators[0]).toEqual(
        communicator
      );
    }
  );

  it('keeps the change on the device for a guest', async () => {
    const { store } = openBoard(homeBoard, {
      communicator: defaultCommunicator,
      userData: {}
    });

    rename('New name');
    // Lets a late server call show up.
    await act(async () => {});

    Object.values(API).forEach((endpoint) =>
      expect(endpoint).not.toHaveBeenCalled()
    );
    expect(activeBoard(store)).toMatchObject({
      ...homeBoard,
      name: 'New name'
    });
    expect(store.getState().board.syncMeta).toEqual({
      [homeBoard.id]: { status: SYNC_STATUS.PENDING }
    });
    expect(activeCommunicator(store)).toEqual(defaultCommunicator);
    expect(url()).toBe(`/board/${homeBoard.id}`);
    expect(isSaving(store)).toEqual({ board: false, store: false });
  });
});

describe.each([
  { owner: "the user's", communicator: myCommunicator },
  { owner: 'the default', communicator: defaultCommunicator }
])('adding a folder, with $owner communicator', ({ communicator }) => {
  it.each(parents)('on a $place board', async ({ parent }) => {
    const { server, store } = openBoard(parent, { communicator });

    await save(store, () => addTile(newFolder));

    const parentId = activeBoard(store).id;
    const child = boardsIn(store).find(({ name }) => name === newFolder.label);
    const created = {
      ...savedByMe,
      name: newFolder.label,
      nameKey: newFolder.labelKey,
      caption: newFolder.image,
      tiles: []
    };
    expect(child).toMatchObject(created);
    expect(server.boards.get(child.id)).toMatchObject(created);

    // The link can reach the server just after saving ends.
    const tiles = [...parent.tiles, { ...newFolder, loadBoard: child.id }];
    expect(activeBoard(store)).toMatchObject({ email: me, tiles });
    await waitFor(() =>
      expect(server.boards.get(parentId)).toMatchObject({ ...savedByMe, tiles })
    );
    expect(new Set(server.boards.keys())).toEqual(
      new Set([myServerBoard.id, parentId, child.id])
    );

    const boards = [
      ...communicator.boards.map((id) => (id === parent.id ? parentId : id)),
      child.id
    ];
    // A board set whose home board is the parent follows it to its new id.
    const defaultBoardsIncluded = communicator.defaultBoardsIncluded.map(
      (set) =>
        set.homeBoard === parent.id ? { ...set, homeBoard: parentId } : set
    );
    const listed = { email: me, boards, defaultBoardsIncluded };
    expect(activeCommunicator(store)).toMatchObject(listed);
    expect([...server.communicators.values()]).toEqual([
      expect.objectContaining(listed)
    ]);
    expect(url()).toBe(`/board/${parentId}`);
  });
});

it('adding an empty board creates it and switches to it', async () => {
  const { server, store } = openBoard(myServerBoard);

  await save(store, () => addTile(newBoardTile));

  const created = activeBoard(store);
  const expected = { name: newBoardTile.label, email: me, tiles: [] };
  expect(created).toMatchObject(expected);
  expect([...server.boards.keys()]).toEqual([myServerBoard.id, created.id]);
  expect(server.boards.get(created.id)).toMatchObject(expected);
  expect(store.getState().board.navHistory).toEqual([created.id]);
  expect(url()).toBe(`/board/${created.id}`);
  const boards = [...myCommunicator.boards, created.id];
  expect(activeCommunicator(store).boards).toEqual(boards);
  expect(server.communicators.get(myCommunicator.id).boards).toEqual(boards);
  expect(
    boardsIn(store).find(({ id }) => id === myServerBoard.id).tiles
  ).toEqual(myServerBoard.tiles);
});

describe('changing a server board', () => {
  const linkedFolder = { ...foodFolder, linkedBoard: true };
  it.each([
    {
      name: 'adds a tile',
      edit: () => addTile(more),
      changes: { tiles: [yes, no, more] }
    },
    {
      name: 'adds a tile after uploading its image',
      edit: () => addTileAfterUpload(more),
      changes: { tiles: [yes, no, more] }
    },
    {
      name: 'adds a folder that links to an existing board',
      edit: () => addTile(linkedFolder),
      changes: { tiles: [yes, no, linkedFolder] }
    },
    {
      name: 'edits a tile',
      edit: () => editTile({ ...no, label: 'never' }),
      changes: { tiles: [yes, { ...no, label: 'never' }] }
    },
    {
      name: 'deletes a tile',
      edit: () => deleteTile(yes),
      changes: { tiles: [no] }
    },
    {
      name: 'reorders the tiles',
      edit: swapTiles,
      changes: { tiles: [no, yes] }
    },
    { name: 'publishes it', edit: publish, changes: { isPublic: true } },
    {
      name: 'adds a row',
      board: myFixedBoard,
      edit: addRow,
      changes: {
        grid: {
          rows: 2,
          columns: 2,
          order: [
            [yes.id, no.id],
            [null, null]
          ]
        }
      }
    },
    {
      name: 'removes a column but keeps its tile',
      board: myFixedBoard,
      edit: removeColumn,
      changes: {
        tiles: [yes, no],
        grid: { rows: 1, columns: 1, order: [[yes.id]] }
      }
    },
    {
      name: 'drags a tile to another cell',
      board: myFixedBoard,
      edit: () => dragTile(yes, { row: 0, column: 1 }),
      changes: { grid: { rows: 1, columns: 2, order: [[no.id, yes.id]] } }
    }
  ])('$name', async ({ board = myServerBoard, edit, changes }) => {
    const { server, store } = openBoard(board);

    await save(store, edit);

    expect(API.updateBoard).toHaveBeenCalledTimes(1);
    expect([...server.boards.keys()]).toEqual([board.id]);
    expect(server.boards.get(board.id)).toMatchObject({
      ...board,
      ...savedByMe,
      ...changes
    });
    expect(activeBoard(store)).toMatchObject({ ...board, ...changes });
    expect(url()).toBe(`/board/${board.id}`);
  });

  it('makes it fixed, with a grid', async () => {
    const { server, store } = openBoard(myServerBoard);

    toggleFixed();

    const emptyRow = [null, null, null, null, null];
    const fixed = {
      isFixed: true,
      grid: {
        rows: 5,
        columns: 5,
        order: [
          [yes.id, no.id, null, null, null],
          emptyRow,
          emptyRow,
          emptyRow,
          emptyRow
        ]
      }
    };
    await waitFor(() =>
      expect(server.boards.get(myServerBoard.id)).toMatchObject(fixed)
    );
    expect(activeBoard(store)).toMatchObject(fixed);
  });
});

it("publishing the user's own local board creates it as a private one", async () => {
  const { server, store } = openBoard({ ...homeBoard, ...byMe });

  await save(store, publish);

  expect(server.boards.get(activeBoard(store).id).isPublic).toBe(false);
});

it.each([
  { edit: 'deleting a tile from', change: () => deleteTile(yes), tiles: [no] },
  {
    edit: 'adding a tile to',
    change: () => addTile(more),
    tiles: [yes, no, more]
  }
])(
  '$edit a default board saves its translated name',
  async ({ change, tiles }) => {
    const { server, store } = openBoard(foodBoard);

    await save(store, change);

    const saved = { ...savedByMe, name: 'Food', tiles };
    expect(activeBoard(store)).toMatchObject(saved);
    expect(server.boards.get(activeBoard(store).id)).toMatchObject(saved);
  }
);

describe('recording a sound', () => {
  const recorded = { sound: 'data:audio/mp3;base64,AAAA' }; // 3 bytes
  it.each([
    {
      name: 'an edited tile on a local board',
      board: homeBoard,
      edit: () => editTile({ ...no, ...recorded }),
      savedTiles: (sound) => [yes, { ...no, sound }]
    },
    {
      name: 'a new tile on a server board',
      board: myServerBoard,
      edit: () => addTile({ ...more, ...recorded }),
      savedTiles: (sound) => [yes, no, { ...more, sound }]
    }
  ])(
    'uploads it and keeps its URL, for $name',
    async ({ board, edit, savedTiles }) => {
      const { server, store } = openBoard(board);

      await save(store, edit);

      const { id, tiles } = activeBoard(store);
      expect(server.uploads).toHaveLength(1);
      expect(API.uploadFile.mock.calls[0][0].size).toBe(3);
      expect(tiles).toEqual(savedTiles(server.uploads[0]));
      expect(server.boards.get(id).tiles).toEqual(tiles);
      expect(url()).toBe(`/board/${id}`);
    }
  );

  it('keeps it on the device for the next sync when the upload fails', async () => {
    // A failed upload logs the error.
    rs.spyOn(console, 'log').mockImplementation(() => {});
    const { server, store } = openBoard(myServerBoard);
    API.uploadFile.mockRejectedValue(new Error('Network Error'));
    // Saving the board tries the upload again.
    API.uploadBoardLocalMedia.mockImplementation(async (board) => ({
      board,
      hadFailure: true
    }));
    const recordedTile = { ...more, ...recorded };

    await save(store, () => addTile(recordedTile));

    expect(activeBoard(store).tiles).toEqual([yes, no, recordedTile]);
    expect(store.getState().board.syncMeta[myServerBoard.id].status).toBe(
      SYNC_STATUS.PENDING
    );
    expect(server.boards.get(myServerBoard.id)).toEqual(myServerBoard);
  });
});

describe('pasting a folder', () => {
  it.each(parents)(
    'links it to a copy of its board, on a $place board',
    async ({ parent }) => {
      const board = { ...parent, tiles: [yes, foodFolder] };
      const { server, store } = openBoard(board);

      await save(store, () => copyAndPasteTile(foodFolder));

      // The parent can reach the server just after saving ends.
      await waitFor(() =>
        expect(server.boards.get(activeBoard(store).id).tiles).toHaveLength(3)
      );
      const saved = activeBoard(store);
      const pasted = saved.tiles[2];
      expect(pasted).toEqual({
        ...foodFolder,
        id: expect.any(String),
        loadBoard: expect.any(String)
      });
      expect(pasted.id).not.toBe(foodFolder.id);
      expect(pasted.loadBoard).not.toBe(foodBoard.id);
      const parentNow = { name: parent.name, tiles: [yes, foodFolder, pasted] };
      expect(saved).toMatchObject(parentNow);
      expect(server.boards.get(saved.id)).toMatchObject({
        ...parentNow,
        ...byMe
      });

      const copy = {
        ...byMe,
        name: 'Food',
        hidden: false,
        tiles: foodBoard.tiles
      };
      expect(
        boardsIn(store).find(({ id }) => id === pasted.loadBoard)
      ).toMatchObject(copy);
      expect(server.boards.get(pasted.loadBoard)).toMatchObject(copy);
      expect(boardsIn(store)).toContainEqual(foodBoard);
      expect(new Set(server.boards.keys())).toEqual(
        new Set([myServerBoard.id, saved.id, pasted.loadBoard])
      );
      expect(url()).toBe(`/board/${saved.id}`);
    }
  );
});

describe('when the server cannot be reached', () => {
  it.each([
    {
      name: 'a rename',
      edit: () => rename('New name'),
      kept: [{ id: myServerBoard.id, name: 'New name' }]
    },
    {
      name: 'a new tile',
      edit: () => addTile(more),
      kept: [{ id: myServerBoard.id, tiles: [yes, no, more] }]
    },
    {
      name: 'a new tile order',
      edit: swapTiles,
      kept: [{ id: myServerBoard.id, tiles: [no, yes] }]
    },
    {
      name: 'a new folder',
      edit: () => addTile(newFolder),
      kept: [
        { id: myServerBoard.id, tiles: [yes, no, newFolder] },
        { id: newFolder.loadBoard, name: newFolder.label }
      ]
    },
    {
      name: 'a new empty board',
      edit: () => addTile(newBoardTile),
      kept: [{ id: newBoardTile.loadBoard, name: newBoardTile.label }]
    }
  ])(
    'stops saving and keeps $name for the next sync',
    async ({ edit, kept }) => {
      // A failed rename logs the error.
      rs.spyOn(console, 'log').mockImplementation(() => {});
      const { store } = openBoard(myServerBoard);
      API.createBoard.mockRejectedValue(new Error('Network Error'));
      API.updateBoard.mockRejectedValue(new Error('Network Error'));

      await save(store, edit);

      const { boards, syncMeta } = store.getState().board;
      kept.forEach((board) => {
        expect(boards.find(({ id }) => id === board.id)).toMatchObject(board);
        expect(syncMeta[board.id].status).toBe(SYNC_STATUS.PENDING);
      });
    }
  );
});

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
import shippedCommunicators from '../../../api/communicators.json';
import history from '../../../history';
import BoardContainer from '../Board.container';
import { SYNC_STATUS } from '../Board.constants';

// Only the endpoints the fake server answers exist, so a call to any other one
// throws.
jest.mock('../../../api/api', () => ({
  __esModule: true,
  default: {
    createBoard: jest.fn(),
    updateBoard: jest.fn(),
    createCommunicator: jest.fn(),
    updateCommunicator: jest.fn(),
    uploadBoardLocalMedia: jest.fn(),
    uploadFile: jest.fn()
  }
}));
jest.mock('../../../appInsights', () => ({
  appInsights: { trackEvent: jest.fn(), trackException: jest.fn() }
}));

// The two children the user edits through. The board stub keeps the props it
// was last given. The editor stub submits from a click, as the real one does:
// React batches the updates made inside it, and saving depends on that.
let mockBoard;
let mockSubmitted;
jest.mock('../Board.component', () =>
  require('react').forwardRef((props, ref) => {
    mockBoard = props;
    return null;
  })
);
jest.mock('../TileEditor', () => ({ onAddSubmit, onEditSubmit }) => (
  <>
    <button onClick={() => onAddSubmit(mockSubmitted)}>Add</button>
    <button onClick={() => onEditSubmit([mockSubmitted])}>Edit</button>
  </>
));

const yes = { id: 'tile-yes', label: 'yes', type: 'button' };
const no = { id: 'tile-no', label: 'no', type: 'button' };
const more = { id: 'tile-more', label: 'more', type: 'button' };
const folder = {
  id: 'tile-animals',
  label: 'Animals',
  type: 'folder',
  loadBoard: 'animals'
};
const emptyBoard = {
  id: 'tile-zoo',
  label: 'Zoo',
  type: 'board',
  loadBoard: 'zoo'
};

// Boards that ship with the app. Their ids are short, so they are only local.
const shipped = { author: 'Cboard', email: 'support@cboard.io' };
const home = { ...shipped, id: 'root', name: 'Home', tiles: [yes, no] };
const food = { ...shipped, id: 'food', nameKey: 'symbol.food', tiles: [yes] };
// A board of the user's that is already on the server.
const mine = {
  id: serverId(700),
  name: 'Mine',
  author: 'Me',
  email: me,
  tiles: [yes, no]
};

const [defaultCommunicator] = shippedCommunicators;
const myCommunicator = {
  ...defaultCommunicator,
  id: serverId(800),
  author: 'Me',
  email: me,
  boards: ['root', mine.id]
};

function openBoard(board, { communicator = myCommunicator, userData } = {}) {
  const server = fakeServer({
    boards: [mine],
    communicators: [communicator].filter(({ email }) => email === me)
  });
  const store = storeWith({
    boards: [home, food, mine],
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
const deleteTile = (tile) => {
  act(() => mockBoard.onSelectClick());
  act(() => mockBoard.onTileClick(tile));
  act(() => mockBoard.onDeleteClick());
};

const isSaving = (store) => ({
  board: mockBoard.isSaving,
  store: store.getState().board.isSaving
});
// Makes an edit that has to be saved, and waits until saving is over.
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

describe('renaming a board', () => {
  it('updates the same board when it is already on the server', async () => {
    const { server, store } = openBoard(mine);

    await save(store, () => rename('New name'));

    expect(API.updateBoard).toHaveBeenCalledTimes(1);
    expect([...server.boards.keys()]).toEqual([mine.id]);
    expect(server.boards.get(mine.id)).toMatchObject({
      ...mine,
      name: 'New name'
    });
    expect(activeBoard(store)).toMatchObject({ ...mine, name: 'New name' });
    expect(url()).toBe(`/board/${mine.id}`);
  });

  it("creates the user's own copy of a default board, under its new id everywhere", async () => {
    const { server, store } = openBoard(home);

    await save(store, () => rename('New name'));

    const [, id] = [...server.boards.keys()];
    const renamed = {
      ...home,
      id,
      name: 'New name',
      author: 'Me',
      email: me,
      isPublic: false
    };
    expect([...server.boards.keys()]).toEqual([mine.id, id]);
    expect(server.boards.get(id)).toMatchObject(renamed);
    expect(activeBoard(store)).toMatchObject(renamed);
    expect(boardsIn(store).map((board) => board.id)).toEqual([
      id,
      food.id,
      mine.id
    ]);
    const listed = { rootBoard: id, boards: [id, mine.id] };
    expect(activeCommunicator(store)).toMatchObject(listed);
    expect([...server.communicators.values()]).toEqual([
      expect.objectContaining({ id: myCommunicator.id, ...listed })
    ]);
    expect(store.getState().board.navHistory).toEqual([id]);
    expect(url()).toBe(`/board/${id}`);
  });

  it.each([
    ['the home board', home, (id) => ({ rootBoard: id, boards: [id] })],
    [
      'another board',
      food,
      (id) => ({ rootBoard: 'root', boards: ['root', id] })
    ]
  ])(
    'creates a communicator for the user when the active one is not theirs: %s',
    async (_, board, listing) => {
      const { server, store } = openBoard(board, {
        communicator: defaultCommunicator
      });

      await save(store, () => rename('New name'));

      const [created] = [...server.communicators.values()];
      const expected = {
        ...listing(activeBoard(store).id),
        id: created.id,
        author: 'Me',
        email: me
      };
      expect(created).toMatchObject(expected);
      expect(server.communicators.size).toBe(1);
      expect(activeCommunicator(store)).toMatchObject(expected);
      expect(server.boards.get(activeBoard(store).id).name).toBe('New name');
      // The default one stays as it shipped.
      expect(store.getState().communicator.communicators[0]).toEqual(
        defaultCommunicator
      );
    }
  );

  it('keeps the change on the device for a guest', async () => {
    const { store } = openBoard(home, {
      communicator: defaultCommunicator,
      userData: {}
    });

    rename('New name');
    await act(async () => {});

    Object.values(API).forEach((endpoint) =>
      expect(endpoint).not.toHaveBeenCalled()
    );
    expect(activeBoard(store)).toMatchObject({ ...home, name: 'New name' });
    expect(store.getState().board.syncMeta).toEqual({
      [home.id]: { status: SYNC_STATUS.PENDING }
    });
    expect(activeCommunicator(store)).toEqual(defaultCommunicator);
    expect(url()).toBe(`/board/${home.id}`);
    expect(isSaving(store)).toEqual({ board: false, store: false });
  });
});

describe('adding a folder', () => {
  it.each`
    owner            | communicator           | place       | parent
    ${"the user's"}  | ${myCommunicator}      | ${'local'}  | ${home}
    ${"the user's"}  | ${myCommunicator}      | ${'server'} | ${mine}
    ${'the default'} | ${defaultCommunicator} | ${'local'}  | ${home}
    ${'the default'} | ${defaultCommunicator} | ${'server'} | ${mine}
  `('to a $place board, in $owner communicator', async (row) => {
    const { communicator, parent } = row;
    const { server, store } = openBoard(parent, { communicator });

    await save(store, () => addTile(folder));

    const parentId = activeBoard(store).id;
    const child = boardsIn(store).find(({ name }) => name === folder.label);
    expect(server.boards.get(child.id)).toMatchObject({
      name: folder.label,
      email: me,
      tiles: []
    });

    // The folder opens the new board, in the store and on the server, where
    // the link can arrive just after saving ends.
    const tiles = [...parent.tiles, { ...folder, loadBoard: child.id }];
    expect(activeBoard(store)).toMatchObject({ email: me, tiles });
    await waitFor(() =>
      expect(server.boards.get(parentId)).toMatchObject({ email: me, tiles })
    );
    expect([...server.boards.keys()].sort()).toEqual(
      [...new Set([mine.id, parentId, child.id])].sort()
    );

    // The user's communicator lists it, in the store and on the server.
    const boards = [
      ...communicator.boards.map((id) => (id === parent.id ? parentId : id)),
      child.id
    ];
    expect(activeCommunicator(store)).toMatchObject({ email: me, boards });
    expect([...server.communicators.values()]).toEqual([
      expect.objectContaining({ email: me, boards })
    ]);
    expect(url()).toBe(`/board/${parentId}`);
  });
});

describe('changing tiles', () => {
  it.each([
    ['adds a tile', () => addTile(more), [yes, no, more]],
    [
      'edits a tile',
      () => editTile({ ...no, label: 'never' }),
      [yes, { ...no, label: 'never' }]
    ],
    ['deletes a tile', () => deleteTile(yes), [no]]
  ])('%s on a server board', async (_, edit, tiles) => {
    const { server, store } = openBoard(mine);

    await save(store, edit);

    expect(API.updateBoard).toHaveBeenCalledTimes(1);
    expect([...server.boards.keys()]).toEqual([mine.id]);
    expect(server.boards.get(mine.id)).toMatchObject({ ...mine, tiles });
    expect(activeBoard(store)).toMatchObject({ ...mine, tiles });
    expect(url()).toBe(`/board/${mine.id}`);
  });

  it.each([
    ['a local board', home],
    ['a server board', mine]
  ])('uploads a new recording and keeps its URL on %s', async (_, board) => {
    const { server, store } = openBoard(board);

    await save(store, () =>
      editTile({ ...yes, sound: 'data:audio/mp3;base64,AAAA' })
    );

    const saved = activeBoard(store);
    const tiles = [{ ...yes, sound: server.uploads[0] }, no];
    expect(server.uploads).toHaveLength(1);
    expect(saved.tiles).toEqual(tiles);
    expect(server.boards.get(saved.id).tiles).toEqual(tiles);
    expect(url()).toBe(`/board/${saved.id}`);
  });
});

it('creates an empty board and switches to it', async () => {
  const { server, store } = openBoard(mine);

  await save(store, () => addTile(emptyBoard));

  const created = activeBoard(store);
  const expected = { name: emptyBoard.label, email: me, tiles: [] };
  expect(created).toMatchObject(expected);
  expect([...server.boards.keys()]).toEqual([mine.id, created.id]);
  expect(server.boards.get(created.id)).toMatchObject(expected);
  expect(mockBoard.board.id).toBe(created.id);
  expect(store.getState().board.navHistory).toEqual([created.id]);
  expect(url()).toBe(`/board/${created.id}`);
  const boards = [...myCommunicator.boards, created.id];
  expect(activeCommunicator(store).boards).toEqual(boards);
  expect(server.communicators.get(myCommunicator.id).boards).toEqual(boards);
  // The board it was added from is left alone.
  expect(boardsIn(store).find(({ id }) => id === mine.id).tiles).toEqual(
    mine.tiles
  );
});

describe('when the server cannot be reached', () => {
  afterEach(() => jest.restoreAllMocks());

  it.each([
    ['a rename', () => rename('New name'), [{ id: mine.id, name: 'New name' }]],
    [
      'a new tile',
      () => addTile(more),
      [{ id: mine.id, tiles: [yes, no, more] }]
    ],
    [
      'a new folder',
      () => addTile(folder),
      [
        { id: mine.id, tiles: [yes, no, folder] },
        { id: folder.loadBoard, name: folder.label }
      ]
    ],
    [
      'a new empty board',
      () => addTile(emptyBoard),
      [{ id: emptyBoard.loadBoard, name: emptyBoard.label }]
    ]
  ])('stops saving and keeps %s for the next sync', async (_, edit, kept) => {
    // A failed rename logs the error.
    jest.spyOn(console, 'log').mockImplementation(() => {});
    const { store } = openBoard(mine);
    API.createBoard.mockRejectedValue(new Error('Network Error'));
    API.updateBoard.mockRejectedValue(new Error('Network Error'));

    await save(store, edit);

    const { boards, syncMeta } = store.getState().board;
    kept.forEach((board) => {
      expect(boards.find(({ id }) => id === board.id)).toMatchObject(board);
      expect(syncMeta[board.id].status).toBe(SYNC_STATUS.PENDING);
    });
  });
});

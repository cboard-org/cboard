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
// React batches the updates made inside it, so the container still has its old
// props while it saves.
let mockBoard;
let mockEditor;
let mockSubmitted;
jest.mock('../Board.component', () =>
  require('react').forwardRef((props, ref) => {
    mockBoard = props;
    return null;
  })
);
jest.mock('../TileEditor', () => (props) => {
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
const folder = {
  id: 'tile-animals',
  label: 'Animals',
  labelKey: 'symbol.animals',
  image: '/symbols/animals.svg',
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
// Most have no name, are hidden, and have a longer id than that. 13 characters
// is the most a local id can have.
const food = {
  ...shipped,
  id: 'local-food-id',
  nameKey: 'symbol.food',
  hidden: true,
  tiles: [yes, no]
};
// What saving stamps on a board.
const owned = { author: 'Me', email: me, hidden: false, locale: 'en-US' };
// A board of the user's that is already on the server.
const mine = {
  id: serverId(700),
  name: 'Mine',
  author: 'Me',
  email: me,
  tiles: [yes, no]
};

const parents = [
  { place: 'local', parent: home },
  { place: 'server', parent: mine }
];
// A folder that opens a board the user already has.
const link = {
  id: 'tile-food',
  label: 'Food',
  type: 'folder',
  loadBoard: food.id,
  linkedBoard: true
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
  const boards = [home, food, mine].map((b) => (b.id === board.id ? board : b));
  const isMine = ({ email }) => email === me;
  const server = fakeServer({
    boards: boards.filter(isMine),
    communicators: [communicator].filter(isMine)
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
      <IntlProvider locale="en" messages={{ [food.nameKey]: 'Food' }}>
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
// With a new image, the editor submits once it is uploaded: after the click, so
// nothing is batched and the container has its new props while it saves.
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
      ...owned,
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
      ...owned,
      id,
      name: 'New name',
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
    {
      name: 'the home board',
      board: home,
      listing: (id) => ({ rootBoard: id, boards: [id] })
    },
    {
      name: 'another board',
      board: food,
      listing: (id) => ({ rootBoard: 'root', boards: ['root', id] })
    }
  ])(
    'creates a communicator for the user when the active one is not theirs: $name',
    async ({ board, listing }) => {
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

describe('adding a board', () => {
  describe.each([
    { owner: "the user's", communicator: myCommunicator },
    { owner: 'the default', communicator: defaultCommunicator }
  ])('as a folder, in $owner communicator', ({ communicator }) => {
    it.each(parents)('on a $place board', async ({ parent }) => {
      const { server, store } = openBoard(parent, { communicator });

      await save(store, () => addTile(folder));

      const parentId = activeBoard(store).id;
      const child = boardsIn(store).find(({ name }) => name === folder.label);
      const created = {
        ...owned,
        name: folder.label,
        nameKey: folder.labelKey,
        caption: folder.image,
        tiles: []
      };
      expect(child).toMatchObject(created);
      expect(server.boards.get(child.id)).toMatchObject(created);

      // The folder opens the new board, in the store and on the server, where
      // the link can arrive just after saving ends.
      const tiles = [...parent.tiles, { ...folder, loadBoard: child.id }];
      expect(activeBoard(store)).toMatchObject({ email: me, tiles });
      await waitFor(() =>
        expect(server.boards.get(parentId)).toMatchObject({ ...owned, tiles })
      );
      expect(new Set(server.boards.keys())).toEqual(
        new Set([mine.id, parentId, child.id])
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

  it('as an empty board, and switches to it', async () => {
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
});

describe('changing the tiles of a server board', () => {
  it.each([
    { name: 'adds a tile', edit: () => addTile(more), tiles: [yes, no, more] },
    {
      name: 'adds a tile after its image is uploaded',
      edit: () => addTileAfterUpload(more),
      tiles: [yes, no, more]
    },
    {
      name: 'adds a folder for a board that exists',
      edit: () => addTile(link),
      tiles: [yes, no, link]
    },
    {
      name: 'edits a tile',
      edit: () => editTile({ ...no, label: 'never' }),
      tiles: [yes, { ...no, label: 'never' }]
    },
    { name: 'deletes a tile', edit: () => deleteTile(yes), tiles: [no] }
  ])('$name', async ({ edit, tiles }) => {
    const { server, store } = openBoard(mine);

    await save(store, edit);

    expect(API.updateBoard).toHaveBeenCalledTimes(1);
    expect([...server.boards.keys()]).toEqual([mine.id]);
    expect(server.boards.get(mine.id)).toMatchObject({
      ...mine,
      ...owned,
      tiles
    });
    expect(activeBoard(store)).toMatchObject({ ...mine, tiles });
    expect(url()).toBe(`/board/${mine.id}`);
  });
});

describe('recording a sound for a tile', () => {
  const recorded = { sound: 'data:audio/mp3;base64,AAAA' };
  // The local board has no name, and saving has to give it one.
  it.each([
    {
      name: 'an edited tile on a local board',
      board: food,
      edit: () => editTile({ ...no, ...recorded }),
      savedAs: (sound) => ({
        name: expect.any(String),
        tiles: [yes, { ...no, sound }]
      })
    },
    {
      name: 'an edited tile on a server board',
      board: mine,
      edit: () => editTile({ ...no, ...recorded }),
      savedAs: (sound) => ({ name: 'Mine', tiles: [yes, { ...no, sound }] })
    },
    {
      name: 'a new tile on a server board',
      board: mine,
      edit: () => addTile({ ...more, ...recorded }),
      savedAs: (sound) => ({
        name: 'Mine',
        tiles: [yes, no, { ...more, sound }]
      })
    }
  ])(
    'uploads it and keeps its URL, for $name',
    async ({ board, edit, savedAs }) => {
      const { server, store } = openBoard(board);

      await save(store, edit);

      const { id } = activeBoard(store);
      const [sound, ...others] = server.uploads;
      expect(others).toEqual([]);
      expect(activeBoard(store)).toMatchObject(savedAs(sound));
      expect(server.boards.get(id)).toMatchObject({
        ...owned,
        ...savedAs(sound)
      });
      expect(url()).toBe(`/board/${id}`);
    }
  );
});

describe('pasting a folder', () => {
  it.each(parents)(
    'copies its board and opens the copy, on a $place board',
    async ({ parent }) => {
      const original = { ...link, linkedBoard: false };
      const board = { ...parent, tiles: [yes, original] };
      const { server, store } = openBoard(board);

      await save(store, () => copyAndPasteTile(original));

      // The board it is pasted on can reach the server just after saving ends.
      await waitFor(() =>
        expect(server.boards.get(activeBoard(store).id).tiles).toHaveLength(3)
      );
      const saved = activeBoard(store);
      const pasted = saved.tiles[2];
      expect(pasted).toEqual({
        ...original,
        id: pasted.id,
        loadBoard: pasted.loadBoard
      });
      expect(pasted.id).not.toBe(original.id);
      expect(pasted.loadBoard).not.toBe(food.id);
      const pastedOn = { name: parent.name, tiles: [yes, original, pasted] };
      expect(saved).toMatchObject(pastedOn);
      expect(server.boards.get(saved.id)).toMatchObject({
        ...pastedOn,
        author: 'Me',
        email: me
      });

      const copy = {
        name: 'Food',
        author: 'Me',
        email: me,
        hidden: false,
        tiles: food.tiles
      };
      expect(
        boardsIn(store).find(({ id }) => id === pasted.loadBoard)
      ).toMatchObject(copy);
      expect(server.boards.get(pasted.loadBoard)).toMatchObject(copy);
      expect(boardsIn(store)).toContainEqual(food);
      expect(new Set(server.boards.keys())).toEqual(
        new Set([mine.id, saved.id, pasted.loadBoard])
      );
      expect(url()).toBe(`/board/${saved.id}`);
    }
  );
});

describe('when the server cannot be reached', () => {
  afterEach(() => jest.restoreAllMocks());

  it.each([
    {
      name: 'a rename',
      edit: () => rename('New name'),
      kept: [{ id: mine.id, name: 'New name' }]
    },
    {
      name: 'a new tile',
      edit: () => addTile(more),
      kept: [{ id: mine.id, tiles: [yes, no, more] }]
    },
    {
      name: 'a new folder',
      edit: () => addTile(folder),
      kept: [
        { id: mine.id, tiles: [yes, no, folder] },
        { id: folder.loadBoard, name: folder.label }
      ]
    },
    {
      name: 'a new empty board',
      edit: () => addTile(emptyBoard),
      kept: [{ id: emptyBoard.loadBoard, name: emptyBoard.label }]
    }
  ])(
    'stops saving and keeps $name for the next sync',
    async ({ edit, kept }) => {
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
    }
  );
});

import { createStore, combineReducers, applyMiddleware } from 'redux';
import thunk from 'redux-thunk';
import API from '../../api/api';
import boardReducer from '../../components/Board/Board.reducer';
import communicatorReducer from '../../components/Communicator/Communicator.reducer';

export const me = 'me@cboard.io';
// 24 hex characters, like the ids the server assigns.
export const serverId = (n) =>
  `5f1a2b3c4d5e6f7a8b${n.toString(16).padStart(6, '0')}`;
// Plain-data clone so neither the fake server nor the store shares references
// with test fixtures (Communicator.reducer mutates in place).
export const clone = (value) => JSON.parse(JSON.stringify(value));

// A server that keeps what it is sent, and answers 404 for an update to
// something it does not have. It stands in for the network boundary only: the
// thunks, reducers and store above it are the real ones.
export function fakeServer({
  boards: savedBoards = [],
  communicators: savedCommunicators = []
} = {}) {
  const byId = (items) => new Map(items.map((item) => [item.id, clone(item)]));
  const boards = byId(savedBoards);
  const communicators = byId(savedCommunicators);
  const uploads = [];
  let saves = 0;
  let nextId = 0;
  const save = (collection, body, id = body.id) => {
    const saved = {
      ...clone(body),
      id,
      lastEdited: new Date(Date.UTC(2026, 1, 1, 0, 0, ++saves)).toISOString()
    };
    collection.set(id, saved);
    return clone(saved);
  };
  const notFound = () =>
    Object.assign(new Error('Not found'), { response: { status: 404 } });

  API.createBoard.mockImplementation(async (board) =>
    save(boards, board, serverId(++nextId))
  );
  API.updateBoard.mockImplementation(async (board) => {
    if (!boards.has(board.id)) throw notFound();
    return save(boards, board);
  });
  API.updateCommunicator.mockImplementation(async (communicator) => {
    if (!communicators.has(communicator.id)) throw notFound();
    return save(communicators, communicator);
  });
  // No board that gets this far has local media, so there is nothing to upload.
  API.uploadBoardLocalMedia.mockImplementation(async (board) => ({
    board,
    hadFailure: false
  }));

  // Only for suites that mock these two: in the others a call still throws.
  API.createCommunicator?.mockImplementation(async (communicator) =>
    save(communicators, communicator, serverId(++nextId))
  );
  API.uploadFile?.mockImplementation(async () => {
    uploads.push(`https://media.example.test/${uploads.length + 1}.mp3`);
    return uploads[uploads.length - 1];
  });

  return { boards, communicators, uploads };
}

// The real board and communicator reducers behind the real thunk middleware.
// The other slices are fixed: only what the thunks and BoardContainer read.
export function storeWith({
  boards,
  syncMeta = {},
  communicator,
  activeBoardId = null,
  userData = { email: me, name: 'Me' }
}) {
  const reducer = combineReducers({
    board: boardReducer,
    communicator: communicatorReducer,
    app: (
      state = {
        userData,
        displaySettings: {},
        navigationSettings: {},
        isConnected: true,
        liveHelp: {}
      }
    ) => state,
    language: (state = { lang: 'en-US' }) => state,
    speech: (state = { voices: [], options: {} }) => state,
    scanner: (state = {}) => state,
    subscription: (state = { isInFreeCountry: true }) => state
  });
  const initial = reducer(undefined, { type: '@@init' });
  return createStore(
    reducer,
    {
      ...initial,
      board: {
        ...initial.board,
        boards: clone(boards),
        syncMeta: clone(syncMeta),
        activeBoardId,
        navHistory: activeBoardId ? [activeBoardId] : []
      },
      communicator: {
        ...initial.communicator,
        communicators: [clone(communicator)],
        activeCommunicatorId: communicator.id
      }
    },
    applyMiddleware(thunk)
  );
}

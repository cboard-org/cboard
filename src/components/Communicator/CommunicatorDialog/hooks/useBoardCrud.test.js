import React from 'react';
import { mount } from 'enzyme';
import { act } from 'react-dom/test-utils';
import useBoardCrud from './useBoardCrud';

jest.mock('../../../../api', () => ({
  __esModule: true,
  default: {
    getBoard: jest.fn(),
    boardReport: jest.fn()
  }
}));

jest.mock('../CommunicatorDialog.messages', () => ({
  __esModule: true,
  default: new Proxy(
    {},
    { get: (t, prop) => ({ id: String(prop), defaultMessage: String(prop) }) }
  )
}));

const API = require('../../../../api').default;

const intl = { formatMessage: ({ defaultMessage }) => defaultMessage };

const Harness = ({ hookArgs, onResult }) => {
  onResult(useBoardCrud(hookArgs));
  return null;
};

// createBoard behaves like the connected store: the new board lands in
// availableBoards and the dialog re-renders before the copy carries on.
const renderCrud = (initialArgs) => {
  let latest;
  let wrapper;
  const store = [...initialArgs.availableBoards];
  const args = {
    ...initialArgs,
    createBoard: jest.fn((board) => {
      store.push(board);
      wrapper.setProps({ hookArgs: { ...args, availableBoards: [...store] } });
    })
  };
  act(() => {
    wrapper = mount(
      <Harness hookArgs={args} onResult={(result) => (latest = result)} />
    );
  });
  return { args, get: () => latest };
};

const baseArgs = (overrides) => ({
  intl,
  userData: {}, // not logged in -> skips API saves
  language: { lang: 'en-US' },
  communicators: [],
  currentCommunicator: { id: 'c1', boards: [], rootBoard: null },
  availableBoards: [],
  updateBoard: jest.fn(),
  deleteBoard: jest.fn(),
  deleteApiBoard: jest.fn(),
  updateApiBoard: jest.fn(),
  updateApiObjectsNoChild: jest.fn(),
  addBoardCommunicator: jest.fn(),
  verifyAndUpsertCommunicator: jest.fn(),
  pushCommunicator: jest.fn(() => Promise.resolve()),
  showNotification: jest.fn(),
  removeBoardFromList: jest.fn(),
  replaceBoardInList: jest.fn(),
  ...overrides
});

const buildTree = () => ({
  parent: {
    id: 'parent',
    name: 'Parent',
    tiles: [{ id: 'tile-1', loadBoard: 'child' }]
  },
  child: { id: 'child', name: 'Child', tiles: [] }
});

describe('useBoardCrud', () => {
  beforeEach(() => {
    API.getBoard.mockReset();
  });

  it('points the parent copy at the copy of its linked child', async () => {
    const { parent, child } = buildTree();
    API.getBoard.mockResolvedValueOnce(child);
    const { args, get } = renderCrud(baseArgs());

    await act(async () => {
      await get().copyBoard(parent);
    });

    const [[parentCopy], [childCopy]] = args.createBoard.mock.calls;
    expect(childCopy.name).toBe('Child');
    expect(parentCopy.tiles[0].loadBoard).toBe(childCopy.id);
    expect(args.updateBoard).toHaveBeenCalledWith(
      expect.objectContaining({ id: parentCopy.id })
    );
  });

  it('copies a linked child from the local store when the API has no copy of it', async () => {
    const { parent, child } = buildTree();
    API.getBoard.mockRejectedValueOnce({ response: { status: 404 } });
    const { args, get } = renderCrud(baseArgs({ availableBoards: [child] }));

    await act(async () => {
      await get().copyBoard(parent);
    });

    const [[parentCopy], [childCopy]] = args.createBoard.mock.calls;
    expect(childCopy.name).toBe('Child');
    expect(parentCopy.tiles[0].loadBoard).toBe(childCopy.id);
  });

  it.each([401, 500])(
    'copies a linked child from the local store when the API answers %i',
    async (status) => {
      const { parent, child } = buildTree();
      API.getBoard.mockRejectedValueOnce({ response: { status } });
      const { args, get } = renderCrud(baseArgs({ availableBoards: [child] }));

      await act(async () => {
        await get().copyBoard(parent);
      });

      const [[parentCopy], [childCopy]] = args.createBoard.mock.calls;
      expect(childCopy.name).toBe('Child');
      expect(parentCopy.tiles[0].loadBoard).toBe(childCopy.id);
    }
  );
});

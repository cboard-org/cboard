import React from 'react';
import { mount } from 'enzyme';
import { act } from 'react-dom/test-utils';
import useBoardActions from './useBoardActions';
import { SECTIONS } from '../CommunicatorDialog.constants';

jest.mock('../../../../api', () => ({
  __esModule: true,
  default: {
    getBoard: jest.fn(),
    boardReport: jest.fn(),
    updateBoard: jest.fn(),
    uploadBoardLocalMedia: jest.fn()
  }
}));

jest.mock('../CommunicatorDialog.messages', () => ({
  __esModule: true,
  default: new Proxy(
    {},
    { get: (t, prop) => ({ id: String(prop), defaultMessage: String(prop) }) }
  )
}));

jest.mock('../../../Settings/Export/Export.helpers', () => ({
  __esModule: true,
  openboardExportOneAdapter: jest.fn(() => Promise.resolve()),
  pdfExportAdapter: jest.fn(() => Promise.resolve())
}));

jest.mock('../../../../history', () => ({
  __esModule: true,
  default: { replace: jest.fn() }
}));

const intl = { formatMessage: ({ defaultMessage }) => defaultMessage };

const Harness = ({ hookArgs, onResult }) => {
  onResult(useBoardActions(hookArgs));
  return null;
};

const renderActions = (hookArgs) => {
  let latest;
  act(() => {
    mount(
      <Harness hookArgs={hookArgs} onResult={(result) => (latest = result)} />
    );
  });
  return () => latest;
};

// pushCommunicator behaves like the connected store: the saved communicator
// becomes currentCommunicator on the next render.
const renderWithCommunicatorStore = (initialArgs) => {
  let latest;
  let wrapper;
  const args = {
    ...initialArgs,
    pushCommunicator: jest.fn((communicator) => {
      wrapper.setProps({
        hookArgs: { ...args, currentCommunicator: communicator }
      });
      return Promise.resolve();
    })
  };
  act(() => {
    wrapper = mount(
      <Harness hookArgs={args} onResult={(result) => (latest = result)} />
    );
  });
  return { args, get: () => latest };
};

const pendingBoard = (API) => {
  let resolve;
  API.getBoard.mockImplementationOnce(
    () => new Promise((done) => (resolve = done))
  );
  return (board) => resolve(board);
};

const baseArgs = (overrides) => ({
  section: SECTIONS.MY_COMMUNICATOR,
  intl,
  userData: {}, // not logged in -> skips API calls
  language: { lang: 'en-US' },
  communicators: [],
  currentCommunicator: { id: 'c1', boards: ['b1', 'b2'], rootBoard: 'b1' },
  availableBoards: [{ id: 'b1' }, { id: 'b2' }],
  createBoard: jest.fn(),
  updateBoard: jest.fn(),
  addBoards: jest.fn(),
  deleteBoard: jest.fn(),
  deleteApiBoard: jest.fn(),
  updateApiBoard: jest.fn(),
  updateApiObjectsNoChild: jest.fn(),
  addBoardCommunicator: jest.fn(),
  verifyAndUpsertCommunicator: jest.fn((x) => x),
  pushCommunicator: jest.fn(() => Promise.resolve()),
  showNotification: jest.fn(),
  refetch: jest.fn(),
  removeBoardFromList: jest.fn(),
  replaceBoardInList: jest.fn(),
  switchBoard: jest.fn(),
  onClose: jest.fn(),
  ...overrides
});

describe('useBoardActions', () => {
  it('removes a board from the communicator and refetches', async () => {
    const args = baseArgs();
    const get = renderActions(args);

    await act(async () => {
      await get().addOrRemoveBoard({ id: 'b2' });
    });

    expect(args.pushCommunicator).toHaveBeenCalledWith(
      expect.objectContaining({ boards: ['b1'] })
    );
    expect(args.refetch).toHaveBeenCalled();
  });

  it('toggles membership from the My Boards section', async () => {
    const args = baseArgs({ section: SECTIONS.MY_BOARDS });
    const get = renderActions(args);

    // b3 is not in the communicator and is locally available -> just adds it
    await act(async () => {
      await get().addOrRemoveBoard({ id: 'b1' });
    });

    // b1 was in the communicator -> removed
    expect(args.pushCommunicator).toHaveBeenCalledWith(
      expect.objectContaining({ boards: ['b2'] })
    );
    expect(args.showNotification).toHaveBeenCalled();
  });

  it('deletes a board and removes it from the visible list', async () => {
    const args = baseArgs({
      section: SECTIONS.MY_BOARDS,
      communicators: [
        { id: 'c1', boards: ['b1', 'b2'], rootBoard: 'b1' },
        { id: 'c2', boards: ['b3'], rootBoard: 'b3' }
      ]
    });
    const get = renderActions(args);

    await act(async () => {
      await get().deleteMyBoard({ id: 'b2' });
    });

    expect(args.deleteBoard).toHaveBeenCalledWith('b2');
    expect(args.pushCommunicator).toHaveBeenCalledTimes(1);
    expect(args.pushCommunicator).toHaveBeenCalledWith(
      expect.objectContaining({ id: 'c1', boards: ['b1'] })
    );
    expect(args.removeBoardFromList).toHaveBeenCalledWith('b2');
    expect(args.showNotification).toHaveBeenCalled();
  });

  it('reorders the communicator ids without dropping hidden ones', async () => {
    const args = baseArgs({
      section: SECTIONS.MY_COMMUNICATOR,
      currentCommunicator: {
        id: 'c1',
        boards: ['b1', 'hidden', 'b2'],
        rootBoard: 'b1'
      }
    });
    const get = renderActions(args);

    await act(async () => {
      await get().reorderCommunicatorBoards('b1', 1, ['b1', 'b2']);
    });

    expect(args.pushCommunicator).toHaveBeenCalledWith(
      expect.objectContaining({ boards: ['b2', 'hidden', 'b1'] })
    );
  });

  it('adds a non-member board to the communicator when setting it as root', async () => {
    const args = baseArgs({ section: SECTIONS.MY_BOARDS });
    const get = renderActions(args);

    await act(async () => {
      await get().setRootBoard({ id: 'b3' });
    });

    expect(args.pushCommunicator).toHaveBeenCalledWith(
      expect.objectContaining({ rootBoard: 'b3', boards: ['b1', 'b2', 'b3'] })
    );
  });

  it('fetches the new root into the local store when it is missing', async () => {
    const API = require('../../../../api').default;
    API.getBoard.mockResolvedValueOnce({ id: 'b3' });
    const args = baseArgs({ section: SECTIONS.MY_BOARDS });
    const get = renderActions(args);

    await act(async () => {
      await get().setRootBoard({ id: 'b3' });
    });

    expect(API.getBoard).toHaveBeenCalledWith('b3');
    expect(args.addBoards).toHaveBeenCalledWith([{ id: 'b3' }]);
  });

  it('loads a missing root before saving it', async () => {
    const API = require('../../../../api').default;
    API.getBoard.mockResolvedValueOnce({ id: 'b3' });
    const args = baseArgs({ section: SECTIONS.MY_BOARDS });
    const get = renderActions(args);

    await act(async () => {
      await get().setRootBoard({ id: 'b3' });
    });

    const [loadedAt] = args.addBoards.mock.invocationCallOrder;
    const [savedAt] = args.pushCommunicator.mock.invocationCallOrder;
    expect(loadedAt).toBeLessThan(savedAt);
  });

  it('does not set a root board that fails to load', async () => {
    const API = require('../../../../api').default;
    API.getBoard.mockRejectedValueOnce(new Error('offline'));
    const args = baseArgs({ section: SECTIONS.MY_BOARDS });
    const get = renderActions(args);

    await act(async () => {
      await get().setRootBoard({ id: 'b3' });
    });

    expect(args.pushCommunicator).not.toHaveBeenCalled();
    expect(args.addBoards).not.toHaveBeenCalled();
    expect(args.showNotification).toHaveBeenCalledWith('boardCopyError');
  });

  it('loads a missing board before adding it to the communicator', async () => {
    const API = require('../../../../api').default;
    API.getBoard.mockResolvedValueOnce({ id: 'b3' });
    const args = baseArgs({ section: SECTIONS.MY_BOARDS });
    const get = renderActions(args);

    await act(async () => {
      await get().addOrRemoveBoard({ id: 'b3' });
    });

    expect(args.pushCommunicator).toHaveBeenCalledWith(
      expect.objectContaining({ boards: ['b1', 'b2', 'b3'] })
    );
    const [loadedAt] = args.addBoards.mock.invocationCallOrder;
    const [savedAt] = args.pushCommunicator.mock.invocationCallOrder;
    expect(loadedAt).toBeLessThan(savedAt);
    expect(args.showNotification).toHaveBeenCalledWith(
      'boardAddedToCommunicator'
    );
  });

  it('keeps a board added while another one was loading', async () => {
    const API = require('../../../../api').default;
    const resolveX = pendingBoard(API);
    const { args, get } = renderWithCommunicatorStore(
      baseArgs({
        section: SECTIONS.MY_BOARDS,
        availableBoards: [{ id: 'b1' }, { id: 'b2' }, { id: 'y' }]
      })
    );

    let addingX;
    act(() => {
      addingX = get().addOrRemoveBoard({ id: 'x' });
    });
    await act(async () => {
      await get().addOrRemoveBoard({ id: 'y' });
    });
    await act(async () => {
      resolveX({ id: 'x' });
      await addingX;
    });

    expect(args.pushCommunicator).toHaveBeenLastCalledWith(
      expect.objectContaining({ boards: ['b1', 'b2', 'y', 'x'] })
    );
  });

  it('keeps a board added while the new root was loading', async () => {
    const API = require('../../../../api').default;
    const resolveX = pendingBoard(API);
    const { args, get } = renderWithCommunicatorStore(
      baseArgs({
        section: SECTIONS.MY_BOARDS,
        availableBoards: [{ id: 'b1' }, { id: 'b2' }, { id: 'y' }]
      })
    );

    let settingRoot;
    act(() => {
      settingRoot = get().setRootBoard({ id: 'x' });
    });
    await act(async () => {
      await get().addOrRemoveBoard({ id: 'y' });
    });
    await act(async () => {
      resolveX({ id: 'x' });
      await settingRoot;
    });

    expect(args.pushCommunicator).toHaveBeenLastCalledWith(
      expect.objectContaining({
        rootBoard: 'x',
        boards: ['b1', 'b2', 'y', 'x']
      })
    );
  });

  it('adds a board once when it is added twice while loading', async () => {
    const API = require('../../../../api').default;
    const resolveFirst = pendingBoard(API);
    const resolveSecond = pendingBoard(API);
    const { args, get } = renderWithCommunicatorStore(
      baseArgs({ section: SECTIONS.MY_BOARDS })
    );

    let first;
    let second;
    act(() => {
      first = get().addOrRemoveBoard({ id: 'x' });
      second = get().addOrRemoveBoard({ id: 'x' });
    });
    await act(async () => {
      resolveFirst({ id: 'x' });
      await first;
    });
    await act(async () => {
      resolveSecond({ id: 'x' });
      await second;
    });

    expect(args.pushCommunicator).toHaveBeenLastCalledWith(
      expect.objectContaining({ boards: ['b1', 'b2', 'x'] })
    );
    expect(args.showNotification).not.toHaveBeenCalledWith(
      'boardRemovedFromCommunicator'
    );
  });

  it('does not add a board that fails to load to the communicator', async () => {
    const API = require('../../../../api').default;
    API.getBoard.mockRejectedValueOnce(new Error('offline'));
    const args = baseArgs({ section: SECTIONS.MY_BOARDS });
    const get = renderActions(args);

    await act(async () => {
      await get().addOrRemoveBoard({ id: 'b3' });
    });

    expect(args.pushCommunicator).not.toHaveBeenCalled();
    expect(args.addBoards).not.toHaveBeenCalled();
    expect(args.showNotification).toHaveBeenCalledWith('boardCopyError');
    expect(args.showNotification).not.toHaveBeenCalledWith(
      'boardAddedToCommunicator'
    );
  });

  it('keeps the board order when setting a member board as root', async () => {
    const args = baseArgs({ section: SECTIONS.MY_COMMUNICATOR });
    const get = renderActions(args);

    await act(async () => {
      await get().setRootBoard({ id: 'b2' });
    });

    expect(args.pushCommunicator).toHaveBeenCalledWith(
      expect.objectContaining({ rootBoard: 'b2', boards: ['b1', 'b2'] })
    );
  });

  it('does not persist a move that is already at the end', async () => {
    const args = baseArgs({ section: SECTIONS.MY_COMMUNICATOR });
    const get = renderActions(args);

    await act(async () => {
      await get().reorderCommunicatorBoards('b2', 1, ['b1', 'b2']);
    });

    expect(args.pushCommunicator).not.toHaveBeenCalled();
  });

  it('exports a single board and notifies on success', async () => {
    const {
      openboardExportOneAdapter
    } = require('../../../Settings/Export/Export.helpers');
    const args = baseArgs({ section: SECTIONS.MY_BOARDS });
    const get = renderActions(args);
    const board = { id: 'b2', name: 'Comidas' };

    await act(async () => {
      await get().exportBoard(board);
    });

    expect(openboardExportOneAdapter).toHaveBeenCalledWith(board, args.intl);
    expect(args.showNotification).toHaveBeenCalled();
  });

  it('notifies when an export fails', async () => {
    const {
      openboardExportOneAdapter
    } = require('../../../Settings/Export/Export.helpers');
    openboardExportOneAdapter.mockRejectedValueOnce(new Error('boom'));
    const args = baseArgs({ section: SECTIONS.MY_BOARDS });
    const get = renderActions(args);

    await act(async () => {
      await get().exportBoard({ id: 'b2', name: 'Comidas' });
    });

    expect(args.showNotification).toHaveBeenCalled();
  });

  it('exports a board as PDF wrapped in an array', async () => {
    const {
      pdfExportAdapter
    } = require('../../../Settings/Export/Export.helpers');
    const args = baseArgs({ section: SECTIONS.MY_BOARDS });
    const get = renderActions(args);
    const board = { id: 'b2', name: 'Comidas' };

    await act(async () => {
      await get().exportBoardToPdf(board);
    });

    expect(pdfExportAdapter).toHaveBeenCalledWith(
      [board],
      expect.anything(),
      args.intl
    );
  });

  it('switches to a board, navigates and closes the dialog', async () => {
    const history = require('../../../../history').default;
    const args = baseArgs({ section: SECTIONS.MY_BOARDS });
    const get = renderActions(args);

    await act(async () => {
      await get().showBoard({ id: 'b2' });
    });

    expect(args.switchBoard).toHaveBeenCalledWith('b2');
    expect(history.replace).toHaveBeenCalledWith('/board/b2');
    expect(args.onClose).toHaveBeenCalled();
  });

  it('loads a board that is not local before showing it', async () => {
    const API = require('../../../../api').default;
    API.getBoard.mockResolvedValueOnce({ id: 'b3' });
    const args = baseArgs({ section: SECTIONS.COMMUNITY });
    const get = renderActions(args);

    await act(async () => {
      await get().showBoard({ id: 'b3' });
    });

    expect(args.addBoards).toHaveBeenCalledWith([{ id: 'b3' }]);
    const [loadedAt] = args.addBoards.mock.invocationCallOrder;
    const [switchedAt] = args.switchBoard.mock.invocationCallOrder;
    expect(loadedAt).toBeLessThan(switchedAt);
    expect(args.switchBoard).toHaveBeenCalledWith('b3');
    expect(args.onClose).toHaveBeenCalled();
  });

  it('keeps the dialog open when the board to show fails to load', async () => {
    const API = require('../../../../api').default;
    const history = require('../../../../history').default;
    history.replace.mockClear();
    API.getBoard.mockRejectedValueOnce(new Error('offline'));
    const args = baseArgs({ section: SECTIONS.COMMUNITY });
    const get = renderActions(args);

    await act(async () => {
      await get().showBoard({ id: 'b3' });
    });

    expect(args.switchBoard).not.toHaveBeenCalled();
    expect(history.replace).not.toHaveBeenCalled();
    expect(args.onClose).not.toHaveBeenCalled();
    expect(args.showNotification).toHaveBeenCalledWith('boardCopyError');
  });

  it('publishes through the board update path so the change is synced', async () => {
    const board = { id: 'b2', name: 'Comidas', isPublic: false, tiles: [] };
    const persisted = { ...board, isPublic: true, lastEdited: 'now' };
    const args = baseArgs({
      section: SECTIONS.MY_BOARDS,
      userData: { name: 'Tester', email: 'tester@cboard.io' },
      updateApiBoard: jest.fn(() => Promise.resolve(persisted))
    });
    const get = renderActions(args);

    await act(async () => {
      await get().publishBoard(board);
    });

    expect(args.updateBoard).toHaveBeenCalledWith(
      expect.objectContaining({ id: 'b2', isPublic: true })
    );
    expect(args.updateApiBoard).toHaveBeenCalledWith(
      expect.objectContaining({ id: 'b2', isPublic: true })
    );
    expect(args.replaceBoardInList).toHaveBeenLastCalledWith(persisted);
    expect(args.showNotification).toHaveBeenCalledWith('boardPublished');
  });

  it('keeps the local publish change when the API is unreachable', async () => {
    const board = { id: 'b2', name: 'Comidas', isPublic: false, tiles: [] };
    const args = baseArgs({
      section: SECTIONS.MY_BOARDS,
      userData: { name: 'Tester', email: 'tester@cboard.io' },
      updateApiBoard: jest.fn(() => Promise.reject(new Error('offline')))
    });
    const get = renderActions(args);

    await act(async () => {
      await get().publishBoard(board);
    });

    expect(args.updateBoard).toHaveBeenCalledWith(
      expect.objectContaining({ id: 'b2', isPublic: true })
    );
    expect(args.replaceBoardInList).toHaveBeenLastCalledWith(
      expect.objectContaining({ id: 'b2', isPublic: true })
    );
  });

  it('keeps the communicator order when a board is starred off', async () => {
    const args = baseArgs({
      section: SECTIONS.MY_BOARDS,
      currentCommunicator: {
        id: 'c1',
        boards: ['b2', 'b1', 'b3'],
        rootBoard: 'b2'
      },
      availableBoards: [{ id: 'b1' }, { id: 'b2' }, { id: 'b3' }]
    });
    const get = renderActions(args);

    await act(async () => {
      await get().addOrRemoveBoard({ id: 'b3' });
    });

    expect(args.pushCommunicator).toHaveBeenCalledWith(
      expect.objectContaining({ boards: ['b2', 'b1'] })
    );
  });

  it('keeps ids with no local board when a board is starred on', async () => {
    const args = baseArgs({
      section: SECTIONS.MY_BOARDS,
      currentCommunicator: {
        id: 'c1',
        boards: ['b1', 'not-local'],
        rootBoard: 'b1'
      },
      availableBoards: [{ id: 'b1' }, { id: 'b2' }]
    });
    const get = renderActions(args);

    await act(async () => {
      await get().addOrRemoveBoard({ id: 'b2' });
    });

    expect(args.pushCommunicator).toHaveBeenCalledWith(
      expect.objectContaining({ boards: ['b1', 'not-local', 'b2'] })
    );
  });

  it('keeps ids with no local board when a board is removed from the tray', async () => {
    const args = baseArgs({
      section: SECTIONS.MY_COMMUNICATOR,
      currentCommunicator: {
        id: 'c1',
        boards: ['b2', 'not-local', 'b1'],
        rootBoard: 'b2'
      },
      availableBoards: [{ id: 'b1' }, { id: 'b2' }]
    });
    const get = renderActions(args);

    await act(async () => {
      await get().addOrRemoveBoard({ id: 'b1' });
    });

    expect(args.pushCommunicator).toHaveBeenCalledWith(
      expect.objectContaining({ boards: ['b2', 'not-local'] })
    );
    expect(args.refetch).toHaveBeenCalled();
  });
});

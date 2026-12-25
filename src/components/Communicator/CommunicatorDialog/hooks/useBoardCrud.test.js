import { act } from '@testing-library/react';
import { renderHook } from '../../../../common/renderHook';
import useBoardCrud from './useBoardCrud';

jest.mock('../../../../api', () => ({
  __esModule: true,
  default: {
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

const intl = { formatMessage: ({ defaultMessage }) => defaultMessage };

const renderCrud = (args) => {
  const { result } = renderHook(useBoardCrud, { initialProps: args });
  return { args, get: () => result.current };
};

const baseArgs = (overrides) => ({
  intl,
  userData: {}, // not logged in -> skips API saves
  language: { lang: 'en-US' },
  communicators: [],
  copyBoardTree: jest.fn(() => Promise.resolve({ id: 'copy' })),
  updateBoard: jest.fn(),
  deleteBoard: jest.fn(),
  deleteApiBoard: jest.fn(),
  updateApiBoard: jest.fn(),
  pushCommunicator: jest.fn(() => Promise.resolve()),
  showNotification: jest.fn(),
  refetch: jest.fn(),
  removeBoardFromList: jest.fn(),
  replaceBoardInList: jest.fn(),
  ...overrides
});

describe('useBoardCrud', () => {
  const board = { id: 'parent', name: 'Parent', tiles: [] };

  it('copies the board tree and tells the user the copy was added', async () => {
    const { args, get } = renderCrud(baseArgs());

    await act(async () => {
      await get().copyBoard(board);
    });

    expect(args.copyBoardTree).toHaveBeenCalledWith(board, intl, {
      failedBoardIds: []
    });
    expect(args.showNotification).toHaveBeenCalledWith(
      'boardAddedToCommunicator'
    );
  });

  it('tells the user when some folders could not be copied', async () => {
    const copyBoardTree = jest.fn((board, intl, { failedBoardIds }) => {
      failedBoardIds.push('private');
      return Promise.resolve({ id: 'copy' });
    });
    const { args, get } = renderCrud(baseArgs({ copyBoardTree }));

    await act(async () => {
      await get().copyBoard(board);
    });

    expect(args.showNotification.mock.calls).toEqual([
      ['boardCopiedPartially']
    ]);
  });

  it('removes the deleted board from defaultBoardsIncluded of its communicators', async () => {
    const communicator = {
      id: 'comm1',
      boards: ['parent', 'other'],
      defaultBoardsIncluded: [
        { nameOnJSON: 'advanced', homeBoard: 'root' },
        { nameOnJSON: 'basic', homeBoard: 'parent' }
      ]
    };
    const { args, get } = renderCrud(
      baseArgs({ communicators: [communicator] })
    );

    await act(async () => {
      await get().deleteMyBoard(board);
    });

    expect(args.pushCommunicator).toHaveBeenCalledWith(
      {
        ...communicator,
        boards: ['other'],
        defaultBoardsIncluded: [{ nameOnJSON: 'advanced', homeBoard: 'root' }]
      },
      { changeActive: false }
    );
  });

  it('passes changeActive: false for every communicator when deleting a board', async () => {
    const firstComm = {
      id: 'comm1',
      boards: ['parent', 'other1']
    };
    const secondComm = {
      id: 'comm2',
      boards: ['parent', 'other2']
    };
    const { args, get } = renderCrud(
      baseArgs({ communicators: [firstComm, secondComm] })
    );

    await act(async () => {
      await get().deleteMyBoard(board);
    });

    expect(args.pushCommunicator).toHaveBeenCalledTimes(2);
    expect(args.pushCommunicator).toHaveBeenNthCalledWith(
      1,
      { ...firstComm, boards: ['other1'] },
      { changeActive: false }
    );
    expect(args.pushCommunicator).toHaveBeenNthCalledWith(
      2,
      { ...secondComm, boards: ['other2'] },
      { changeActive: false }
    );
  });

  it('tells the user the copy failed when the copy rejects', async () => {
    const copyBoardTree = jest.fn(() => Promise.reject(new Error('boom')));
    const { args, get } = renderCrud(baseArgs({ copyBoardTree }));

    await act(async () => {
      await get().copyBoard(board);
    });

    expect(copyBoardTree).toHaveBeenCalledWith(board, intl, {
      failedBoardIds: []
    });
    expect(args.showNotification).toHaveBeenCalledWith('boardCopyError');
    expect(args.showNotification).not.toHaveBeenCalledWith(
      'boardAddedToCommunicator'
    );
  });

  it('clones the board without adding to communicator, refreshes the list, and notifies', async () => {
    const { args, get } = renderCrud(baseArgs());

    await act(async () => {
      await get().cloneBoard(board);
    });

    expect(args.copyBoardTree).toHaveBeenCalledWith(board, intl, {
      addToCommunicator: false,
      formatClonedName: expect.any(Function)
    });
    const [, , options] = args.copyBoardTree.mock.calls[0];
    expect(options.formatClonedName('Parent')).toBe('copyOfBoard');
    expect(args.refetch).toHaveBeenCalledTimes(1);
    expect(args.showNotification).toHaveBeenCalledWith('boardCloned');
  });

  it('shows a clone error notification when cloning rejects', async () => {
    const copyBoardTree = jest.fn(() => Promise.reject(new Error('boom')));
    const { args, get } = renderCrud(baseArgs({ copyBoardTree }));

    await act(async () => {
      await get().cloneBoard(board);
    });

    expect(args.refetch).not.toHaveBeenCalled();
    expect(args.showNotification).toHaveBeenCalledWith('boardCloneError');
  });
});

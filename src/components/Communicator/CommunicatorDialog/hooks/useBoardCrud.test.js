import { act } from '@testing-library/react';
import { renderHook } from '../../../../common/renderHook';
import useBoardCrud from './useBoardCrud';

rs.mock('../../../../api', () => ({
  __esModule: true,
  default: {
    boardReport: rs.fn()
  }
}));

rs.mock('../CommunicatorDialog.messages', () => ({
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
  copyBoardTree: rs.fn(() => Promise.resolve({ id: 'copy' })),
  updateBoard: rs.fn(),
  deleteBoard: rs.fn(),
  deleteApiBoard: rs.fn(),
  updateApiBoard: rs.fn(),
  removeBoardFromCommunicators: rs.fn(() => Promise.resolve()),
  showNotification: rs.fn(),
  refetch: rs.fn(),
  removeBoardFromList: rs.fn(),
  replaceBoardInList: rs.fn(),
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
    const copyBoardTree = rs.fn((board, intl, { failedBoardIds }) => {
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

  it('tells the user the copy failed when the copy rejects', async () => {
    const copyBoardTree = rs.fn(() => Promise.reject(new Error('boom')));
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
    const copyBoardTree = rs.fn(() => Promise.reject(new Error('boom')));
    const { args, get } = renderCrud(baseArgs({ copyBoardTree }));

    await act(async () => {
      await get().cloneBoard(board);
    });

    expect(args.refetch).not.toHaveBeenCalled();
    expect(args.showNotification).toHaveBeenCalledWith('boardCloneError');
  });
});

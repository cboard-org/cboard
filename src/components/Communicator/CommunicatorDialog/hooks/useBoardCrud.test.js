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

    expect(args.copyBoardTree).toHaveBeenCalledWith(board, intl);
    expect(args.showNotification).toHaveBeenCalledWith(
      'boardAddedToCommunicator'
    );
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

    expect(args.pushCommunicator).toHaveBeenCalledWith({
      ...communicator,
      boards: ['other'],
      defaultBoardsIncluded: [{ nameOnJSON: 'advanced', homeBoard: 'root' }]
    });
  });

  it('tells the user the copy failed when the copy rejects', async () => {
    const copyBoardTree = jest.fn(() => Promise.reject(new Error('boom')));
    const { args, get } = renderCrud(baseArgs({ copyBoardTree }));

    await act(async () => {
      await get().copyBoard(board);
    });

    expect(copyBoardTree).toHaveBeenCalledWith(board, intl);
    expect(args.showNotification).toHaveBeenCalledWith('boardCopyError');
    expect(args.showNotification).not.toHaveBeenCalledWith(
      'boardAddedToCommunicator'
    );
  });
});

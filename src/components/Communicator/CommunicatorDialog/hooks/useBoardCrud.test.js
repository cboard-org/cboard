import React from 'react';
import { mount } from 'enzyme';
import { act } from 'react-dom/test-utils';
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

const Harness = ({ hookArgs, onResult }) => {
  onResult(useBoardCrud(hookArgs));
  return null;
};

const renderCrud = (args) => {
  let latest;
  act(() => {
    mount(<Harness hookArgs={args} onResult={(result) => (latest = result)} />);
  });
  return { args, get: () => latest };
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

  it('updates a board without a redundant direct API call', async () => {
    const { args, get } = renderCrud(
      baseArgs({
        userData: {
          name: 'Test User',
          email: 'test@example.com'
        }
      })
    );

    await act(async () => {
      await get().updateMyBoard(board);
    });

    expect(args.updateBoard).toHaveBeenCalledTimes(1);
    expect(args.updateBoard).toHaveBeenCalledWith(board);
    expect(args.updateApiBoard).not.toHaveBeenCalled();
  });

  it('deletes a board without a redundant direct API call', async () => {
    const { args, get } = renderCrud(
      baseArgs({
        userData: {
          name: 'Test User',
          email: 'test@example.com'
        }
      })
    );

    await act(async () => {
      await get().deleteMyBoard(board);
    });

    expect(args.deleteBoard).toHaveBeenCalledTimes(1);
    expect(args.deleteBoard).toHaveBeenCalledWith(board.id);
    expect(args.deleteApiBoard).not.toHaveBeenCalled();
  });
});

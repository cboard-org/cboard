import { act } from '@testing-library/react';
import { renderHook } from '../common/renderHook';
import useBoardsFetcher from './useBoardsFetcher';
import { SECTIONS } from '../components/Communicator/CommunicatorDialog/CommunicatorDialog.constants';

jest.mock('../api', () => ({
  __esModule: true,
  default: {
    getMyBoards: jest.fn(),
    getPublicBoards: jest.fn(),
    getBoard: jest.fn()
  }
}));

const makeBoards = (n) =>
  Array.from({ length: n }, (_, i) => ({
    id: `board-${i}`,
    name: `Board ${i}`,
    author: 'Author'
  }));

const renderFetcher = (hookArgs) => {
  const { result, rerender } = renderHook(useBoardsFetcher, {
    initialProps: hookArgs
  });
  return {
    get: () => result.current,
    rerender
  };
};

describe('useBoardsFetcher (communicator local source)', () => {
  it('paginates the communicator boards (12 per page)', () => {
    const communicatorBoards = makeBoards(14);
    const { get } = renderFetcher({
      section: SECTIONS.MY_COMMUNICATOR,
      search: '',
      communicatorBoards,
      availableBoards: [],
      userData: {}
    });

    expect(get().total).toBe(14);
    expect(get().totalPages).toBe(2);
    expect(get().boards).toHaveLength(12);

    act(() => get().goToPage(2));
    expect(get().boards).toHaveLength(2);
    expect(get().page).toBe(2);
  });

  it('filters by name/author with the search term', () => {
    const communicatorBoards = [
      { id: 'a', name: 'Animals', author: 'X' },
      { id: 'b', name: 'Food', author: 'X' },
      { id: 'c', name: 'Numbers', author: 'Animals fan' }
    ];
    const { get, rerender } = renderFetcher({
      section: SECTIONS.MY_COMMUNICATOR,
      search: '',
      communicatorBoards,
      availableBoards: [],
      userData: {}
    });

    expect(get().total).toBe(3);

    rerender({
      section: SECTIONS.MY_COMMUNICATOR,
      search: 'animals',
      communicatorBoards,
      availableBoards: [],
      userData: {}
    });

    // matches "Animals" (name) and "Animals fan" (author), case-insensitive
    expect(get().total).toBe(2);
  });

  it('treats regex special characters in the search as plain text', () => {
    const communicatorBoards = [
      { id: 'a', name: 'Food (snacks)', author: 'X' },
      { id: 'b', name: 'Food', author: 'X' }
    ];
    const { get } = renderFetcher({
      section: SECTIONS.MY_COMMUNICATOR,
      search: '(',
      communicatorBoards,
      availableBoards: [],
      userData: {}
    });

    expect(get().error).toBeNull();
    expect(get().boards.map((board) => board.id)).toEqual(['a']);
  });

  it('falls back to local boards with a special-character search when offline', async () => {
    const API = require('../api').default;
    API.getMyBoards.mockRejectedValueOnce(new Error('offline'));

    const { get } = renderFetcher({
      section: SECTIONS.MY_BOARDS,
      search: '[',
      communicatorBoards: [],
      availableBoards: [
        { id: 'mine', name: 'List [1]', email: 'tester@cboard.io' },
        { id: 'other', name: 'List', email: 'tester@cboard.io' }
      ],
      userData: { email: 'tester@cboard.io' }
    });

    await act(async () => {
      await Promise.resolve();
    });

    expect(get().error).toBeNull();
    expect(get().boards.map((board) => board.id)).toEqual(['mine']);
  });

  it('lists only my visible local boards when My Boards is offline', async () => {
    const API = require('../api').default;
    API.getMyBoards.mockRejectedValueOnce(new Error('offline'));

    const { get } = renderFetcher({
      section: SECTIONS.MY_BOARDS,
      search: '',
      communicatorBoards: [],
      availableBoards: [
        { id: 'mine', name: 'Mine', email: 'tester@cboard.io', hidden: false },
        {
          id: 'guest-copy',
          name: 'Guest Copy',
          email: '',
          hidden: false
        },
        {
          id: 'theirs',
          name: 'Theirs',
          email: 'other@cboard.io',
          hidden: false
        },
        {
          id: 'hidden',
          name: 'Hidden',
          email: 'tester@cboard.io',
          hidden: true
        }
      ],
      userData: { email: 'tester@cboard.io' }
    });

    await act(async () => {
      await Promise.resolve();
    });

    expect(get().boards.map((board) => board.id)).toEqual(['mine']);
  });

  it('lists imported and cloned boards in My Boards for guests', async () => {
    const API = require('../api').default;
    API.getMyBoards.mockRejectedValueOnce(new Error('guest'));

    const { get } = renderFetcher({
      section: SECTIONS.MY_BOARDS,
      search: '',
      communicatorBoards: [],
      availableBoards: [
        { id: 'imported', name: 'Imported', hidden: false },
        { id: 'cloned', name: 'Copy of Imported', email: '', hidden: false },
        { id: 'hidden-clone', name: 'Hidden Clone', email: '', hidden: true },
        {
          id: 'default',
          name: 'Default',
          email: 'support@cboard.io',
          hidden: false
        },
        {
          id: 'other',
          name: 'Other',
          email: 'other@cboard.io',
          hidden: false
        }
      ],
      userData: {}
    });

    await act(async () => {
      await Promise.resolve();
    });

    expect(get().boards.map((board) => board.id)).toEqual([
      'imported',
      'cloned'
    ]);
  });

  it('lists only public visible local boards when Community is offline', async () => {
    const API = require('../api').default;
    API.getPublicBoards.mockRejectedValueOnce(new Error('offline'));

    const { get } = renderFetcher({
      section: SECTIONS.COMMUNITY,
      search: '',
      communicatorBoards: [],
      availableBoards: [
        { id: 'public', name: 'Public', isPublic: true, hidden: false },
        { id: 'private', name: 'Private', isPublic: false, hidden: false },
        { id: 'hidden', name: 'Hidden', isPublic: true, hidden: true }
      ],
      userData: { email: 'tester@cboard.io' }
    });

    await act(async () => {
      await Promise.resolve();
    });

    expect(get().boards.map((board) => board.id)).toEqual(['public']);
  });

  it('removes a board from the visible list optimistically', () => {
    const communicatorBoards = makeBoards(3);
    const { get } = renderFetcher({
      section: SECTIONS.MY_COMMUNICATOR,
      search: '',
      communicatorBoards,
      availableBoards: [],
      userData: {}
    });

    expect(get().boards).toHaveLength(3);
    act(() => get().removeBoardFromList('board-1'));
    expect(get().boards).toHaveLength(2);
    expect(get().boards.find((b) => b.id === 'board-1')).toBeUndefined();
  });

  it('ignores a slow response that a newer request has superseded', async () => {
    const API = require('../api').default;
    let resolveSlow;
    API.getMyBoards
      .mockImplementationOnce(
        () =>
          new Promise((resolve) => {
            resolveSlow = resolve;
          })
      )
      .mockResolvedValueOnce({
        data: [{ id: 'fast', name: 'Fast' }],
        total: 1
      });

    const { get, rerender } = renderFetcher({
      section: SECTIONS.MY_BOARDS,
      search: 'slow',
      communicatorBoards: [],
      availableBoards: [],
      userData: { email: 'tester@cboard.io' }
    });

    await act(async () => {
      rerender({
        section: SECTIONS.MY_BOARDS,
        search: 'fast',
        communicatorBoards: [],
        availableBoards: [],
        userData: { email: 'tester@cboard.io' }
      });
    });

    await act(async () => {
      resolveSlow({ data: [{ id: 'slow', name: 'Slow' }], total: 1 });
      await Promise.resolve();
    });

    expect(get().boards.map((board) => board.id)).toEqual(['fast']);
    expect(get().loading).toBe(false);
  });

  it('steps back a page when the last board on it is removed', () => {
    const communicatorBoards = makeBoards(13);
    const { get } = renderFetcher({
      section: SECTIONS.MY_COMMUNICATOR,
      search: '',
      communicatorBoards,
      availableBoards: [],
      userData: {}
    });

    act(() => get().goToPage(2));
    expect(get().boards).toHaveLength(1);

    act(() => get().removeBoardFromList('board-12'));

    expect(get().page).toBe(1);
    expect(get().boards).toHaveLength(12);
  });
});

describe('useBoardsFetcher options', () => {
  const myBoardsArgs = {
    section: SECTIONS.MY_BOARDS,
    search: '',
    communicatorBoards: [],
    availableBoards: [],
    userData: {}
  };

  it('keeps 12 per page and no sort by default', async () => {
    const API = require('../api').default;
    API.getMyBoards.mockClear();
    API.getMyBoards.mockResolvedValueOnce({ data: [], total: 0 });

    renderFetcher(myBoardsArgs);
    await act(async () => {
      await Promise.resolve();
    });

    expect(API.getMyBoards).toHaveBeenCalledWith({
      limit: 12,
      page: 1,
      search: ''
    });
  });

  it('passes the page size and sort to the API', async () => {
    const API = require('../api').default;
    API.getMyBoards.mockClear();
    API.getMyBoards.mockResolvedValueOnce({ data: [], total: 0 });

    renderFetcher({ ...myBoardsArgs, limit: 10, sort: 'name' });
    await act(async () => {
      await Promise.resolve();
    });

    expect(API.getMyBoards).toHaveBeenCalledWith({
      limit: 10,
      page: 1,
      search: '',
      sort: 'name'
    });
  });

  it('does not fetch until enabled', async () => {
    const API = require('../api').default;
    API.getMyBoards.mockClear();
    API.getMyBoards.mockResolvedValue({ data: [], total: 0 });

    const { rerender } = renderFetcher({ ...myBoardsArgs, enabled: false });
    await act(async () => {
      await Promise.resolve();
    });
    expect(API.getMyBoards).not.toHaveBeenCalled();

    rerender({ ...myBoardsArgs, enabled: true });
    await act(async () => {
      await Promise.resolve();
    });
    expect(API.getMyBoards).toHaveBeenCalledTimes(1);
  });

  it('pages the local fallback with the given page size', async () => {
    const API = require('../api').default;
    API.getMyBoards.mockRejectedValueOnce(new Error('offline'));
    const availableBoards = makeBoards(14).map((board) => ({
      ...board,
      email: 'tester@cboard.io',
      hidden: false
    }));

    const { get } = renderFetcher({
      ...myBoardsArgs,
      availableBoards,
      userData: { email: 'tester@cboard.io' },
      limit: 10
    });
    await act(async () => {
      await Promise.resolve();
    });

    expect(get().boards).toHaveLength(10);
    expect(get().totalPages).toBe(2);
  });
});

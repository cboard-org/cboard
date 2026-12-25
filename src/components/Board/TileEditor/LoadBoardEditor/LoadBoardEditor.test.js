import React from 'react';
import { act, render, screen } from '@testing-library/react';
import userEvent from '@testing-library/user-event';
import { IntlProvider, injectIntl } from 'react-intl';
import { Provider } from 'react-redux';
import { createStore } from 'redux';

import LoadBoardEditor from './LoadBoardEditor';

jest.unmock('react-redux');
jest.unmock('react-intl');

jest.mock('../../../../api', () => ({
  __esModule: true,
  default: {
    getMyBoards: jest.fn()
  }
}));

const LoadBoardEditorWithIntl = injectIntl(LoadBoardEditor);

function renderEditor(state, messages) {
  const store = createStore(() => state);
  const onLoadBoardChange = jest.fn();
  render(
    <Provider store={store}>
      <IntlProvider locale="en" messages={messages}>
        <LoadBoardEditorWithIntl
          onLoadBoardChange={onLoadBoardChange}
          isLostedFolder
        />
      </IntlProvider>
    </Provider>
  );
  return onLoadBoardChange;
}

describe('LoadBoardEditor', () => {
  const API = require('../../../../api').default;

  beforeEach(() => {
    API.getMyBoards.mockReset();
  });

  it('fetches my boards only when the dialog opens', async () => {
    const user = userEvent.setup();
    API.getMyBoards.mockResolvedValue({
      data: [{ id: 'b1', name: 'Animals', lastEdited: '2026-01-01' }],
      total: 1
    });
    renderEditor({ board: { boards: [] }, app: { userData: {} } });

    expect(API.getMyBoards).not.toHaveBeenCalled();

    await user.click(screen.getByRole('button', { name: 'Search folder' }));

    expect(await screen.findByText('Animals')).toBeInTheDocument();
    expect(API.getMyBoards).toHaveBeenCalledTimes(1);
    expect(API.getMyBoards).toHaveBeenCalledWith({
      limit: 10,
      page: 1,
      search: '',
      sort: 'name'
    });
  });

  it.each(['server', 'local fallback'])(
    'keeps the selected folder when a pending search returns results from the %s',
    async (source) => {
      jest.useFakeTimers();
      try {
        const user = userEvent.setup({
          advanceTimers: jest.advanceTimersByTime
        });
        const animals = { id: 'b1', name: 'Animals', tiles: [] };
        const food = { id: 'b2', name: 'Food', tiles: [] };
        API.getMyBoards.mockResolvedValueOnce({ data: [animals], total: 1 });
        if (source === 'server') {
          API.getMyBoards.mockResolvedValueOnce({ data: [food], total: 1 });
        } else {
          API.getMyBoards.mockRejectedValueOnce(new Error('offline'));
        }
        const onChange = renderEditor({
          board: { boards: [animals, food] },
          app: { userData: {} }
        });

        await user.click(screen.getByRole('button', { name: 'Search folder' }));
        await user.type(screen.getByRole('textbox'), 'Food');
        await user.click(screen.getByText('Animals'));
        await act(async () => {
          jest.advanceTimersByTime(500);
        });

        expect(screen.getByText('Food')).toBeInTheDocument();
        expect(screen.getByText('Animals')).toBeVisible();
        await user.click(screen.getByRole('button', { name: 'Accept' }));
        expect(onChange).toHaveBeenCalledWith({ boardId: animals.id });
      } finally {
        jest.useRealTimers();
      }
    }
  );

  it.each([
    ['translated', "Nic dla '{searchValue}'", "Nic dla 'woda'"],
    ['untranslated', undefined, "No boards found for 'woda'"]
  ])(
    'shows the search text in the %s no results message',
    async (_, translation, expected) => {
      jest.useFakeTimers();
      try {
        const user = userEvent.setup({
          advanceTimers: jest.advanceTimersByTime
        });
        API.getMyBoards.mockResolvedValue({ data: [], total: 0 });
        renderEditor(
          { board: { boards: [] }, app: { userData: {} } },
          translation && {
            'cboard.components.LoadBoardEditor.noBoardsFound': translation
          }
        );

        await user.click(screen.getByRole('button', { name: 'Search folder' }));
        await user.type(screen.getByRole('textbox'), 'woda');
        await act(async () => {
          jest.advanceTimersByTime(500);
        });

        expect(screen.getByText(expected)).toBeInTheDocument();
      } finally {
        jest.useRealTimers();
      }
    }
  );

  it('lists my local boards when the API fails', async () => {
    const user = userEvent.setup();
    API.getMyBoards.mockRejectedValue(new Error('offline'));
    renderEditor({
      board: {
        boards: [
          {
            id: 'mine',
            name: 'Mine',
            email: 'tester@cboard.io',
            hidden: false,
            lastEdited: '2026-01-01'
          },
          {
            id: 'theirs',
            name: 'Theirs',
            email: 'other@cboard.io',
            hidden: false,
            lastEdited: '2026-01-01'
          }
        ]
      },
      app: { userData: { email: 'tester@cboard.io' } }
    });

    await user.click(screen.getByRole('button', { name: 'Search folder' }));

    expect(await screen.findByText('Mine')).toBeInTheDocument();
    expect(screen.queryByText('Theirs')).not.toBeInTheDocument();
  });
});

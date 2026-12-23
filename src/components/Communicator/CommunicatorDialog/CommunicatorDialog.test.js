import React from 'react';
import { act, render, screen, waitFor, within } from '@testing-library/react';
import userEvent from '@testing-library/user-event';
import { IntlProvider, injectIntl } from 'react-intl';

import API from '../../../api';
import CommunicatorDialog from './CommunicatorDialog.component';

jest.mock('../../../api', () => ({
  __esModule: true,
  default: {
    getMyBoards: jest.fn(),
    getPublicBoards: jest.fn()
  }
}));

const CommunicatorDialogWithIntl = injectIntl(CommunicatorDialog);

const VIEW_MODE_KEY = 'cboard-communicator-view-mode';
const NAV_COLLAPSED_KEY = 'cboard-communicator-nav-collapsed';

// Only the list view shows the author, which tells the two views apart.
const myBoard = {
  id: 'board-1',
  name: 'Comidas',
  author: 'Ana',
  tiles: [],
  lastEdited: '2026-01-01T00:00:00.000Z'
};

const otherBoard = {
  id: 'board-2',
  name: 'Animales',
  tiles: [],
  lastEdited: '2026-01-01T00:00:00.000Z'
};

const communicator = {
  id: 'comm-1',
  name: 'Home',
  rootBoard: 'board-1',
  boards: ['board-1']
};

function renderDialog(props) {
  render(
    <IntlProvider locale="en">
      <CommunicatorDialogWithIntl
        open
        onClose={jest.fn()}
        userData={{
          authToken: 'token',
          name: 'Tester',
          email: 'tester@cboard.io'
        }}
        language={{ lang: 'en-US' }}
        communicators={[communicator]}
        currentCommunicator={communicator}
        communicatorBoards={[]}
        availableBoards={[]}
        activeBoardId="board-1"
        communicatorTour={{}}
        isSymbolSearchTourEnabled={false}
        copyBoardTree={jest.fn()}
        updateBoard={jest.fn()}
        addBoards={jest.fn()}
        deleteBoard={jest.fn()}
        deleteApiBoard={jest.fn()}
        updateApiBoard={jest.fn()}
        pushCommunicator={jest.fn()}
        showNotification={jest.fn()}
        disableTour={jest.fn()}
        switchBoard={jest.fn()}
        {...props}
      />
    </IntlProvider>
  );
}

const navItem = (name) =>
  within(screen.getByRole('navigation')).getByRole('button', {
    name: new RegExp(name)
  });

// The section header and the details panel both render an h2.
const sectionTitle = (name) => screen.getByRole('heading', { level: 2, name });

beforeEach(() => {
  // total differs from the page size so the chip must read fetcher.total.
  API.getMyBoards.mockResolvedValue({ data: [myBoard], total: 7 });
  API.getPublicBoards.mockResolvedValue({ data: [], total: 0 });
});

afterEach(() => {
  window.localStorage.clear();
});

describe('CommunicatorDialog', () => {
  it('shows the dialog title and closes from the back button', async () => {
    const user = userEvent.setup();
    const onClose = jest.fn();
    renderDialog({ onClose });
    await screen.findByText('Comidas');

    expect(screen.getByRole('dialog')).toHaveTextContent('My Communicator');

    await user.click(screen.getByRole('button', { name: 'Go back' }));

    expect(onClose).toHaveBeenCalledTimes(1);
  });

  it('lists the three sections in order and starts on My Boards', async () => {
    renderDialog();
    await screen.findByText('Comidas');

    const items = within(screen.getByRole('navigation')).getAllByRole('button');
    expect(items).toHaveLength(3);
    expect(items[0]).toHaveTextContent('My Boards');
    expect(items[1]).toHaveTextContent('Quick access');
    expect(items[2]).toHaveTextContent('Community');

    expect(items[0]).toHaveAttribute('aria-current', 'page');
    expect(sectionTitle('My Boards')).toBeInTheDocument();
    expect(screen.getByText('7 boards')).toBeInTheDocument();
  });

  it('remembers a collapsed nav under the communicator storage key', async () => {
    const user = userEvent.setup();
    renderDialog();
    await screen.findByText('Comidas');

    await user.click(
      screen.getByRole('button', { name: 'Collapse navigation' })
    );

    expect(window.localStorage.getItem(NAV_COLLAPSED_KEY)).toBe('true');
  });

  it('shows my boards with the search, view toggle and details panel', async () => {
    renderDialog();

    expect(await screen.findByText('Comidas')).toBeInTheDocument();
    expect(API.getMyBoards).toHaveBeenCalledWith(
      expect.objectContaining({ page: 1, search: '' })
    );
    expect(screen.getByRole('textbox', { name: 'Search' })).toBeInTheDocument();
    expect(
      screen.getByRole('button', { name: 'Grid view' })
    ).toBeInTheDocument();
    expect(
      screen.getByRole('button', { name: 'Remove from quick access' })
    ).toBeInTheDocument();
    const details = screen.getByRole('complementary', {
      name: 'Board details'
    });
    expect(details).toHaveTextContent(
      'Select a board to see its details and actions'
    );
  });

  it('shows a board in the details panel when it is selected', async () => {
    const user = userEvent.setup();
    renderDialog();

    await user.click(await screen.findByText('Comidas'));

    const details = screen.getByRole('complementary', {
      name: 'Board details'
    });

    expect(
      within(details).getByRole('heading', { name: 'Comidas' })
    ).toBeInTheDocument();
    expect(details).not.toHaveTextContent(
      'Select a board to see its details and actions'
    );
  });

  it('shows the quick access tray, without search or boards, on Quick access', async () => {
    const user = userEvent.setup();
    renderDialog();
    await screen.findByText('Comidas');

    await user.click(navItem('Quick access'));

    expect(navItem('Quick access')).toHaveAttribute('aria-current', 'page');
    expect(sectionTitle('Quick access')).toBeInTheDocument();
    expect(
      screen.getByText('Your communicator bar is empty.')
    ).toBeInTheDocument();
    expect(screen.queryByText('Comidas')).not.toBeInTheDocument();
    expect(
      screen.queryByRole('complementary', { name: 'Board details' })
    ).not.toBeInTheDocument();
    expect(
      screen.queryByRole('textbox', { name: 'Search' })
    ).not.toBeInTheDocument();
    expect(
      screen.queryByRole('button', { name: 'Grid view' })
    ).not.toBeInTheDocument();
  });

  it('goes back to My Boards from the empty quick access tray', async () => {
    const user = userEvent.setup();
    renderDialog();
    await screen.findByText('Comidas');
    await user.click(navItem('Quick access'));

    await user.click(
      screen.getByRole('button', { name: 'Add a board from My Boards' })
    );

    expect(navItem('My Boards')).toHaveAttribute('aria-current', 'page');
    expect(await screen.findByText('Comidas')).toBeInTheDocument();
  });

  it('switches to the Community section', async () => {
    const user = userEvent.setup();
    renderDialog();
    await screen.findByText('Comidas');

    await user.click(navItem('Community'));

    expect(navItem('Community')).toHaveAttribute('aria-current', 'page');
    expect(navItem('My Boards')).not.toHaveAttribute('aria-current');
    expect(sectionTitle('Community')).toBeInTheDocument();
    expect(await screen.findByText('No boards :(')).toBeInTheDocument();
    expect(API.getPublicBoards).toHaveBeenCalled();
  });

  it('lists public boards on Community without the quick access star', async () => {
    API.getPublicBoards.mockResolvedValue({ data: [otherBoard], total: 1 });
    const user = userEvent.setup();
    renderDialog();
    await screen.findByText('Comidas');

    await user.click(navItem('Community'));

    expect(await screen.findByText('Animales')).toBeInTheDocument();
    expect(
      screen.queryByRole('button', { name: /quick access/ })
    ).not.toBeInTheDocument();
  });

  it('announces a reordered quick access board in the live region', async () => {
    const user = userEvent.setup();
    const pushCommunicator = jest.fn();
    renderDialog({
      currentCommunicator: {
        ...communicator,
        boards: ['board-1', 'board-2']
      },
      communicatorBoards: [myBoard, otherBoard],
      pushCommunicator
    });
    await screen.findByText('Comidas');

    await user.click(navItem('Quick access'));
    await user.click(
      screen.getByRole('button', { name: 'Move down: Comidas' })
    );

    expect(pushCommunicator).toHaveBeenCalledWith(
      expect.objectContaining({ boards: ['board-2', 'board-1'] })
    );
    const status = screen.getByRole('status');
    await waitFor(() =>
      expect(status).toHaveTextContent('Comidas moved to position 2 of 2')
    );
  });

  it('searches my boards, and clears the search when the section changes', async () => {
    jest.useFakeTimers();
    try {
      const user = userEvent.setup({
        advanceTimers: jest.advanceTimersByTime
      });
      renderDialog();
      await screen.findByText('Comidas');

      await user.type(screen.getByRole('textbox', { name: 'Search' }), 'com');
      await act(async () => {
        jest.advanceTimersByTime(1000);
      });

      await waitFor(() =>
        expect(API.getMyBoards).toHaveBeenLastCalledWith(
          expect.objectContaining({ search: 'com' })
        )
      );

      await user.click(navItem('Community'));

      expect(screen.getByRole('textbox', { name: 'Search' })).toHaveValue('');
      await waitFor(() =>
        expect(API.getPublicBoards).toHaveBeenLastCalledWith(
          expect.objectContaining({ search: '' })
        )
      );
    } finally {
      jest.useRealTimers();
    }
  });

  it('drops a pending search when the section changes', async () => {
    jest.useFakeTimers();
    try {
      const user = userEvent.setup({
        advanceTimers: jest.advanceTimersByTime
      });
      renderDialog();
      await screen.findByText('Comidas');

      await user.type(screen.getByRole('textbox', { name: 'Search' }), 'abc');
      await user.click(navItem('Community'));
      await act(async () => {
        jest.advanceTimersByTime(1000);
      });

      expect(screen.getByRole('textbox', { name: 'Search' })).toHaveValue('');
      expect(await screen.findByText('No boards :(')).toBeInTheDocument();
      expect(API.getMyBoards).not.toHaveBeenCalledWith(
        expect.objectContaining({ search: 'abc' })
      );
      expect(API.getPublicBoards).not.toHaveBeenCalledWith(
        expect.objectContaining({ search: 'abc' })
      );
    } finally {
      jest.useRealTimers();
    }
  });

  it('remembers the chosen view mode', async () => {
    const user = userEvent.setup();
    renderDialog();
    await screen.findByText('Comidas');
    expect(screen.queryByText(/By Ana/)).not.toBeInTheDocument();

    await user.click(screen.getByRole('button', { name: 'List view' }));

    expect(screen.getByText(/By Ana/)).toBeInTheDocument();

    expect(screen.getByRole('button', { name: 'List view' })).toHaveAttribute(
      'aria-pressed',
      'true'
    );
    expect(window.localStorage.getItem(VIEW_MODE_KEY)).toBe('list');
  });

  it('opens in the stored view mode', async () => {
    window.localStorage.setItem(VIEW_MODE_KEY, 'list');
    renderDialog();
    await screen.findByText('Comidas');

    expect(screen.getByText(/By Ana/)).toBeInTheDocument();

    expect(screen.getByRole('button', { name: 'List view' })).toHaveAttribute(
      'aria-pressed',
      'true'
    );
  });

  it('opens in grid view when storage is unavailable', async () => {
    const getItem = jest
      .spyOn(Storage.prototype, 'getItem')
      .mockImplementation(() => {
        throw new Error('blocked');
      });
    try {
      renderDialog();
      await screen.findByText('Comidas');

      expect(screen.getByRole('button', { name: 'Grid view' })).toHaveAttribute(
        'aria-pressed',
        'true'
      );
    } finally {
      getItem.mockRestore();
    }
  });

  it('asks for confirmation before cloning and cancels without copying', async () => {
    const user = userEvent.setup();
    const copyBoardTree = jest.fn();
    renderDialog({ copyBoardTree });

    await user.click(await screen.findByText('Comidas'));
    const details = screen.getByRole('complementary', {
      name: 'Board details'
    });
    await user.click(within(details).getByRole('button', { name: 'Clone' }));

    expect(screen.getByText('Clone board')).toBeInTheDocument();
    expect(
      screen.getByText(
        'This will create a copy of Comidas in My Boards. Do you want to proceed?'
      )
    ).toBeInTheDocument();

    await user.click(screen.getByRole('button', { name: 'Close' }));

    await waitFor(() =>
      expect(screen.queryByText('Clone board')).not.toBeInTheDocument()
    );
    expect(copyBoardTree).not.toHaveBeenCalled();
  });

  it('clones the board without adding to communicator when confirmed', async () => {
    const user = userEvent.setup();
    const copyBoardTree = jest.fn(() => Promise.resolve({ id: 'cloned-1' }));
    const showNotification = jest.fn();
    renderDialog({ copyBoardTree, showNotification });

    await user.click(await screen.findByText('Comidas'));
    const details = screen.getByRole('complementary', {
      name: 'Board details'
    });
    await user.click(within(details).getByRole('button', { name: 'Clone' }));
    await user.click(screen.getByRole('button', { name: 'Accept' }));

    await waitFor(() => expect(copyBoardTree).toHaveBeenCalledTimes(1));
    const [boardArg, , options] = copyBoardTree.mock.calls[0];
    expect(boardArg).toEqual(myBoard);
    expect(options.addToCommunicator).toBe(false);
    expect(options.formatClonedName('Comidas')).toBe('Copy of Comidas');
    await waitFor(() =>
      expect(showNotification).toHaveBeenCalledWith('Board successfully cloned')
    );
    expect(API.getMyBoards).toHaveBeenCalledTimes(2);
  });
});

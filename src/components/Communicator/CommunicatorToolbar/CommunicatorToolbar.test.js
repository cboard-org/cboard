import React from 'react';
import { render, screen, waitFor, within } from '@testing-library/react';
import userEvent from '@testing-library/user-event';
import { IntlProvider, injectIntl } from 'react-intl';
import { Provider } from 'react-redux';
import { createStore } from 'redux';

import CommunicatorToolbar from './CommunicatorToolbar.component';
import { isPackagedApp } from '../../../cordova-util';

rs.mock('../../../cordova-util', () => ({
  ...rs.requireActual('../../../cordova-util'),
  isPackagedApp: rs.fn()
}));

const Toolbar = injectIntl(CommunicatorToolbar);

const boards = [
  { id: 'board-1', nameKey: 'board-1-name-key', tiles: [{}, {}, {}] },
  { id: 'board-2', name: 'Food', caption: '/images/food.png', tiles: [] },
  {
    id: 'board-3',
    nameKey: 'board-3-name-key',
    caption: 'https://cdn.example.com/animals.png',
    tiles: [{}]
  }
];

// Only board-3's name key has a translation; board-1's falls back to its id.
const messages = { 'board-3-name-key': 'Animals' };

function renderToolbar(props) {
  const handlers = {
    switchBoard: rs.fn(),
    history: { replace: rs.fn() },
    openCommunicatorDialog: rs.fn(),
    openQuickAccess: rs.fn()
  };
  // SyncButton (shown to logged-in users) is a Redux container.
  const store = createStore(() => ({
    app: { isConnected: true },
    board: { syncMeta: {} }
  }));
  render(
    <Provider store={store}>
      <IntlProvider locale="en" messages={messages}>
        <Toolbar
          boards={boards}
          currentCommunicator={{ id: 'comm-1', name: 'My communicator' }}
          {...handlers}
          {...props}
        />
      </IntlProvider>
    </Provider>
  );
  return handlers;
}

describe('CommunicatorToolbar', () => {
  it('opens a menu listing each board with its name and tile count', async () => {
    const user = userEvent.setup();
    renderToolbar();
    expect(screen.queryByRole('menu')).not.toBeInTheDocument();

    await user.click(screen.getByRole('button', { name: 'Boards' }));

    const menu = screen.getByRole('menu');
    expect(within(menu).getByText('board-1')).toBeInTheDocument();
    expect(within(menu).getByText('3 Tiles')).toBeInTheDocument();
    expect(within(menu).getByText('Food')).toBeInTheDocument();
    expect(within(menu).getByText('0 Tiles')).toBeInTheDocument();
    expect(within(menu).getByText('Animals')).toBeInTheDocument();
    expect(within(menu).getByText('1 Tiles')).toBeInTheDocument();
  });

  it.each([
    ['with boards', boards],
    ['without boards', []]
  ])('names the menu and exposes its state %s', async (_, menuBoards) => {
    const user = userEvent.setup();
    renderToolbar({ boards: menuBoards });
    const button = screen.getByRole('button', { name: 'Boards' });
    expect(button).toHaveAttribute('aria-haspopup', 'menu');
    expect(button).toHaveAttribute('aria-expanded', 'false');

    await user.click(button);

    expect(screen.getByRole('menu', { name: 'Boards' })).toBeInTheDocument();
    expect(button).toHaveAttribute('aria-expanded', 'true');

    await user.keyboard('{Escape}');

    await waitFor(() =>
      expect(button).toHaveAttribute('aria-expanded', 'false')
    );
  });

  it('shows the board caption as its menu avatar', async () => {
    const user = userEvent.setup();
    renderToolbar();
    await user.click(screen.getByRole('button', { name: 'Boards' }));

    // The avatar images have no alt text, so they have no accessible name.
    // Only the captioned boards get an image; the other shows an icon.
    const images = within(screen.getByRole('menu')).getAllByRole('img');
    expect(images.map((image) => image.getAttribute('src'))).toEqual([
      '/images/food.png',
      'https://cdn.example.com/animals.png'
    ]);
  });

  it('makes the caption path relative in the packaged app', async () => {
    const user = userEvent.setup();
    isPackagedApp.mockReturnValue(true);
    renderToolbar();
    await user.click(screen.getByRole('button', { name: 'Boards' }));

    // Only an absolute path is made relative; a full URL is left alone.
    const images = within(screen.getByRole('menu')).getAllByRole('img');
    expect(images.map((image) => image.getAttribute('src'))).toEqual([
      './images/food.png',
      'https://cdn.example.com/animals.png'
    ]);
  });

  it.each([
    ['board-1', 'board-1'],
    ['Food', 'board-2']
  ])(
    'switches to the board %s and navigates to it, closing the menu',
    async (name, id) => {
      const user = userEvent.setup();
      const { switchBoard, history } = renderToolbar();
      await user.click(screen.getByRole('button', { name: 'Boards' }));

      await user.click(screen.getByText(name));

      expect(switchBoard).toHaveBeenCalledTimes(1);
      expect(switchBoard).toHaveBeenCalledWith(id);
      expect(history.replace).toHaveBeenCalledTimes(1);
      expect(history.replace).toHaveBeenCalledWith(`/board/${id}`);
      await waitFor(() =>
        expect(screen.queryByRole('menu')).not.toBeInTheDocument()
      );
    }
  );

  it('switches to the second board with the keyboard', async () => {
    const user = userEvent.setup();
    const { switchBoard, history, openQuickAccess } = renderToolbar();

    await user.tab();
    await user.keyboard('{Enter}{ArrowDown}{Enter}');

    expect(openQuickAccess).not.toHaveBeenCalled();
    expect(switchBoard).toHaveBeenCalledWith('board-2');
    expect(history.replace).toHaveBeenCalledWith('/board/board-2');
  });

  it('closes the menu on Escape without switching boards', async () => {
    const user = userEvent.setup();
    const { switchBoard, history } = renderToolbar();
    await user.click(screen.getByRole('button', { name: 'Boards' }));
    expect(screen.getByRole('menu')).toBeInTheDocument();

    await user.keyboard('{Escape}');

    await waitFor(() =>
      expect(screen.queryByRole('menu')).not.toBeInTheDocument()
    );
    expect(switchBoard).not.toHaveBeenCalled();
    expect(history.replace).not.toHaveBeenCalled();
  });

  it('opens Quick access from the Boards menu, closing the menu', async () => {
    const user = userEvent.setup();
    const { openQuickAccess, switchBoard } = renderToolbar();
    await user.click(screen.getByRole('button', { name: 'Boards' }));

    expect(
      screen.queryByText('No boards in Quick access')
    ).not.toBeInTheDocument();
    await user.click(
      screen.getByRole('menuitem', { name: 'Edit Quick access' })
    );

    expect(openQuickAccess).toHaveBeenCalledTimes(1);
    expect(switchBoard).not.toHaveBeenCalled();
    await waitFor(() =>
      expect(screen.queryByRole('menu')).not.toBeInTheDocument()
    );
  });

  it('still opens the menu when there are no boards', async () => {
    const user = userEvent.setup();
    const { openQuickAccess } = renderToolbar({ boards: [] });

    await user.click(screen.getByRole('button', { name: 'Boards' }));

    expect(
      within(screen.getByRole('menu')).getByText('No boards in Quick access')
    ).toBeInTheDocument();
    const editItem = screen.getByRole('menuitem', {
      name: 'Edit Quick access'
    });
    expect(editItem).toHaveFocus();
    await user.keyboard('{Enter}');
    expect(openQuickAccess).toHaveBeenCalledTimes(1);
  });

  it('opens the communicator dialog from the Build button', async () => {
    const user = userEvent.setup();
    const { openCommunicatorDialog } = renderToolbar();

    await user.click(screen.getByRole('button', { name: 'Build' }));

    expect(openCommunicatorDialog).toHaveBeenCalledTimes(1);
  });

  it('disables Boards and Build while selecting', () => {
    renderToolbar({ isSelecting: true });

    expect(screen.getByRole('button', { name: 'Boards' })).toBeDisabled();
    expect(screen.getByRole('button', { name: 'Build' })).toBeDisabled();
  });

  it('hides the sync status from a logged-out user', () => {
    renderToolbar({ isLoggedIn: false });
    expect(
      screen.queryByRole('button', { name: 'Synced' })
    ).not.toBeInTheDocument();
  });

  it('shows the sync status to a logged-in user', () => {
    renderToolbar({ isLoggedIn: true });
    expect(screen.getByRole('button', { name: 'Synced' })).toBeInTheDocument();
  });
});

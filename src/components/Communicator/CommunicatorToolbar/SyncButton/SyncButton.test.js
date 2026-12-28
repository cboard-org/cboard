import React from 'react';
import { render, screen } from '@testing-library/react';
import userEvent from '@testing-library/user-event';
import { IntlProvider } from 'react-intl';
import { Provider } from 'react-redux';
import { createStore } from 'redux';

import SyncButton from './SyncButton';
import { DISPLAY_STATE } from './SyncButton.constants';
import { SYNC_STATUS } from '../../../Board/Board.constants';
import { getApiObjects } from '../../../Board/Board.actions';

rs.mock('../../../Board/Board.actions', () => ({
  ...rs.requireActual('../../../Board/Board.actions'),
  getApiObjects: rs.fn()
}));

const SYNC_ACTION = { type: 'test/sync-requested' };

function renderSyncButton({
  isOnline = true,
  isSyncing = false,
  isFetching = false,
  isSaving = false,
  hasPendingBoards = false,
  hasPendingCommunicators = false
} = {}) {
  const state = {
    app: { isConnected: isOnline, userData: { email: 'me@cboard.io' } },
    communicator: {
      communicators: [{ id: 'communicator-1', email: 'me@cboard.io' }],
      syncMeta: {
        'communicator-1': {
          status: hasPendingCommunicators
            ? SYNC_STATUS.PENDING
            : SYNC_STATUS.SYNCED
        }
      }
    },
    board: {
      isSyncing,
      isFetching,
      isSaving,
      syncMeta: {
        'board-1': {
          status: hasPendingBoards ? SYNC_STATUS.PENDING : SYNC_STATUS.SYNCED
        }
      }
    }
  };
  const store = createStore((current = state) => current);
  rs.spyOn(store, 'dispatch');
  render(
    <Provider store={store}>
      <IntlProvider locale="en">
        <SyncButton />
      </IntlProvider>
    </Provider>
  );
  return store;
}

describe('SyncButton', () => {
  beforeEach(() => {
    getApiObjects.mockReturnValue(SYNC_ACTION);
  });

  it.each([
    ['isSyncing', { isSyncing: true }],
    ['isFetching', { isFetching: true }],
    ['isSaving', { isSaving: true }],
    // A sync in progress wins over boards still waiting for it.
    ['isSaving with pending boards', { isSaving: true, hasPendingBoards: true }]
  ])('shows the saving state when online and %s', (_, props) => {
    renderSyncButton(props);

    const button = screen.getByRole('button', { name: 'Saving' });
    expect(button).toHaveClass(`SyncButton--${DISPLAY_STATE.SAVING}`);
    expect(button).toBeDisabled();
    expect(screen.getByRole('progressbar')).toBeInTheDocument();
  });

  it.each([
    ['boards', { hasPendingBoards: true }],
    ['communicators', { hasPendingCommunicators: true }]
  ])(
    'shows the saved-locally state when online with pending %s',
    (_, props) => {
      renderSyncButton(props);

      const button = screen.getByRole('button', { name: 'Saved Locally' });
      expect(button).toHaveClass(`SyncButton--${DISPLAY_STATE.SAVED_LOCALLY}`);
      expect(button).toHaveTextContent('Saved Locally');
      expect(button).toBeEnabled();
    }
  );

  it('starts a sync when the saved-locally button is clicked', async () => {
    const user = userEvent.setup();
    const store = renderSyncButton({ hasPendingBoards: true });

    await user.click(screen.getByRole('button', { name: 'Saved Locally' }));

    expect(getApiObjects).toHaveBeenCalledTimes(1);
    expect(getApiObjects).toHaveBeenCalledWith('Sync button');
    expect(store.dispatch).toHaveBeenCalledWith(SYNC_ACTION);
  });

  it('shows the synced state when online with nothing pending', async () => {
    const user = userEvent.setup();
    renderSyncButton();

    const button = screen.getByRole('button', { name: 'Synced' });
    expect(button).toHaveClass(`SyncButton--${DISPLAY_STATE.SYNCED}`);

    await user.click(button);
    expect(getApiObjects).not.toHaveBeenCalled();
  });

  it.each([
    ['nothing pending', {}],
    // Being offline wins over a sync flag left set.
    ['a sync flag set', { isSyncing: true }]
  ])('shows the offline state when offline with %s', (_, props) => {
    renderSyncButton({ isOnline: false, ...props });

    const button = screen.getByRole('button', { name: 'Offline' });
    expect(button).toHaveClass(`SyncButton--${DISPLAY_STATE.OFFLINE}`);
    expect(button).toHaveTextContent('Offline');
  });

  it.each([
    ['boards', { hasPendingBoards: true }],
    ['communicators', { hasPendingCommunicators: true }]
  ])(
    'shows the working-offline state when offline with pending %s',
    async (_, props) => {
      const user = userEvent.setup();
      renderSyncButton({ isOnline: false, ...props });

      const button = screen.getByRole('button', { name: 'Working Offline' });
      expect(button).toHaveClass(
        `SyncButton--${DISPLAY_STATE.WORKING_OFFLINE}`
      );
      expect(button).toHaveTextContent('Working Offline');

      await user.click(button);
      expect(getApiObjects).not.toHaveBeenCalled();
    }
  );
});

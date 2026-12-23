import React from 'react';
import { createStore, combineReducers } from 'redux';
import { Provider } from 'react-redux';
import { act, cleanup, render, screen } from '@testing-library/react';
import userEvent from '@testing-library/user-event';
import { IntlProvider } from 'react-intl';
import { MemoryRouter } from 'react-router-dom';

import NotificationsContainer from '../Notifications.container';
import notificationsReducer from '../Notifications.reducer';
import { showNotification, hideNotification } from '../Notifications.actions';
import { NOTIFICATION_DELAY } from '../Notifications.constants';

function renderWithStore() {
  const store = createStore(
    combineReducers({
      notification: notificationsReducer
    })
  );

  render(
    <Provider store={store}>
      <IntlProvider locale="en">
        <MemoryRouter>
          <NotificationsContainer />
        </MemoryRouter>
      </IntlProvider>
    </Provider>
  );

  return { store };
}

describe('NotificationsContainer', () => {
  afterEach(() => {
    cleanup();
    jest.useRealTimers();
  });

  it('preserves refresh kind and action button when a refresh toast is queued behind another notification', () => {
    jest.useFakeTimers();
    const { store } = renderWithStore();

    act(() => {
      store.dispatch(showNotification('Content cached'));
    });
    act(() => {
      store.dispatch(
        showNotification('New content is available; please refresh.', 'refresh')
      );
    });

    expect(screen.getByRole('alert')).toHaveTextContent('Content cached');
    expect(
      screen.queryByRole('button', { name: 'Refresh page' })
    ).not.toBeInTheDocument();

    act(() => {
      jest.advanceTimersByTime(NOTIFICATION_DELAY);
    });

    expect(screen.getByRole('alert')).toHaveTextContent(
      'New content is available; please refresh.'
    );
    expect(
      screen.getByRole('button', { name: 'Refresh page' })
    ).toBeInTheDocument();
  });

  it('preserves cloudSpeakError kind when queued behind a text notification', () => {
    jest.useFakeTimers();
    const { store } = renderWithStore();

    act(() => {
      store.dispatch(showNotification('Board saved'));
    });
    act(() => {
      store.dispatch(showNotification('', 'cloudSpeakError'));
    });

    expect(screen.getByRole('alert')).toHaveTextContent('Board saved');

    act(() => {
      jest.advanceTimersByTime(NOTIFICATION_DELAY);
    });

    expect(screen.getByRole('alert')).toHaveTextContent(
      'Your internet connection is insufficient to reproduce an online voice properly.'
    );
    expect(
      screen.getByRole('button', { name: 'Change the voice' })
    ).toHaveAttribute('href', '/settings/speech');

    act(() => {
      jest.advanceTimersByTime(NOTIFICATION_DELAY);
    });
    act(() => {
      jest.advanceTimersByTime(300);
    });

    expect(screen.queryByRole('alert')).not.toBeInTheDocument();
  });

  it('queues notifications that share an empty message but have different kinds', () => {
    jest.useFakeTimers();
    const { store } = renderWithStore();

    act(() => {
      store.dispatch(showNotification('', 'cloudVoiceIsSeted'));
    });
    act(() => {
      store.dispatch(showNotification('', 'cloudSpeakError'));
    });

    expect(screen.getByRole('alert')).toHaveTextContent(
      'An online voice was set. An Internet connection is required during its use.'
    );

    act(() => {
      jest.advanceTimersByTime(NOTIFICATION_DELAY);
    });

    expect(screen.getByRole('alert')).toHaveTextContent(
      'Your internet connection is insufficient to reproduce an online voice properly.'
    );
    expect(
      screen.getByRole('button', { name: 'Change the voice' })
    ).toBeInTheDocument();
  });

  it('ignores clickaway and drains a multi-item queue in order with each kind preserved', async () => {
    jest.useFakeTimers();
    const user = userEvent.setup({ advanceTimers: jest.advanceTimersByTime });
    const { store } = renderWithStore();

    act(() => {
      store.dispatch(showNotification('Content cached'));
    });
    act(() => {
      store.dispatch(showNotification('New version', 'refresh'));
    });
    act(() => {
      store.dispatch(showNotification('', 'cloudSpeakError'));
    });

    await user.click(document.body);
    expect(screen.getByRole('alert')).toHaveTextContent('Content cached');

    act(() => {
      jest.advanceTimersByTime(NOTIFICATION_DELAY);
    });
    expect(screen.getByRole('alert')).toHaveTextContent('New version');
    expect(
      screen.getByRole('button', { name: 'Refresh page' })
    ).toBeInTheDocument();

    act(() => {
      jest.advanceTimersByTime(NOTIFICATION_DELAY);
    });
    expect(screen.getByRole('alert')).toHaveTextContent(
      'Your internet connection is insufficient to reproduce an online voice properly.'
    );
    expect(
      screen.getByRole('button', { name: 'Change the voice' })
    ).toHaveAttribute('href', '/settings/speech');

    act(() => {
      jest.advanceTimersByTime(NOTIFICATION_DELAY);
    });
    act(() => {
      jest.advanceTimersByTime(300);
    });

    expect(screen.queryByRole('alert')).not.toBeInTheDocument();
  });

  it('does not queue duplicate notifications with the same message and kind', () => {
    jest.useFakeTimers();
    const { store } = renderWithStore();

    act(() => {
      store.dispatch(showNotification('Board saved'));
    });
    act(() => {
      store.dispatch(showNotification('Board saved'));
    });

    expect(screen.getByRole('alert')).toHaveTextContent('Board saved');

    act(() => {
      jest.advanceTimersByTime(NOTIFICATION_DELAY);
    });
    act(() => {
      jest.advanceTimersByTime(300);
    });

    expect(screen.queryByRole('alert')).not.toBeInTheDocument();
  });

  it('clears queued notifications when hidden externally so stale errors do not reappear later', () => {
    jest.useFakeTimers();
    const { store } = renderWithStore();

    act(() => {
      store.dispatch(showNotification('', 'cloudVoiceIsSeted'));
    });
    act(() => {
      store.dispatch(showNotification('', 'cloudSpeakError'));
    });

    // External hideNotification (e.g. tapping Unlock with PIN lock enabled)
    act(() => {
      store.dispatch(hideNotification());
    });
    act(() => {
      jest.advanceTimersByTime(300);
    });
    expect(screen.queryByRole('alert')).not.toBeInTheDocument();

    act(() => {
      store.dispatch(showNotification('Board saved'));
    });
    expect(screen.getByRole('alert')).toHaveTextContent('Board saved');

    act(() => {
      jest.advanceTimersByTime(NOTIFICATION_DELAY);
    });
    act(() => {
      jest.advanceTimersByTime(300);
    });

    expect(screen.queryByRole('alert')).not.toBeInTheDocument();
  });

  it('preserves queued notifications during an unbatched timeout dismissal', () => {
    jest.useFakeTimers();
    const { store } = renderWithStore();

    act(() => {
      store.dispatch(showNotification('', 'cloudVoiceIsSeted'));
    });
    act(() => {
      store.dispatch(showNotification('', 'cloudSpeakError'));
    });

    // Advance outside act() so hideNotification() renders open=false synchronously
    // before showQueuedNotificationIfAny() runs, matching browser setTimeout timing.
    jest.advanceTimersByTime(NOTIFICATION_DELAY);

    expect(screen.getByRole('alert')).toHaveTextContent(
      'Your internet connection is insufficient to reproduce an online voice properly.'
    );
    expect(
      screen.getByRole('button', { name: 'Change the voice' })
    ).toHaveAttribute('href', '/settings/speech');
  });
});

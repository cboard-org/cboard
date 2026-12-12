import React from 'react';
import { act, render, screen } from '@testing-library/react';
import userEvent from '@testing-library/user-event';
import { IntlProvider } from 'react-intl';
import { MemoryRouter } from 'react-router-dom';

import Notifications from '../Notifications.component';

// src/__mocks__/react-intl.js replaces react-intl in every test.
jest.unmock('react-intl');

function renderNotifications(props = {}) {
  const handleNotificationDismissal = jest.fn();
  render(
    <IntlProvider locale="en">
      <MemoryRouter>
        <Notifications
          config={{}}
          handleNotificationDismissal={handleNotificationDismissal}
          message="Board saved"
          open
          {...props}
        />
      </MemoryRouter>
    </IntlProvider>
  );
  return { handleNotificationDismissal };
}

describe('Notifications', () => {
  it('shows the message while open', () => {
    renderNotifications();

    expect(screen.getByRole('alert')).toHaveTextContent('Board saved');
  });

  it('renders nothing while closed', () => {
    renderNotifications({ open: false });

    expect(screen.queryByText('Board saved')).not.toBeInTheDocument();
  });

  it('dismisses itself after five seconds', () => {
    jest.useFakeTimers();
    try {
      const { handleNotificationDismissal } = renderNotifications();

      act(() => {
        jest.advanceTimersByTime(4999);
      });
      expect(handleNotificationDismissal).not.toHaveBeenCalled();

      act(() => {
        jest.advanceTimersByTime(1);
      });
      expect(handleNotificationDismissal).toHaveBeenCalledTimes(1);
    } finally {
      jest.useRealTimers();
    }
  });

  describe('refresh kind', () => {
    const originalLocation = window.location;

    beforeEach(() => {
      // jsdom cannot reload the page, so stand in for window.location.
      delete window.location;
      window.location = { reload: jest.fn() };
    });

    afterEach(() => {
      window.location = originalLocation;
    });

    it('reloads the page from the Refresh page button', async () => {
      const user = userEvent.setup();
      renderNotifications({ kind: 'refresh', message: 'New version' });

      expect(screen.getByRole('alert')).toHaveTextContent('New version');
      await user.click(screen.getByRole('button', { name: 'Refresh page' }));

      expect(window.location.reload).toHaveBeenCalledTimes(1);
    });
  });

  it('explains a cloud voice error and links to the speech settings', () => {
    renderNotifications({ kind: 'cloudSpeakError' });

    expect(screen.getByRole('alert')).toHaveTextContent(
      'Your internet connection is insufficient to reproduce an online voice properly.'
    );
    expect(
      screen.getByRole('button', { name: 'Change the voice' })
    ).toHaveAttribute('href', '/settings/speech');
  });

  it('warns that an online voice needs the internet, with no action', () => {
    renderNotifications({ kind: 'cloudVoiceIsSeted' });

    expect(screen.getByRole('alert')).toHaveTextContent(
      'An online voice was set. An Internet connection is required during its use.'
    );
    expect(screen.queryByRole('button')).not.toBeInTheDocument();
  });
});

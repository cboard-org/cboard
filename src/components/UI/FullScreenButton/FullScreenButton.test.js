import React from 'react';
import { act, render, screen } from '@testing-library/react';
import userEvent from '@testing-library/user-event';
import { IntlProvider } from 'react-intl';

import FullScreenButton from './FullScreenButton';

// src/__mocks__/react-intl.js replaces react-intl in every test.
jest.unmock('react-intl');

describe('FullScreenButton', () => {
  beforeEach(() => {
    document.documentElement.requestFullscreen = jest.fn(() =>
      Promise.resolve()
    );
    document.exitFullscreen = jest.fn(() => Promise.resolve());
  });

  afterEach(() => {
    delete document.fullscreenElement;
  });

  it('toggles full screen on each click', async () => {
    const user = userEvent.setup();
    render(
      <IntlProvider locale="en">
        <FullScreenButton />
      </IntlProvider>
    );

    await user.click(screen.getByRole('button', { name: 'Full screen' }));
    expect(document.documentElement.requestFullscreen).toHaveBeenCalledTimes(1);

    await user.click(screen.getByRole('button', { name: 'Exit full screen' }));
    expect(document.exitFullscreen).toHaveBeenCalledTimes(1);
    expect(
      screen.getByRole('button', { name: 'Full screen' })
    ).toBeInTheDocument();
  });

  it('follows the browser when it enters or leaves full screen', () => {
    render(
      <IntlProvider locale="en">
        <FullScreenButton />
      </IntlProvider>
    );

    // jsdom has no Fullscreen API, so stand in for the browser: set the
    // element it would report and fire the event it would fire (for
    // example when the user presses Esc or F11).
    Object.defineProperty(document, 'fullscreenElement', {
      configurable: true,
      value: document.documentElement
    });
    act(() => {
      document.dispatchEvent(new Event('fullscreenchange'));
    });
    expect(
      screen.getByRole('button', { name: 'Exit full screen' })
    ).toBeInTheDocument();

    Object.defineProperty(document, 'fullscreenElement', {
      configurable: true,
      value: null
    });
    act(() => {
      document.dispatchEvent(new Event('fullscreenchange'));
    });
    expect(
      screen.getByRole('button', { name: 'Full screen' })
    ).toBeInTheDocument();
  });
});

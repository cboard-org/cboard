import React from 'react';
import { render, screen } from '@testing-library/react';
import userEvent from '@testing-library/user-event';
import { IntlProvider } from 'react-intl';

import FullScreenButton from './FullScreenButton';

// src/__mocks__/react-intl.js replaces react-intl in every test.
jest.unmock('react-intl');

function renderFullScreenButton(props) {
  render(
    <IntlProvider locale="en">
      <FullScreenButton disabled={false} {...props} />
    </IntlProvider>
  );
}

describe('FullScreenButton', () => {
  beforeEach(() => {
    document.documentElement.requestFullscreen = jest.fn(() =>
      Promise.resolve()
    );
    document.exitFullscreen = jest.fn(() => Promise.resolve());
  });

  it('toggles full screen on each click', async () => {
    const user = userEvent.setup();
    renderFullScreenButton();

    await user.click(screen.getByRole('button', { name: 'Full screen' }));
    expect(document.documentElement.requestFullscreen).toHaveBeenCalledTimes(1);

    await user.click(screen.getByRole('button', { name: 'Exit full screen' }));
    expect(document.exitFullscreen).toHaveBeenCalledTimes(1);
    expect(
      screen.getByRole('button', { name: 'Full screen' })
    ).toBeInTheDocument();
  });
});

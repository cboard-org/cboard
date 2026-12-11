import React from 'react';
import { render, screen } from '@testing-library/react';
import userEvent from '@testing-library/user-event';
import { IntlProvider } from 'react-intl';
import { Link, MemoryRouter } from 'react-router-dom';

import SettingsButton from './SettingsButton';

// src/__mocks__/react-intl.js replaces react-intl in every test.
jest.unmock('react-intl');

function renderSettingsButton(props) {
  return render(
    <IntlProvider locale="en">
      <SettingsButton {...props} />
    </IntlProvider>
  );
}

describe('SettingsButton', () => {
  it('calls onClick when the Settings button is clicked', async () => {
    const user = userEvent.setup();
    const onClick = jest.fn();
    renderSettingsButton({ onClick });

    await user.click(screen.getByRole('button', { name: 'Settings' }));

    expect(onClick).toHaveBeenCalledTimes(1);
  });

  it('is disabled when disabled is set', () => {
    renderSettingsButton({ disabled: true });

    expect(screen.getByRole('button', { name: 'Settings' })).toBeDisabled();
  });

  it('links to the settings page when rendered as a router Link', () => {
    render(
      <MemoryRouter>
        <IntlProvider locale="en">
          <SettingsButton component={Link} to="/settings" />
        </IntlProvider>
      </MemoryRouter>
    );

    // MUI ButtonBase gives the rendered <a> role="button".
    expect(screen.getByRole('button', { name: 'Settings' })).toHaveAttribute(
      'href',
      '/settings'
    );
  });
});

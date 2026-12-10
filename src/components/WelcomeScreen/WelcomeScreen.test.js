import React from 'react';
import { render, screen } from '@testing-library/react';
import userEvent from '@testing-library/user-event';
import { IntlProvider, injectIntl } from 'react-intl';
import { Provider } from 'react-redux';
import { createStore } from 'redux';

import { WelcomeScreen } from './WelcomeScreen.container';

// src/__mocks__/react-intl.js replaces react-intl in every test.
jest.unmock('react-intl');

const WelcomeScreenWithIntl = injectIntl(WelcomeScreen);

function renderWelcomeScreen(props) {
  // The Login, SignUp and ResetPassword dialogs are Redux containers.
  render(
    <Provider store={createStore(() => ({}))}>
      <IntlProvider locale="en">
        <WelcomeScreenWithIntl
          classes={{}}
          finishFirstVisit={jest.fn()}
          {...props}
        />
      </IntlProvider>
    </Provider>
  );
}

describe('WelcomeScreen', () => {
  it('opens the login dialog', async () => {
    const user = userEvent.setup();
    renderWelcomeScreen();

    await user.click(screen.getByRole('button', { name: 'Login' }));

    expect(screen.getByRole('dialog', { name: 'Login' })).toBeInTheDocument();
  });

  it('opens the sign up dialog', async () => {
    const user = userEvent.setup();
    renderWelcomeScreen();

    await user.click(screen.getByRole('button', { name: 'Sign Up' }));

    expect(screen.getByRole('dialog', { name: 'Sign Up' })).toBeInTheDocument();
  });

  it('lets the user skip signing in', async () => {
    const user = userEvent.setup();
    const finishFirstVisit = jest.fn();
    renderWelcomeScreen({ finishFirstVisit });

    await user.click(screen.getByRole('button', { name: 'Skip for now' }));

    expect(finishFirstVisit).toHaveBeenCalledTimes(1);
  });
});

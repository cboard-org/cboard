import React from 'react';
import { render, screen } from '@testing-library/react';
import userEvent from '@testing-library/user-event';
import { IntlProvider } from 'react-intl';
import { Provider } from 'react-redux';
import { createStore } from 'redux';

import AuthScreen from './AuthScreen.component';

// src/__mocks__/react-intl.js replaces react-intl in every test.
jest.unmock('react-intl');

function renderAuthScreen(history) {
  // WelcomeScreen and its Login and ResetPassword dialogs are Redux containers.
  render(
    <Provider store={createStore(() => ({}))}>
      <IntlProvider locale="en">
        <AuthScreen history={history} />
      </IntlProvider>
    </Provider>
  );
}

describe('AuthScreen', () => {
  it('offers login and sign up with a close button instead of skip', () => {
    renderAuthScreen({ action: 'POP', goBack: jest.fn(), push: jest.fn() });

    expect(screen.getByRole('button', { name: 'Login' })).toBeInTheDocument();
    expect(screen.getByRole('button', { name: 'Sign Up' })).toBeInTheDocument();
    expect(screen.getByRole('button', { name: 'close' })).toBeInTheDocument();
    expect(
      screen.queryByRole('button', { name: 'Skip for now' })
    ).not.toBeInTheDocument();
  });

  it('goes back when closed after navigating here', async () => {
    const user = userEvent.setup();
    const history = { action: 'PUSH', goBack: jest.fn(), push: jest.fn() };
    renderAuthScreen(history);

    await user.click(screen.getByRole('button', { name: 'close' }));

    expect(history.goBack).toHaveBeenCalledTimes(1);
    expect(history.push).not.toHaveBeenCalled();
  });

  it('goes home when closed after opening this page directly', async () => {
    const user = userEvent.setup();
    const history = { action: 'POP', goBack: jest.fn(), push: jest.fn() };
    renderAuthScreen(history);

    await user.click(screen.getByRole('button', { name: 'close' }));

    expect(history.push).toHaveBeenCalledWith('/');
    expect(history.goBack).not.toHaveBeenCalled();
  });
});

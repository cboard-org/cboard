import React from 'react';
import { render, screen } from '@testing-library/react';
import userEvent from '@testing-library/user-event';
import { IntlProvider } from 'react-intl';
import { Provider } from 'react-redux';
import { createStore } from 'redux';

import { finishFirstVisit } from '../App/App.actions';
import AuthScreen from './AuthScreen.component';

function renderAuthScreen(history) {
  const dispatched = [];
  const store = createStore((state = {}, action) => {
    dispatched.push(action);
    return state;
  });

  // WelcomeScreen and its Login and ResetPassword dialogs are Redux containers.
  render(
    <Provider store={store}>
      <IntlProvider locale="en">
        <AuthScreen history={history} />
      </IntlProvider>
    </Provider>
  );

  return { dispatched };
}

describe('AuthScreen', () => {
  it('offers login and sign up with a close button instead of skip', () => {
    renderAuthScreen({ action: 'POP', goBack: rs.fn(), push: rs.fn() });

    expect(screen.getByRole('button', { name: 'Login' })).toBeInTheDocument();
    expect(screen.getByRole('button', { name: 'Sign Up' })).toBeInTheDocument();
    expect(screen.getByRole('button', { name: 'close' })).toBeInTheDocument();
    expect(
      screen.queryByRole('button', { name: 'Skip for now' })
    ).not.toBeInTheDocument();
  });

  it('goes back and finishes first visit when closed after navigating here', async () => {
    const user = userEvent.setup();
    const history = { action: 'PUSH', goBack: rs.fn(), push: rs.fn() };
    const { dispatched } = renderAuthScreen(history);

    await user.click(screen.getByRole('button', { name: 'close' }));

    expect(dispatched).toContainEqual(finishFirstVisit());
    expect(history.goBack).toHaveBeenCalledTimes(1);
    expect(history.push).not.toHaveBeenCalled();
  });

  it('goes home and finishes first visit when closed after opening this page directly', async () => {
    const user = userEvent.setup();
    const history = { action: 'POP', goBack: rs.fn(), push: rs.fn() };
    const { dispatched } = renderAuthScreen(history);

    await user.click(screen.getByRole('button', { name: 'close' }));

    expect(dispatched).toContainEqual(finishFirstVisit());
    expect(history.push).toHaveBeenCalledWith('/');
    expect(history.goBack).not.toHaveBeenCalled();
  });
});

import React from 'react';
import { render, screen, waitFor, within } from '@testing-library/react';
import userEvent from '@testing-library/user-event';
import { createMemoryHistory } from 'history';
import { IntlProvider } from 'react-intl';
import { Provider } from 'react-redux';
import { Route, Router, Switch } from 'react-router-dom';
import { combineReducers, createStore } from 'redux';

import API from '../../../api';
import { LOGOUT } from '../../Account/Login/Login.constants';
import appReducer from '../../App/App.reducer';
import People from './People.container';

rs.mock('../../../api', () => ({ deleteAccount: rs.fn() }));
rs.mock('../../Account/Login/Login.actions', () => ({
  logout: () => ({ type: LOGOUT })
}));

const LOGGED_USER = { id: 'user-1', name: 'Ada', email: 'ada@cboard.io' };

function renderPeople(userData) {
  const app = appReducer(undefined, { type: 'init' });
  const store = createStore(combineReducers({ app: appReducer }), {
    app: { ...app, userData }
  });
  const history = createMemoryHistory({
    initialEntries: ['/settings', '/settings/people'],
    initialIndex: 1
  });
  render(
    <Provider store={store}>
      <IntlProvider locale="en">
        <Router history={history}>
          <Switch>
            <Route path="/settings/people" component={People} />
            <Route path="/login-signup" render={() => 'Login page'} />
            <Route exact path="/" render={() => 'Home page'} />
          </Switch>
        </Router>
      </IntlProvider>
    </Provider>
  );
  return { history };
}

describe('PeopleContainer', () => {
  it('sends a guest to the login page', () => {
    const { history } = renderPeople({});

    expect(screen.getByText('Login page')).toBeInTheDocument();
    // The People page is replaced, so going back does not return to it.
    expect(history.entries.map(({ pathname }) => pathname)).toEqual([
      '/settings',
      '/login-signup'
    ]);
  });

  it('shows the page to a logged in user', () => {
    const { history } = renderPeople(LOGGED_USER);

    expect(screen.getByRole('textbox', { name: 'Name' })).toHaveValue('Ada');
    expect(history.location.pathname).toBe('/settings/people');
  });

  it('goes to the home page after logging out', async () => {
    const user = userEvent.setup();
    const { history } = renderPeople(LOGGED_USER);

    await user.click(screen.getByRole('button', { name: 'Logout' }));

    expect(screen.getByText('Home page')).toBeInTheDocument();
    expect(history.location.pathname).toBe('/');
  });

  it('goes to the login page after deleting the account', async () => {
    API.deleteAccount.mockResolvedValue({});
    const user = userEvent.setup();
    renderPeople(LOGGED_USER);

    await user.click(
      screen.getByRole('button', { name: 'Delete this account' })
    );
    const dialog = screen.getByRole('dialog', { name: 'Delete this account' });
    await user.type(within(dialog).getByRole('textbox'), 'delete-account');
    await user.click(
      within(dialog).getByRole('button', { name: 'Delete this account' })
    );

    await waitFor(() =>
      expect(screen.getByText('Login page')).toBeInTheDocument()
    );
    expect(API.deleteAccount).toHaveBeenCalledTimes(1);
  });
});

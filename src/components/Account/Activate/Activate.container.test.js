import React from 'react';
import { act, fireEvent, render, screen } from '@testing-library/react';
import { createMemoryHistory } from 'history';
import { IntlProvider } from 'react-intl';
import { Route, Router } from 'react-router-dom';
import Activate from './Activate.container';

jest.mock('./Activate.actions', () => ({
  activate: async () => ({ success: true })
}));

afterEach(() => jest.useRealTimers());

it('replaces the activation URL once when the login link is clicked early', async () => {
  jest.useFakeTimers();
  const history = createMemoryHistory({ initialEntries: ['/activate/SECRET'] });
  const navigate = jest.fn();
  history.listen(navigate);
  render(
    <IntlProvider locale="en">
      <Router history={history}>
        <Route path="/activate/:url" component={Activate} />
      </Router>
    </IntlProvider>
  );

  fireEvent.click(await screen.findByRole('link'));
  expect(history.location.pathname).toBe('/login-signup');
  expect(history.action).toBe('REPLACE');
  act(() => {
    jest.advanceTimersByTime(2000);
  });
  expect(navigate).toHaveBeenCalledTimes(1);
});

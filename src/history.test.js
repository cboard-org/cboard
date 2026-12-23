import React from 'react';
import { render, screen } from '@testing-library/react';
import { Route, Router } from 'react-router-dom';

import history from './history';

const app = (
  <Router history={history}>
    <Route path="/settings/language">Language list</Route>
  </Router>
);

const mockedLocation = window.location;

beforeEach(() => {
  window.location = document.location;
});

afterEach(() => {
  window.location = mockedLocation;
});

it('keeps the back navigation that finishes while the app is unmounted', async () => {
  history.push('/settings');
  history.push('/settings/language');
  const { unmount } = render(app);
  expect(screen.getByText('Language list')).toBeInTheDocument();

  const popped = new Promise((resolve) =>
    window.addEventListener('popstate', resolve, { once: true })
  );
  history.goBack();
  unmount();
  await popped;
  render(app);

  expect(window.location.pathname).toBe('/settings');
  expect(history.location.pathname).toBe('/settings');
  expect(screen.queryByText('Language list')).not.toBeInTheDocument();
});

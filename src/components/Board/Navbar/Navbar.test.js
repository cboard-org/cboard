import React from 'react';
import { render, screen } from '@testing-library/react';
import userEvent from '@testing-library/user-event';
import { IntlProvider, injectIntl } from 'react-intl';
import { MemoryRouter } from 'react-router-dom';
import { Provider } from 'react-redux';
import { createStore } from 'redux';

import { Navbar } from './Navbar';

// src/__mocks__/react-intl.js replaces react-intl in every test.
jest.unmock('react-intl');
// Loading it pulls in the PDF exporter, which jsdom cannot run.
jest.mock('../../UI/PrintBoardButton', () => () => null);

const NavbarWithIntl = injectIntl(Navbar);

function renderNavbar({ userData = {}, ...props } = {}) {
  // UserIcon is a Redux container that reads the same userData.
  const store = createStore(() => ({ app: { userData } }));
  render(
    <Provider store={store}>
      <MemoryRouter>
        <IntlProvider locale="en">
          <NavbarWithIntl
            board={{ id: 'root', isPublic: false }}
            userData={userData}
            title="Home"
            history={{ push: jest.fn() }}
            showNotification={jest.fn()}
            onBackClick={jest.fn()}
            onLockClick={jest.fn()}
            {...props}
          />
        </IntlProvider>
      </MemoryRouter>
    </Provider>
  );
}

describe('Navbar', () => {
  it('goes back when the back button is clicked', async () => {
    const user = userEvent.setup();
    const onBackClick = jest.fn();
    renderNavbar({ onBackClick });

    await user.click(screen.getByRole('button', { name: 'Go back' }));

    expect(onBackClick).toHaveBeenCalledTimes(1);
  });

  it('sends a logged-out user to login from the user icon', async () => {
    const user = userEvent.setup();
    const history = { push: jest.fn() };
    renderNavbar({ history });

    await user.click(screen.getByRole('button', { name: 'Login or Sign up' }));

    expect(history.push).toHaveBeenCalledWith('/login-signup');
  });

  it('sends a logged-in user to their profile from the user icon', async () => {
    const user = userEvent.setup();
    const history = { push: jest.fn() };
    renderNavbar({
      history,
      userData: { name: 'Ada Lovelace', email: 'ada@example.com' }
    });

    await user.click(screen.getByRole('button', { name: 'Ada Lovelace' }));

    expect(history.push).toHaveBeenCalledWith('/settings/people');
  });

  it('shows settings while unlocked', () => {
    renderNavbar({ isLocked: false });

    expect(
      screen.getByRole('button', { name: 'Settings' })
    ).toBeInTheDocument();
  });

  it('shows the board title and hides settings while locked', () => {
    renderNavbar({ isLocked: true });

    expect(screen.getByRole('heading', { name: 'Home' })).toBeInTheDocument();
    expect(
      screen.queryByRole('button', { name: 'Settings' })
    ).not.toBeInTheDocument();
  });

  it('keeps the user profile closed while locked', async () => {
    const user = userEvent.setup();
    const history = { push: jest.fn() };
    const showNotification = jest.fn();
    renderNavbar({ isLocked: true, history, showNotification });

    await user.click(screen.getByRole('button', { name: 'Login or Sign up' }));

    expect(history.push).not.toHaveBeenCalled();
    expect(showNotification).toHaveBeenCalledWith(
      'User Profile is locked, please unlock settings to see your user profile.'
    );
  });
});

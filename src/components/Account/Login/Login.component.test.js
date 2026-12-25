import React from 'react';
import { render, screen } from '@testing-library/react';
import userEvent from '@testing-library/user-event';
import { IntlProvider, injectIntl } from 'react-intl';

import { Login } from './Login.component';

// The form's TextFields render no id, so their labels name no input.
const field = (name) => document.querySelector(`[name="${name}"]`);

const LoginWithIntl = injectIntl(Login);

function renderLogin(props) {
  render(
    <IntlProvider locale="en">
      <LoginWithIntl
        isDialogOpen
        onClose={jest.fn()}
        onResetPasswordClick={jest.fn()}
        login={jest.fn()}
        {...props}
      />
    </IntlProvider>
  );
}

describe('Login', () => {
  it('logs in with the email and password entered', async () => {
    const user = userEvent.setup();
    const login = jest.fn();
    renderLogin({ login });

    await user.type(field('email'), 'ada@cboard.io');
    await user.type(field('password'), 'secret');
    await user.click(screen.getByRole('button', { name: 'Login' }));

    expect(login).toHaveBeenCalledWith({
      email: 'ada@cboard.io',
      password: 'secret'
    });
  });

  it('shows why the login failed', async () => {
    const user = userEvent.setup();
    const login = jest
      .fn()
      .mockRejectedValue({ success: false, message: 'Wrong password' });
    renderLogin({ login });

    await user.type(field('email'), 'ada@cboard.io');
    await user.type(field('password'), 'wrong');
    await user.click(screen.getByRole('button', { name: 'Login' }));

    expect(await screen.findByText('Wrong password')).toBeInTheDocument();
    expect(screen.getByRole('button', { name: 'Login' })).toBeEnabled();
  });

  // jsdom doesn't block submits on a bad email, but browsers do without
  // noValidate, and they reject some addresses the app accepts.
  it('has an email field and leaves checking it to the app', () => {
    renderLogin();

    expect(field('email')).toHaveAttribute('type', 'email');
    expect(field('email').form).toHaveAttribute('novalidate');
  });
});

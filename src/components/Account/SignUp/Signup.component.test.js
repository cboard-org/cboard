import React from 'react';
import { render, screen } from '@testing-library/react';
import userEvent from '@testing-library/user-event';
import { IntlProvider } from 'react-intl';

import SignUp from './SignUp.component';
import { signUp } from './SignUp.actions';

jest.mock('./SignUp.actions', () => ({ signUp: jest.fn() }));

// The form's TextFields render no id, so their labels name no input.
const field = (name) => document.querySelector(`[name="${name}"]`);

async function fillForm(user, { passwordConfirm = 'secret' } = {}) {
  await user.type(field('name'), 'Ada');
  await user.type(field('email'), 'ada@cboard.io');
  await user.type(field('password'), 'secret');
  await user.type(field('passwordConfirm'), passwordConfirm);
  await user.click(screen.getByRole('checkbox'));
}

describe('SignUp', () => {
  beforeEach(() => {
    render(
      <IntlProvider locale="en">
        <SignUp isDialogOpen onClose={jest.fn()} />
      </IntlProvider>
    );
  });

  it('signs up with the details entered and shows the result', async () => {
    const user = userEvent.setup();
    signUp.mockResolvedValue({ success: true, message: 'Check your email' });

    await fillForm(user);
    await user.click(screen.getByRole('button', { name: 'Sign me up' }));

    expect(await screen.findByText('Check your email')).toBeInTheDocument();
    expect(signUp).toHaveBeenCalledWith({
      name: 'Ada',
      email: 'ada@cboard.io',
      password: 'secret',
      isTermsAccepted: true
    });
  });

  it('does not sign up when the passwords do not match', async () => {
    const user = userEvent.setup();

    await fillForm(user, { passwordConfirm: 'other' });
    await user.click(screen.getByRole('button', { name: 'Sign me up' }));

    // Both password fields show the error.
    expect(await screen.findAllByText("Passwords don't match")).toHaveLength(2);
    expect(signUp).not.toHaveBeenCalled();
  });

  // jsdom doesn't block submits on a bad email, but browsers do without
  // noValidate, and they reject some addresses the app accepts.
  it('has an email field and leaves checking it to the app', () => {
    expect(field('email')).toHaveAttribute('type', 'email');
    expect(field('email').form).toHaveAttribute('novalidate');
  });
});

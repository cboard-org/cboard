import React from 'react';
import { render, screen } from '@testing-library/react';
import userEvent from '@testing-library/user-event';
import { IntlProvider, injectIntl } from 'react-intl';

import { ResetPassword } from './ResetPassword.component';

// The form's TextFields render no id, so their labels name no input.
const field = (name) => document.querySelector(`[name="${name}"]`);

const ResetPasswordWithIntl = injectIntl(ResetPassword);

function renderResetPassword(props) {
  render(
    <IntlProvider locale="en">
      <ResetPasswordWithIntl
        isDialogOpen
        onClose={jest.fn()}
        forgot={jest.fn()}
        {...props}
      />
    </IntlProvider>
  );
}

describe('ResetPassword', () => {
  it('sends the email entered and shows the result', async () => {
    const user = userEvent.setup();
    const forgot = jest.fn().mockResolvedValue({ success: true });
    renderResetPassword({ forgot });

    await user.type(field('email'), 'ada@cboard.io');
    await user.click(screen.getByRole('button', { name: 'Send' }));

    expect(await screen.findByText(/success/i)).toBeInTheDocument();
    expect(forgot).toHaveBeenCalledWith({ email: 'ada@cboard.io' });
  });

  // jsdom doesn't block submits on a bad email, but browsers do without
  // noValidate, and they reject some addresses the app accepts.
  it('has an email field and leaves checking it to the app', () => {
    renderResetPassword();

    expect(field('email')).toHaveAttribute('type', 'email');
    expect(field('email').form).toHaveAttribute('novalidate');
  });
});

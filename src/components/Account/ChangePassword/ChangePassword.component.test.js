import React from 'react';
import { render, screen } from '@testing-library/react';
import userEvent from '@testing-library/user-event';
import { IntlProvider, injectIntl } from 'react-intl';

import { ChangePassword } from './ChangePassword.component';

// The form's TextFields render no id, so their labels name no input.
const field = (name) => document.querySelector(`[name="${name}"]`);

const ChangePasswordWithIntl = injectIntl(ChangePassword);

function renderChangePassword(props) {
  render(
    <IntlProvider locale="en">
      <ChangePasswordWithIntl
        match={{ params: { userid: 'user-id', url: 'reset-token' } }}
        history={{ replace: rs.fn() }}
        {...props}
      />
    </IntlProvider>
  );
}

describe('ChangePassword', () => {
  it('saves the new password for the user in the reset link', async () => {
    const user = userEvent.setup();
    const storePassword = rs.fn().mockResolvedValue({ success: true });
    renderChangePassword({ storePassword });

    await user.type(field('password'), 'new-secret');
    await user.type(field('passwordRepeat'), 'new-secret');
    await user.click(screen.getByRole('button', { name: 'Send' }));

    expect(
      await screen.findByText('Success!! Your password was updated.')
    ).toBeInTheDocument();
    expect(storePassword).toHaveBeenCalledExactlyOnceWith(
      'user-id',
      'new-secret',
      'reset-token'
    );
  });

  it('does not save the password when the two do not match', async () => {
    const user = userEvent.setup();
    const storePassword = rs.fn();
    renderChangePassword({ storePassword });

    await user.type(field('password'), 'new-secret');
    await user.type(field('passwordRepeat'), 'other-secret');
    await user.click(screen.getByRole('button', { name: 'Send' }));

    expect(await screen.findByText('Passwords must match')).toBeInTheDocument();
    expect(storePassword).not.toHaveBeenCalled();
  });
});

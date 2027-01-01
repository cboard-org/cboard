import React from 'react';
import { render, screen } from '@testing-library/react';
import userEvent from '@testing-library/user-event';
import { IntlProvider } from 'react-intl';

import UserIcon from './UserIcon.component';

function renderUserIcon(props) {
  return render(
    <IntlProvider locale="en">
      <UserIcon {...props} />
    </IntlProvider>
  );
}

describe('UserIcon', () => {
  it('does not nest a button inside a row when decorative', () => {
    renderUserIcon({ decorative: true, user: { name: 'Ada' } });
    expect(screen.getByText('A')).toBeVisible();
    expect(screen.queryByRole('button')).not.toBeInTheDocument();
  });

  it('offers login when nobody is signed in', async () => {
    const user = userEvent.setup();
    const onClick = rs.fn();
    renderUserIcon({ user: null, onClick });

    await user.click(screen.getByRole('button', { name: 'Login or Sign up' }));

    expect(onClick).toHaveBeenCalledTimes(1);
  });

  it('shows the initials of the first two names of a user without a photo', () => {
    renderUserIcon({ user: { name: 'ada byron lovelace' } });

    expect(
      screen.getByRole('button', { name: 'ada byron lovelace' })
    ).toHaveTextContent('AB');
    expect(screen.queryByRole('img')).not.toBeInTheDocument();
  });

  it('shows a single initial for a one-word name', () => {
    renderUserIcon({ user: { name: 'Ada' } });

    expect(screen.getByRole('button', { name: 'Ada' })).toHaveTextContent(
      /^A$/
    );
  });

  it('shows the Facebook photo when it is the only one', () => {
    renderUserIcon({
      user: {
        name: 'Some Name',
        facebook: { photos: ['facebook.png'] }
      }
    });

    expect(screen.getByRole('img', { name: 'Some Name' })).toHaveAttribute(
      'src',
      'facebook.png'
    );
  });

  it('prefers the Google photo over the Facebook one', () => {
    renderUserIcon({
      user: {
        name: 'Some Name',
        google: { photos: ['google.png'] },
        facebook: { photos: ['facebook.png'] }
      }
    });

    expect(screen.getByRole('img', { name: 'Some Name' })).toHaveAttribute(
      'src',
      'google.png'
    );
  });

  it('prefers the account photo over social ones', () => {
    renderUserIcon({
      user: {
        name: 'Some Name',
        photos: ['account.png', 'older.png'],
        google: { photos: ['google.png'] },
        facebook: { photos: ['facebook.png'] }
      }
    });

    expect(screen.getByRole('img', { name: 'Some Name' })).toHaveAttribute(
      'src',
      'account.png'
    );
  });

  it('keeps a decorative profile photo out of the tab order and accessible name', () => {
    renderUserIcon({
      decorative: true,
      user: { name: 'Ada', photos: ['account.png'] }
    });

    expect(screen.getByRole('img', { hidden: true })).toHaveAttribute(
      'src',
      'account.png'
    );
    expect(screen.queryByRole('img')).not.toBeInTheDocument();
    expect(screen.queryByRole('button')).not.toBeInTheDocument();
  });

  it('can be disabled', () => {
    renderUserIcon({ user: null, disabled: true });

    expect(
      screen.getByRole('button', { name: 'Login or Sign up' })
    ).toBeDisabled();
  });
});

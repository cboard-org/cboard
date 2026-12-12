import React from 'react';
import {
  fireEvent,
  render,
  screen,
  waitFor,
  within
} from '@testing-library/react';
import userEvent from '@testing-library/user-event';
import { IntlProvider } from 'react-intl';
import { MemoryRouter } from 'react-router-dom';

import People from './People.component';

// src/__mocks__/react-intl.js replaces react-intl in every test.
jest.unmock('react-intl');
// A Redux container; the user's avatar is not what this screen's tests are about.
jest.mock('../../UI/UserIcon', () => () => null);

function renderPeople(props) {
  const onChange = { name: jest.fn(), email: jest.fn(), birthdate: jest.fn() };
  const callbacks = {
    onClose: jest.fn(),
    logout: jest.fn(),
    onSubmitPeople: jest.fn(),
    onChangePeople: jest.fn((field) => onChange[field]),
    onDeleteAccount: jest.fn()
  };
  render(
    <IntlProvider locale="en">
      <MemoryRouter>
        <People isLogged={false} {...callbacks} {...props} />
      </MemoryRouter>
    </IntlProvider>
  );
  return { ...callbacks, onChange };
}

async function openDeleteDialog(user) {
  await user.click(screen.getByRole('button', { name: 'Delete this account' }));
  return screen.getByRole('dialog', { name: 'Delete this account' });
}

describe('People', () => {
  it('shows the user details from props', () => {
    renderPeople({
      isLogged: true,
      name: 'Ada',
      email: 'ada@cboard.io',
      birthdate: '1990-12-10'
    });

    expect(screen.getByRole('heading', { name: 'People' })).toBeInTheDocument();
    expect(screen.getByText('Ada')).toBeInTheDocument();
    expect(screen.getByRole('textbox', { name: 'Name' })).toHaveValue('Ada');
    expect(screen.getByRole('textbox', { name: 'Email' })).toHaveValue(
      'ada@cboard.io'
    );
    expect(screen.getByLabelText('Birth Date')).toHaveValue('1990-12-10');
  });

  it('disables editing, saving and logging out when logged out', () => {
    renderPeople();

    expect(screen.getByRole('textbox', { name: 'Name' })).toBeDisabled();
    expect(screen.getByRole('textbox', { name: 'Email' })).toBeDisabled();
    expect(screen.getByLabelText('Birth Date')).toBeDisabled();
    expect(screen.getByRole('button', { name: 'Save' })).toBeDisabled();
    // The logout button is a link, which has no disabled attribute.
    expect(screen.getByRole('button', { name: 'Logout' })).toHaveAttribute(
      'aria-disabled',
      'true'
    );
    expect(
      screen.queryByRole('button', { name: 'Delete this account' })
    ).not.toBeInTheDocument();
  });

  it('lets a logged in user edit the name and birth date, not the email', () => {
    renderPeople({ isLogged: true });

    expect(screen.getByRole('textbox', { name: 'Name' })).toBeEnabled();
    expect(screen.getByLabelText('Birth Date')).toBeEnabled();
    expect(screen.getByRole('textbox', { name: 'Email' })).toBeDisabled();
  });

  it('reports name changes', async () => {
    const user = userEvent.setup();
    const { onChange } = renderPeople({ isLogged: true });

    await user.type(screen.getByRole('textbox', { name: 'Name' }), 'B');

    expect(onChange.name).toHaveBeenCalledTimes(1);
  });

  it('reports birth date changes', () => {
    const { onChange } = renderPeople({ isLogged: true });

    // userEvent cannot type into a date input under jsdom.
    fireEvent.change(screen.getByLabelText('Birth Date'), {
      target: { value: '2000-01-31' }
    });

    expect(onChange.birthdate).toHaveBeenCalledTimes(1);
  });

  it('saves and closes', async () => {
    const user = userEvent.setup();
    const { onSubmitPeople, onClose } = renderPeople({ isLogged: true });

    await user.click(screen.getByRole('button', { name: 'Save' }));

    expect(onSubmitPeople).toHaveBeenCalledTimes(1);
    expect(onClose).toHaveBeenCalledTimes(1);
  });

  it('logs out and links to the home page', async () => {
    const user = userEvent.setup();
    const { logout } = renderPeople({ isLogged: true });
    const button = screen.getByRole('button', { name: 'Logout' });

    expect(button).toHaveAttribute('href', '/');

    await user.click(button);

    expect(logout).toHaveBeenCalledTimes(1);
  });

  it('shows the location only when a country is known', () => {
    renderPeople({ location: { country: 'Israel', countryCode: 'IL' } });

    expect(screen.getByRole('textbox', { name: 'Location' })).toHaveValue(
      'Israel'
    );
  });

  it('hides the location when no country is known', () => {
    renderPeople();

    expect(
      screen.queryByRole('textbox', { name: 'Location' })
    ).not.toBeInTheDocument();
  });

  describe('deleting the account', () => {
    afterEach(() => {
      jest.restoreAllMocks();
    });

    it('deletes only after the confirmation text is typed', async () => {
      const user = userEvent.setup();
      const { onDeleteAccount } = renderPeople({ isLogged: true });

      const dialog = await openDeleteDialog(user);
      const confirm = within(dialog).getByRole('button', {
        name: 'Delete this account'
      });
      expect(confirm).toBeDisabled();

      // The confirmation TextField has no id, so its label names no input.
      expect(
        within(dialog).getByText('To confirm, type "delete-account".')
      ).toBeInTheDocument();
      const input = within(dialog).getByRole('textbox');
      await user.type(input, 'delete');
      expect(confirm).toBeDisabled();
      await user.type(input, '-account');
      expect(confirm).toBeEnabled();
      await user.click(confirm);

      expect(onDeleteAccount).toHaveBeenCalledTimes(1);
    });

    it('shows progress instead of the buttons while deleting', async () => {
      const user = userEvent.setup();
      const { onDeleteAccount } = renderPeople({ isLogged: true });
      onDeleteAccount.mockReturnValue(new Promise(() => {}));

      const dialog = await openDeleteDialog(user);
      await user.type(within(dialog).getByRole('textbox'), 'delete-account');
      await user.click(
        within(dialog).getByRole('button', { name: 'Delete this account' })
      );

      expect(within(dialog).getByRole('progressbar')).toBeInTheDocument();
      expect(
        within(dialog).queryByRole('button', { name: 'Cancel' })
      ).not.toBeInTheDocument();
    });

    it('shows an error when deleting fails', async () => {
      // A failed deletion is logged; keep the test output quiet.
      jest.spyOn(console, 'error').mockImplementation(() => {});
      const user = userEvent.setup();
      const { onDeleteAccount } = renderPeople({ isLogged: true });
      onDeleteAccount.mockRejectedValue(new Error('network'));

      const dialog = await openDeleteDialog(user);
      await user.type(within(dialog).getByRole('textbox'), 'delete-account');
      await user.click(
        within(dialog).getByRole('button', { name: 'Delete this account' })
      );

      expect(
        await within(dialog).findByText(
          'An error ocurs during Account deletion. please try it again.'
        )
      ).toBeInTheDocument();
    });

    it('closes the dialog on cancel without deleting', async () => {
      const user = userEvent.setup();
      const { onDeleteAccount } = renderPeople({ isLogged: true });

      const dialog = await openDeleteDialog(user);
      await user.click(within(dialog).getByRole('button', { name: 'Cancel' }));

      await waitFor(() => expect(dialog).not.toBeInTheDocument());
      expect(onDeleteAccount).not.toHaveBeenCalled();
    });
  });
});

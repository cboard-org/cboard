import React from 'react';
import { render, screen } from '@testing-library/react';
import userEvent from '@testing-library/user-event';
import { IntlProvider } from 'react-intl';

import FormDialog from './FormDialog';

// src/__mocks__/react-intl.js replaces react-intl in every test.
jest.unmock('react-intl');

function renderFormDialog(props) {
  // withMobileDialog renders nothing until it knows the screen width, and
  // jsdom has no matchMedia to measure it, so pass a desktop width.
  return render(
    <IntlProvider locale="en">
      <FormDialog width="lg" open title="Edit tile" {...props}>
        <label>
          Label
          <input />
        </label>
      </FormDialog>
    </IntlProvider>
  );
}

describe('FormDialog', () => {
  it('shows the title, description, form fields and actions', () => {
    renderFormDialog({ description: 'Change the tile text.' });

    expect(screen.getByRole('dialog')).toBeInTheDocument();
    expect(
      screen.getByRole('heading', { name: 'Edit tile' })
    ).toBeInTheDocument();
    expect(screen.getByText('Change the tile text.')).toBeInTheDocument();
    expect(screen.getByRole('textbox', { name: 'Label' })).toBeInTheDocument();
    expect(screen.getByRole('button', { name: 'Cancel' })).toBeEnabled();
    expect(screen.getByRole('button', { name: 'Save' })).toBeEnabled();
    expect(screen.getByRole('button', { name: 'Save' })).toHaveFocus();
  });

  it('renders nothing while closed', () => {
    renderFormDialog({ open: false });

    expect(screen.queryByRole('dialog')).not.toBeInTheDocument();
  });

  it('calls onClose on Cancel and onSubmit on Save', async () => {
    const user = userEvent.setup();
    const onClose = jest.fn();
    const onSubmit = jest.fn();
    renderFormDialog({ onClose, onSubmit });

    await user.click(screen.getByRole('button', { name: 'Cancel' }));
    expect(onClose).toHaveBeenCalledTimes(1);
    expect(onSubmit).not.toHaveBeenCalled();

    await user.click(screen.getByRole('button', { name: 'Save' }));
    expect(onSubmit).toHaveBeenCalledTimes(1);
  });

  it('calls onClose when Escape is pressed', async () => {
    const user = userEvent.setup();
    const onClose = jest.fn();
    renderFormDialog({ onClose });

    await user.keyboard('{Escape}');
    expect(onClose).toHaveBeenCalledTimes(1);
  });

  it('disables Save when disableSubmit is set', () => {
    renderFormDialog({ disableSubmit: true });

    expect(screen.getByRole('button', { name: 'Save' })).toBeDisabled();
    expect(screen.getByRole('button', { name: 'Cancel' })).toBeEnabled();
  });
});

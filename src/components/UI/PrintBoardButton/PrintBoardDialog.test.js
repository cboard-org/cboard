import React from 'react';
import { render, screen } from '@testing-library/react';
import userEvent from '@testing-library/user-event';
import { IntlProvider } from 'react-intl';

import PrintBoardDialog from './PrintBoardDialog.component';

// src/__mocks__/react-intl.js replaces react-intl in every test.
jest.unmock('react-intl');

function renderPrintBoardDialog(props = {}) {
  return render(
    <IntlProvider locale="en">
      <PrintBoardDialog title="Print my board" open {...props} />
    </IntlProvider>
  );
}

describe('PrintBoardDialog', () => {
  it('renders nothing while closed', () => {
    renderPrintBoardDialog({ open: false });

    expect(screen.queryByRole('dialog')).not.toBeInTheDocument();
  });

  it('shows the title, the explanation and an enabled print button', () => {
    renderPrintBoardDialog();

    expect(screen.getByRole('dialog')).toBeInTheDocument();
    expect(screen.getByText('Print my board')).toBeInTheDocument();
    expect(screen.getByText('Print Board')).toBeInTheDocument();
    expect(
      screen.getByText('Print current board (it can take a while).')
    ).toBeInTheDocument();
    expect(screen.getByRole('button', { name: 'Current Board' })).toBeEnabled();
    expect(screen.queryByRole('progressbar')).not.toBeInTheDocument();
  });

  it('prints the current board when the button is clicked', async () => {
    const user = userEvent.setup();
    const onPrintCurrentBoard = jest.fn();
    renderPrintBoardDialog({ onPrintCurrentBoard });

    await user.click(screen.getByRole('button', { name: 'Current Board' }));

    expect(onPrintCurrentBoard).toHaveBeenCalledTimes(1);
  });

  it('closes when the back button is clicked', async () => {
    const user = userEvent.setup();
    const onClose = jest.fn();
    renderPrintBoardDialog({ onClose });

    await user.click(screen.getByRole('button', { name: 'Go back' }));

    expect(onClose).toHaveBeenCalledTimes(1);
  });

  it('shows a spinner and disables the print button while loading', () => {
    renderPrintBoardDialog({ loading: true });

    expect(screen.getByRole('progressbar')).toBeInTheDocument();
    expect(
      screen.getByRole('button', { name: 'Current Board' })
    ).toBeDisabled();
  });
});

import React from 'react';
import { render, screen } from '@testing-library/react';
import userEvent from '@testing-library/user-event';
import { IntlProvider } from 'react-intl';

import DownloadingLangErrorDialog from './downloadingLangErrorDialog';

// src/__mocks__/react-intl.js replaces react-intl in every test.
jest.unmock('react-intl');

function renderDialog(props = {}) {
  const callbacks = {
    onClose: jest.fn(),
    onDialogAcepted: jest.fn()
  };
  const downloadingLangData = { lang: 'es-ES' };
  render(
    <IntlProvider locale="en">
      <DownloadingLangErrorDialog
        open
        downloadingLangData={downloadingLangData}
        downloadingLangError={{ ttsError: false, langError: true }}
        downloadingLangState={{ firstClick: false, continueOnline: false }}
        {...callbacks}
        {...props}
      />
    </IntlProvider>
  );
  return { ...callbacks, downloadingLangData };
}

describe('DownloadingLangErrorDialog', () => {
  it('exposes the dialog title as its accessible name', () => {
    renderDialog();

    expect(
      screen.getByRole('dialog', { name: 'Download Language' })
    ).toBeInTheDocument();
  });

  it('calls onClose when Escape is pressed', async () => {
    const user = userEvent.setup();
    const { onClose } = renderDialog();

    await user.keyboard('{Escape}');

    expect(onClose).toHaveBeenCalledTimes(1);
  });

  it('does not call onClose on a backdrop click', async () => {
    const user = userEvent.setup();
    const { onClose } = renderDialog();

    // MUI v4 Dialog attaches its backdrop click handler to the scroll
    // container wrapping the role="dialog" paper element.
    await user.click(screen.getByRole('dialog').parentElement);

    expect(onClose).not.toHaveBeenCalled();
  });

  it('calls onClose on Cancel and onDialogAcepted on confirm', async () => {
    const user = userEvent.setup();
    const { onClose, onDialogAcepted, downloadingLangData } = renderDialog();

    await user.click(
      screen.getByRole('button', { name: 'Cancel instalation' })
    );
    expect(onClose).toHaveBeenCalledTimes(1);
    expect(onDialogAcepted).not.toHaveBeenCalled();

    await user.click(screen.getByRole('button', { name: 'Open app' }));
    expect(onDialogAcepted).toHaveBeenCalledTimes(1);
    expect(onDialogAcepted).toHaveBeenCalledWith(downloadingLangData);
  });
});

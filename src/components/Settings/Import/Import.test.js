import React from 'react';
import { act, render, screen } from '@testing-library/react';
import userEvent from '@testing-library/user-event';
import { IntlProvider } from 'react-intl';

import Import from './Import.component';
import { requestCvaPermissions } from '../../../cordova-util';

rs.mock('../../../cordova-util', () => ({
  ...rs.requireActual('../../../cordova-util'),
  requestCvaPermissions: rs.fn()
}));

function renderImport(props) {
  render(
    <IntlProvider locale="en">
      <Import onImportClick={rs.fn()} onClose={rs.fn()} {...props} />
    </IntlProvider>
  );
}

function getFileInput() {
  return screen.getByLabelText('Choose file');
}

describe('Import', () => {
  it('shows the import option with links to the supported formats', () => {
    renderImport();

    expect(screen.getByRole('heading', { name: 'Import' })).toBeInTheDocument();
    const cboardLink = screen.getByRole('link', { name: 'Cboard' });
    expect(cboardLink).toHaveAttribute(
      'href',
      'https://www.cboard.io/help/#HowdoIimportaboardintoCboard'
    );
    const openBoardLink = screen.getByRole('link', { name: 'OpenBoard' });
    expect(openBoardLink).toHaveAttribute(
      'href',
      'https://www.openboardformat.org/'
    );
    // In the Cordova/PWA shell the help pages must not replace the app.
    for (const link of [cboardLink, openBoardLink]) {
      expect(link).toHaveAttribute('target', '_blank');
      expect(link).toHaveAttribute('rel', 'noopener noreferrer');
    }
    expect(screen.getByRole('button', { name: 'Choose file' })).toBeEnabled();
    expect(screen.queryByRole('progressbar')).not.toBeInTheDocument();
  });

  it.each(['{Enter}', ' '])('opens the file picker with %j', async (key) => {
    const user = userEvent.setup();
    renderImport();
    const button = screen.getByRole('button', { name: 'Choose file' });
    const openPicker = rs.fn();
    getFileInput().addEventListener('click', openPicker);

    button.focus();
    await user.keyboard(key);

    expect(openPicker).toHaveBeenCalledTimes(1);
  });

  it('calls onImportClick with the chosen file and shows a spinner until done', async () => {
    const user = userEvent.setup();
    const onImportClick = rs.fn();
    renderImport({ onImportClick });
    const file = new File(['{}'], 'boards.json', {
      type: 'application/json'
    });

    await user.upload(getFileInput(), file);

    expect(onImportClick).toHaveBeenCalledTimes(1);
    const [event, doneCallback] = onImportClick.mock.calls[0];
    expect(event.target.files[0]).toBe(file);
    expect(screen.getByRole('progressbar')).toBeInTheDocument();
    expect(screen.getByRole('button', { name: 'Choose file' })).toBeDisabled();

    act(() => doneCallback());
    expect(getFileInput().value).toBe('');

    expect(screen.queryByRole('progressbar')).not.toBeInTheDocument();
    expect(screen.getByRole('button', { name: 'Choose file' })).toBeEnabled();
  });

  it('calls onClose when the back button is clicked', async () => {
    const user = userEvent.setup();
    const onClose = rs.fn();
    renderImport({ onClose });

    await user.click(screen.getByRole('button', { name: 'Go back' }));

    expect(onClose).toHaveBeenCalledTimes(1);
  });

  it('does not request file permissions outside Cordova', () => {
    renderImport();

    expect(requestCvaPermissions).not.toHaveBeenCalled();
  });

  it('requests file permissions when running in Cordova', () => {
    window.cordova = {};
    try {
      renderImport();
    } finally {
      delete window.cordova;
    }

    expect(requestCvaPermissions).toHaveBeenCalledTimes(1);
  });
});

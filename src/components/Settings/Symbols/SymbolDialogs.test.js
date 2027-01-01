import React from 'react';
import { render, screen } from '@testing-library/react';
import { IntlProvider } from 'react-intl';
import DeleteDialog from './DeleteArasaacDialog';
import DownloadDialog from './DownloadArasaacDialog';
import NoConnectionDialog from './NoConnectionDialog';

function renderDialog(Dialog) {
  render(
    <IntlProvider locale="en">
      <Dialog
        open
        onClose={rs.fn()}
        onDialogAcepted={rs.fn()}
        isDeleting={false}
      />
    </IntlProvider>
  );
}

it.each([
  [DownloadDialog, 'Download ARASAAC Symbols', /offline/],
  [DeleteDialog, 'Delete offline ARASAAC symbols?', /this device/],
  [NoConnectionDialog, 'No internet connection', /Connect to the internet/]
])(
  'labels the %p dialog with its title and explanation',
  (Dialog, name, description) => {
    renderDialog(Dialog);
    expect(screen.getByRole('dialog', { name })).toHaveAccessibleDescription(
      description
    );
  }
);

it('focuses Cancel before deleting the offline symbols', () => {
  renderDialog(DeleteDialog);
  expect(screen.getByRole('button', { name: 'Cancel' })).toHaveFocus();
});

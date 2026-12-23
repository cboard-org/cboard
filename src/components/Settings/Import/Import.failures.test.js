import React from 'react';
import { render, screen, waitFor } from '@testing-library/react';
import userEvent from '@testing-library/user-event';
import { injectIntl, IntlProvider } from 'react-intl';

import { ImportContainer } from './Import.container';
import messages from './Import.messages';

jest.mock('../../../store');
// The PDF font bundle cannot be evaluated under Jest and is not used here.
jest.mock('pdfmake/build/pdfmake', () => ({}));
jest.mock('../../../vfs_fonts', () => ({ pdfMake: { vfs: {} } }));

const IntlImportContainer = injectIntl(ImportContainer);

function renderImport() {
  const showNotification = jest.fn();
  render(
    <IntlProvider locale="en">
      <IntlImportContainer
        boards={[]}
        history={{ goBack: jest.fn() }}
        showNotification={showNotification}
        userData={{}}
      />
    </IntlProvider>
  );
  return { showNotification };
}

async function expectImportReady() {
  await waitFor(() =>
    expect(screen.queryByRole('progressbar')).not.toBeInTheDocument()
  );
  expect(screen.getByRole('button', { name: 'Import' })).not.toHaveAttribute(
    'aria-disabled',
    'true'
  );
}

describe('when the chosen file cannot be imported', () => {
  beforeEach(() => {
    jest.spyOn(window, 'alert').mockImplementation(() => {});
    jest.spyOn(console, 'error').mockImplementation(() => {});
  });

  afterEach(() => {
    jest.restoreAllMocks();
  });

  it('asks for a valid file when the name has no extension', async () => {
    const { showNotification } = renderImport();

    await userEvent.upload(
      screen.getByLabelText('Import'),
      new File(['[]'], 'backup')
    );

    await expectImportReady();
    expect(showNotification).toHaveBeenCalledWith(
      messages.invalidImport.defaultMessage
    );
  });
});

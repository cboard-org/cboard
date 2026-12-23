import React from 'react';
import { render, screen, waitFor } from '@testing-library/react';
import userEvent from '@testing-library/user-event';
import { injectIntl, IntlProvider } from 'react-intl';

import { ImportContainer } from './Import.container';
import {
  cboardImportAdapter,
  obfImportAdapter,
  obzImportAdapter
} from './Import.helpers';
import messages from './Import.messages';

jest.mock('../../../store');
// The PDF font bundle cannot be evaluated under Jest and is not used here.
jest.mock('pdfmake/build/pdfmake', () => ({}));
jest.mock('../../../vfs_fonts', () => ({ pdfMake: { vfs: {} } }));

const IntlImportContainer = injectIntl(ImportContainer);

function failFileReads() {
  const error = new DOMException('Could not read', 'NotReadableError');
  const fail = function () {
    Object.defineProperty(this, 'error', { value: error });
    setTimeout(() => this.onerror?.({ target: this }));
  };
  jest.spyOn(FileReader.prototype, 'readAsText').mockImplementation(fail);
  jest
    .spyOn(FileReader.prototype, 'readAsArrayBuffer')
    .mockImplementation(fail);
  return error;
}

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

  it('reports an error when the device fails to read the file', async () => {
    failFileReads();
    const { showNotification } = renderImport();

    await userEvent.upload(
      screen.getByLabelText('Import'),
      new File(['[]'], 'backup.json')
    );

    await expectImportReady();
    expect(showNotification).toHaveBeenCalledWith(
      messages.errorImport.defaultMessage
    );
  });

  it('reads the same file again when it is chosen after a failure', async () => {
    failFileReads();
    const { showNotification } = renderImport();
    const file = new File(['[]'], 'backup.json');

    await userEvent.upload(screen.getByLabelText('Import'), file);
    await expectImportReady();
    expect(showNotification).toHaveBeenLastCalledWith(
      messages.errorImport.defaultMessage
    );

    FileReader.prototype.readAsText.mockRestore();
    await userEvent.upload(screen.getByLabelText('Import'), file);

    await waitFor(() =>
      expect(showNotification).toHaveBeenLastCalledWith(
        messages.emptyImport.defaultMessage
      )
    );
    await expectImportReady();
  });

  it.each([
    ['json', cboardImportAdapter],
    ['obf', obfImportAdapter],
    ['obz', obzImportAdapter]
  ])('rejects with the read error for a .%s file', async (ext, adapter) => {
    const error = failFileReads();

    await expect(
      adapter(new File(['[]'], `backup.${ext}`), null, [])
    ).rejects.toBe(error);
  });
});

import React from 'react';
import { render, screen, within } from '@testing-library/react';
import userEvent from '@testing-library/user-event';
import { IntlProvider, injectIntl } from 'react-intl';

import { ExportContainer } from './Export.container';
import * as exportHelpers from './Export.helpers';
import { isAndroid, isIOS } from '../../../cordova-util';

// The helpers build and download the files; this test covers which helper the
// container picks and what the user is told afterwards.
rs.mock('./Export.helpers', () => ({
  cboardExportAdapter: rs.fn(),
  openboardExportAdapter: rs.fn(),
  pdfExportAdapter: rs.fn()
}));
// The platform checks read window.cordova and the page protocol.
rs.mock('../../../cordova-util', () => ({
  ...rs.requireActual('../../../cordova-util'),
  isAndroid: rs.fn(),
  isIOS: rs.fn()
}));

const boards = [
  { id: 'root', name: 'Home', tiles: [] },
  { id: 'food', name: 'Food', tiles: [] }
];

const ExportWithIntl = injectIntl(ExportContainer);

function renderExport(props) {
  const showNotification = rs.fn();
  const goBack = rs.fn();
  render(
    <IntlProvider locale="en">
      <ExportWithIntl
        boards={boards}
        activeBoardId="root"
        history={{ goBack }}
        showNotification={showNotification}
        {...props}
      />
    </IntlProvider>
  );
  return { showNotification, goBack };
}

// The single-board and all-boards rows both have an "Export" format select and
// an "Export" button, so scope queries to the row by its title.
function row(title) {
  return screen
    .getAllByRole('listitem')
    .find((item) => within(item).queryByText(title));
}

async function choose(user, container, selectName, optionName) {
  await user.click(within(container).getByRole('button', { name: selectName }));
  await user.click(screen.getByRole('option', { name: optionName }));
}

async function exportSingle(user, boardName, format) {
  const single = row('Export a single board');
  await choose(user, single, /^Boards/, boardName);
  await choose(user, single, /^Export\s/, format);
  await user.click(within(single).getByRole('button', { name: 'Export' }));
}

async function exportAll(user, format) {
  const all = row('Export All Boards');
  await choose(user, all, /^Export\s/, format);
  await user.click(within(all).getByRole('button', { name: 'Export' }));
}

async function setFontSize(user, size) {
  await choose(user, document.body, /^Font size/, size);
}

describe('ExportContainer', () => {
  let user;

  beforeEach(() => {
    isAndroid.mockReturnValue(false);
    isIOS.mockReturnValue(false);
    user = userEvent.setup();
  });

  afterEach(() => {
    // Put back the console.error silenced by the failure tests.
    rs.restoreAllMocks();
  });

  describe('OpenBoard', () => {
    it('exports all boards with intl as the second argument', async () => {
      renderExport();

      await exportAll(user, 'OpenBoard');

      expect(exportHelpers.openboardExportAdapter).toHaveBeenCalledTimes(1);
      expect(exportHelpers.openboardExportAdapter).toHaveBeenCalledWith(
        boards,
        expect.objectContaining({
          locale: 'en',
          formatMessage: expect.any(Function)
        })
      );
    });

    it('exports a single board with intl as the second argument', async () => {
      renderExport();

      await exportSingle(user, 'Food', 'OpenBoard');

      expect(exportHelpers.openboardExportAdapter).toHaveBeenCalledTimes(1);
      expect(exportHelpers.openboardExportAdapter).toHaveBeenCalledWith(
        boards[1],
        expect.objectContaining({
          locale: 'en',
          formatMessage: expect.any(Function)
        })
      );
    });
  });

  describe('Cboard', () => {
    it('exports all boards', async () => {
      renderExport();

      await exportAll(user, 'Cboard');

      expect(exportHelpers.cboardExportAdapter).toHaveBeenCalledTimes(1);
      expect(exportHelpers.cboardExportAdapter).toHaveBeenCalledWith(
        boards,
        '',
        expect.objectContaining({ locale: expect.any(String) })
      );
    });

    it('passes the chosen board alongside all boards', async () => {
      renderExport();

      await exportSingle(user, 'Food', 'Cboard');

      expect(exportHelpers.cboardExportAdapter).toHaveBeenCalledTimes(1);
      expect(exportHelpers.cboardExportAdapter).toHaveBeenCalledWith(
        boards,
        boards[1],
        expect.objectContaining({ locale: expect.any(String) })
      );
    });
  });

  describe('PDF', () => {
    it('exports only the active board when exporting all boards', async () => {
      renderExport({ activeBoardId: 'food' });

      await exportAll(user, 'PDF');

      expect(exportHelpers.pdfExportAdapter).toHaveBeenCalledTimes(1);
      expect(exportHelpers.pdfExportAdapter).toHaveBeenCalledWith(
        [boards[1]],
        12,
        expect.objectContaining({ locale: 'en' })
      );
    });

    it('exports the chosen board with the chosen font size', async () => {
      renderExport();

      await setFontSize(user, 'Large');
      await exportSingle(user, 'Food', 'PDF');

      expect(exportHelpers.pdfExportAdapter).toHaveBeenCalledWith(
        [boards[1]],
        16,
        expect.objectContaining({ locale: 'en' })
      );
    });

    it('exports PicseePal PDFs with the PicseePal flag set', async () => {
      renderExport({ activeBoardId: 'food' });

      await exportAll(user, 'PicseePal PDF');
      await exportSingle(user, 'Home', 'PicseePal PDF');

      expect(exportHelpers.pdfExportAdapter).toHaveBeenNthCalledWith(
        1,
        [boards[1]],
        12,
        expect.objectContaining({ locale: 'en' }),
        true
      );
      expect(exportHelpers.pdfExportAdapter).toHaveBeenNthCalledWith(
        2,
        [boards[0]],
        12,
        expect.objectContaining({ locale: 'en' }),
        true
      );
    });
  });

  describe('notifications', () => {
    it('tells the user the board was downloaded and re-enables the export', async () => {
      const { showNotification } = renderExport();

      await exportAll(user, 'Cboard');

      expect(showNotification).toHaveBeenCalledTimes(1);
      expect(showNotification).toHaveBeenCalledWith(
        'Your board(s) was downloaded'
      );
      expect(screen.queryByRole('progressbar')).not.toBeInTheDocument();
      expect(
        within(row('Export All Boards')).getByRole('button', { name: 'Export' })
      ).toBeEnabled();
    });

    it('points Android users to the downloads folder', async () => {
      isAndroid.mockReturnValue(true);
      const { showNotification } = renderExport();

      await exportAll(user, 'Cboard');

      expect(showNotification).toHaveBeenCalledWith(
        'Your board was downloaded. Find your file under the downloads folder'
      );
    });

    it('points iOS users to the "On My device" folder', async () => {
      isIOS.mockReturnValue(true);
      const { showNotification } = renderExport();

      await exportAll(user, 'Cboard');

      expect(showNotification).toHaveBeenCalledWith(
        'Your board was downloaded. Find your file under "On My device" folder'
      );
    });

    it('tells the user when the export fails', async () => {
      rs.spyOn(console, 'error').mockImplementation(() => {});
      // A reason that is not a fetch failure must not read as "no connection".
      exportHelpers.cboardExportAdapter.mockRejectedValueOnce({
        reason: { message: 'zip failed' }
      });
      const { showNotification } = renderExport();

      await exportAll(user, 'Cboard');

      expect(showNotification).toHaveBeenCalledTimes(1);
      expect(showNotification).toHaveBeenCalledWith(
        'Oops..Something went wrong. Please try again'
      );
      expect(
        within(row('Export All Boards')).getByRole('button', { name: 'Export' })
      ).toBeEnabled();
    });

    it('tells the user when the export fails with a plain error', async () => {
      rs.spyOn(console, 'error').mockImplementation(() => {});
      // A failed fetch() rejects with a plain TypeError, with no reason.
      exportHelpers.cboardExportAdapter.mockRejectedValueOnce(
        new TypeError('Failed to fetch')
      );
      const { showNotification } = renderExport();

      await exportAll(user, 'Cboard');

      expect(showNotification).toHaveBeenCalledWith(
        'Oops..Something went wrong. Please try again'
      );
      expect(
        within(row('Export All Boards')).getByRole('button', { name: 'Export' })
      ).toBeEnabled();
    });

    it('asks for a connection when the download could not be fetched', async () => {
      rs.spyOn(console, 'error').mockImplementation(() => {});
      exportHelpers.pdfExportAdapter.mockRejectedValueOnce({
        reason: { message: 'Failed to fetch font' }
      });
      const { showNotification } = renderExport();

      await exportAll(user, 'PDF');

      expect(showNotification).toHaveBeenCalledTimes(1);
      expect(showNotification).toHaveBeenCalledWith(
        'Need internet connection to download the PDF.'
      );
    });
  });

  it('goes back when the back button is clicked', async () => {
    const { goBack } = renderExport();

    await user.click(screen.getByRole('button', { name: 'Go back' }));

    expect(goBack).toHaveBeenCalledTimes(1);
  });
});

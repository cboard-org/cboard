import React from 'react';
import { act, render, screen } from '@testing-library/react';
import userEvent from '@testing-library/user-event';
import { IntlProvider, injectIntl } from 'react-intl';

import Export from './Export.component';

const ExportWithIntl = injectIntl(Export);

const boards = [
  { id: 'home', name: 'Home' },
  { id: 'food', nameKey: 'cboard.symbol.food' },
  { id: 'secret', name: 'Secret', hidden: true }
];

function renderExport(props) {
  render(
    <IntlProvider locale="en" messages={{ 'cboard.symbol.food': 'Food' }}>
      <ExportWithIntl onExportClick={rs.fn()} boards={boards} {...props} />
    </IntlProvider>
  );
}

// The single-board and all-boards sections each have an "Export" button, in
// that order; the format selects are named "Format" plus their value.
function getExportButtons() {
  const [single, all] = screen.getAllByRole('button', { name: 'Export' });
  return { single, all };
}

async function choose(user, select, optionName) {
  await user.click(select);
  await user.click(screen.getByRole('option', { name: optionName }));
}

function getBoardSelect() {
  return screen.getByRole('button', { name: /^Board/ });
}

function getFormatSelects() {
  const [single, all] = screen.getAllByRole('button', { name: /^Format/ });
  return { single, all };
}

describe('Export', () => {
  it('calls onClose when the back button is clicked', async () => {
    const user = userEvent.setup();
    const onClose = rs.fn();
    renderExport({ onClose });

    await user.click(screen.getByRole('button', { name: 'Go back' }));

    expect(onClose).toHaveBeenCalledTimes(1);
  });

  it('identifies each export section with a heading', () => {
    renderExport();

    for (const name of [
      'Export a single board',
      'Export all boards',
      'PDF settings'
    ]) {
      expect(
        screen.getByRole('heading', { name, level: 2 })
      ).toBeInTheDocument();
    }
  });

  it('disables both export buttons until a choice is made', () => {
    renderExport();

    const { single, all } = getExportButtons();
    expect(single).toBeDisabled();
    expect(all).toBeDisabled();
  });

  it('lists only the visible boards, translating name keys', async () => {
    const user = userEvent.setup();
    renderExport();

    await user.click(getBoardSelect());

    const options = screen.getAllByRole('option');
    expect(options.map((option) => option.textContent)).toEqual([
      'Home',
      'Food'
    ]);
  });

  it('offers the same four formats in both sections', async () => {
    const user = userEvent.setup();
    renderExport();

    const { single, all } = getFormatSelects();
    for (const select of [single, all]) {
      await user.click(select);
      const options = screen.getAllByRole('option');
      expect(options.map((option) => option.textContent)).toEqual([
        'Cboard',
        'OpenBoard',
        'PDF',
        'PicseePal PDF'
      ]);
      await user.keyboard('{Escape}');
    }
  });

  it('links to the Cboard and OpenBoard help pages', () => {
    renderExport();

    const cboardLinks = screen.getAllByRole('link', { name: 'Cboard' });
    const openBoardLinks = screen.getAllByRole('link', { name: 'OpenBoard' });
    expect(cboardLinks).toHaveLength(2);
    expect(openBoardLinks).toHaveLength(2);
    cboardLinks.forEach((link) =>
      expect(link).toHaveAttribute(
        'href',
        'https://www.cboard.io/help/#HowdoIimportaboardintoCboard'
      )
    );
    openBoardLinks.forEach((link) =>
      expect(link).toHaveAttribute('href', 'https://www.openboardformat.org/')
    );
  });

  it('keeps the single export disabled until both a board and a format are chosen', async () => {
    const user = userEvent.setup();
    renderExport();

    await choose(user, getBoardSelect(), 'Home');
    expect(getExportButtons().single).toBeDisabled();

    await choose(user, getFormatSelects().single, 'PDF');

    expect(getExportButtons().single).toBeEnabled();
  });

  it('keeps the single export disabled when only a format is chosen', async () => {
    const user = userEvent.setup();
    renderExport();

    await choose(user, getFormatSelects().single, 'PDF');

    expect(getExportButtons().single).toBeDisabled();
  });

  it('exports the chosen board in the chosen format, showing a spinner until done', async () => {
    const user = userEvent.setup();
    const onExportClick = rs.fn();
    renderExport({ onExportClick });

    await choose(user, getBoardSelect(), 'Home');
    await choose(user, getFormatSelects().single, 'PDF');
    await user.click(getExportButtons().single);

    expect(onExportClick).toHaveBeenCalledTimes(1);
    expect(onExportClick).toHaveBeenCalledWith(
      'pdf',
      boards[0],
      12,
      expect.any(Function)
    );
    expect(screen.getByRole('progressbar')).toBeInTheDocument();
    expect(screen.getAllByRole('button', { name: 'Export' })).toHaveLength(1);

    const doneCallback = onExportClick.mock.calls[0][3];
    act(() => doneCallback());

    expect(screen.queryByRole('progressbar')).not.toBeInTheDocument();
    expect(getExportButtons().single).toBeEnabled();
  });

  it('exports all boards in the chosen format, showing a spinner until done', async () => {
    const user = userEvent.setup();
    const onExportClick = rs.fn();
    renderExport({ onExportClick });

    await choose(user, getFormatSelects().all, 'Cboard');
    expect(getExportButtons().all).toBeEnabled();

    await user.click(getExportButtons().all);

    expect(onExportClick).toHaveBeenCalledTimes(1);
    expect(onExportClick).toHaveBeenCalledWith(
      'cboard',
      '',
      12,
      expect.any(Function)
    );
    expect(screen.getByRole('progressbar')).toBeInTheDocument();

    const doneCallback = onExportClick.mock.calls[0][3];
    act(() => doneCallback());

    expect(screen.queryByRole('progressbar')).not.toBeInTheDocument();
    expect(getExportButtons().all).toBeEnabled();
  });

  it('passes the chosen PDF font size to the export', async () => {
    const user = userEvent.setup();
    const onExportClick = rs.fn();
    renderExport({ onExportClick });

    await choose(
      user,
      screen.getByRole('button', { name: 'Font size Medium' }),
      'Large'
    );

    await choose(user, getFormatSelects().all, 'PDF');
    await user.click(getExportButtons().all);

    expect(onExportClick).toHaveBeenCalledWith(
      'pdf',
      '',
      16,
      expect.any(Function)
    );
  });

  it('keeps the format chosen in each section separate', async () => {
    const user = userEvent.setup();
    const onExportClick = rs.fn();
    renderExport({ onExportClick });

    await choose(user, getBoardSelect(), 'Home');
    await choose(user, getFormatSelects().single, 'OpenBoard');
    await choose(user, getFormatSelects().all, 'PDF');

    await user.click(getExportButtons().single);
    act(() => onExportClick.mock.calls[0][3]());
    await user.click(getExportButtons().all);

    expect(onExportClick.mock.calls.map((call) => call.slice(0, 2))).toEqual([
      ['openboard', boards[0]],
      ['pdf', '']
    ]);
  });
});

import React, { useState } from 'react';
import { act, render, screen, waitFor } from '@testing-library/react';
import userEvent from '@testing-library/user-event';
import { IntlProvider } from 'react-intl';

import { tiles, toOrder } from '../../../../__test__/support/gridDrawings';
import { resizeTile } from '../../../FixedGrid/editing';
import EditToolbar from '..';

rs.mock(
  '../../../PremiumFeature',
  () =>
    ({ children }) =>
      children
);

const makeBoard = (items, rows, props) => ({
  id: 'board',
  isFixed: true,
  tiles: tiles(items),
  grid: { rows: rows.length, columns: rows[0].length, order: toOrder(rows) },
  ...props
});
// A is next to B, and has two free rows below.
const board = makeBoard('A B', ['AB.', '...', '...']);

let onTileResize;
let update;

// Saves sizes as Board.container does.
function Toolbar(initialProps) {
  const [props, setProps] = useState(initialProps);
  update = (changes) => act(() => setProps({ ...props, ...changes }));
  onTileResize.mockImplementation((id, size) =>
    setProps({ ...props, board: resizeTile(props.board, id, size) })
  );
  return (
    <IntlProvider locale="en">
      <EditToolbar
        isSelecting
        copiedTiles={[]}
        selectedItemsCount={props.selectedTileIds.length}
        onTileResize={onTileResize}
        {...props}
      />
    </IntlProvider>
  );
}
const renderToolbar = (props) =>
  render(<Toolbar board={board} selectedTileIds={['A']} {...props} />);

const button = (name) => screen.getByRole('button', { name });
const sizes = () =>
  [...document.querySelectorAll('[aria-live]')].map((e) => e.textContent);
const openPopover = async (props) => {
  const user = userEvent.setup();
  renderToolbar(props);
  await user.click(button('Tile size'));
  return user;
};
// It leaves the page after a transition.
const waitUntilClosed = () =>
  waitFor(() => expect(screen.queryByRole('dialog')).toBeNull());

const OFF_BOARD = 'There is no more room on the board.';
const OCCUPIED =
  'Another tile is in the way. Move it or make it smaller first.';
const SMALLEST = 'This is the smallest size.';

beforeEach(() => {
  onTileResize = rs.fn();
});

describe('Tile size button', () => {
  const fullBoard = makeBoard('A B C', ['AB']);

  it.each([
    ['one tile of page 1', {}, true],
    ['no tile', { selectedTileIds: [] }, false],
    ['two tiles', { selectedTileIds: ['A', 'B'] }, false],
    ['a tile of page 2', { board: fullBoard, selectedTileIds: ['C'] }, false]
  ])('with %s selected', (_, props, isEnabled) => {
    renderToolbar(props);

    expect(button('Tile size').disabled).toBe(!isEnabled);
  });

  it.each([
    ['on a board that is not fixed', { board: { ...board, isFixed: false } }],
    ['outside edit mode', { isSelecting: false }]
  ])('is not there %s', (_, props) => {
    renderToolbar(props);

    expect(screen.queryByRole('button', { name: 'Tile size' })).toBeNull();
  });
});

describe('Tile size controls', () => {
  it('changes one side by one cell and announces the new size', async () => {
    const user = await openPopover();
    expect(screen.getByRole('dialog', { name: 'Tile size' })).toBeVisible();
    expect(sizes()).toEqual(['Width 1', 'Height 1']);

    await user.click(button('Make taller'));
    await user.click(button('Make taller'));
    await user.click(button('Make shorter'));

    expect(onTileResize.mock.calls).toEqual([
      ['A', { rowSpan: 2, colSpan: 1 }],
      ['A', { rowSpan: 3, colSpan: 1 }],
      ['A', { rowSpan: 2, colSpan: 1 }]
    ]);
    expect(sizes()).toEqual(['Width 1', 'Height 2']);
    expect(button('Make shorter')).not.toHaveAttribute('aria-describedby');
  });

  it('starts from the size on screen', async () => {
    const user = await openPopover({
      board: makeBoard('A9x9 B', ['A.B', '...'])
    });
    expect(sizes()).toEqual(['Width 2', 'Height 2']);

    await user.click(button('Make narrower'));

    expect(onTileResize).toHaveBeenCalledWith('A', { rowSpan: 2, colSpan: 1 });
  });

  it('explains why a button does nothing', async () => {
    const user = await openPopover({ board: makeBoard('A B', ['AB']) });

    const reasons = {
      'Make narrower': SMALLEST,
      'Make wider': OCCUPIED,
      'Make shorter': SMALLEST,
      'Make taller': OFF_BOARD
    };
    for (const [name, reason] of Object.entries(reasons)) {
      expect(button(name)).toHaveAttribute('aria-disabled', 'true');
      expect(button(name)).toHaveAccessibleDescription(reason);
      await user.click(button(name));
    }
    screen.getAllByText(SMALLEST).forEach((note) => expect(note).toBeVisible());
    expect(screen.getByText(OCCUPIED)).toBeVisible();
    expect(screen.getByText(OFF_BOARD)).toBeVisible();
    expect(onTileResize).not.toHaveBeenCalled();
  });

  it('keeps the focus on a button that stops working', async () => {
    const user = await openPopover();
    button('Make taller').focus();

    await user.keyboard('{Enter}{Enter}{Enter}');

    expect(onTileResize).toHaveBeenCalledTimes(2);
    expect(button('Make taller')).toHaveFocus();
    expect(button('Make taller')).toHaveAccessibleDescription(OFF_BOARD);
  });

  it('waits for a save without losing the focus', async () => {
    const user = await openPopover();
    button('Make taller').focus();

    update({ isSaving: true });
    expect(button('Make taller')).toHaveAccessibleDescription('Saving…');
    await user.keyboard('{Enter}');
    expect(onTileResize).not.toHaveBeenCalled();

    update({ isSaving: false });
    expect(button('Make taller')).toHaveFocus();
    await user.keyboard('{Enter}');
    expect(onTileResize).toHaveBeenCalledTimes(1);
  });

  it.each([
    ['another tile is selected', { selectedTileIds: ['B'] }],
    ['two tiles are selected', { selectedTileIds: ['A', 'B'] }],
    ['edit mode ends', { isSelecting: false }],
    ['the board stops being fixed', { board: { ...board, isFixed: false } }],
    ['another board opens', { board: { ...board, id: 'other' } }]
  ])('closes when %s, and stays closed', async (_, change) => {
    await openPopover();

    update(change);
    await waitUntilClosed();

    update({ board, isSelecting: true, selectedTileIds: ['A'] });
    expect(screen.queryByRole('dialog')).toBeNull();
  });

  it('gives the focus back when Escape closes it', async () => {
    const user = await openPopover();

    await user.keyboard('{Escape}');

    await waitUntilClosed();
    expect(button('Tile size')).toHaveFocus();
  });
});

import React from 'react';
import { render, fireEvent } from '@testing-library/react';
import { DndProvider } from 'react-dnd';
import { TouchBackend } from 'react-dnd-touch-backend';
import Dialog from '@material-ui/core/Dialog';

import Grid from '../Grid';

const items = [{ id: 'a' }, { id: 'b' }];

const renderItem = (item) => (
  <button className="Tile">
    <div className="Symbol">{item.id}</div>
  </button>
);

const makeBoard = (order) => (
  <DndProvider backend={TouchBackend}>
    <Grid
      columns={2}
      rows={2}
      items={items}
      order={order}
      renderItem={renderItem}
    />
  </DndProvider>
);

const pressArrow = (target, code, init) =>
  fireEvent.keyDown(target, { code, ...init });

const focusedTile = () => document.activeElement.textContent;

describe('FixedGrid arrow keys', () => {
  it('moves focus between tiles and wraps around', () => {
    render(
      makeBoard([
        ['a', 'b'],
        [null, null]
      ])
    );

    pressArrow(document.body, 'ArrowRight');
    expect(focusedTile()).toBe('a');
    pressArrow(document.activeElement, 'ArrowRight');
    expect(focusedTile()).toBe('b');
    pressArrow(document.activeElement, 'ArrowRight');
    expect(focusedTile()).toBe('a');
  });

  it.each([
    [
      'row',
      'ArrowRight',
      [
        [null, null],
        ['a', 'b']
      ],
      [['a', 'b'], []]
    ],
    [
      'column',
      'ArrowDown',
      [
        [null, 'a'],
        [null, 'b']
      ],
      [['a'], ['b']]
    ]
  ])('does not overflow on an empty %s', (_, code, emptied, filled) => {
    // The focus position outlives the board, so park it at 0-0 first
    const { container, rerender } = render(makeBoard(filled));
    pressArrow(document.body, code);

    rerender(makeBoard(emptied));

    expect(() => pressArrow(container.firstChild, code)).not.toThrow();
  });

  const board = makeBoard([
    ['a', 'b'],
    [null, null]
  ]);

  it.each([
    ['in a text field', <input />, {}],
    ['in an open dialog', <Dialog open>text</Dialog>, {}],
    ['with a modifier held', <span />, { altKey: true }]
  ])('leaves arrow keys alone %s', (_, extra, init) => {
    render(
      <>
        {board}
        {extra}
      </>
    );
    const target =
      document.querySelector('[role="dialog"]') ||
      document.querySelector('input') ||
      document.body;

    // fireEvent returns false when the default action was prevented
    expect(pressArrow(target, 'ArrowRight', init)).toBe(true);
    expect(document.activeElement.className).not.toBe('Tile');
  });

  it('still navigates when a closed dialog stays mounted', () => {
    render(
      <>
        {board}
        <Dialog open={false} keepMounted>
          text
        </Dialog>
      </>
    );

    expect(pressArrow(document.body, 'ArrowRight')).toBe(false);
    expect(focusedTile()).toBe('a');
  });
});

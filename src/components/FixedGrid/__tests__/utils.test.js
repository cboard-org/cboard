import { moveOrderItem, getNewOrder, getTilesListForNewOrder } from '../utils';

const tiles = (...ids) => ids.map((id) => ({ id }));

describe('moveOrderItem', () => {
  it('swaps the moved tile with the tile at the target cell', () => {
    const order = [
      ['a', 'b'],
      ['c', 'd']
    ];

    expect(moveOrderItem('a', { row: 1, column: 1 }, order)).toEqual([
      ['d', 'b'],
      ['c', 'a']
    ]);
    expect(order).toEqual([
      ['a', 'b'],
      ['c', 'd']
    ]);
  });

  it('moves a tile into an empty cell', () => {
    expect(moveOrderItem('a', { row: 0, column: 1 }, [['a', null]])).toEqual([
      [null, 'a']
    ]);
  });
});

describe('getNewOrder', () => {
  it('keeps saved positions and puts unplaced tiles in the first free cells', () => {
    const order = [
      [null, 'b'],
      ['a', null]
    ];

    expect(
      getNewOrder({
        rows: 2,
        columns: 2,
        order,
        items: tiles('a', 'b', 'c', 'd')
      })
    ).toEqual([
      ['c', 'b'],
      ['a', 'd']
    ]);
  });

  it('re-places tiles whose saved cell is outside a smaller grid', () => {
    const order = [['a', 'b', 'c']];

    expect(
      getNewOrder({ rows: 2, columns: 2, order, items: tiles('a', 'b', 'c') })
    ).toEqual([
      ['a', 'b'],
      ['c', undefined]
    ]);
  });

  it('ignores saved ids that have no tile', () => {
    const order = [['gone', 'a']];

    expect(
      getNewOrder({ rows: 1, columns: 2, order, items: tiles('a', 'b') })
    ).toEqual([['b', 'a']]);
  });
});

describe('getTilesListForNewOrder', () => {
  it('lists tiles in grid order, filling empty cells with unplaced tiles', () => {
    const order = [
      ['b', null],
      ['a', null]
    ];

    expect(
      getTilesListForNewOrder({ tileItems: tiles('a', 'b', 'c', 'd'), order })
    ).toEqual(tiles('b', 'c', 'a', 'd'));
  });

  it('keeps tiles that do not fit on the first page', () => {
    const order = [['b', 'a']];

    expect(
      getTilesListForNewOrder({
        tileItems: tiles('a', 'b', 'c', 'd', 'e'),
        order
      })
    ).toEqual(tiles('b', 'a', 'c', 'd', 'e'));
  });
});

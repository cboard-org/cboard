import { getNewOrder } from '../utils';

const tiles = (...ids) => ids.map((id) => ({ id }));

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

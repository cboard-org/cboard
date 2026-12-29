import { sortGrid } from '../utils';

const tiles = (...ids) => ids.map((id) => ({ id }));
const getSortedIds = (options) =>
  sortGrid(options).map((row) => row.map((tile) => tile?.id));

describe('sortGrid', () => {
  it('keeps saved positions and puts unplaced tiles in the first free cells', () => {
    const order = [
      [null, 'b'],
      ['a', null]
    ];

    expect(
      getSortedIds({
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
      getSortedIds({ rows: 2, columns: 2, order, items: tiles('a', 'b', 'c') })
    ).toEqual([
      ['a', 'b'],
      ['c', undefined]
    ]);
  });

  it('ignores saved ids that have no tile', () => {
    const order = [['gone', 'a']];

    expect(
      getSortedIds({ rows: 1, columns: 2, order, items: tiles('a', 'b') })
    ).toEqual([['b', 'a']]);
  });
});

import { chunk } from 'lodash';
import {
  sortGrid,
  moveOrderItem,
  getPagedGrid,
  chunkGridRows,
  materializeOrder,
  normalizeBoardOrder,
  addOrderRowPerPage,
  removeOrderRowPerPage,
  addOrderColumn,
  removeOrderColumn,
  insertTileIdInOrder
} from '../utils';

const tile = (id) => ({ id, label: `label-${id}` });
const tiles = (...ids) => ids.map(tile);
const idsOf = (grid) =>
  grid.map((row) => row.map((cell) => (cell ? cell.id : null)));

describe('FixedGrid pages', () => {
  // Boards saved with the previous layout: tiles were cut into pages by list
  // position, and the same order was applied to every page.
  describe('layout of already saved boards', () => {
    const previousLayout = ({ rows, columns, order, items }) =>
      chunk(items, rows * columns).map((pageItems) =>
        idsOf(sortGrid({ columns, rows, order, items: pageItems }))
      );
    const currentLayout = (board) =>
      chunkGridRows(getPagedGrid(board), board.rows).map(idsOf);

    it.each([
      [
        'a full page',
        [
          ['a', 'b'],
          ['c', 'd']
        ],
        ['a', 'b', 'c', 'd']
      ],
      [
        'empty cells',
        [
          ['a', null],
          [null, 'b']
        ],
        ['a', 'b']
      ],
      ['no order', [], ['a', 'b', 'c', 'd', 'e']],
      [
        'more tiles than one page',
        [
          ['b', 'a'],
          ['d', 'c']
        ],
        ['a', 'b', 'c', 'd', 'e', 'f']
      ]
    ])('does not change with %s', (_, order, ids) => {
      const board = { rows: 2, columns: 2, order, items: tiles(...ids) };
      expect(currentLayout(board)).toEqual(previousLayout(board));
    });

    it.todo('does not change page 1 when its order has tiles of page 2');
  });

  describe('getPagedGrid', () => {
    it('positions a single full page exactly like sortGrid', () => {
      const order = [
        ['a', 'b'],
        ['c', 'd']
      ];
      const items = tiles('a', 'b', 'c', 'd');

      const grid = getPagedGrid({ columns: 2, rows: 2, order, items });

      expect(idsOf(grid)).toEqual([
        ['a', 'b'],
        ['c', 'd']
      ]);
    });

    it('grows the grid to a multiple of rows that holds every item', () => {
      const order = [
        ['a', 'b'],
        ['c', 'd']
      ];
      const items = tiles('a', 'b', 'c', 'd', 'e', 'f', 'g', 'h', 'i', 'j');

      const grid = getPagedGrid({ columns: 2, rows: 2, order, items });

      // 10 items / 2 cols = 5 rows -> rounded up to 6 (multiple of rows=2).
      expect(idsOf(grid)).toEqual([
        ['a', 'b'],
        ['c', 'd'],
        ['e', 'f'],
        ['g', 'h'],
        ['i', 'j'],
        [null, null]
      ]);
    });

    it('keeps ordered tiles in place and backfills orphans row-major', () => {
      // `e` is an orphan; it must fill the first hole (0,1), not a tile slot.
      const order = [
        ['a', null],
        ['c', 'd']
      ];
      const items = tiles('a', 'c', 'd', 'e', 'f', 'g');

      const grid = getPagedGrid({ columns: 2, rows: 2, order, items });

      expect(idsOf(grid)).toEqual([
        ['a', 'e'],
        ['c', 'd'],
        ['f', 'g'],
        [null, null]
      ]);
    });

    it('honors order positions on rows beyond the first page (tall order)', () => {
      // A genuine multi-page order: `e`/`f` live on page 1 by position.
      const order = [
        ['a', 'b'],
        ['c', 'd'],
        ['e', 'f'],
        [null, null]
      ];
      const items = tiles('a', 'b', 'c', 'd', 'e', 'f');

      const grid = getPagedGrid({ columns: 2, rows: 2, order, items });

      expect(idsOf(grid)).toEqual([
        ['a', 'b'],
        ['c', 'd'],
        ['e', 'f'],
        [null, null]
      ]);
    });

    it('returns an empty rows x columns grid when there is nothing to place', () => {
      const grid = getPagedGrid({ columns: 3, rows: 2, order: [], items: [] });

      expect(idsOf(grid)).toEqual([
        [null, null, null],
        [null, null, null]
      ]);
    });
  });

  describe('materializeOrder', () => {
    it('pins overflow tiles to real positions on a tall order', () => {
      // Single-page order + overflow tiles -> tall order with every tile placed.
      const order = [
        ['a', 'b'],
        ['c', 'd']
      ];
      const tileItems = tiles('a', 'b', 'c', 'd', 'e', 'f');

      const tall = materializeOrder({
        columns: 2,
        rows: 2,
        order,
        tiles: tileItems
      });

      expect(tall).toEqual([
        ['a', 'b'],
        ['c', 'd'],
        ['e', 'f'],
        [null, null]
      ]);
    });

    it('preserves holes and reproduces the visible layout 1:1', () => {
      const order = [
        ['a', null],
        ['c', 'd']
      ];
      const tileItems = tiles('a', 'c', 'd');

      const tall = materializeOrder({
        columns: 2,
        rows: 2,
        order,
        tiles: tileItems
      });

      expect(tall).toEqual([
        ['a', null],
        ['c', 'd']
      ]);
    });

    it('lets a drop on page 2 land on a real cell after materializing', () => {
      // Board persisted single-page, tile `e` overflowed onto page 1.
      const order = [
        ['a', 'b'],
        ['c', 'd']
      ];
      const tileItems = tiles('a', 'b', 'c', 'd', 'e');

      const tall = materializeOrder({
        columns: 2,
        rows: 2,
        order,
        tiles: tileItems
      });

      // `e` overflowed to page 1 cell (2,0). Drag `a` (page 0) onto it: `a` and
      // `e` swap across pages.
      const newOrder = moveOrderItem('a', { row: 2, column: 0 }, tall);

      expect(newOrder).toEqual([
        ['e', 'b'],
        ['c', 'd'],
        ['a', null],
        [null, null]
      ]);
    });
  });

  describe('chunkGridRows', () => {
    it('splits a tall grid into pages of `rows` rows', () => {
      const grid = [
        ['a', 'b'],
        ['c', 'd'],
        ['e', 'f'],
        [null, null]
      ];

      const pages = chunkGridRows(grid, 2);

      expect(pages).toEqual([
        [
          ['a', 'b'],
          ['c', 'd']
        ],
        [
          ['e', 'f'],
          [null, null]
        ]
      ]);
    });
  });

  describe('normalizeBoardOrder', () => {
    it('returns order and tiles that agree with the rendered layout', () => {
      const order = [
        ['a', 'b'],
        ['c', 'd']
      ];
      const tileItems = tiles('a', 'b', 'c', 'd', 'e');

      const { order: newOrder, tiles: newTiles } = normalizeBoardOrder({
        columns: 2,
        rows: 2,
        order,
        tiles: tileItems
      });

      expect(newOrder).toEqual([
        ['a', 'b'],
        ['c', 'd'],
        ['e', null],
        [null, null]
      ]);
      expect(newTiles.map((t) => t.id)).toEqual(['a', 'b', 'c', 'd', 'e']);
    });

    it('keeps every tile when the order has dropped some cells', () => {
      // `c` and `d` are no longer in order (e.g. a row was removed); they must
      // survive as reflowed orphans, not vanish.
      const order = [['a', 'b']];
      const tileItems = tiles('a', 'b', 'c', 'd');

      const { order: newOrder, tiles: newTiles } = normalizeBoardOrder({
        columns: 2,
        rows: 1,
        order,
        tiles: tileItems
      });

      expect(newTiles.map((t) => t.id).sort()).toEqual(['a', 'b', 'c', 'd']);
      expect(newOrder).toEqual([
        ['a', 'b'],
        ['c', 'd']
      ]);
    });
  });

  describe('addOrderRowPerPage / removeOrderRowPerPage', () => {
    it('adds an empty bottom row to every page', () => {
      // Two pages of 2 rows each (rows = 2).
      const order = [
        ['a', 'b'],
        ['c', 'd'],
        ['e', 'f'],
        ['g', 'h']
      ];

      const result = addOrderRowPerPage(order, 2, 2, false);

      expect(result).toEqual([
        ['a', 'b'],
        ['c', 'd'],
        [null, null],
        ['e', 'f'],
        ['g', 'h'],
        [null, null]
      ]);
    });

    it('removes the bottom row of every page', () => {
      const order = [
        ['a', 'b'],
        ['c', 'd'],
        ['e', 'f'],
        ['g', 'h']
      ];

      const result = removeOrderRowPerPage(order, 2, false);

      expect(result).toEqual([
        ['a', 'b'],
        ['e', 'f']
      ]);
    });

    it('adds/removes the top row when atTop is true', () => {
      const order = [
        ['a', 'b'],
        ['c', 'd']
      ];

      expect(addOrderRowPerPage(order, 2, 2, true)).toEqual([
        [null, null],
        ['a', 'b'],
        ['c', 'd']
      ]);
      expect(removeOrderRowPerPage(order, 2, true)).toEqual([['c', 'd']]);
    });
  });

  describe('addOrderColumn / removeOrderColumn', () => {
    it('adds a rightmost column to every row', () => {
      const order = [
        ['a', 'b'],
        ['c', 'd']
      ];

      expect(addOrderColumn(order, false)).toEqual([
        ['a', 'b', null],
        ['c', 'd', null]
      ]);
    });

    it('removes the rightmost column from every row', () => {
      const order = [
        ['a', 'b', 'c'],
        ['d', 'e', 'f']
      ];

      expect(removeOrderColumn(order, false)).toEqual([
        ['a', 'b'],
        ['d', 'e']
      ]);
    });

    it('removes the leftmost column when atStart is true', () => {
      const order = [
        ['a', 'b'],
        ['c', 'd']
      ];

      expect(removeOrderColumn(order, true)).toEqual([['b'], ['d']]);
    });
  });

  describe('insertTileIdInOrder', () => {
    it('fills the first empty cell, row-major', () => {
      const order = [
        ['a', null],
        [null, 'd']
      ];

      expect(insertTileIdInOrder(order, 2, 'z')).toEqual([
        ['a', 'z'],
        [null, 'd']
      ]);
    });

    it('treats undefined cells as empty', () => {
      const order = [[undefined, undefined]];

      expect(insertTileIdInOrder(order, 2, 'z')).toEqual([['z', undefined]]);
    });

    it('leaves a full order unchanged (orphan handled on render)', () => {
      const order = [
        ['a', 'b'],
        ['c', 'd']
      ];

      expect(insertTileIdInOrder(order, 2, 'z')).toEqual([
        ['a', 'b'],
        ['c', 'd']
      ]);
    });
  });
});

import {
  createRandom,
  draw,
  tiles,
  toOrder
} from '../../../__test__/support/gridDrawings';
import { getGridPages, getWantedSpans, hasTileSpans, sortGrid } from '../utils';

describe('getWantedSpans', () => {
  it.each([
    undefined,
    null,
    0,
    -2,
    1.5,
    NaN,
    Infinity,
    -Infinity,
    '2',
    '',
    true,
    [2],
    {}
  ])('reads %o as 1', (span) => {
    expect(getWantedSpans({ id: 'a', rowSpan: span, colSpan: span })).toEqual({
      rowSpan: 1,
      colSpan: 1
    });
  });

  it('reads a missing span as 1 and keeps the valid one', () => {
    expect(getWantedSpans({ id: 'a', colSpan: 3 })).toEqual({
      rowSpan: 1,
      colSpan: 3
    });
  });
});

describe('hasTileSpans', () => {
  it.each([
    [[], false],
    [[{ id: 'a' }, { id: 'b', rowSpan: 1, colSpan: 1 }], false],
    [[{ id: 'a', rowSpan: '2', colSpan: -3 }], false],
    [[{ id: 'a' }, { id: 'b', rowSpan: 2 }], true],
    [[{ id: 'a', colSpan: 2 }], true]
  ])('for %j is %o', (items, expected) => {
    expect(hasTileSpans(items)).toBe(expected);
  });
});

describe('getGridPages', () => {
  it.each([
    {
      rule: 'draws one empty page without tiles',
      items: '',
      order: ['AB'],
      pages: [['..', '..']]
    },
    {
      rule: 'without spans, splits by tile count and applies the order to every page',
      items: 'A B C D E F',
      order: ['.F', 'BA'],
      pages: [
        ['CD', 'BA'],
        ['EF', '..']
      ]
    },
    {
      rule: 'draws a tile at its wanted size',
      items: 'A B2x3',
      order: ['A...', '.B..', '....'],
      pages: [['A...', '.BBB', '.BBB']]
    },
    {
      rule: 'backfills around covered cells',
      items: 'A2x2 B C D',
      order: ['A..', '..B'],
      pages: [['AAC', 'AAB']],
      laterPages: [['D..', '...']]
    },
    {
      rule: 'stops at the board edges',
      items: 'A9x9',
      order: ['...', '.A.', '...'],
      pages: [['...', '.AA', '.AA']]
    },
    {
      rule: 'keeps an ordered tile in a cell that an earlier big tile wants',
      items: 'A2x3 B',
      order: ['A..', '..B'],
      pages: [['AA.', 'AAB']]
    },
    {
      rule: 'gives up width for height when that covers more cells',
      items: 'A3x2 B',
      order: ['A.', '.B', '..'],
      pages: [['A.', 'AB', 'A.']]
    },
    {
      rule: 'prefers the wider of two equally large rectangles',
      items: 'A2x2 B',
      order: ['A.', '.B'],
      pages: [['AA', '.B']]
    },
    {
      rule: 'grows ordered tiles in reading order, not in list order',
      items: 'B2x2 A2x2',
      order: ['.A.', 'B..'],
      pages: [['.AA', 'BAA']]
    },
    {
      rule: 'fills page 1 by cells and moves the rest to 1x1 pages in list order',
      items: 'A2x2 B C D E2x2 F G H',
      order: ['A..', '..H'],
      pages: [['AAB', 'AAH']],
      laterPages: [['CDE', 'FG.']]
    },
    {
      rule: 'does not apply the order to later pages, even for a shared id',
      items: 'A1x2 B C D A',
      order: ['..', '.A'],
      pages: [['BC', 'DA']],
      laterPages: [['A.', '..']]
    },
    {
      rule: 'grows unplaced big tiles only into cells left after the backfill',
      items: 'A3x3 B',
      order: [],
      pages: [['AB.', 'A..', 'A..']]
    },
    {
      rule: 'grows ordered tiles before placing any unplaced tile',
      items: 'A B1x2',
      order: ['B..'],
      pages: [['BBA', '...', '...']]
    },
    {
      rule: 'treats a tile ordered outside the board as unplaced',
      items: 'A B2x2',
      order: ['A..B'],
      pages: [['ABB', '.BB', '...']]
    },
    {
      rule: 'accepts a ragged order that is smaller than the board',
      items: 'A B1x2 C',
      order: ['', 'B', '.A'],
      pages: [['C..', 'BB.', '.A.']]
    },
    {
      rule: 'uses the first cell of an id that is repeated in the order',
      items: 'A1x2 B',
      order: ['A..', 'A.B'],
      pages: [['AA.', '..B']]
    }
  ])('$rule', ({ items, order, pages, laterPages = [] }) => {
    const [rows, columns] = [pages[0].length, pages[0][0].length];
    const result = getGridPages({
      rows,
      columns,
      order: toOrder(order),
      items: tiles(items)
    });

    expect(draw(result, rows, columns)).toEqual([...pages, ...laterPages]);
  });

  it.each([undefined, null, []])('accepts %o as the order', (order) => {
    const place = (items) =>
      draw(
        getGridPages({ rows: 1, columns: 3, order, items: tiles(items) }),
        1,
        3
      );

    expect(place('A B')).toEqual([['AB.']]);
    expect(place('A B1x2')).toEqual([['ABB']]);
  });

  it('skips null tiles', () => {
    const [a, b] = tiles('A1x2 B');
    const place = (items) =>
      draw(getGridPages({ rows: 1, columns: 4, order: [['A']], items }), 1, 4);

    expect(hasTileSpans([null, undefined, b])).toBe(false);
    expect(place([a, null, b, undefined])).toEqual([['AAB.']]);
  });

  it('returns tiles and empty cells in reading order with their drawn spans', () => {
    const [a, b, c] = tiles('A2x5 B C');

    expect(
      getGridPages({
        rows: 2,
        columns: 4,
        order: toOrder(['.A..', 'C...']),
        items: [a, b, c]
      })
    ).toEqual([
      {
        tiles: [
          { item: b, row: 0, column: 0, rowSpan: 1, colSpan: 1 },
          { item: a, row: 0, column: 1, rowSpan: 2, colSpan: 3 },
          { item: c, row: 1, column: 0, rowSpan: 1, colSpan: 1 }
        ],
        emptyCells: []
      }
    ]);
  });

  it('clamps huge spans', () => {
    const items = [{ id: 'A', rowSpan: 1e300, colSpan: Number.MAX_VALUE }];

    expect(
      draw(getGridPages({ rows: 2, columns: 2, order: [], items }), 2, 2)
    ).toEqual([['AA', 'AA']]);
  });

  it('shows every tile when several share an id', () => {
    const items = tiles('A1x2 A A');
    const [page] = getGridPages({
      rows: 2,
      columns: 2,
      order: toOrder(['A.']),
      items
    });

    expect(page.tiles.map(({ item }) => item)).toEqual(items);
    expect(page.tiles[0].colSpan).toBe(2);
  });
});

describe('getGridPages with an order for several pages', () => {
  const drawPages = (items, order, rows = 2) =>
    draw(
      getGridPages({
        rows,
        columns: 2,
        order: toOrder(order),
        items: tiles(items)
      }),
      rows,
      2
    );

  it.each([
    [
      'keeps the gaps of every page',
      'A B C',
      ['A.', '.B', '..', '.C'],
      [
        ['A.', '.B'],
        ['..', '.C']
      ]
    ],
    [
      'fills gaps with tiles that have no place',
      'A B C',
      ['A.', '..', '.C', '..'],
      [
        ['AB', '..'],
        ['.C', '..']
      ]
    ],
    [
      'leaves out empty last pages',
      'A',
      ['A.', '..', '..', '..'],
      [['A.', '..']]
    ],
    [
      'keeps an empty page before one with tiles',
      'A',
      ['..', '..', 'A.', '..'],
      [
        ['..', '..'],
        ['A.', '..']
      ]
    ],
    [
      'adds pages for tiles that do not fit',
      'A2x2 B C D E F',
      ['A.', '..', 'BC', 'DE'],
      [
        ['AA', 'AA'],
        ['BC', 'DE'],
        ['F.', '..']
      ]
    ],
    [
      'draws big tiles of later pages as 1x1',
      'A B2x2',
      ['A.', '..', 'B.', '..'],
      [
        ['A.', '..'],
        ['B.', '..']
      ]
    ]
  ])('%s', (_, items, order, pages) => {
    expect(drawPages(items, order)).toEqual(pages);
  });
});

describe('getGridPages on generated boards', () => {
  const BOARDS = 4000;

  const INVALID_SPANS = [undefined, null, 0, -1, 2.5, NaN, Infinity, '3'];

  const createBoard = (seed, { withSpans }) => {
    const random = createRandom(seed);
    const int = (min, max) => min + Math.floor(random() * (max - min + 1));
    const pick = (list) => list[int(0, list.length - 1)];
    const span = () => {
      if (random() < 0.3) return pick(INVALID_SPANS);
      if (!withSpans) return 1;
      return random() < 0.05 ? 1e300 : int(1, 5);
    };

    const rows = int(1, 12);
    const columns = int(1, 12);
    const spanChance = random();
    const items = Array.from(
      { length: int(1, Math.ceil(rows * columns * pick([0.3, 1, 2.5]))) },
      (_, index) => {
        const id = random() < 0.03 ? 'shared' : `t${index}`;
        return random() < spanChance
          ? { id, rowSpan: span(), colSpan: span() }
          : { id };
      }
    );
    if (withSpans) pick(items).colSpan = int(2, 5);

    // Repeats ids at times, and can be ragged, smaller or larger than the board.
    const nullChance = random();
    const cell = () => {
      if (random() < nullChance) return null;
      return random() < 0.1 ? 'unknown' : pick(items).id;
    };
    const order =
      random() < 0.05
        ? undefined
        : Array.from({ length: int(0, rows + 2) }, () =>
            Array.from({ length: int(0, columns + 2) }, cell)
          );

    // Only orders for one page: whole extra pages have their own tests.
    if (order?.length % rows === 0) order.splice(rows);
    return { rows, columns, order, items };
  };

  const forEachBoard = (options, check) => {
    for (let seed = 1; seed <= BOARDS; seed++) {
      const board = createBoard(seed, options);
      try {
        check(board);
      } catch (error) {
        error.message = `seed ${seed}, board ${JSON.stringify(board)}\n${error.message}`;
        throw error;
      }
    }
  };

  const expectEachCellCoveredOnce = (page, { rows, columns }) => {
    const covered = [
      ...page.tiles,
      ...page.emptyCells.map((cell) => ({ ...cell, rowSpan: 1, colSpan: 1 }))
    ].flatMap(({ row, column, rowSpan, colSpan }) =>
      Array.from(
        { length: rowSpan * colSpan },
        (_, i) => `${row + Math.floor(i / colSpan)}-${column + (i % colSpan)}`
      )
    );
    const cells = Array.from(
      { length: rows * columns },
      (_, i) => `${Math.floor(i / columns)}-${i % columns}`
    );
    expect(covered.sort()).toEqual(cells.sort());
  };

  const expectReadingOrder = (cells, columns) => {
    const indexes = cells.map(({ row, column }) => row * columns + column);
    expect(indexes).toEqual([...indexes].sort((a, b) => a - b));
  };

  it('places every tile once, without overlaps, and keeps ordered tiles in their cell', () => {
    forEachBoard({ withSpans: true }, (board) => {
      const { rows, columns, order = [], items } = board;
      const before = JSON.stringify(board);
      const pages = getGridPages(board);
      expect(JSON.stringify(board)).toBe(before);

      const placed = pages.flatMap((page) => page.tiles);
      expect(placed).toHaveLength(items.length);
      expect(new Set(placed.map(({ item }) => item))).toEqual(new Set(items));

      pages.forEach((page, index) => {
        expect(page.tiles.length).toBeGreaterThan(0);
        expectEachCellCoveredOnce(page, board);
        expectReadingOrder(page.tiles, columns);
        expectReadingOrder(page.emptyCells, columns);
        page.tiles.forEach(({ item, rowSpan, colSpan }) => {
          const wanted = getWantedSpans(item);
          expect(rowSpan).toBeLessThanOrEqual(index ? 1 : wanted.rowSpan);
          expect(colSpan).toBeLessThanOrEqual(index ? 1 : wanted.colSpan);
        });
      });

      const ids = new Set(items.map(({ id }) => id));
      const seen = new Set();
      order.slice(0, rows).forEach((row, rowIndex) => {
        row.slice(0, columns).forEach((id, column) => {
          if (!ids.has(id) || seen.has(id)) return;
          seen.add(id);
          const atCell = pages[0].tiles.find(
            (placedTile) =>
              placedTile.row === rowIndex && placedTile.column === column
          );
          expect(atCell?.item.id).toBe(id);
        });
      });
    });
  });

  it('matches paging by tile count and sortGrid on boards without spans', () => {
    forEachBoard({ withSpans: false }, (board) => {
      const { rows, columns, order = [], items } = board;
      const before = JSON.stringify(board);
      const size = rows * columns;
      const expected = [];
      for (let start = 0; start < items.length; start += size) {
        expected.push(
          sortGrid({
            rows,
            columns,
            order,
            items: items.slice(start, start + size)
          })
        );
      }

      const actual = getGridPages(board).map((page) => {
        const grid = Array.from({ length: rows }, () => Array(columns));
        page.emptyCells.forEach(({ row, column }) => {
          grid[row][column] = undefined;
        });
        page.tiles.forEach(({ item, row, column, rowSpan, colSpan }) => {
          expect([rowSpan, colSpan]).toEqual([1, 1]);
          grid[row][column] = item;
        });
        return grid;
      });

      expect(actual).toEqual(expected);
      expect(JSON.stringify(board)).toBe(before);
    });
  });
});

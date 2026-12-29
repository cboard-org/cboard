import { partition } from 'lodash';
import {
  createRandom,
  draw,
  tiles,
  toOrder
} from '../../../__test__/support/gridDrawings';
import {
  addTile,
  canDropTile,
  dropTile,
  getFirstPageTile,
  getResizeBlock,
  hasTilesOutside,
  removeTiles,
  resizeGrid,
  resizeTile
} from '../editing';
import { getGridPages, hasTileSpans } from '../utils';

const createBoard = (items, order) => ({
  id: 'board',
  tiles: tiles(items),
  grid: {
    rows: order.length,
    columns: order[0].length,
    order: toOrder(order),
    other: 'kept'
  }
});

const getPages = ({ tiles: items, grid }) =>
  getGridPages({ ...grid, items: items.filter(Boolean) });
const drawBoard = (board) =>
  draw(getPages(board), board.grid.rows, board.grid.columns);
const listTiles = (board) =>
  board.tiles
    .map(({ id, rowSpan, colSpan }) =>
      rowSpan === undefined && colSpan === undefined
        ? id
        : `${id}${rowSpan}x${colSpan}`
    )
    .join(' ');
const drawOrder = ({ grid }) =>
  grid.order.map((row) => row.map((id) => (id === null ? '.' : id)).join(''));

// 'B 2x3' is a tile and its new size.
const parseSize = (text) => {
  const [, id, rowSpan, colSpan] = text.match(/^(\w) (-?[\d.]+)x(-?[\d.]+)$/);
  return [id, { rowSpan: Number(rowSpan), colSpan: Number(colSpan) }];
};
// 'B 1,2' is a tile and its new row and column. 'B 1,2 p1' is on the next page.
const parseDrop = (text) => {
  const [, id, row, column, page] = text.match(
    /^(\w) (-?\d+),(-?\d+)(?: p(\d+))?$/
  );
  const target = { row: Number(row), column: Number(column) };
  return [id, page ? { ...target, page: Number(page) } : target];
};

const describeBoard = (board) => ({
  pages: drawBoard(board),
  saved: listTiles(board),
  order: drawOrder(board)
});

describe('resizing a tile', () => {
  it.each([
    {
      rule: 'grows into free cells',
      items: 'A B',
      order: ['A..', '...', 'B..'],
      resize: 'A 2x3',
      pages: [['AAA', 'AAA', 'B..']],
      saved: 'A2x3 B',
      saveOrder: ['A..', '...', 'B..']
    },
    {
      rule: 'shrinks one side while the other grows',
      items: 'A2x1 B',
      order: ['A.', '.B'],
      resize: 'A 1x2',
      pages: [['AA', '.B']],
      saved: 'A1x2 B',
      saveOrder: ['A.', '.B']
    },
    {
      rule: 'leaves no size fields on a tile that is back to one cell',
      items: 'A2x2 B',
      order: ['A..', '..B'],
      resize: 'A 1x1',
      pages: [['A..', '..B']],
      saved: 'A B',
      saveOrder: ['A..', '..B']
    },
    {
      rule: 'saves the place of tiles that had none',
      items: 'A B C',
      order: ['..A', '...'],
      resize: 'B 2x1',
      pages: [['BCA', 'B..']],
      saved: 'A B2x1 C',
      saveOrder: ['BCA', '...']
    },
    {
      rule: 'keeps a neighbour at the smaller size it is drawn at',
      items: 'A1x3 B2x1',
      order: ['A.B', '...'],
      resize: 'B 1x1',
      pages: [['AAB', '...']],
      saved: 'A1x2 B',
      saveOrder: ['A.B', '...']
    },
    {
      rule: 'does not let a neighbour grow into the cells it frees',
      items: 'A2x2 B1x2',
      order: ['B..', 'A..'],
      resize: 'A 1x1',
      pages: [['BB.', 'A..']],
      saved: 'A B1x2',
      saveOrder: ['B..', 'A..']
    },
    {
      rule: 'leaves the freed cells empty when there is a page 2',
      items: 'D A2x2 B C E F',
      order: ['A.B', '..C'],
      resize: 'A 1x2',
      pages: [
        ['AAB', '..C'],
        ['DEF', '...']
      ],
      saved: 'A1x2 B C D E F',
      saveOrder: ['A.B', '..C', 'DEF', '...']
    },
    {
      rule: 'keeps page 1 on page 1 when the last big tile shrinks',
      items: 'D E F G H A2x2 B',
      order: ['A.B', '...'],
      resize: 'A 1x1',
      pages: [
        ['A.B', '..D'],
        ['EFG', 'H..']
      ],
      saved: 'D A B E F G H',
      saveOrder: ['A.B', '..D', 'EFG', 'H..']
    },
    {
      rule: 'ignores cells saved outside the board',
      items: 'A B',
      order: ['A.', '..'],
      extraOrder: ['A.B', '..', 'B'],
      resize: 'A 2x1',
      pages: [['AB', 'A.']],
      saved: 'A2x1 B',
      saveOrder: ['AB', '..']
    }
  ])(
    '$rule',
    ({ items, order, extraOrder, resize, pages, saved, saveOrder }) => {
      const board = createBoard(items, order);
      if (extraOrder) board.grid.order = toOrder(extraOrder);
      const [id, size] = parseSize(resize);

      expect(getResizeBlock(board, id, size)).toBe(null);
      expect(describeBoard(resizeTile(board, id, size))).toEqual({
        pages,
        saved,
        order: saveOrder
      });
    }
  );

  it.each([
    ['A 1x4', 'offBoard'],
    ['B 2x1', 'offBoard'],
    ['A 3x3', 'offBoard'],
    ['A 2x3', 'occupied'],
    ['A 1x3', 'occupied'],
    ['C 1x1', 'notOnFirstPage'],
    ['C 9x9', 'notOnFirstPage'],
    ['X 1x1', 'notOnFirstPage'],
    ['A 0x1', 'invalidSize'],
    ['A 1x-1', 'invalidSize'],
    ['A 1.5x1', 'invalidSize']
  ])('refuses %s: %s', (resize, block) => {
    // Drawn as AAE / AAB, with C on page 2.
    const board = createBoard('A2x2 B E C', ['A.E', '..B']);
    const [id, size] = parseSize(resize);

    expect(getResizeBlock(board, id, size)).toBe(block);
    expect(resizeTile(board, id, size)).toBe(board);
  });

  it('does nothing for the size the tile is drawn at', () => {
    const board = createBoard('A3x3 B', ['A..', '.B.']);

    expect(getFirstPageTile(board, 'A')).toMatchObject({
      rowSpan: 1,
      colSpan: 3
    });
    expect(resizeTile(board, 'A', { rowSpan: 1, colSpan: 3 })).toBe(board);
  });

  it('keeps the other fields of the board and its grid', () => {
    const board = createBoard('A B', ['AB', '..']);

    expect(resizeTile(board, 'A', { rowSpan: 2, colSpan: 1 })).toEqual({
      ...board,
      tiles: tiles('A2x1 B')
    });
  });

  it('gives a board without a grid the default one', () => {
    const board = resizeTile({ tiles: tiles('A B') }, 'B', {
      rowSpan: 2,
      colSpan: 4
    });

    expect(board).toEqual({
      tiles: tiles('A B2x4'),
      grid: {
        rows: 5,
        columns: 5,
        order: toOrder(['AB...', '.....', '.....', '.....', '.....'])
      }
    });
  });
});

describe('dropping a tile', () => {
  it.each([
    {
      rule: 'swaps two tiles on page 1',
      items: 'A2x1 B C',
      order: ['AB.', '..C'],
      drop: 'B 1,2',
      pages: [['AC.', 'A.B']],
      saved: 'A2x1 B C',
      saveOrder: ['AC.', '..B']
    },
    {
      rule: 'swaps a tile with one that has no saved place',
      items: 'A2x1 B C',
      order: ['A..', '...'],
      drop: 'C 0,1',
      pages: [['ACB', 'A..']],
      saved: 'A2x1 B C',
      saveOrder: ['ACB', '...']
    },
    {
      rule: 'moves a tile to an empty cell',
      items: 'A2x1 B C',
      order: ['AB.', '...'],
      drop: 'B 1,2',
      pages: [['A.C', 'A.B']],
      saved: 'A2x1 B C',
      saveOrder: ['A.C', '..B']
    },
    {
      rule: 'moves a big tile that is drawn as one cell like any other',
      items: 'A2x1 B1x2 C',
      order: ['ABC', '...'],
      drop: 'B 0,2',
      pages: [['ACB', 'A..']],
      saved: 'A2x1 B C',
      saveOrder: ['ACB', '...']
    },
    {
      rule: 'swaps tiles on different pages',
      items: 'A2x2 B C D E',
      order: ['A.B', '..C'],
      drop: 'C 0,1 p1',
      pages: [
        ['AAB', 'AAE'],
        ['DC.', '...']
      ],
      saved: 'A2x2 B E D C',
      saveOrder: ['A.B', '..E', 'DC.', '...']
    },
    {
      rule: 'brings a tile from page 2 without its saved size',
      items: 'A2x2 B C D2x2',
      order: ['A.B', '..C'],
      drop: 'D 0,2',
      pages: [
        ['AAD', 'AAC'],
        ['B..', '...']
      ],
      saved: 'A2x2 C D B',
      saveOrder: ['A.D', '..C', 'B..', '...']
    },
    {
      rule: 'swaps two tiles on page 2',
      items: 'A2x2 B C D E1x2 F',
      order: ['A.B', '..C'],
      drop: 'F 0,0 p1',
      pages: [
        ['AAB', 'AAC'],
        ['FED', '...']
      ],
      saved: 'A2x2 B C F E1x2 D',
      saveOrder: ['A.B', '..C', 'FED', '...']
    },
    {
      rule: 'moves a tile to an empty cell of page 2',
      items: 'A2x2 B C D',
      order: ['A.B', '..C'],
      drop: 'B 1,1 p1',
      pages: [
        ['AA.', 'AAC'],
        ['D..', '.B.']
      ],
      saved: 'A2x2 C D B',
      saveOrder: ['A..', '..C', 'D..', '.B.']
    },
    {
      rule: 'drops the last page when its only tile leaves',
      items: 'A B C',
      order: ['A.', 'B.', '..', 'C.'],
      rows: 2,
      drop: 'C 0,1',
      pages: [['AC', 'B.']],
      saved: 'A B C',
      saveOrder: ['AC', 'B.']
    },
    {
      rule: 'moves no other tile on a board without big ones',
      items: 'Y N S H',
      order: ['.N', '.Y'],
      drop: 'H 0,1',
      pages: [['SH', 'NY']],
      saved: 'Y N S H',
      saveOrder: ['SH', 'NY']
    },
    {
      rule: 'moves a big tile over its own cells',
      items: 'A2x2 B',
      order: ['A..', '...', 'B..'],
      drop: 'A 1,1',
      pages: [['...', '.AA', 'BAA']],
      saved: 'A2x2 B',
      saveOrder: ['...', '.A.', 'B..']
    }
  ])('$rule', ({ items, order, rows, drop, pages, saved, saveOrder }) => {
    const board = createBoard(items, order);
    if (rows) board.grid.rows = rows;
    const [id, target] = parseDrop(drop);

    expect(canDropTile(board, id, target)).toBe(true);
    expect(describeBoard(dropTile(board, id, target))).toEqual({
      pages,
      saved,
      order: saveOrder
    });
  });

  // Drawn as AA.. / AA.B, and as AA / AA with B C on page 2.
  const roomy = createBoard('A2x2 B', ['A...', '...B']);
  const full = createBoard('A2x2 B C', ['A.', '..']);
  it.each([
    ['on the corner of a big tile', roomy, 'B 0,0'],
    ['on another cell of a big tile', roomy, 'B 1,1'],
    ['of a big tile on another tile', roomy, 'A 0,2'],
    ['of a big tile past the right edge', roomy, 'A 0,3'],
    ['of a big tile past the bottom edge', roomy, 'A 1,0'],
    ['on the place the big tile already has', roomy, 'A 0,0'],
    ['on the place the tile already has', roomy, 'B 1,3'],
    ['outside the board', roomy, 'B 0,4'],
    ['before the board', roomy, 'B 0,-1'],
    ['of a big tile before the board', roomy, 'A -1,0'],
    ['of an unknown tile', roomy, 'X 0,2'],
    ['on a page that does not exist', roomy, 'B 0,0 p1'],
    ['from page 2 on a big tile', full, 'B 0,1'],
    ['of a big tile on a page 2 tile', full, 'A 0,0 p1'],
    ['of a big tile on empty page 2 cells', full, 'A 1,0 p1'],
    ['on the page 2 place it already has', full, 'C 0,1 p1']
  ])('refuses a drop %s', (_, board, drop) => {
    const [id, target] = parseDrop(drop);

    expect(canDropTile(board, id, target)).toBe(false);
    expect(dropTile(board, id, target)).toBe(board);
  });
});

describe('dropping a tile on a page without tiles', () => {
  const board = {
    ...createBoard('A B C D E', ['AB']),
    isFixed: true
  };

  it.each([
    {
      page: 'first',
      removed: ['A', 'B'],
      drop: 'E 0,1 p0',
      pages: [['.E'], ['CD']]
    },
    {
      page: 'middle',
      removed: ['C', 'D'],
      drop: 'A 0,1 p1',
      pages: [['.B'], ['.A'], ['E.']]
    }
  ])('places it on an empty $page page', ({ removed, drop, pages }) => {
    const emptied = removeTiles(board, removed);
    const [id, target] = parseDrop(drop);

    expect(canDropTile(emptied, id, target)).toBe(true);
    expect(drawBoard(dropTile(emptied, id, target))).toEqual(pages);
  });
});

describe('finding tiles outside a smaller size', () => {
  it.each([
    ['a tile on page 1', ['A.B', 'C..'], 2, [2, 2], true],
    ['only empty cells', ['A.B', '...'], 2, [1, 3], false],
    ['a tile only on page 2', ['A.', '.B'], 1, [1, 1], true]
  ])('with %s there', (_, order, rows, [newRows, columns], expected) => {
    const board = createBoard('A B', order);
    board.grid.rows = rows;

    expect(hasTilesOutside(board, { rows: newRows, columns })).toBe(expected);
  });
});

describe('changing the rows and columns', () => {
  it.each([
    {
      rule: 'adds a row',
      items: 'A1x2 B',
      order: ['A.B'],
      size: [2, 3],
      pages: [['AAB', '...']],
      saved: 'A1x2 B',
      saveOrder: ['A.B', '...']
    },
    {
      rule: 'adds a column without growing a tile that was drawn smaller',
      items: 'A3x3 B',
      order: ['A.', 'B.'],
      size: [2, 3],
      pages: [['AA.', 'B..']],
      saved: 'A1x2 B',
      saveOrder: ['A..', 'B..']
    },
    {
      rule: 'adds an empty row to every page',
      items: 'C A1x2 B',
      order: ['A.'],
      size: [2, 2],
      pages: [
        ['AA', '..'],
        ['CB', '..']
      ],
      saved: 'A1x2 C B',
      saveOrder: ['A.', '..', 'CB', '..']
    },
    {
      rule: 'removes an empty column next to a big tile',
      items: 'A2x2 B',
      order: ['A..', '...', 'B..'],
      size: [3, 2],
      pages: [['AA', 'AA', 'B.']],
      saved: 'A2x2 B',
      saveOrder: ['A.', '..', 'B.']
    },
    {
      rule: 'moves the tiles of a removed row to free cells',
      items: 'A B C1x2',
      order: ['C..', '.B.', 'A..'],
      size: [2, 3],
      pages: [['CCA', '.B.']],
      saved: 'A B C1x2',
      saveOrder: ['C.A', '.B.']
    },
    {
      rule: 'moves the tiles of a removed column to the front of page 2',
      items: 'A2x1 B C D E1x2',
      order: ['ABC', '...'],
      size: [2, 2],
      pages: [
        ['AB', 'AD'],
        ['CE', '..']
      ],
      saved: 'A2x1 B D C E',
      saveOrder: ['AB', '.D', 'CE', '..']
    },
    {
      rule: 'keeps the rest in place when no tile is big afterwards',
      items: 'A2x2 B C D',
      order: ['AB', 'CD'],
      size: [2, 1],
      pages: [
        ['A', 'C'],
        ['B', 'D']
      ],
      saved: 'A C B D',
      saveOrder: ['A', 'C', 'B', 'D']
    }
  ])('$rule', ({ items, order, size, pages, saved, saveOrder }) => {
    const [rows, columns] = size;
    const board = resizeGrid(createBoard(items, order), { rows, columns });

    expect(describeBoard(board)).toEqual({ pages, saved, order: saveOrder });
  });

  it.each([
    ['row through a big tile', 'A2x2 B', { rows: 1, columns: 3 }],
    ['column through a big tile', 'A2x2 B', { rows: 2, columns: 2 }],
    ['row that has a whole big tile', 'A B1x2', { rows: 1, columns: 3 }],
    ['column that has a whole big tile', 'A2x1 B', { rows: 2, columns: 1 }]
  ])('does not remove a %s', (_, items, size) => {
    const board = createBoard(items, ['.A.', 'B..']);

    expect(resizeGrid(board, size)).toBe(board);
  });

  it('removes a row that a big tile is not drawn in', () => {
    const board = createBoard('A3x1 B', ['A.', 'B.', '..']);

    expect(drawBoard(resizeGrid(board, { rows: 2, columns: 2 }))).toEqual([
      ['A.', 'B.']
    ]);
  });
});

describe('adding and removing tiles', () => {
  const [newTile] = tiles('N');

  it('adds a tile to the first empty cell and saves where the others are', () => {
    const board = { ...createBoard('A B C', ['.A', '..']), isFixed: true };

    expect(describeBoard(addTile(board, newTile))).toEqual({
      pages: [['BA', 'CN']],
      saved: 'A B C N',
      order: ['BA', 'CN']
    });
  });

  it('adds a tile to a new page when the board is full', () => {
    const board = { ...createBoard('A B', ['BA']), isFixed: true };

    expect(describeBoard(addTile(board, newTile))).toEqual({
      pages: [['BA'], ['N.']],
      saved: 'A B N',
      order: ['BA', 'N.']
    });
  });

  it('leaves the cell of a removed tile empty when there is a page 2', () => {
    const board = {
      ...createBoard('A B C D E F', ['AB', 'CD']),
      isFixed: true
    };

    expect(describeBoard(removeTiles(board, ['A', 'E']))).toEqual({
      pages: [
        ['.B', 'CD'],
        ['.F', '..']
      ],
      saved: 'B C D F',
      order: ['.B', 'CD', '.F', '..']
    });
  });

  it('removes the last page with its last tile', () => {
    const board = { ...createBoard('A B C', ['AB']), isFixed: true };

    expect(describeBoard(removeTiles(board, ['C']))).toEqual({
      pages: [['AB']],
      saved: 'A B',
      order: ['AB']
    });
  });

  it('only changes the list of a board that is not fixed', () => {
    const board = createBoard('A B', ['BA']);

    expect(addTile(board, newTile)).toEqual({
      ...board,
      tiles: tiles('A B N')
    });
    expect(removeTiles(board, ['A'])).toEqual({ ...board, tiles: tiles('B') });
  });
});

describe('edits on generated boards', () => {
  const BOARDS = 3000;
  const EDITS = 4;

  // `key` tells tiles that share an id apart.
  const createRandomBoard = ({ random, int, pick }) => {
    const rows = int(1, 6);
    const columns = int(1, 6);
    const spanChance = pick([0, 0.2, 0.7]);
    const sharedChance = pick([0, 0, 0.2]);
    const items = Array.from(
      { length: int(1, Math.ceil(rows * columns * pick([0.2, 0.5, 1, 2]))) },
      (_, index) => {
        const id = random() < sharedChance ? 'shared' : `t${index}`;
        const item = { id, key: `k${index}` };
        return random() < spanChance
          ? { ...item, rowSpan: int(0, 4), colSpan: int(0, 4) }
          : item;
      }
    );
    const cell = () => (random() < 0.4 ? null : pick(items).id);
    const order = Array.from({ length: int(0, rows + 1) }, () =>
      Array.from({ length: int(0, columns + 1) }, cell)
    );
    if (random() < 0.1) items.splice(int(0, items.length), 0, null);
    return { id: 'board', tiles: items, grid: { rows, columns, order } };
  };

  const hasSharedIds = ({ tiles: items }) =>
    items.filter((item) => item?.id === 'shared').length > 1;

  // Every drawn tile by key, as [page, row, column, rowSpan, colSpan].
  const getPlaces = (board) => {
    const places = {};
    getPages(board).forEach((page, pageIndex) => {
      page.tiles.forEach(({ item, row, column, rowSpan, colSpan }) => {
        places[item.key] = [pageIndex, row, column, rowSpan, colSpan];
      });
    });
    return places;
  };
  const onFirstPage = (places) =>
    Object.fromEntries(Object.entries(places).filter(([, [page]]) => !page));
  const getCells = ([page, row, column, rowSpan, colSpan]) => {
    const cells = [];
    for (let r = row; r < row + rowSpan; r++) {
      for (let c = column; c < column + colSpan; c++) {
        cells.push(`${page}/${r}/${c}`);
      }
    }
    return cells;
  };
  // The key of the tile that is drawn on each cell.
  const getOwners = (places) => {
    const owners = {};
    Object.entries(places).forEach(([key, place]) => {
      getCells(place).forEach((cell) => {
        owners[cell] = key;
      });
    });
    return owners;
  };
  const isOnBoard = ([, row, column, rowSpan, colSpan], { rows, columns }) =>
    row + rowSpan <= rows && column + colSpan <= columns;
  const getKeys = (board) =>
    board.tiles
      .filter(Boolean)
      .map(({ key }) => key)
      .sort();
  const byKey = (board, key) => board.tiles.find((item) => item?.key === key);

  const expectSavedAsDrawn = (saved, size) => {
    const { rows, columns, order } = saved.grid;
    expect({ rows, columns }).toEqual(size);

    const pages = getPages(saved);
    const expectedOrder = Array.from({ length: rows * pages.length }, () =>
      Array(columns).fill(null)
    );
    pages.slice(1).forEach((page, index) => {
      page.tiles.forEach(({ item, row, column }) => {
        expectedOrder[(index + 1) * rows + row][column] = item.id;
      });
    });
    pages[0].tiles.forEach(({ item, row, column, rowSpan, colSpan }) => {
      expectedOrder[row][column] = item.id;
      if (rowSpan * colSpan === 1) {
        expect('rowSpan' in item || 'colSpan' in item).toBe(false);
      } else {
        expect([item.rowSpan || 1, item.colSpan || 1]).toEqual([
          rowSpan,
          colSpan
        ]);
      }
    });
    expect(order).toEqual(expectedOrder);
    const firstTiles = saved.tiles.slice(0, pages[0].tiles.length);
    expect(new Set(firstTiles)).toEqual(
      new Set(pages[0].tiles.map(({ item }) => item))
    );
  };

  // Runs `edit` on each board a few times in a row, so sizes come and go.
  const forEachEdit = (edit) => {
    const counts = { allowed: 0, refused: 0, gotSpans: 0, lostSpans: 0 };
    for (let seed = 1; seed <= BOARDS; seed++) {
      const random = createRandom(seed);
      const int = (min, max) => min + Math.floor(random() * (max - min + 1));
      const pick = (list) => list[int(0, list.length - 1)];
      const tools = { random, int, pick };
      let board = createRandomBoard(tools);
      for (let i = 0; i < EDITS; i++) {
        const before = JSON.stringify(board);
        let saved;
        try {
          saved = edit(board, tools);
          expect(JSON.stringify(board)).toBe(before);
          expect(getKeys(saved)).toEqual(getKeys(board));
        } catch (error) {
          error.message = `seed ${seed}, edit ${i}, board ${before}\n${error.message}`;
          throw error;
        }
        counts[saved === board ? 'refused' : 'allowed']++;
        if (hasTileSpans(saved.tiles) !== hasTileSpans(board.tiles)) {
          counts[hasTileSpans(saved.tiles) ? 'gotSpans' : 'lostSpans']++;
        }
        board = saved;
      }
    }
    return counts;
  };

  const resizeAnyTile = (board, { int, pick }) => {
    const places = getPlaces(board);
    const [key, place] = pick(Object.entries(places));
    const { id } = byKey(board, key);
    const size = { rowSpan: pick([0, 1, 1, 2, 3, 5]), colSpan: int(1, 4) };
    const saved = resizeTile(board, id, size);
    if (id === 'shared') return saved;

    const [page, row, column, ...drawnSize] = place;
    const resized = [page, row, column, size.rowSpan, size.colSpan];
    const owners = getOwners(places);
    const isAllowed =
      page === 0 &&
      size.rowSpan > 0 &&
      isOnBoard(resized, board.grid) &&
      getCells(resized).every((cell) => !owners[cell] || owners[cell] === key);
    expect(getResizeBlock(board, id, size) === null).toBe(isAllowed);
    const isSameSize =
      drawnSize[0] === size.rowSpan && drawnSize[1] === size.colSpan;
    expect(saved !== board).toBe(isAllowed && !isSameSize);
    if (saved === board) return saved;

    const { rows, columns } = board.grid;
    expectSavedAsDrawn(saved, { rows, columns });
    const savedPlaces = getPlaces(saved);
    const expected = { ...places, [key]: resized };
    expect(savedPlaces).toMatchObject(onFirstPage(expected));
    if (!hasSharedIds(board)) expect(savedPlaces).toEqual(expected);
    if (getPages(board).length === 1) {
      expect(saved.tiles.map((item) => item.id)).toEqual(
        board.tiles.filter(Boolean).map((item) => item.id)
      );
    }
    return saved;
  };

  it('resizes only the tile, and only when its cells are free', () => {
    const counts = forEachEdit(resizeAnyTile);

    Object.values(counts).forEach((count) => expect(count).toBeGreaterThan(50));
  });

  it('drops a tile only where it may go, and moves nothing else', () => {
    const counts = forEachEdit((board, { random, int, pick }) => {
      const { rows, columns } = board.grid;
      const places = getPlaces(board);
      const pageCount = getPages(board).length;
      const [key, place] = pick(Object.entries(places));
      const { id } = byKey(board, key);
      const page = int(0, pageCount);
      const target = { row: int(0, rows - 1), column: int(0, columns - 1) };
      if (page > 0 || random() < 0.5) target.page = page;
      const saved = dropTile(board, id, target);
      expect(canDropTile(board, id, target)).toBe(saved !== board);
      if (id === 'shared') return saved;

      const [, , , rowSpan, colSpan] = place;
      const moved = [page, target.row, target.column, rowSpan, colSpan];
      const owners = getOwners(places);
      const inTheWay = getCells(moved)
        .map((cell) => owners[cell])
        .filter((owner) => owner && owner !== key);
      const isOneCell = (somePlace) => getCells(somePlace).length === 1;

      let expected = null;
      if (String(moved) === String(place)) {
        expected = null;
      } else if (inTheWay.length) {
        const [other] = inTheWay;
        if (isOneCell(place) && isOneCell(places[other])) {
          expected = { ...places, [key]: moved, [other]: place };
        }
      } else if (
        page < pageCount &&
        (page === 0 || isOneCell(place)) &&
        isOnBoard(moved, board.grid)
      ) {
        expected = { ...places, [key]: moved };
      }

      expect(saved !== board).toBe(expected !== null);
      if (!expected) return saved;
      expectSavedAsDrawn(saved, { rows, columns });
      const known = (all) => (hasSharedIds(board) ? onFirstPage(all) : all);
      expect(known(getPlaces(saved))).toEqual(known(expected));
      return saved;
    });

    expect(counts.allowed).toBeGreaterThan(1000);
    expect(counts.refused).toBeGreaterThan(1000);
  });

  it('drops a tile on any cell of a page left without tiles', () => {
    let drops = 0;
    for (let seed = 1; seed <= BOARDS; seed++) {
      const random = createRandom(seed);
      const int = (min, max) => min + Math.floor(random() * (max - min + 1));
      const pick = (list) => list[int(0, list.length - 1)];
      const board = {
        ...createRandomBoard({ random, int, pick }),
        isFixed: true
      };
      const pages = getPages(board);
      if (pages.length === 1 || hasSharedIds(board)) continue;

      const page = int(0, pages.length - 2);
      const emptied = removeTiles(
        board,
        pages[page].tiles.map(({ item }) => item.id)
      );
      const places = getPlaces(emptied);
      const { rows, columns } = board.grid;
      const target = {
        page,
        row: int(0, rows - 1),
        column: int(0, columns - 1)
      };
      const [key, place] = pick(
        Object.entries(places).filter(([, [, , , ...size]]) =>
          size.every((span) => span === 1)
        )
      );
      const saved = dropTile(emptied, byKey(emptied, key).id, target);

      const moved = [page, target.row, target.column, 1, 1];
      expect(place).not.toEqual(moved);
      const isLastPage = (somePlace) => somePlace[0] === pages.length - 1;
      const expected = { ...places, [key]: moved };
      expect([seed, getPlaces(saved)]).toEqual([seed, expected]);
      expect(Object.values(places).some(isLastPage)).toBe(true);
      drops++;
    }
    expect(drops).toBeGreaterThan(200);
  });

  it('changes rows and columns without moving what stays or changing a big tile', () => {
    const counts = forEachEdit((board, tools) => {
      const { int, pick } = tools;
      // Brings sizes back, so the board can always be cut again.
      if (int(0, 1)) return resizeAnyTile(board, tools);

      const { rows, columns } = board.grid;
      const size = pick([
        { rows: rows + 1, columns },
        { rows, columns: columns + 1 },
        { rows: Math.max(rows - 1, 1), columns },
        { rows, columns: Math.max(columns - 1, 1) }
      ]);
      const places = getPlaces(board);
      const saved = resizeGrid(board, size);

      const [staying, leaving] = partition(
        Object.entries(hasSharedIds(board) ? onFirstPage(places) : places),
        ([, [, row, column, rowSpan, colSpan]]) =>
          row + rowSpan <= size.rows && column + colSpan <= size.columns
      );
      const isBlocked = leaving.some(([, place]) => getCells(place).length > 1);
      const isAnyOutside = Object.values(places).some(
        (place) => !isOnBoard(place, size)
      );
      expect(hasTilesOutside(board, size)).toBe(isAnyOutside);

      expect(saved === board).toBe(isBlocked);
      if (isBlocked) return saved;
      expectSavedAsDrawn(saved, size);
      expect(getPlaces(saved)).toMatchObject(Object.fromEntries(staying));
      const canUndo = !isAnyOutside && !hasSharedIds(board);
      const restored = canUndo ? resizeGrid(saved, { rows, columns }) : board;
      expect(getPlaces(restored)).toEqual(places);
      return saved;
    });

    expect(counts.allowed).toBeGreaterThan(1000);
    expect(counts.refused).toBeGreaterThan(1000);
  });

  it('keeps the object of every tile it does not change', () => {
    forEachEdit((board, { pick }) => {
      if (hasSharedIds(board)) return board;
      const [key] = pick(Object.entries(getPlaces(board)));
      const { id } = byKey(board, key);
      const saved = resizeTile(board, id, { rowSpan: 1, colSpan: 2 });
      if (saved === board) return board;
      const copied = saved.tiles.filter((item) => {
        const old = byKey(board, item.key);
        return item !== old && JSON.stringify(item) === JSON.stringify(old);
      });
      expect(copied).toEqual([]);
      return saved;
    });
  });
});

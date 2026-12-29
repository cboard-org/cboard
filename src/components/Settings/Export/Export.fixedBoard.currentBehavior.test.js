import { saveAs } from 'file-saver';
import pdfMake from 'pdfmake/build/pdfmake';
import { getStore } from '../../../store';
import { obfImportAdapter } from '../Import/Import.helpers';
import {
  LABEL_POSITION_ABOVE,
  LABEL_POSITION_BELOW,
  LABEL_POSITION_HIDDEN
} from '../Display/Display.constants';
import { openboardExportOneAdapter, pdfExportAdapter } from './Export.helpers';
import { EMPTY_IMAGE } from './Export.constants';

rs.mock('file-saver', () => ({ saveAs: rs.fn() }));
rs.mock('../../../store');
rs.mock('../../../api/api', () => ({}));
rs.mock('pdfmake/build/pdfmake', () => ({}));
rs.mock('../../../vfs_fonts', () => ({ pdfMake: { vfs: {} } }));

const intl = { locale: 'en-US', formatMessage: ({ id }) => id };

const tiles = (ids) =>
  [...ids].map((id) => ({
    id,
    label: id,
    image: `data:image/jpeg;base64,${id}`,
    backgroundColor: 'rgb(255, 241, 118)'
  }));

const fixedBoard = ({ rows = 2, columns = 2, order, items, ...board }) => ({
  id: 'fixed',
  name: 'Fixed',
  isFixed: true,
  grid: { rows, columns, order },
  tiles: tiles(items),
  ...board
});

describe('PDF export of a fixed board', () => {
  // jsdom neither loads images nor has a canvas. These stand-ins load every
  // image and "draw" it as a text that names its background and its source.
  const imageSrc = Object.getOwnPropertyDescriptor(
    HTMLImageElement.prototype,
    'src'
  );
  let docDefinition;

  beforeEach(() => {
    Object.defineProperty(HTMLImageElement.prototype, 'src', {
      configurable: true,
      get() {
        return this.source;
      },
      set(source) {
        this.source = source;
        queueMicrotask(() => this.onload());
      }
    });
    rs.spyOn(HTMLCanvasElement.prototype, 'getContext').mockImplementation(
      function () {
        this.context = this.context || {
          fillRect: () => {},
          strokeRect: () => {},
          drawImage: ({ src }) => {
            this.drawn = src === EMPTY_IMAGE ? 'EMPTY_IMAGE' : src;
          }
        };
        return this.context;
      }
    );
    rs.spyOn(HTMLCanvasElement.prototype, 'toDataURL').mockImplementation(
      function () {
        return `${this.drawn} on ${this.context.fillStyle}`;
      }
    );
    pdfMake.createPdf = (definition) => {
      docDefinition = definition;
      return { download: (filename, callback) => callback() };
    };
  });

  afterEach(() => {
    rs.restoreAllMocks();
    Object.defineProperty(HTMLImageElement.prototype, 'src', imageSrc);
    delete pdfMake.createPdf;
  });

  async function exportContent(
    boards,
    { labelPosition = LABEL_POSITION_BELOW, picsee } = {}
  ) {
    rs.spyOn(getStore(), 'getState').mockReturnValue({
      app: { displaySettings: { labelPosition } }
    });
    await pdfExportAdapter(boards, 12, intl, picsee);
    return docDefinition.content;
  }

  // Each table cell as one line of JSON, to keep the snapshots short.
  const toLine = (cell) => JSON.stringify(cell, Object.keys(cell).sort());
  const withCellsAsLines = ({ table, ...node }) =>
    table
      ? {
          ...node,
          table: { ...table, body: table.body.map((row) => row.map(toLine)) }
        }
      : node;

  // One string per row of tiles, with a dot for each empty cell and a line
  // before each row that starts a new page.
  const placement = ([, { table }]) =>
    table.body
      .filter((_, index) => index % 2 === 0)
      .flatMap((images, index) => {
        const labels = table.body[index * 2 + 1];
        const row = labels.map(({ text }) => text || '.').join('');
        const breaks = images.map(({ pageBreak }) => pageBreak);
        return breaks.includes('before') ? ['---', row] : [row];
      });

  const gapsAndUnplacedTile = fixedBoard({
    name: 'Gaps',
    order: [
      [null, 'a'],
      ['b', null]
    ],
    items: 'abc'
  });
  gapsAndUnplacedTile.tiles[1].image = '';

  const twoPages = fixedBoard({
    name: 'Two pages',
    order: [
      ['d', 'c'],
      ['b', 'a']
    ],
    items: 'abcde'
  });

  it.each([
    [LABEL_POSITION_BELOW, 'A4', false],
    [LABEL_POSITION_ABOVE, 'A4', false],
    [LABEL_POSITION_HIDDEN, 'A4', false],
    [LABEL_POSITION_BELOW, 'PicSeePal', true],
    [LABEL_POSITION_ABOVE, 'PicSeePal', true],
    [LABEL_POSITION_HIDDEN, 'PicSeePal', true]
  ])(
    'prints two boards with label position %s in %s format',
    async (labelPosition, _, picsee) => {
      const content = await exportContent([gapsAndUnplacedTile, twoPages], {
        labelPosition,
        picsee
      });

      expect(content.map(withCellsAsLines)).toMatchSnapshot();
    }
  );

  it.each([
    ['gaps and an unplaced tile', gapsAndUnplacedTile, ['ca', 'b.']],
    ['a page break between pages', twoPages, ['dc', 'ba', '---', 'e.', '..']],
    // The page comes from the index in `tiles`, the cell from `order`.
    [
      'a tile placed by order whose index puts it on page 2',
      fixedBoard({
        order: [
          ['a', 'b'],
          ['c', 'e']
        ],
        items: 'abcde'
      }),
      ['ab', 'cd', '---', '..', '.e']
    ],
    [
      'an order larger than the board',
      fixedBoard({ order: [['a', 'b', 'c'], ['d'], ['e']], items: 'abce' }),
      ['ab', 'ce']
    ],
    [
      'an order smaller than the board',
      fixedBoard({ rows: 3, order: [['b']], items: 'abc' }),
      ['ba', 'c.', '..']
    ],
    [
      'the saved places of every page',
      fixedBoard({
        order: [
          ['a', null],
          [null, 'b'],
          [null, 'c'],
          ['d', null]
        ],
        items: 'abcd'
      }),
      ['a.', '.b', '---', '.c', 'd.']
    ],
    [
      'an empty page between two pages',
      fixedBoard({
        order: [
          ['a', null],
          [null, null],
          [null, null],
          [null, null],
          [null, 'b'],
          [null, null]
        ],
        items: 'ab'
      }),
      ['a.', '..', '---', '..', '..', '---', '.b', '..']
    ],
    // Pinned, not endorsed: a board with a single row gets no page breaks.
    [
      'the pages of a one-row board without a page break',
      fixedBoard({ rows: 1, order: [['a', 'b']], items: 'abcde' }),
      ['ab', 'cd', 'e.']
    ]
  ])('prints %s', async (_, board, rows) => {
    expect(placement(await exportContent([board]))).toEqual(rows);
  });
});

describe('OBF export of a fixed board', () => {
  const withoutImages = (board) => ({
    ...board,
    tiles: board.tiles.map(({ image, ...tile }) => tile)
  });

  async function exportFile(board) {
    await openboardExportOneAdapter(board, intl);
    const [content] = saveAs.mock.calls[0];
    return new File([content], 'fixed.obf');
  }

  const readJSON = (file) =>
    new Promise((resolve, reject) => {
      const reader = new FileReader();
      reader.onload = () => resolve(JSON.parse(reader.result));
      reader.onerror = reject;
      reader.readAsText(file);
    });

  beforeEach(() => {
    saveAs.mockClear();
  });

  it.each([
    [
      'gaps',
      [
        [null, 'a'],
        ['b', null]
      ],
      'ab'
    ],
    // Unplaced tiles are exported as buttons, but they get no cell.
    [
      'unplaced tiles',
      [
        [null, 'a'],
        [null, null]
      ],
      'abc'
    ],
    [
      'more tiles than cells',
      [
        ['a', 'b'],
        ['c', 'd']
      ],
      'abcdef'
    ]
  ])('keeps the saved grid and every tile with %s', async (_, order, items) => {
    const board = withoutImages(fixedBoard({ order, items }));

    const file = await exportFile(board);

    const { grid, buttons } = await readJSON(file);
    expect(grid).toEqual({ rows: 2, columns: 2, order });
    expect(buttons).toEqual(
      [...items].map((id) => ({
        id,
        label: id,
        background_color: 'rgb(255, 241, 118)'
      }))
    );
    expect(await obfImportAdapter(file, intl, [])).toEqual([
      { ...board, locale: 'en-US' }
    ]);
  });

  it.each([
    ['without big tiles', {}],
    ['with a big tile', { rowSpan: 2 }]
  ])('keeps the places of every page %s', async (_, spans) => {
    const order = [
      ['a', null],
      [null, 'b'],
      [null, 'c'],
      ['d', null]
    ];
    const board = withoutImages(fixedBoard({ order, items: 'abcd' }));
    Object.assign(board.tiles[0], spans);

    const file = await exportFile(board);

    // Other apps read the board as one tall page with every tile.
    expect(await readJSON(file)).toMatchObject({
      grid: { rows: 4, columns: 2, order },
      ext_cboard_rows_per_page: 2
    });
    expect(await obfImportAdapter(file, intl, [])).toEqual([
      { ...board, locale: 'en-US' }
    ]);
  });

  it.each([0, -2, 1.5, 3, '2', null])(
    'imports one tall page when the rows per page are %p',
    async (rowsPerPage) => {
      const grid = {
        rows: 4,
        columns: 1,
        order: [['a'], [null], ['b'], [null]]
      };
      const file = new File(
        [
          JSON.stringify({
            id: 'x',
            grid,
            buttons: [{ id: 'a' }, { id: 'b' }],
            ext_cboard_rows_per_page: rowsPerPage
          })
        ],
        'x.obf'
      );

      const [imported] = await obfImportAdapter(file, intl, []);

      expect(imported.grid).toEqual(grid);
      expect(imported).not.toHaveProperty('rowsPerPage');
    }
  );

  // Pinned, not endorsed: the row count comes from the order, not the board.
  it('exports as many rows as the order has', async () => {
    const board = withoutImages(
      fixedBoard({ rows: 3, order: [['a', 'b'], ['c']], items: 'abc' })
    );

    const { grid } = await readJSON(await exportFile(board));

    expect(grid).toEqual({
      rows: 2,
      columns: 2,
      order: [
        ['a', 'b'],
        ['c', null]
      ]
    });
  });
});

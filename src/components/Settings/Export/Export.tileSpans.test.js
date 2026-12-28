import { webcrypto } from 'crypto';
import { saveAs } from 'file-saver';
import pdfMake from 'pdfmake/build/pdfmake';
import { getStore } from '../../../store';
import { getGridPages } from '../../FixedGrid/utils';
import {
  cboardImportAdapter,
  obfImportAdapter,
  obzImportAdapter
} from '../Import/Import.helpers';
import {
  LABEL_POSITION_ABOVE,
  LABEL_POSITION_BELOW,
  LABEL_POSITION_HIDDEN
} from '../Display/Display.constants';
import {
  cboardExportAdapter,
  openboardExportAdapter,
  pdfExportAdapter
} from './Export.helpers';

rs.mock('file-saver', () => ({ saveAs: rs.fn() }));
rs.mock('../../../store');
rs.mock('../../../api/api', () => ({}));
rs.mock('pdfmake/build/pdfmake', () => ({}));
rs.mock('../../../vfs_fonts', () => ({ pdfMake: { vfs: {} } }));
// jsdom cannot fetch a blob: URL. createObjectURL below returns the Blob
// itself, and this reads it.
rs.mock('jszip-utils', () => ({
  getBinaryContent: (blob, callback) => {
    const reader = new global.FileReader();
    reader.onload = () => callback(null, reader.result);
    reader.readAsArrayBuffer(blob);
  }
}));

const intl = { locale: 'en-US', formatMessage: ({ id }) => id };

const fixedBoard = ({ rows, columns, order, items, spans = {} }) => ({
  id: 'fixed',
  name: 'Fixed',
  isFixed: true,
  grid: { rows, columns, order: order.map((row) => [...row]) },
  tiles: [...items].map((id) => ({
    id,
    label: id,
    backgroundColor: 'rgb(255, 241, 118)',
    ...spans[id]
  }))
});

describe('round trip of a fixed board with tile spans', () => {
  const originalCrypto = Object.getOwnPropertyDescriptor(window, 'crypto');
  const originalCreateObjectURL = window.URL.createObjectURL;
  let exported;

  beforeAll(() => {
    Object.defineProperty(window, 'crypto', {
      configurable: true,
      value: webcrypto
    });
    window.URL.createObjectURL = (blob) => (exported = blob);
  });

  beforeEach(() => {
    saveAs.mockImplementation((blob) => (exported = blob));
  });

  afterAll(() => {
    if (originalCrypto) {
      Object.defineProperty(window, 'crypto', originalCrypto);
    } else {
      delete window.crypto;
    }
    window.URL.createObjectURL = originalCreateObjectURL;
  });

  const board = fixedBoard({
    rows: 4,
    columns: 6,
    order: [
      ['a', 'b', null, 'c', 'd', 'e'],
      ['f', 'B', null, null, null, 'g'],
      ['h', null, null, null, null, null],
      ['T', 'i', null, 'j', null, 'k']
    ],
    items: 'abcdefBghTijkU',
    // T doesn't fit, so it is drawn smaller, but it keeps the size it wants.
    spans: { B: { rowSpan: 2, colSpan: 4 }, T: { rowSpan: 3 } }
  });
  const layout = ({ grid, tiles }) => getGridPages({ ...grid, items: tiles });

  it.each([
    ['OBF', () => openboardExportAdapter(board, intl), obfImportAdapter],
    ['OBZ', () => openboardExportAdapter([board], intl), obzImportAdapter],
    ['Cboard JSON', () => cboardExportAdapter([board]), cboardImportAdapter]
  ])('keeps sizes and positions in %s', async (_, exportBoard, importFile) => {
    rs.spyOn(HTMLAnchorElement.prototype, 'click').mockImplementation(() => {});
    await exportBoard();
    const [imported] = await importFile(new File([exported], 'f'), intl, []);

    expect(imported.tiles).toEqual(board.tiles);
    expect(imported.grid).toEqual(board.grid);
    expect(layout(imported)).toEqual(layout(board));
    expect(layout(imported)[0].tiles).toContainEqual(
      expect.objectContaining({ row: 1, column: 1, rowSpan: 2, colSpan: 4 })
    );
  });

  it('writes only spans above 1, and only on buttons', async () => {
    await openboardExportAdapter(
      fixedBoard({
        rows: 1,
        columns: 4,
        order: [['a', null, 'b', 'c']],
        items: 'abc',
        spans: { a: { rowSpan: 1, colSpan: 2 }, b: { rowSpan: 'x' } }
      }),
      intl
    );
    const reader = new FileReader();
    await new Promise((resolve) => {
      reader.onload = resolve;
      reader.readAsText(exported);
    });

    const { buttons, ...obf } = JSON.parse(reader.result);
    const spanKeys = (json) => Object.keys(json).filter((k) => /span/.test(k));
    expect(buttons.map(spanKeys)).toEqual([['ext_cboard_col_span'], [], []]);
    expect(buttons[0].ext_cboard_col_span).toBe(2);
    expect(spanKeys(obf)).toEqual([]);
  });
});

describe('PDF export of a fixed board with tile spans', () => {
  // jsdom neither loads images nor has a canvas. These stand-ins load every
  // image and "draw" it as a text that names its size and its source.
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
        const size = source.includes('wide') ? [400, 200] : [150, 150];
        ['naturalWidth', 'naturalHeight'].forEach((key, i) =>
          Object.defineProperty(this, key, {
            configurable: true,
            value: size[i]
          })
        );
        queueMicrotask(() => this.onload());
      }
    });
    rs.spyOn(HTMLCanvasElement.prototype, 'getContext').mockImplementation(
      function () {
        const drawImage = ({ src }) => (this.drawn = src);
        const noop = () => {};
        return { fillRect: noop, strokeRect: noop, scale: noop, drawImage };
      }
    );
    rs.spyOn(HTMLCanvasElement.prototype, 'toDataURL').mockImplementation(
      function () {
        return this.drawn.startsWith('/')
          ? `${this.width}x${this.height} ${this.drawn}`
          : '-';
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

  const withImages = (board, images = {}) => ({
    ...board,
    tiles: board.tiles.map((tile) => ({
      ...tile,
      image: images[tile.id] || `data:image/jpeg;base64,${tile.id}`
    }))
  });

  async function exportTable(
    board,
    { labelPosition = LABEL_POSITION_BELOW, picsee = false } = {}
  ) {
    rs.spyOn(getStore(), 'getState').mockReturnValue({
      app: { displaySettings: { labelPosition } }
    });
    await pdfExportAdapter([board], 12, intl, picsee);
    return docDefinition.content[docDefinition.content.length - 1].table;
  }

  const getImage = (cell) => (cell.stack ? cell.stack[1] : cell);

  // One string per table row: "[a]" is the image of tile a, "a" its label,
  // "[-]" and "_" those of an empty cell, "." a covered cell, and "3x2" how
  // many table rows and columns a cell merges.
  const draw = ({ body }) =>
    body.map((row) =>
      row
        .map((cell) => {
          if (cell === '') return '.';
          const { image } = getImage(cell);
          const name = image
            ? `[${image.split(',').pop()}]`
            : cell.text.trim() || '_';
          const { rowSpan = 1, colSpan = 1 } = cell;
          return rowSpan * colSpan > 1 ? `${name}${rowSpan}x${colSpan}` : name;
        })
        .join(' ')
    );

  const bigTile = withImages(
    fixedBoard({
      rows: 3,
      columns: 4,
      order: [
        ['a', 'b', 'c', null],
        ['d', 'B', null, null],
        ['e', null, null, null]
      ],
      items: 'abcdBe',
      spans: { B: { rowSpan: 2, colSpan: 3 } }
    })
  );

  it.each([
    [
      LABEL_POSITION_BELOW,
      [
        '[a] [b] [c] [-]',
        'a b c _',
        '[d] [B]3x3 . .',
        'd . . .',
        '[e] . . .',
        'e B1x3 . .'
      ]
    ],
    [
      LABEL_POSITION_ABOVE,
      [
        'a b c _',
        '[a] [b] [c] [-]',
        'd B1x3 . .',
        '[d] [B]3x3 . .',
        'e . . .',
        '[e] . . .'
      ]
    ],
    [
      LABEL_POSITION_HIDDEN,
      [
        '_ _ _ _',
        '[a] [b] [c] [-]',
        '_ _1x3 . .',
        '[d] [B]3x3 . .',
        '_ . . .',
        '[e] . . .'
      ]
    ]
  ])('merges the cells with label position %s', async (labelPosition, rows) => {
    const a4 = await exportTable(bigTile, { labelPosition });
    const picsee = await exportTable(bigTile, { labelPosition, picsee: true });

    expect(draw(a4)).toEqual(rows);
    expect(draw(picsee)).toEqual(rows);
    [a4, picsee].forEach(({ body }) =>
      body.forEach((row) => expect(row).toHaveLength(4))
    );
  });

  // The height of two images, and of the label row and gaps between them.
  it.each([
    ['A4', false, 100, 2 * 100 + 14.0625 + 12],
    ['PicSeePal', true, 84, 2 * 84 + 14.0625 + 12]
  ])('enlarges the image in %s', async (_, picsee, small, big) => {
    const { body } = await exportTable(bigTile, { picsee });

    expect(body[2][0].width).toBe(small);
    expect(getImage(body[2][1])).toMatchObject({
      width: big,
      margin: [0, 0, 0, 0]
    });
    expect(body[5][1].fontSize).toBe(body[1][0].fontSize);
  });

  it('centres an image that is limited by the width of the tile', async () => {
    const board = fixedBoard({
      rows: 2,
      columns: 6,
      order: [['T', 'W', null, 'a', 'b', 'c'], []],
      items: 'TWabc',
      spans: { T: { rowSpan: 2 }, W: { rowSpan: 2, colSpan: 2 } }
    });
    const wide = 'data:image/jpeg;base64,wide';

    const { body, widths } = await exportTable(withImages(board, { W: wide }));

    const [tall, photo] = body[0].map(getImage);
    const height = 2 * 100 + 14.0625 + 12;
    expect(tall.width).toBeCloseTo(widths[0]);
    expect(tall.margin[1]).toBeCloseTo((height - tall.width) / 2);
    expect(photo.width).toBeCloseTo(widths[0] * 2 + 2);
    expect(photo.margin[1]).toBeCloseTo((height - photo.width / 2) / 2);
  });

  it('draws the symbol of a tall tile with more pixels', async () => {
    const symbol = '/symbols/a.svg';
    const { body } = await exportTable(
      withImages(bigTile, { B: symbol, d: symbol })
    );

    expect(body[2][0].image).toBe(`150x150 ${symbol}`);
    expect(getImage(body[2][1]).image).toBe(`300x300 ${symbol}`);
  });

  it('gives a height only to rows without content of their own', async () => {
    const board = fixedBoard({
      rows: 3,
      columns: 4,
      order: [['a'], ['B'], []],
      items: 'aB',
      spans: { B: { rowSpan: 2, colSpan: 4 } }
    });

    const { heights } = await exportTable(withImages(board));

    expect(heights).toEqual(['auto', 'auto', 100, 14.0625, 100, 'auto']);
  });

  it.each([
    ['two rows', 2, ['[B]3x2 . [a]', '. . a', '. . [b]', 'B1x2 . b'], [4]],
    ['one row', 1, ['[B]1x2 . [a]', 'B1x2 . a', '[b] [c] [d]', 'b c d'], [2, 4]]
  ])(
    'prints later pages of a board with %s as 1x1 tiles after a page break',
    async (_, rows, firstRows, breakRows) => {
      const board = fixedBoard({
        rows,
        columns: 3,
        order: [['B', null, 'a']],
        items: 'BabcdeC',
        spans: { B: { rowSpan: rows, colSpan: 2 }, C: { colSpan: 2 } }
      });

      const table = await exportTable(withImages(board));

      expect(draw(table).slice(0, 4)).toEqual(firstRows);
      expect(draw(table).join()).toMatch(/\[C\] /);
      table.body.forEach((row, index) => {
        const pageBreak = breakRows.includes(index) ? 'before' : undefined;
        row.forEach((cell) => expect(cell.pageBreak).toBe(pageBreak));
      });
    }
  );

  it('prints a tile that does not fit as small as the screen shows it', async () => {
    const board = fixedBoard({
      rows: 2,
      columns: 3,
      order: [
        ['B', null, 'a'],
        [null, 'b', null]
      ],
      items: 'Bab',
      spans: { B: { rowSpan: 5, colSpan: 5 } }
    });

    expect(draw(await exportTable(withImages(board)))).toEqual([
      '[B]1x2 . [a]',
      'B1x2 . a',
      '[-] [b] [-]',
      '_ b _'
    ]);
  });

  it('ignores invalid spans', async () => {
    const options = {
      rows: 2,
      columns: 2,
      order: [
        [null, 'a'],
        ['b', null]
      ],
      items: 'abcde'
    };
    const spans = {
      a: { rowSpan: 0, colSpan: -2 },
      b: { rowSpan: '2', colSpan: 1.5 },
      c: { rowSpan: null, colSpan: 1 }
    };

    const table = await exportTable(
      withImages(fixedBoard({ ...options, spans }))
    );

    expect(table).toEqual(await exportTable(withImages(fixedBoard(options))));
    expect(table).not.toHaveProperty('heights');
  });
});

import { webcrypto } from 'crypto';
import { saveAs } from 'file-saver';
import * as _ from 'lodash';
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

  // The importer takes the number of rows from the order.
  it.each([
    ['shorter', [['B', null, 'a']]],
    ['missing', undefined],
    ['longer', [['B', null, 'a'], [], ['b'], ['c'], ['d', null, null, 'e']]]
  ])('keeps the rows of a board whose order is %s', async (_, order) => {
    const short = fixedBoard({
      rows: 3,
      columns: 3,
      order: [],
      items: 'Babc',
      spans: { B: { rowSpan: 3, colSpan: 2 } }
    });
    short.grid.order = order;
    const saved = JSON.stringify(short);

    await openboardExportAdapter([short], intl);
    const [imported] = await obzImportAdapter(
      new File([exported], 'f'),
      intl,
      []
    );

    expect(imported.grid).toMatchObject({ rows: 3, columns: 3 });
    imported.grid.order.forEach((row) => expect(row).toHaveLength(3));
    expect(imported.grid.order).toHaveLength(3);
    expect(layout(imported)).toEqual(layout(short));
    expect(JSON.stringify(short)).toBe(saved);
  });

  it('writes a board without a grid as the screen shows it', async () => {
    const { grid, ...board } = fixedBoard({
      rows: 5,
      columns: 5,
      order: [],
      items: 'abBcdefg',
      spans: { B: { colSpan: 2 } }
    });

    await openboardExportAdapter([board], intl);
    const [imported] = await obzImportAdapter(
      new File([exported], 'f'),
      intl,
      []
    );

    expect(imported.grid).toMatchObject({ rows: 5, columns: 5 });
    expect(layout(imported)).toEqual(layout({ ...board, grid }));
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
  // image and "draw" it as a text that names its size and scale.
  const imageSrc = Object.getOwnPropertyDescriptor(
    HTMLImageElement.prototype,
    'src'
  );
  const getNaturalSize = (source) =>
    ({ wide: [400, 200], tall: [200, 400] })[source.split(',').pop()] || [
      150, 150
    ];
  let docDefinition;

  beforeEach(() => {
    Object.defineProperty(HTMLImageElement.prototype, 'src', {
      configurable: true,
      get() {
        return this.source;
      },
      set(source) {
        this.source = source;
        const size = getNaturalSize(source);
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
        const scale = (x, y) => (this.scaled = `${x},${y}`);
        const noop = () => {};
        return { fillRect: noop, strokeRect: noop, scale, drawImage };
      }
    );
    rs.spyOn(HTMLCanvasElement.prototype, 'toDataURL').mockImplementation(
      function () {
        return this.drawn.startsWith('/')
          ? `${this.width}x${this.height} scaled ${this.scaled}`
          : '-';
      }
    );
    pdfMake.createPdf = (definition) => ({
      download: (filename, callback) => {
        docDefinition = definition;
        callback();
      },
      getStream: (options, callback) => {
        let top = 0;
        definition.content.forEach((node) => {
          if (node.pageBreak) top = 0;
          if (node.table) top += getHeight(node.table);
          definition.pageBreakBefore({ ...node, startPosition: { top } });
        });
        callback();
      }
    });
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

  const getImage = (cell) => (cell.stack ? cell.stack[1] : cell);

  // Stands in for pdfmake's layout, with 20 characters in each line of text.
  const getHeight = ({ body, heights }) =>
    body.reduce((total, row, index) => {
      const contents = row
        .filter((cell) => cell !== '' && !(cell.rowSpan > 1))
        .map((cell) => {
          if (cell.text !== undefined) {
            return Math.ceil(cell.text.length / 20) * cell.fontSize * 1.171875;
          }
          const { image, width } = getImage(cell);
          const [naturalWidth, naturalHeight] = getNaturalSize(image);
          return (width * naturalHeight) / naturalWidth;
        });
      const height = heights[index] === 'auto' ? 0 : heights[index];
      return total + Math.max(height, ...contents) + 6;
    }, 2);

  async function exportTables(
    board,
    {
      labelPosition = LABEL_POSITION_BELOW,
      picsee = false,
      labelFontSize = 12
    } = {}
  ) {
    rs.spyOn(getStore(), 'getState').mockReturnValue({
      app: { displaySettings: { labelPosition } }
    });
    await pdfExportAdapter([board], labelFontSize, intl, picsee);
    const content = docDefinition.content[docDefinition.content.length - 1];
    return content.stack || [content];
  }

  const exportTable = async (...args) => (await exportTables(...args))[0].table;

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

    expect(body[2][0].image).toBe('150x150 scaled undefined');
    expect(getImage(body[2][1]).image).toBe('300x300 scaled 2,2');
  });

  it('limits the pixels of a tile on a board with too many rows', async () => {
    const board = fixedBoard({
      rows: 100,
      columns: 2,
      order: [['B', 'a']],
      items: 'Ba',
      spans: { B: { rowSpan: 100 } }
    });

    const { body } = await exportTable(
      withImages(board, { B: '/symbols/a.svg' })
    );

    expect(getImage(body[0][0]).image).toBe('1800x1800 scaled 12,12');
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
    ['two rows', 2, ['[B]3x2 . [a]', '. . a', '. . [b]', 'B1x2 . b'], 2],
    ['one row', 1, ['[B]1x2 . [a]', 'B1x2 . a'], 3]
  ])(
    'prints later pages of a board with %s as 1x1 tiles after a page break',
    async (_, rows, firstPage, pageCount) => {
      const board = fixedBoard({
        rows,
        columns: 3,
        order: [['B', null, 'a']],
        items: 'BabcdeC',
        spans: { B: { rowSpan: rows, colSpan: 2 }, C: { colSpan: 2 } }
      });

      const [first, ...later] = await exportTables(withImages(board));

      expect(draw(first.table)).toEqual(firstPage);
      expect(first.pageBreak).toBeUndefined();
      expect(later).toHaveLength(pageCount - 1);
      later.forEach(({ table, pageBreak }) => {
        expect(pageBreak).toBe('before');
        expect(draw(table).join()).not.toMatch(/\d|\./);
      });
      expect(later.map(({ table }) => draw(table).join(' ')).join(' ')).toMatch(
        /\[C\] /
      );
    }
  );

  describe('when the tiles are too tall for the PDF page', () => {
    const labels = (label, ids) =>
      Object.fromEntries([...ids].map((id) => [id, { label }]));
    const fiveRows = ({ spans = {}, items = 'abcdefB' }) =>
      withImages(
        fixedBoard({
          rows: 5,
          columns: 3,
          order: [['a', 'b', 'c'], ['d'], ['e'], ['B', null, 'f'], []],
          items,
          spans: { ...spans, B: { rowSpan: 2, colSpan: 2, ...spans.B } }
        })
      );
    const getTexts = ({ body }) =>
      _.flatten(body)
        .map(({ text }) => text)
        .filter(Boolean);

    it.each([
      ['A4 with large labels', {}, { labelFontSize: 16 }],
      [
        'A4 with a label that wraps',
        { spans: labels('a'.repeat(90), 'a') },
        {}
      ],
      [
        'a later page with labels that wrap',
        { spans: labels('a'.repeat(90), 'r'), items: 'abcdefBghijklmnopqr' },
        {}
      ],
      ['PicSeePal', { spans: labels('a'.repeat(90), 'a') }, { picsee: true }]
    ])('makes all images a bit smaller on %s', async (_, board, options) => {
      const available = options.picsee ? 375.28 : 555.28;

      const tables = await exportTables(fiveRows(board), options);

      const heights = tables.map(({ table }) => getHeight(table));
      expect(Math.max(...heights)).toBeLessThanOrEqual(available);
      expect(Math.max(...heights)).toBeGreaterThan(available - 2);
      const widths = tables.flatMap(({ table }) =>
        table.body
          .flat()
          .filter(({ image }) => image)
          .map(({ width }) => width)
      );
      expect(new Set(widths).size).toBe(1);
      expect(widths[0]).toBeLessThan(options.picsee ? 45 : 80);
    });

    it('keeps a tall photo within its row before it shrinks the images', async () => {
      const board = fiveRows({});
      board.tiles[0].image = 'data:image/jpeg;base64,tall';

      const { body } = await exportTable(board);

      expect(body[0].map(({ width }) => width)).toEqual([40, 80, 80]);
    });

    it('keeps the big tile and every whole label with long labels', async () => {
      const label = 'a'.repeat(200);
      const table = await exportTable(
        fiveRows({ spans: labels(label, 'abcdefB') })
      );

      expect(getHeight(table)).toBeLessThanOrEqual(555.28);
      expect(draw({ body: table.body.filter((_, i) => i % 2 === 0) })).toEqual([
        '[a] [b] [c]',
        '[d] [-] [-]',
        '[e] [-] [-]',
        '[B]3x2 . [f]',
        '. . [-]'
      ]);
      expect(getTexts(table)).toEqual(Array(7).fill(label));
    });

    const phrase = 'I need help opening my bottle of water please';
    const phraseOnEveryRow = withImages(
      fixedBoard({
        rows: 12,
        columns: 12,
        order: [...'Babcdefghijk'].map((id) =>
          id === 'B' ? [id] : [null, null, id]
        ),
        items: 'Babcdefghijk',
        spans: _.merge(labels(phrase, 'Babcdefghijk'), {
          B: { rowSpan: 2, colSpan: 2 }
        })
      })
    );
    const endless = 'a'.repeat(5000);
    it.each([
      ['a phrase on every row in PicSeePal', phraseOnEveryRow, phrase, true],
      [
        'endless labels in A4',
        fiveRows({ spans: labels(endless, 'abcdefB') }),
        endless,
        false
      ]
    ])(
      'prints 1x1 tiles rather than shorten %s',
      async (_, board, label, picsee) => {
        const table = await exportTable(board, { picsee });

        expect(getTexts(table)).toEqual(board.tiles.map(() => label));
        const cells = table.body.flat();
        expect(cells.filter((cell) => cell.rowSpan || cell.colSpan)).toEqual(
          []
        );
        expect(cells.filter(({ image }) => image?.endsWith(',B'))).toHaveLength(
          1
        );
      }
    );

    it('shrinks a board that has a number as a label', async () => {
      const table = await exportTable(
        fiveRows({ spans: { a: { label: 5 } } }),
        { labelFontSize: 16 }
      );

      expect(getHeight(table)).toBeLessThanOrEqual(555.28);
      expect(getTexts(table)).toContain('5');
    });

    it.each([
      [
        'saved',
        [['B', null], [], ['a']],
        ['[B] .', '. .', '[a] [b]', '[b] [-]']
      ],
      ['missing', undefined, ['[B] [a]', '[b] [b]', '[-] [-]', '[-] [-]']]
    ])(
      'prints 1x1 tiles when no size fits, with the order %s',
      async (_, order, expected) => {
        const board = fixedBoard({
          rows: 40,
          columns: 2,
          order: [],
          items: 'Babb',
          spans: { B: { rowSpan: 2, colSpan: 2 } }
        });
        board.grid.order = order;

        const { body } = await exportTable(withImages(board));

        expect(body).toHaveLength(80);
        const images = body.flat().filter(({ image }) => image);
        expect(images.map(({ width }) => width)).toEqual(images.map(() => 150));
        expect(
          draw({ body: body.filter((_, i) => i % 2 === 0) }).slice(0, 4)
        ).toEqual(expected);
      }
    );
  });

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

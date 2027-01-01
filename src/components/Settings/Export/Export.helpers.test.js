import { webcrypto } from 'crypto';
import JSZip from 'jszip';
import { saveAs } from 'file-saver';
import pdfMake from 'pdfmake/build/pdfmake';
import { getStore } from '../../../store';
import {
  cboardExportAdapter,
  openboardExportManyAdapter,
  openboardExportOneAdapter,
  pdfExportAdapter
} from './Export.helpers';
import { CBOARD_OBF_CONSTANTS, EMPTY_IMAGE } from './Export.constants';

rs.mock('file-saver', () => ({ saveAs: rs.fn() }));
rs.mock('../../../store');
// The PDF font bundle is large and the OpenBoard export doesn't use it.
rs.mock('pdfmake/build/pdfmake', () => ({}));
rs.mock('../../../vfs_fonts', () => ({ pdfMake: { vfs: {} } }));

const intl = {
  locale: 'en-US',
  formatMessage: ({ id }) => `translated:${id}`
};

const originalCrypto = Object.getOwnPropertyDescriptor(window, 'crypto');

beforeAll(() => {
  Object.defineProperty(window, 'crypto', {
    configurable: true,
    value: webcrypto
  });
});

afterAll(() => {
  if (originalCrypto) {
    Object.defineProperty(window, 'crypto', originalCrypto);
  } else {
    delete window.crypto;
  }
});

const readBlob = (blob, mode = 'readAsText') =>
  new Promise((resolve, reject) => {
    const reader = new FileReader();
    reader.onload = () => resolve(reader.result);
    reader.onerror = reject;
    reader[mode](blob);
  });

// Exports one board as OBF and returns the parsed file with the generated
// image ids replaced by image-1, image-2... in order of appearance.
async function exportOBF(board) {
  await openboardExportOneAdapter(board, intl);
  expect(saveAs).toHaveBeenCalledTimes(1);
  const [blob, filename] = saveAs.mock.calls[0];
  const obf = JSON.parse(await readBlob(blob));

  const generatedIds = obf.images.map((image) => image.id);
  expect(new Set(generatedIds).size).toBe(generatedIds.length);
  const stableId = (id) => `image-${generatedIds.indexOf(id) + 1}`;
  obf.images.forEach((image) => {
    image.id = stableId(image.id);
  });
  obf.buttons.forEach((button) => {
    if (button.image_id) {
      expect(generatedIds).toContain(button.image_id);
      button.image_id = stableId(button.image_id);
    }
  });

  return { obf, filename };
}

const ordinaryBoard = {
  id: 'food',
  name: 'Food',
  nameKey: 'cboard.boards.food',
  hidden: false,
  tiles: [
    {
      id: 't1',
      labelKey: 'cboard.symbol.apple',
      image: EMPTY_IMAGE,
      backgroundColor: 'rgb(255, 241, 118)',
      borderColor: 'rgb(0, 0, 0)'
    },
    {
      id: 't2',
      label: 'My snack',
      vocalization: 'I want my snack',
      image: EMPTY_IMAGE
    },
    { id: 't3', labelKey: 'cboard.symbol.clear', action: ':clear' },
    {
      id: 't4',
      labelKey: 'cboard.symbol.food',
      loadBoard: 'food',
      hidden: true
    },
    { id: 't5', label: 'Drinks', loadBoard: 'board-not-exported' },
    { id: 't6', label: 'six' },
    { id: 't7' }
  ]
};

const fixedBoard = {
  id: 'fixed',
  name: 'Fixed',
  isFixed: true,
  grid: {
    rows: 2,
    columns: 2,
    order: [
      ['a', 'b'],
      [null, 'c']
    ]
  },
  tiles: [
    { id: 'a', label: 'A', image: EMPTY_IMAGE },
    { id: 'b', label: 'B' },
    { id: 'c', label: 'C' }
  ]
};

const embeddedImage = (id) => ({
  id,
  data: EMPTY_IMAGE,
  content_type: 'image/png',
  width: 300,
  height: 300
});

describe('OpenBoard export of a single board', () => {
  beforeEach(() => {
    saveAs.mockClear();
  });

  it('exports an ordinary board in rows of six', async () => {
    const { obf, filename } = await exportOBF(ordinaryBoard);

    expect(filename).toMatch(/^[\d_-]+-Food board\.obf$/);
    expect(obf).toEqual({
      format: 'open-board-0.1',
      id: 'food',
      locale: 'en-US',
      name: 'Food',
      url: `${CBOARD_OBF_CONSTANTS.URL}food`,
      license: CBOARD_OBF_CONSTANTS.LICENSE,
      images: [embeddedImage('image-1'), embeddedImage('image-2')],
      buttons: [
        {
          id: 't1',
          ext_cboard_label_key: 'cboard.symbol.apple',
          label: 'translated:cboard.symbol.apple',
          border_color: 'rgb(0, 0, 0)',
          background_color: 'rgb(255, 241, 118)',
          image_id: 'image-1'
        },
        {
          id: 't2',
          // Pinned, not endorsed: a label the user typed is looked up as a
          // message id. Update this expectation if that is ever fixed.
          label: 'translated:My snack',
          vocalization: 'I want my snack',
          image_id: 'image-2'
        },
        {
          id: 't3',
          ext_cboard_label_key: 'cboard.symbol.clear',
          label: 'translated:cboard.symbol.clear',
          action: ':clear'
        },
        {
          id: 't4',
          ext_cboard_label_key: 'cboard.symbol.food',
          ext_cboard_hidden: true,
          label: 'translated:cboard.symbol.food',
          load_board: {
            name: 'Food',
            path: 'boards/food.obf'
          }
        },
        // A link to a board that is not part of the export is dropped.
        { id: 't5', label: 'translated:Drinks' },
        { id: 't6', label: 'translated:six' },
        { id: 't7', label: '' }
      ],
      sounds: [],
      grid: {
        rows: 2,
        columns: 6,
        order: [
          ['t1', 't2', 't3', 't4', 't5', 't6'],
          ['t7', null, null, null, null, null]
        ]
      },
      description_html: 'translated:cboard.boards.food',
      ext_cboard_name_key: 'cboard.boards.food',
      ext_cboard_hidden: false
    });
  });

  it('exports a fixed-grid board with its own grid order', async () => {
    const { obf, filename } = await exportOBF(fixedBoard);

    expect(filename).toMatch(/^[\d_-]+-Fixed board\.obf$/);
    expect(obf).toEqual({
      format: 'open-board-0.1',
      id: 'fixed',
      locale: 'en-US',
      name: 'Fixed',
      url: `${CBOARD_OBF_CONSTANTS.URL}fixed`,
      license: CBOARD_OBF_CONSTANTS.LICENSE,
      images: [embeddedImage('image-1')],
      buttons: [
        { id: 'a', label: 'translated:A', image_id: 'image-1' },
        { id: 'b', label: 'translated:B' },
        { id: 'c', label: 'translated:C' }
      ],
      sounds: [],
      grid: {
        rows: 2,
        columns: 2,
        order: [
          ['a', 'b'],
          [null, 'c']
        ]
      },
      description_html: ''
    });
  });

  // One empty row, the fewest a board can have, so the board imports as a
  // fixed-grid board that can take new tiles.
  it('exports a board with no tiles as one empty row', async () => {
    const { obf } = await exportOBF({ id: 'empty', name: 'Empty', tiles: [] });

    expect(obf.buttons).toEqual([]);
    expect(obf.grid).toEqual({
      rows: 1,
      columns: 6,
      order: [[null, null, null, null, null, null]]
    });
  });

  it('exports a fixed-grid board with no tiles with its own grid', async () => {
    const grid = {
      rows: 2,
      columns: 2,
      order: [
        [null, null],
        [null, null]
      ]
    };
    const { obf } = await exportOBF({
      id: 'empty',
      name: 'Empty',
      isFixed: true,
      grid,
      tiles: []
    });

    expect(obf.buttons).toEqual([]);
    expect(obf.grid).toEqual(grid);
  });
});

// Default boards have a nameKey and no name. Boards that users make have a name.
describe('board names', () => {
  const nameKey = 'cboard.symbol.snacks';
  const namesIntl = {
    locale: 'es-ES',
    messages: { [nameKey]: 'Bocadillos' },
    formatMessage: ({ id }) => namesIntl.messages[id] || id
  };
  const snacks = {
    id: 'snacks',
    nameKey,
    tiles: [{ id: 't1', label: 'Lucy', loadBoard: 'lucy' }]
  };
  const lucy = { id: 'lucy', name: 'Lucy', tiles: [] };

  beforeEach(() => {
    saveAs.mockClear();
  });

  it('names a default board in OBF and its file as on screen', async () => {
    await openboardExportOneAdapter(snacks, namesIntl);

    const [blob, filename] = saveAs.mock.calls[0];
    expect(JSON.parse(await readBlob(blob)).name).toBe('Bocadillos');
    expect(filename).toMatch(/^[\d_-]+-Bocadillos board\.obf$/);
  });

  it('names the boards of an OBZ and the links between them', async () => {
    await openboardExportManyAdapter([snacks, lucy], namesIntl);

    const zip = await JSZip.loadAsync(
      await readBlob(saveAs.mock.calls[0][0], 'readAsArrayBuffer')
    );
    const obf = JSON.parse(await zip.file('boards/snacks.obf').async('string'));
    expect(obf.name).toBe('Bocadillos');
    expect(obf.buttons[0].load_board.name).toBe('Lucy');
  });

  it('names the file of an OBZ or JSON with one default board', async () => {
    const click = rs
      .spyOn(HTMLAnchorElement.prototype, 'click')
      .mockImplementation(() => {});
    const createObjectURL = window.URL.createObjectURL;
    window.URL.createObjectURL = () => 'blob:test';

    await openboardExportManyAdapter([snacks], namesIntl);
    await cboardExportAdapter([snacks], undefined, namesIntl);

    const jsonFile = click.mock.contexts[0].getAttribute('download');
    window.URL.createObjectURL = createObjectURL;
    click.mockRestore();
    expect(saveAs.mock.calls[0][1]).toMatch(/^[\d_-]+-Bocadillos board\.obz$/);
    expect(jsonFile).toMatch(/^[\d_-]+-Bocadillos board\.json$/);
  });

  it('prints the name of a default board on the PDF', async () => {
    let docDefinition;
    pdfMake.createPdf = (definition) => {
      docDefinition = definition;
      return { download: (filename, callback) => callback() };
    };

    await pdfExportAdapter([{ ...snacks, tiles: [] }], 12, namesIntl);

    delete pdfMake.createPdf;
    expect(docDefinition.content[0].text).toBe('Bocadillos');
  });
});

it('keeps OBZ image IDs consistent across boards and the manifest', async () => {
  saveAs.mockClear();
  await openboardExportManyAdapter([ordinaryBoard, fixedBoard], intl);
  expect(saveAs).toHaveBeenCalledTimes(1);
  const [blob] = saveAs.mock.calls[0];
  const zip = await JSZip.loadAsync(await readBlob(blob, 'readAsArrayBuffer'));
  const manifest = JSON.parse(await zip.file('manifest.json').async('string'));
  const ids = [];

  for (const board of [ordinaryBoard, fixedBoard]) {
    const obf = JSON.parse(
      await zip.file(manifest.paths.boards[board.id]).async('string')
    );
    for (const image of obf.images) {
      expect(image.id).toMatch(/^[0-9a-f]{24}$/);
      expect(obf.buttons.some((button) => button.image_id === image.id)).toBe(
        true
      );
      expect(image.path).toMatch(/^images\/[^/]/);
      expect(manifest.paths.images[image.id]).toBe(image.path);
      expect(
        (await zip.file(image.path).async('uint8array')).length
      ).toBeGreaterThan(0);
      ids.push(image.id);
    }
  }

  expect(ids).toHaveLength(3);
  expect(new Set(ids).size).toBe(ids.length);
  expect(Object.keys(manifest.paths.images)).toEqual(ids);
});

describe('mobile exports', () => {
  const board = { id: 'home', name: 'Home', tiles: [] };
  const createWriter = rs.fn();

  beforeEach(() => {
    rs.spyOn(console, 'log').mockImplementation(() => {});
    window.cordova = {
      platformId: 'ios',
      plugins: { permissions: { checkPermission: rs.fn() } }
    };
    window.LocalFileSystem = { PERSISTENT: 1 };
    window.requestFileSystem = (type, size, success) => {
      const getFile = (name, options, ready) => ready({ createWriter });
      success({ root: { getFile } });
    };
    pdfMake.createPdf = () => ({ getBuffer: (done) => done(new Uint8Array()) });
  });

  afterEach(() => {
    rs.restoreAllMocks();
    delete window.cordova;
    delete window.LocalFileSystem;
    delete window.requestFileSystem;
    delete pdfMake.createPdf;
  });

  it('waits for the native JSON write to finish', async () => {
    const writer = { write: rs.fn() };
    createWriter.mockImplementationOnce((ready) => ready(writer));
    const finished = rs.fn();
    const exporting = cboardExportAdapter([board]).then(finished);

    await Promise.resolve();
    expect(writer.write).toHaveBeenCalledTimes(1);
    expect(finished).not.toHaveBeenCalled();
    writer.onwriteend();
    await exporting;
    expect(finished).toHaveBeenCalledTimes(1);
  });

  it.each([
    ['OBF', () => openboardExportOneAdapter(board, intl)],
    ['OBZ', () => openboardExportManyAdapter([board], intl)],
    ['JSON', () => cboardExportAdapter([board])],
    ['PDF', () => pdfExportAdapter([board], 12, intl)]
  ])('%s rejects when the file write fails', async (_, exportFile) => {
    const error = new Error('disk full');
    const writer = { write: () => setTimeout(() => writer.onerror(error), 0) };
    createWriter.mockImplementationOnce((ready) => ready(writer));

    await expect(exportFile()).rejects.toBe(error);
  });

  it('rejects when Cordova cannot create a writer', async () => {
    const error = new Error('cannot create writer');
    createWriter.mockImplementationOnce((ready, fail) => fail(error));

    await expect(openboardExportOneAdapter(board, intl)).rejects.toBe(error);
  });
});

describe('PDF export', () => {
  afterEach(() => {
    rs.restoreAllMocks();
    delete pdfMake.createPdf;
  });

  // Tiles imported from other tools' .obz files can lack a colour.
  it('prints a tile that has no background colour on white', async () => {
    rs.spyOn(getStore(), 'getState').mockReturnValue({
      app: { displaySettings: {} }
    });
    let docDefinition;
    pdfMake.createPdf = rs.fn((definition) => {
      docDefinition = definition;
      return { download: (filename, callback) => callback() };
    });
    // A JPEG data URL is used as it is, without drawing it on a canvas.
    const image = 'data:image/jpeg;base64,/9j/';

    await pdfExportAdapter(
      [{ id: 'imported', name: 'Imported', tiles: [{ id: 't1', image }] }],
      14,
      intl
    );

    const [, { table }] = docDefinition.content;
    const [[imageCell], [labelCell]] = table.body;
    expect(imageCell).toMatchObject({ image, fillColor: '#FFFFFF' });
    expect(labelCell.fillColor).toBe('#FFFFFF');
  });

  // Exports a PDF of one tile. Returns its two cells and the colours painted
  // behind the symbol, as jsdom neither loads images nor draws on a canvas.
  async function exportTileWithColor(backgroundColor) {
    rs.spyOn(getStore(), 'getState').mockReturnValue({
      app: { displaySettings: {} }
    });
    rs.spyOn(
      window.HTMLImageElement.prototype,
      'src',
      'set'
    ).mockImplementation(function () {
      this.onload();
    });
    const paintedColors = [];
    rs.spyOn(window.HTMLCanvasElement.prototype, 'getContext').mockReturnValue({
      fillRect() {
        paintedColors.push(this.fillStyle);
      },
      drawImage() {}
    });
    rs.spyOn(window.HTMLCanvasElement.prototype, 'toDataURL').mockReturnValue(
      'data:image/jpeg;base64,/9j/'
    );
    let docDefinition;
    pdfMake.createPdf = rs.fn((definition) => {
      docDefinition = definition;
      return { download: (filename, callback) => callback() };
    });
    const tile = { id: 't1', image: '/symbols/a.svg', backgroundColor };

    await pdfExportAdapter(
      [{ id: 'imported', name: 'Imported', tiles: [tile] }],
      14,
      intl
    );

    const [, { table }] = docDefinition.content;
    const [[imageCell], [labelCell]] = table.body;
    return { imageCell, labelCell, paintedColors };
  }

  // The Open Board Format's own lots_of_stuff.obf sample has a translucent
  // colour and an rgb() colour with extra spaces.
  it.each([
    ['rgba(0, 0, 0, 0.1)', '#e6e6e6'],
    ['rgba(255, 0, 0, 0.5)', '#ff8080'],
    ['rgba(0, 0, 0, 0)', '#ffffff'],
    ['rgba(255, 241, 118, 1)', '#fff176'],
    ['rgb( 200, 200, 200) ', '#c8c8c8'],
    ['rgb(255, 241, 118)', '#fff176'],
    ['#CE93D8', '#CE93D8']
  ])('fills the cells of a tile coloured "%s" with %s', async (color, hex) => {
    const { imageCell, labelCell } = await exportTileWithColor(color);

    expect(imageCell.fillColor).toBe(hex);
    expect(labelCell.fillColor).toBe(hex);
  });

  it.each([
    ['rgb(300, -20, 0)', '#ff0000'],
    ['rgba(255, 0, 0, 2)', '#ff0000'],
    ['red', '#FFFFFF'],
    ['transparent', '#FFFFFF'],
    ['hsl(120, 100%, 50%)', '#FFFFFF'],
    ['hsla(120, 100%, 50%, 0.5)', '#FFFFFF'],
    ['rgb(255 0 0)', '#FFFFFF'],
    ['rgb(255 0 0 / 50%)', '#FFFFFF'],
    ['rgb(100%, 0%, 0%)', '#FFFFFF'],
    ['rgba(255, 0, 0, 50%)', '#FFFFFF'],
    ['not a colour', '#FFFFFF']
  ])('keeps the cells of a tile coloured "%s" valid', async (color, hex) => {
    const { imageCell, labelCell } = await exportTileWithColor(color);

    expect(imageCell.fillColor).toBe(hex);
    expect(labelCell.fillColor).toBe(hex);
  });

  // The browser reads every CSS colour, so the canvas gets the original one.
  // The symbol is saved as a JPEG, where transparency would turn black.
  it.each([
    'red',
    'hsl(120, 100%, 50%)',
    'rgb(255 0 0)',
    'rgba(255, 0, 0, 50%)',
    'rgba(0, 0, 0, 0.1)',
    '#ff000080'
  ])('paints "%s" over white behind the symbol', async (color) => {
    const { paintedColors } = await exportTileWithColor(color);

    expect(paintedColors.slice(0, 2)).toEqual(['white', color]);
  });
});

import { webcrypto } from 'crypto';
import { saveAs } from 'file-saver';
import { openboardExportManyAdapter } from './Export/Export.helpers';
import { obzImportAdapter } from './Import/Import.helpers';

jest.mock('file-saver', () => ({ saveAs: jest.fn() }));
jest.mock('../../store');
// The PDF font bundle cannot be evaluated under Jest and is not used by the
// OpenBoard export.
jest.mock('pdfmake/build/pdfmake', () => ({}));
jest.mock('../../vfs_fonts', () => ({ pdfMake: { vfs: {} } }));
// jsdom cannot fetch a blob: URL. createObjectURL below hands the importer
// the Blob itself, and this reads it.
jest.mock('jszip-utils', () => ({
  getBinaryContent: (blob, callback) => {
    const reader = new global.FileReader();
    reader.onload = () => callback(null, reader.result);
    reader.onerror = () => callback(reader.error);
    reader.readAsArrayBuffer(blob);
  }
}));
// With no uploaded URL to use, the importer keeps each image on its tile as
// a data URL. Only reached once images are restored (#2510), but it keeps
// that off the network.
jest.mock('../../api', () => ({
  uploadFromDataURL: () => Promise.resolve(undefined)
}));

const intl = { locale: 'en-US', formatMessage: ({ id }) => id };

const pngDataURL = (bytes) =>
  `data:image/png;base64,${btoa(String.fromCharCode(...bytes))}`;

const MUM_PHOTO = pngDataURL([137, 80, 78, 71, 1, 2, 3, 250]);
const DOG_PHOTO = pngDataURL([137, 80, 78, 71, 9, 8, 7, 0, 255]);

// Neither board is fixed-grid.
const home = {
  id: 'home1',
  name: 'Home',
  tiles: [
    { id: 'h1', label: 'Animals', loadBoard: 'animals1' },
    { id: 'h2', label: 'Mum', image: MUM_PHOTO }
  ]
};
const animals = {
  id: 'animals1',
  name: 'Animals',
  tiles: [{ id: 'a1', label: 'Dog', image: DOG_PHOTO }]
};

// The export resolves before it saves the file, so this waits for saveAs.
async function exportedArchive(boards) {
  let timer;
  const saved = new Promise((resolve, reject) => {
    saveAs.mockImplementationOnce(resolve);
    timer = setTimeout(
      () => reject(new Error('The export did not save a file.')),
      2000
    );
  });
  try {
    const [, blob] = await Promise.all([
      openboardExportManyAdapter(boards, intl),
      saved
    ]);
    return blob;
  } finally {
    clearTimeout(timer);
    saveAs.mockReset();
  }
}

// Exports the boards as OBZ on the web, then imports the saved file into an
// app that has no boards.
async function roundTrip(boards) {
  const file = new File([await exportedArchive(boards)], 'backup.obz');

  const imported = await obzImportAdapter(file, intl, []);
  return Object.fromEntries(imported.map((board) => [board.id, board]));
}

// Jest 27 has no test.failing. This does the same for one assertion: it passes
// while the assertion fails and fails once it passes, so the fix has to remove
// it. Wrap one assertion at a time and read the value outside, so a partial
// fix or a missing tile is not mistaken for the known failure.
const expectToFail = (assertion) => expect(assertion).toThrow();

describe('OBZ export, then import', () => {
  const originalCrypto = Object.getOwnPropertyDescriptor(window, 'crypto');
  const originalCreateObjectURL = window.URL.createObjectURL;

  beforeAll(() => {
    Object.defineProperty(window, 'crypto', {
      configurable: true,
      value: webcrypto
    });
    window.URL.createObjectURL = (blob) => blob;
  });

  afterAll(() => {
    if (originalCrypto) {
      Object.defineProperty(window, 'crypto', originalCrypto);
    } else {
      delete window.crypto;
    }
    window.URL.createObjectURL = originalCreateObjectURL;
  });

  it('restores both boards, their labels and the folder link', async () => {
    const imported = await roundTrip([home, animals]);

    // The importer adds boards in the order their files finish unzipping.
    expect(Object.keys(imported).sort()).toEqual(['animals1', 'home1']);
    expect(imported.home1.name).toBe('Home');
    expect(imported.animals1.name).toBe('Animals');
    expect(imported.home1.tiles.map((tile) => tile.label)).toEqual([
      'Animals',
      'Mum'
    ]);
    expect(imported.animals1.tiles.map((tile) => tile.label)).toEqual(['Dog']);
    expect(imported.home1.tiles[0].loadBoard).toBe(imported.animals1.id);
  });

  // https://github.com/cboard-org/cboard/issues/2510: the export writes
  // "images//custom/...", JSZip loads it as "images/custom/...", and the
  // importer looks for "/custom/...", so every custom image is lost.
  it('loses each custom image (expected failure, #2510)', async () => {
    const imported = await roundTrip([home, animals]);

    const mumPhoto = imported.home1.tiles[1].image;
    const dogPhoto = imported.animals1.tiles[0].image;

    expectToFail(() => expect(mumPhoto).toBe(MUM_PHOTO));
    expectToFail(() => expect(dogPhoto).toBe(DOG_PHOTO));
  });

  // Pinned, not endorsed: the export always writes a grid, in rows of six
  // for an ordinary board, and the importer makes any board with a grid
  // fixed. Update this expectation if that is ever changed.
  it('brings ordinary boards back as fixed-grid boards', async () => {
    const imported = await roundTrip([home, animals]);

    expect(imported.home1.isFixed).toBe(true);
    expect(imported.home1.grid).toEqual({
      rows: 1,
      columns: 6,
      order: [['h1', 'h2', null, null, null, null]]
    });
    expect(imported.animals1.isFixed).toBe(true);
    expect(imported.animals1.grid).toEqual({
      rows: 1,
      columns: 6,
      order: [['a1', null, null, null, null, null]]
    });
  });
});

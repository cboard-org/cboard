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
// Offline: the importer keeps each image on its tile as a data URL.
jest.mock('../../api', () => ({
  uploadFromDataURL: () => Promise.reject(new Error('offline'))
}));

const intl = { locale: 'en-US', formatMessage: ({ id }) => id };

const pngDataURL = (bytes) =>
  `data:image/png;base64,${btoa(String.fromCharCode(...bytes))}`;
const bytesOf = (dataURL) =>
  Array.from(atob(dataURL.split(',')[1]), (char) => char.charCodeAt(0));

const MUM_PHOTO = [137, 80, 78, 71, 1, 2, 3, 250];
const DOG_PHOTO = [137, 80, 78, 71, 9, 8, 7, 0, 255];

// Neither board is fixed-grid.
const home = {
  id: 'home1',
  name: 'Home',
  tiles: [
    { id: 'h1', label: 'Animals', loadBoard: 'animals1' },
    { id: 'h2', label: 'Mum', image: pngDataURL(MUM_PHOTO) }
  ]
};
const animals = {
  id: 'animals1',
  name: 'Animals',
  tiles: [{ id: 'a1', label: 'Dog', image: pngDataURL(DOG_PHOTO) }]
};

// Exports the boards as OBZ on the web, then imports the saved file into an
// app that has no boards.
async function roundTrip(boards) {
  const saved = new Promise((resolve) =>
    saveAs.mockImplementationOnce(resolve)
  );
  await openboardExportManyAdapter(boards, intl);
  const file = new File([await saved], 'backup.obz');

  const imported = await obzImportAdapter(file, intl, []);
  return Object.fromEntries(imported.map((board) => [board.id, board]));
}

// Jest 27 has no test.failing. Like it, this passes while the body throws and
// fails once it stops throwing, so the fix has to turn it into a plain test.
const testFailing = (name, fn) =>
  test(name, async () => {
    await expect(fn()).rejects.toThrow();
  });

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

    expect(Object.keys(imported)).toEqual(['home1', 'animals1']);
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
  testFailing('restores the bytes of each custom image', async () => {
    const imported = await roundTrip([home, animals]);

    expect(bytesOf(imported.home1.tiles[1].image)).toEqual(MUM_PHOTO);
    expect(bytesOf(imported.animals1.tiles[0].image)).toEqual(DOG_PHOTO);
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

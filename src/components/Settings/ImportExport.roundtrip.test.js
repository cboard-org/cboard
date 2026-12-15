import { webcrypto } from 'crypto';
import axios from 'axios';
import { saveAs } from 'file-saver';
import JSZip from 'jszip';
import { isAndroid, isCordova, isIOS } from '../../cordova-util';
import API from '../../api';
import { openboardExportManyAdapter } from './Export/Export.helpers';
import { obfImportAdapter, obzImportAdapter } from './Import/Import.helpers';

jest.mock('file-saver', () => ({ saveAs: jest.fn() }));
jest.mock('axios', () => jest.fn());
jest.mock('../../cordova-util', () => ({
  isCordova: jest.fn(),
  isAndroid: jest.fn(),
  isIOS: jest.fn(),
  requestCvaWritePermissions: jest.fn(),
  writeCvaFile: (name, blob) => require('file-saver').saveAs(blob, name)
}));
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
// With no uploaded URL, the importer keeps the data URL on the tile.
jest.mock('../../api', () => ({ uploadFromDataURL: jest.fn() }));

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

// Import into an app that has no boards.
async function roundTrip(boards) {
  const file = new File([await exportedArchive(boards)], 'backup.obz');

  const imported = await obzImportAdapter(file, intl, []);
  return Object.fromEntries(imported.map((board) => [board.id, board]));
}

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

  it('restores the original bytes and content type of each photo', async () => {
    const imported = await roundTrip([home, animals]);

    expect(imported.home1.tiles[1].image).toBe(MUM_PHOTO);
    expect(imported.animals1.tiles[0].image).toBe(DOG_PHOTO);
  });

  it('keeps photos distinct when board names and tile labels repeat', async () => {
    const first = { id: 'a', label: 'Hi', image: MUM_PHOTO };
    const second = { id: 'b', label: 'Hi', image: DOG_PHOTO };
    const imported = await roundTrip([
      { id: 'one', name: 'Home', tiles: [first, second] },
      { id: 'two', name: 'Home', tiles: [{ ...first, image: DOG_PHOTO }] }
    ]);

    expect(imported.one.tiles.map((tile) => tile.image)).toEqual([
      MUM_PHOTO,
      DOG_PHOTO
    ]);
    expect(imported.two.tiles[0].image).toBe(DOG_PHOTO);
  });

  it.each([
    ['/symbols/dog.png', 'images//symbols/dog.png'],
    ['/./symbols/dog.png', 'images//./symbols/dog.png'],
    ['/custom/Home/./Dog.png', 'images//custom/Home/./Dog.png'],
    ['/custom/Home/../Dog.png', 'images//custom/Home/../Dog.png'],
    ['/custom/Animals/Dog.png', 'images//custom/Animals/Dog.png'],
    ['/https://example.org/dog.png', 'images//https://example.org/dog.png'],
    ['/images/dog.png', 'images/dog.png'],
    ['symbols/dog.png', 'images/symbols/dog.png']
  ])('restores an archived image referenced as %s', async (path, entry) => {
    const zip = new JSZip();
    zip.file(
      'boards/animals.obf',
      JSON.stringify({
        id: 'animals',
        buttons: [{ id: 'a1', image_id: 'dog' }],
        images: [{ id: 'dog', path, content_type: 'image/png' }]
      })
    );
    zip.file(entry, DOG_PHOTO.split(',')[1], { base64: true });
    const file = new File(
      [await zip.generateAsync({ type: 'blob' })],
      'old.obz'
    );
    const [board] = await obzImportAdapter(file, intl, []);

    expect(board.tiles[0].image).toBe(DOG_PHOTO);
  });

  it.each(['web', 'android', 'ios', 'electron'])(
    'stores and restores the same bundled symbol path on %s',
    async (platform) => {
      const cordova = platform !== 'web';
      isCordova.mockReturnValue(cordova);
      isAndroid.mockReturnValue(platform === 'android');
      isIOS.mockReturnValue(platform === 'ios');
      const image = '/symbols/dog.png';
      axios.mockResolvedValueOnce({
        data: Uint8Array.from([1, 2, 3]).buffer,
        headers: { 'content-type': 'image/png' }
      });
      const archive = await exportedArchive([
        { ...animals, tiles: [{ id: 'a1', image }] }
      ]);

      expect(axios).toHaveBeenCalledWith(
        expect.objectContaining({
          url: cordova ? '.' + image : image
        })
      );
      const zip = await JSZip.loadAsync(archive);
      const obf = JSON.parse(
        await zip.file('boards/animals1.obf').async('string')
      );
      expect(obf.images[0].path).toBe('images/symbols/dog.png');

      const [board] = await obzImportAdapter(archive, intl, []);
      expect(board.tiles[0].image).toBe(pngDataURL([1, 2, 3]));
    }
  );

  it('shares one upload for a symbol used by multiple tiles and boards', async () => {
    const symbol = { id: 'dog', image: '/symbols/dog.png' };
    axios.mockResolvedValue({
      data: Uint8Array.from([1, 2, 3]).buffer,
      headers: { 'content-type': 'image/png' }
    });
    const url = 'https://example.org/dog.png';
    API.uploadFromDataURL.mockResolvedValueOnce(url);
    const imported = await roundTrip([
      { ...home, tiles: [symbol, { ...symbol, id: 'dog2' }] },
      { ...animals, tiles: [symbol] }
    ]);

    expect(API.uploadFromDataURL).toHaveBeenCalledTimes(1);
    expect(API.uploadFromDataURL).toHaveBeenCalledWith(
      pngDataURL([1, 2, 3]),
      expect.any(String),
      true
    );
    expect(imported.home1.tiles.map((tile) => tile.image)).toEqual([url, url]);
    expect(imported.animals1.tiles[0].image).toBe(url);
  });

  it('limits concurrent uploads to five and keeps photos in tile order', async () => {
    let active = 0;
    let peak = 0;
    API.uploadFromDataURL.mockImplementation(async () => {
      active++;
      peak = Math.max(peak, active);
      await Promise.resolve();
      active--;
      return null;
    });
    const tiles = Array.from({ length: 12 }, (_, i) => ({
      id: `t${i}`,
      image: pngDataURL([i])
    }));
    const imported = await roundTrip([{ ...home, tiles }]);

    expect(API.uploadFromDataURL).toHaveBeenCalledTimes(tiles.length);
    expect(peak).toBe(5);
    expect(imported.home1.tiles.map((tile) => tile.image)).toEqual(
      tiles.map((tile) => tile.image)
    );
  });

  it('keeps embedded OBF images and skips existing boards', async () => {
    const file = new File(
      [
        JSON.stringify({
          id: 'animals',
          buttons: [{ id: 'a1', image_id: 'dog' }],
          images: [{ id: 'dog', data: DOG_PHOTO }]
        })
      ],
      'animals.obf'
    );
    const [board] = await obfImportAdapter(file, intl, []);

    expect(board.tiles[0].image).toBe(DOG_PHOTO);
    await expect(obfImportAdapter(file, intl, [board])).resolves.toEqual([]);
    expect(API.uploadFromDataURL).toHaveBeenCalledTimes(1);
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

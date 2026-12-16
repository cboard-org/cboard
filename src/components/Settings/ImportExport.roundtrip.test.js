import { webcrypto } from 'crypto';
import axios from 'axios';
import { saveAs } from 'file-saver';
import JSZip from 'jszip';
import { isAndroid, isCordova, isIOS } from '../../cordova-util';
import API from '../../api';
import { addBoards } from '../Board/Board.actions';
import boardReducer from '../Board/Board.reducer';
import { SYNC_STATUS } from '../Board/Board.constants';
import { sortGrid } from '../FixedGrid/utils';
import { openboardExportManyAdapter } from './Export/Export.helpers';
import { ImportContainer } from './Import/Import.container';
import { obfImportAdapter, obzImportAdapter } from './Import/Import.helpers';

jest.mock('file-saver', () => ({ saveAs: jest.fn() }));
jest.mock('axios', () => jest.fn());
jest.mock('../../cordova-util', () => ({
  ...jest.requireActual('../../cordova-util'),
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
jest.mock('../../api/api', () => ({
  uploadFromDataURL: jest.fn(),
  uploadBoardLocalMedia: jest.fn(),
  createBoard: jest.fn(),
  updateBoard: jest.fn()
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

  it('restores a folder that links to a board with no tiles', async () => {
    const imported = await roundTrip([home, { ...animals, tiles: [] }]);

    expect(Object.keys(imported).sort()).toEqual(['animals1', 'home1']);
    expect(imported.home1.tiles[0].loadBoard).toBe(imported.animals1.id);
    const { grid, tiles } = imported.animals1;
    expect(tiles).toEqual([]);
    expect(grid).toEqual({
      rows: 1,
      columns: 6,
      order: [[null, null, null, null, null, null]]
    });

    // The board shows a tile added after the import.
    const tile = { id: 'new', label: 'Cat' };
    expect(sortGrid({ ...grid, items: [tile] })[0][0]).toBe(tile);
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
    ['images/symbols/dog.png', 'images//symbols/dog.png'],
    ['/symbols/dog.png', 'images/symbols/dog.png'],
    ['/./symbols/dog.png', 'images//./symbols/dog.png'],
    ['/custom/Home/./Dog.png', 'images//custom/Home/./Dog.png'],
    ['/custom/Home/../Dog.png', 'images//custom/Home/../Dog.png'],
    ['/custom/Animals/Dog.png', 'images//custom/Animals/Dog.png'],
    ['/https://example.org/dog.png', 'images//https://example.org/dog.png'],
    ['/images/dog.png', 'images/dog.png'],
    ['symbols/dog.png', 'images/symbols/dog.png']
  ])('resolves %s from archive entry %s', async (path, entry) => {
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

  it('skips empty archive image entries and falls back to image.url', async () => {
    const zip = new JSZip();
    const fallbackUrl = 'https://example.org/fallback.png';
    zip.file(
      'boards/animals.obf',
      JSON.stringify({
        id: 'animals',
        buttons: [
          { id: 'a1', image_id: 'empty' },
          { id: 'a2', image_id: 'emptyWithUrl' }
        ],
        images: [
          {
            id: 'empty',
            path: 'images/symbols/empty.png',
            content_type: 'image/png'
          },
          {
            id: 'emptyWithUrl',
            path: 'images/symbols/empty.png',
            content_type: 'image/png',
            url: fallbackUrl
          }
        ]
      })
    );
    zip.file('images/symbols/empty.png', new Uint8Array(0));
    const file = new File(
      [await zip.generateAsync({ type: 'blob' })],
      'empty-image.obz'
    );
    const [board] = await obzImportAdapter(file, intl, []);

    expect(API.uploadFromDataURL).not.toHaveBeenCalled();
    expect(board.tiles[0].image).toBeUndefined();
    expect(board.tiles[1].image).toBe(fallbackUrl);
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

  it.each(['/symbols/dog.png', 'https://example.org/remote.png'])(
    'fetches, stores and uploads %s once across tiles and boards',
    async (image) => {
      const symbol = { id: 'dog', image };
      axios.mockResolvedValue({
        data: Uint8Array.from([1, 2, 3]).buffer,
        headers: { 'content-type': 'image/png' }
      });
      const url = 'https://example.org/dog.png';
      API.uploadFromDataURL.mockResolvedValueOnce(url);
      const archive = await exportedArchive([
        { ...home, tiles: [symbol, { ...symbol, id: 'dog2' }] },
        { ...animals, tiles: [symbol] }
      ]);

      expect(axios).toHaveBeenCalledTimes(1);
      const zip = await JSZip.loadAsync(archive);
      const manifest = JSON.parse(
        await zip.file('manifest.json').async('string')
      );
      const paths = Object.values(manifest.paths.images);
      expect(paths).toHaveLength(3);
      expect(new Set(paths).size).toBe(1);
      expect(zip.file(/^images\//)).toHaveLength(1);

      const imported = await obzImportAdapter(archive, intl, []);
      expect(API.uploadFromDataURL).toHaveBeenCalledTimes(1);
      expect(API.uploadFromDataURL).toHaveBeenCalledWith(
        pngDataURL([1, 2, 3]),
        expect.any(String),
        true
      );
      expect(
        imported.flatMap((board) => board.tiles.map((tile) => tile.image))
      ).toEqual([url, url, url]);
    }
  );

  async function importSignedIn(archive) {
    const props = {
      intl,
      boards: [],
      userData: { email: 'user@example.org', name: 'Alex' },
      currentCommunicator: { id: 'current', boards: [] },
      addBoards: jest.fn(),
      pushCommunicator: jest.fn(),
      verifyAndUpsertCommunicator: jest.fn(),
      switchBoard: jest.fn(),
      showNotification: jest.fn()
    };
    const file = new File([archive], 'shared.obz');
    await new ImportContainer(props).handleImportClick({
      target: { files: [file] }
    });

    return props;
  }

  it('creates boards immediately when signed-in uploads succeed', async () => {
    const url = 'https://example.org/dog.png';
    API.uploadFromDataURL.mockResolvedValue(url);
    API.uploadBoardLocalMedia.mockImplementation(async (board) => ({
      board,
      hadFailure: false
    }));
    API.createBoard.mockImplementation(async (board) => ({
      ...board,
      id: '1234567890abcdef12345678'
    }));
    const props = await importSignedIn(await exportedArchive([animals]));

    expect(API.createBoard).toHaveBeenCalledTimes(1);
    const [boards] = props.addBoards.mock.calls[0];
    expect(boards[0].tiles[0].image).toBe(url);
    expect(props.pushCommunicator).toHaveBeenCalledTimes(1);
    expect(props.verifyAndUpsertCommunicator).not.toHaveBeenCalled();
  });

  it('keeps linked boards local for sync after a shared image upload fails', async () => {
    const archive = await exportedArchive([
      home,
      { ...animals, tiles: [{ id: 'a1', image: MUM_PHOTO }] }
    ]);
    API.uploadFromDataURL.mockResolvedValue(null);
    const props = await importSignedIn(archive);

    expect(API.uploadFromDataURL).toHaveBeenCalledTimes(1);
    expect(API.uploadBoardLocalMedia).not.toHaveBeenCalled();
    expect(API.createBoard).not.toHaveBeenCalled();
    expect(API.updateBoard).not.toHaveBeenCalled();
    const [boards] = props.addBoards.mock.calls[0];
    const { syncMeta } = boardReducer(undefined, addBoards(boards));
    expect(boards).toHaveLength(2);
    for (const board of boards) {
      expect(board.email).toBe(props.userData.email);
      expect(syncMeta[board.id].status).toBe(SYNC_STATUS.PENDING);
    }
    const parent = boards.find((b) => b.prevId === home.id);
    const child = boards.find((b) => b.prevId === animals.id);
    expect(parent.tiles[0].loadBoard).toBe(child.id);
    expect(parent.tiles[1].image).toBe(MUM_PHOTO);
    expect(child.tiles[0].image).toBe(MUM_PHOTO);
    expect(props.pushCommunicator).not.toHaveBeenCalled();
    expect(props.verifyAndUpsertCommunicator).toHaveBeenCalledWith(
      expect.objectContaining({
        boards: expect.arrayContaining([parent.id, child.id])
      })
    );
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

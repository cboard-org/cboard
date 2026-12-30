import localForage from 'localforage';
import {
  cboardImportAdapter,
  obfImportAdapter,
  requestQuota
} from './Import.helpers';
import { cboardExportAdapter } from '../Export/Export.helpers';

rs.mock('../../../store');
rs.mock('localforage', () => ({
  INDEXEDDB: 'asyncStorage',
  LOCALSTORAGE: 'localStorageWrapper',
  driver: rs.fn(),
  ready: rs.fn()
}));
// The PDF font bundle is large and the Cboard export doesn't use it.
rs.mock('pdfmake/build/pdfmake', () => ({}));
rs.mock('../../../vfs_fonts', () => ({ pdfMake: { vfs: {} } }));

const backup = (boards) =>
  new File([JSON.stringify(boards)], 'backup.json', {
    type: 'application/json'
  });

const food = {
  id: 'food1',
  name: 'Food',
  tiles: [{ id: 't1', label: 'apple' }]
};
const home = {
  id: 'home1',
  name: 'Home',
  tiles: [{ id: 't2', label: 'Food', loadBoard: 'food1' }]
};

describe('large backups without the browser quota API', () => {
  const boards = [{ tiles: [{ image: 'x'.repeat(4 * 1024 * 1024) }] }];

  it('allows restored images when IndexedDB is available', async () => {
    localForage.driver.mockReturnValue(localForage.INDEXEDDB);
    await expect(requestQuota(boards)).resolves.toBeGreaterThan(
      4 * 1024 * 1024
    );
  });

  it('keeps the size limit on the localStorage fallback', async () => {
    localForage.driver.mockReturnValue(localForage.LOCALSTORAGE);
    await expect(requestQuota(boards)).rejects.toThrow("Can't request quota");
  });
});

describe('cboardImportAdapter', () => {
  it('returns the boards in a backup file', async () => {
    const boards = await cboardImportAdapter(backup([home, food]), null, []);

    expect(boards).toEqual([home, food]);
  });

  it('skips boards that already exist, hidden boards and root', async () => {
    const file = backup([
      home,
      food,
      { id: 'root', tiles: [] },
      { id: 'h1', ext_cboard_hidden: true, tiles: [] }
    ]);

    const boards = await cboardImportAdapter(file, null, [food]);

    expect(boards).toEqual([home]);
  });

  it('restores the other boards when a backup holds empty entries', async () => {
    const holes = { id: 'holes1', name: 'Holes', tiles: [null, food.tiles[0]] };
    const bare = { id: 'bare1', name: 'Bare' };

    const boards = await cboardImportAdapter(
      backup([null, holes, bare, food]),
      null,
      []
    );

    expect(boards).toEqual([{ ...holes, tiles: food.tiles }, food]);
  });

  it('rejects a file that is not JSON', async () => {
    const file = new File(['nope'], 'x.json');

    await expect(cboardImportAdapter(file, null, [])).rejects.toThrow(
      SyntaxError
    );
  });

  describe('with a file saved by the Cboard export', () => {
    const originalCreateObjectURL = window.URL.createObjectURL;
    let exported;

    beforeEach(() => {
      // jsdom has no createObjectURL and cannot follow the download link.
      window.URL.createObjectURL = (blob) => {
        exported = blob;
        return 'blob:x';
      };
      rs.spyOn(HTMLAnchorElement.prototype, 'click').mockImplementation(
        () => {}
      );
    });

    afterEach(() => {
      window.URL.createObjectURL = originalCreateObjectURL;
      rs.restoreAllMocks();
    });

    it('restores what the Cboard export saved', async () => {
      await cboardExportAdapter([home, food]);

      const boards = await cboardImportAdapter(exported, null, []);

      expect(boards).toEqual([home, food]);
    });

    it('exports a single board whose folder target is missing', async () => {
      const parent = {
        id: 'parent',
        name: 'Parent',
        tiles: [{ id: 'folder', label: 'Missing', loadBoard: 'deleted-child' }]
      };

      await cboardExportAdapter([parent], parent);

      const boards = await cboardImportAdapter(exported, null, []);

      expect(boards).toEqual([parent]);
    });
  });
});

const obfFile = (content) =>
  new File([content], 'board.obf', { type: 'application/json' });

describe('obfImportAdapter', () => {
  it('imports a valid OBF board', async () => {
    const obf = {
      format: 'open-board-0.1',
      id: 'obf-board-1',
      locale: 'en',
      name: 'My board',
      buttons: [{ id: 'button-1', label: 'hello' }],
      images: []
    };

    const boards = await obfImportAdapter(obfFile(JSON.stringify(obf)), {}, []);

    expect(boards).toEqual([
      {
        id: 'obf-board-1',
        tiles: [{ id: 'button-1', label: 'hello' }],
        name: 'My board',
        locale: 'en'
      }
    ]);
  });

  it('skips a board that already exists', async () => {
    const obf = { id: 'existing-board', name: 'Existing', buttons: [] };

    const boards = await obfImportAdapter(obfFile(JSON.stringify(obf)), {}, [
      { id: 'existing-board' }
    ]);

    expect(boards).toEqual([]);
  });

  it('rejects a file that is not valid JSON', async () => {
    await expect(
      obfImportAdapter(obfFile('{ "id": "broken", '), {}, [])
    ).rejects.toThrow(SyntaxError);
  });

  it.each([
    ['null', 'null'],
    ['an array', '[]'],
    ['a number', '42'],
    ['a string', '"board"']
  ])('rejects a file whose JSON is %s', async (_, content) => {
    await expect(obfImportAdapter(obfFile(content), {}, [])).rejects.toThrow(
      'The OBF file does not contain a board object'
    );
  });
});

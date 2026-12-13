import { cboardImportAdapter } from './Import.helpers';
import { cboardExportAdapter } from '../Export/Export.helpers';

jest.mock('../../../store');
// The PDF font bundle cannot be evaluated under Jest and is not used by the
// Cboard export.
jest.mock('pdfmake/build/pdfmake', () => ({}));
jest.mock('../../../vfs_fonts', () => ({ pdfMake: { vfs: {} } }));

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
      jest
        .spyOn(HTMLAnchorElement.prototype, 'click')
        .mockImplementation(() => {});
    });

    afterEach(() => {
      window.URL.createObjectURL = originalCreateObjectURL;
      jest.restoreAllMocks();
    });

    it('restores what the Cboard export saved', async () => {
      await cboardExportAdapter([home, food]);

      const boards = await cboardImportAdapter(exported, null, []);

      expect(boards).toEqual([home, food]);
    });
  });
});

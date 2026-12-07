import { obfImportAdapter } from './Import.helpers';

jest.mock('../../../store');

const obfFile = (content) =>
  new File([content], 'board.obf', { type: 'application/json' });

const getRejection = async (promise) => {
  try {
    await promise;
  } catch (err) {
    return err;
  }
  throw new Error('Expected the import to be rejected');
};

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
    const err = await getRejection(
      obfImportAdapter(obfFile('{ "id": "broken", '), {}, [])
    );

    expect(err).toBeInstanceOf(SyntaxError);
  });

  it.each([
    ['null', 'null'],
    ['an array', '[]'],
    ['a number', '42'],
    ['a string', '"board"']
  ])('rejects a file whose JSON is %s', async (_, content) => {
    const err = await getRejection(obfImportAdapter(obfFile(content), {}, []));

    expect(err).toBeInstanceOf(Error);
    expect(err.message).toBe('The OBF file does not contain a board object');
  });
});

import JSZip from 'jszip';
import { readFile } from './jszip';

const makeZip = async (entries) => {
  const zip = new JSZip();
  entries.forEach(([name, content]) => zip.file(name, content));
  return new File([await zip.generateAsync({ type: 'uint8array' })], 'a.zip');
};

const json = JSON.stringify([{ id: '1', kw: [' Dog ', ''] }]);

describe('arasaac readFile', () => {
  it('resolves an empty zip with nothing parsed', async () => {
    const parsed = await readFile(await makeZip([]));
    expect(parsed).toEqual({ data: [], symbols: [] });
  });

  it('parses every entry after an unsupported first one', async () => {
    const parsed = await readFile(
      await makeZip([
        ['.DS_Store', 'x'],
        ['1.png', 'png'],
        ['en.json', json]
      ])
    );
    expect(parsed.symbols.map(({ id, type }) => [id, type])).toEqual([
      ['1', 'image/png']
    ]);
    expect(parsed.data).toEqual([
      { id: 'en', data: [{ id: '1', kw: ['dog', ''] }] }
    ]);
  });

  it('rejects when an entry is malformed', async () => {
    const file = await makeZip([['en.json', '{']]);
    await expect(readFile(file)).rejects.toThrow(SyntaxError);
  });
});

import fs from 'fs';
import os from 'os';
import path from 'path';

// The script lives outside src/, which is the only folder Jest scans.
const { checkMessages } = require('../../scripts/check-messages');

describe('scripts/check-messages', () => {
  let dir;
  let catalogPath;
  let messagesPath;

  beforeEach(() => {
    dir = fs.mkdtempSync(path.join(os.tmpdir(), 'check-messages-'));
    fs.mkdirSync(path.join(dir, 'components'));
    messagesPath = path.join(dir, 'components', 'Foo.messages.js');
    fs.writeFileSync(
      messagesPath,
      `export default defineMessages({
  title: { id: 'cboard.components.Foo.title', defaultMessage: 'Title' },
  save: { id: 'cboard.components.Foo.save', defaultMessage: 'Save' }
});
`
    );
    catalogPath = path.join(dir, 'cboard.json');
  });

  afterEach(() => {
    fs.rmSync(dir, { recursive: true, force: true });
    jest.restoreAllMocks();
  });

  function writeCatalog(catalog) {
    fs.writeFileSync(catalogPath, JSON.stringify(catalog));
  }

  describe('checkMessages', () => {
    let log;

    beforeEach(() => {
      log = jest.spyOn(console, 'log').mockImplementation(() => {});
      jest.spyOn(console, 'error').mockImplementation(() => {});
    });

    it('passes when every id is in the catalog', () => {
      writeCatalog({
        'cboard.components.Foo.title': 'Title',
        'cboard.components.Foo.save': 'Save'
      });

      expect(checkMessages(dir, catalogPath)).toBe(0);
    });

    it('fails and names the missing id and its file', () => {
      writeCatalog({ 'cboard.components.Foo.title': 'Title' });

      expect(checkMessages(dir, catalogPath)).toBe(1);
      const output = log.mock.calls.map((args) => args.join(' ')).join('\n');
      expect(output).toContain(
        `  cboard.components.Foo.save (${path.relative(
          process.cwd(),
          messagesPath
        )})`
      );
      expect(output).not.toContain('cboard.components.Foo.title');
    });

    it('adds missing ids with their default message in write mode', () => {
      writeCatalog({ 'cboard.components.Foo.title': 'Title' });

      expect(checkMessages(dir, catalogPath, { write: true })).toBe(0);
      expect(JSON.parse(fs.readFileSync(catalogPath, 'utf8'))).toEqual({
        'cboard.components.Foo.title': 'Title',
        'cboard.components.Foo.save': 'Save'
      });
    });
  });
});

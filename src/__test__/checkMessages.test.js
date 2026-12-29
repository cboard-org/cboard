import fs from 'fs';
import os from 'os';
import path from 'path';

// The script lives outside src/, which is the only folder scanned for tests.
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
    rs.restoreAllMocks();
  });

  function writeCatalog(catalog) {
    fs.writeFileSync(catalogPath, JSON.stringify(catalog));
  }

  describe('checkMessages', () => {
    let log;

    beforeEach(() => {
      log = rs.spyOn(console, 'log').mockImplementation(() => {});
      rs.spyOn(console, 'error').mockImplementation(() => {});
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

    it.each([
      ['single', "'cboard.components.Bar.quoted'"],
      ['double', '"cboard.components.Bar.quoted"'],
      ['backtick', '`cboard.components.Bar.quoted`']
    ])('fails when a %s-quoted id is missing', (_, quotedId) => {
      writeCatalog({
        'cboard.components.Foo.title': 'Title',
        'cboard.components.Foo.save': 'Save'
      });
      const barPath = path.join(dir, 'components', 'Bar.messages.js');
      fs.writeFileSync(
        barPath,
        `export default defineMessages({
  quoted: { id: ${quotedId}, defaultMessage: 'Quoted' }
});
`
      );

      expect(checkMessages(dir, catalogPath)).toBe(1);
      const output = log.mock.calls.map((args) => args.join(' ')).join('\n');
      expect(output).toContain(
        `  cboard.components.Bar.quoted (${path.relative(
          process.cwd(),
          barPath
        )})`
      );
    });

    it('fails when the description of a default board set is missing', () => {
      writeCatalog({
        'cboard.components.Foo.title': 'Title',
        'cboard.components.Foo.save': 'Save'
      });
      fs.writeFileSync(
        path.join(dir, 'components', 'manifest.json'),
        JSON.stringify({
          description: { id: 'cboard.sets.new', defaultMessage: 'New set' }
        })
      );

      expect(checkMessages(dir, catalogPath)).toBe(1);
      expect(checkMessages(dir, catalogPath, { write: true })).toBe(0);
      expect(JSON.parse(fs.readFileSync(catalogPath, 'utf8'))).toHaveProperty(
        ['cboard.sets.new'],
        'New set'
      );
    });

    it('skips backtick ids built from expressions', () => {
      writeCatalog({
        'cboard.components.Foo.title': 'Title',
        'cboard.components.Foo.save': 'Save'
      });
      fs.writeFileSync(
        path.join(dir, 'components', 'Bar.messages.js'),
        // Written as `cboard.${name}` in the fixture.
        'export default { dynamic: { id: `cboard.$' +
          '{name}`, defaultMessage: "x" } };\n'
      );

      expect(checkMessages(dir, catalogPath)).toBe(0);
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

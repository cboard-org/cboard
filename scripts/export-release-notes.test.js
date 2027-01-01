const { test } = require('node:test');
const assert = require('node:assert/strict');
const fs = require('fs');
const os = require('os');
const path = require('path');

const { exportReleaseNotes } = require('./export-release-notes');

const stores = {
  play: { limit: 20, locales: ['en-US', 'es-ES'] },
  appstore: { limit: 40, locales: ['en-US'] },
  windows: { limit: 40, locales: ['en-us'] },
  discord: { limit: 200, locales: ['en'] }
};

const releaseUrl = 'https://github.com/cboard-org/cboard/releases/tag/';
const announcement = `**Cboard 1.43.0 is out!**\n\n• New boards screen.\n<${releaseUrl}1.43.0>`;

const validFiles = {
  'play.txt':
    '<en-US>\n• New boards\n</en-US>\n<es-ES>\n• Tableros\n</es-ES>\n',
  'appstore.md': '## en-US\n\n• New boards screen.\n',
  'windows.md': '## en-us\n\n• New boards screen.\n',
  'discord.md': `${announcement}\n`
};

function setup(overrides = {}) {
  const rootDir = fs.mkdtempSync(path.join(os.tmpdir(), 'rn-'));
  fs.writeFileSync(path.join(rootDir, 'stores.json'), JSON.stringify(stores));
  fs.mkdirSync(path.join(rootDir, '1.43.0'));
  for (const [name, content] of Object.entries({
    ...validFiles,
    ...overrides
  })) {
    fs.writeFileSync(path.join(rootDir, '1.43.0', name), content);
  }
  return { rootDir, outDir: path.join(rootDir, 'out') };
}

function exportChannel(channel) {
  const { rootDir, outDir } = setup();
  const written = exportReleaseNotes({
    rootDir,
    version: '1.43.0',
    channel,
    outDir
  });
  const read = (file) => fs.readFileSync(path.join(outDir, file), 'utf8');
  return { written, outDir, read };
}

function assertRejects(options, message, overrides) {
  const { rootDir, outDir } = setup(overrides);
  assert.throws(
    () =>
      exportReleaseNotes({
        rootDir,
        version: '1.43.0',
        channel: 'discord',
        outDir,
        ...options
      }),
    message
  );
  assert.equal(fs.existsSync(outDir), false);
}

test('exports play changelogs', () => {
  const { written, outDir, read } = exportChannel('play');
  assert.equal(read('es-ES/changelogs/default.txt'), '• Tableros');
  assert.deepEqual(written, [
    path.join(outDir, 'en-US', 'changelogs', 'default.txt'),
    path.join(outDir, 'es-ES', 'changelogs', 'default.txt')
  ]);
});

test('exports app store notes', () => {
  const { read } = exportChannel('appstore');
  assert.equal(read('en-US/release_notes.txt'), '• New boards screen.');
});

test('exports windows notes', () => {
  const { read } = exportChannel('windows');
  assert.deepEqual(JSON.parse(read('windows.json')), {
    'en-us': '• New boards screen.'
  });
});

test('exports the discord payload', () => {
  const { read } = exportChannel('discord');
  assert.deepEqual(JSON.parse(read('discord.json')), {
    content: announcement,
    allowed_mentions: { parse: [] }
  });
});

test('rejects a missing version', () => {
  assertRejects({ version: '1.44.0' }, /No release notes for 1\.44\.0/);
});

test('rejects invalid notes', () => {
  assertRejects({}, /mention @everyone/, { 'discord.md': '@everyone\n' });
});

test('rejects invalid discord notes when exporting another channel', () => {
  assertRejects({ channel: 'play' }, /mention @everyone/, {
    'discord.md': '@everyone\n'
  });
});

test('rejects a discord message without the release link', () => {
  assertRejects({}, /releases\/tag\/1\.43\.0/, {
    'discord.md': '**Cboard 1.43.0 is out!**\n'
  });
});

test('rejects a discord message that links another version', () => {
  for (const other of ['1.42.0', '1.43.01', '1.43.0-rc.8']) {
    assertRejects({}, /releases\/tag\/1\.43\.0/, {
      'discord.md': `<${releaseUrl}${other}>\n`
    });
  }
});

test('accepts the release link at the end of a sentence', () => {
  const { rootDir, outDir } = setup({
    'discord.md': `Read ${releaseUrl}1.43.0.\n`
  });
  exportReleaseNotes({
    rootDir,
    version: '1.43.0',
    channel: 'discord',
    outDir
  });
});

test('rejects an unknown channel', () => {
  assertRejects({ channel: 'telegram' }, /Unknown channel/);
});

test('rejects a malformed version', () => {
  assertRejects({ version: '../1.43.0' }, /Invalid version/);
  assertRejects({ version: '1.43.0-rc.8' }, /Invalid version/);
});

const { test } = require('node:test');
const assert = require('node:assert/strict');
const fs = require('fs');
const os = require('os');
const path = require('path');

const {
  CHANNEL_FILES,
  splitLocales,
  checkVersion,
  checkReleaseNotes
} = require('./check-release-notes');

const stores = {
  play: { limit: 20, locales: ['en-US', 'es-ES'] },
  appstore: { limit: 40, locales: ['en-US'] },
  windows: { limit: 40, locales: ['en-us'] },
  discord: { limit: 60, locales: ['en'] }
};

const validFiles = {
  'play.txt':
    '<en-US>\n• New boards\n</en-US>\n<es-ES>\n• Tableros\n</es-ES>\n',
  'appstore.md': '## en-US\n\n• New boards screen.\n',
  'windows.md': '## en-us\n\n• New boards screen.\n',
  'discord.md': '**Cboard 1.43.0 is out!**\n\n• New boards screen.\n'
};

function tempDir() {
  return fs.mkdtempSync(path.join(os.tmpdir(), 'rn-'));
}

function writeVersion(dir, overrides = {}) {
  fs.mkdirSync(dir, { recursive: true });
  const files = { ...validFiles, ...overrides };
  for (const [name, content] of Object.entries(files)) {
    if (content !== null) fs.writeFileSync(path.join(dir, name), content);
  }
  return dir;
}

function failuresFor(overrides) {
  return checkVersion(writeVersion(tempDir(), overrides), stores).failures;
}

function silenced(fn) {
  const { log, error } = console;
  console.log = () => {};
  console.error = () => {};
  try {
    return fn();
  } finally {
    console.log = log;
    console.error = error;
  }
}

test('CHANNEL_FILES maps each channel to its file', () => {
  assert.deepEqual(CHANNEL_FILES, {
    play: 'play.txt',
    appstore: 'appstore.md',
    windows: 'windows.md',
    discord: 'discord.md'
  });
});

test('splitLocales play reads each block', () => {
  assert.deepEqual(
    splitLocales('play', '<en-US>\nHi\n</en-US>\n<es-ES>\nHola\n</es-ES>\n'),
    {
      sections: [
        { locale: 'en-US', text: 'Hi' },
        { locale: 'es-ES', text: 'Hola' }
      ],
      stray: []
    }
  );
});

test('splitLocales markdown trims Prettier blank lines', () => {
  assert.deepEqual(
    splitLocales('appstore', '## en-US\n\nHi\n\n## es-ES\nHola\n').sections,
    [
      { locale: 'en-US', text: 'Hi' },
      { locale: 'es-ES', text: 'Hola' }
    ]
  );
});

test('splitLocales reports stray text', () => {
  assert.deepEqual(
    splitLocales('play', 'oops\n<en-US>\nHi\n</en-US>\n').stray,
    ['oops']
  );
  assert.deepEqual(splitLocales('appstore', 'intro\n## en-US\nHi\n').stray, [
    'intro'
  ]);
});

test('splitLocales discord is one English section', () => {
  assert.deepEqual(splitLocales('discord', '\nHello\n'), {
    sections: [{ locale: 'en', text: 'Hello' }],
    stray: []
  });
});

test('checkVersion passes a valid version', () => {
  const result = checkVersion(writeVersion(tempDir()), stores);
  assert.deepEqual(result.failures, []);
  assert.equal(result.lengths.length, 5);
  assert.deepEqual(result.lengths[0], {
    channel: 'play',
    locale: 'en-US',
    length: 12,
    limit: 20
  });
});

test('checkVersion reports a missing language', () => {
  assert.ok(
    failuresFor({ 'play.txt': '<en-US>\nHi\n</en-US>\n' }).includes(
      'play es-ES missing'
    )
  );
});

test('checkVersion reports an empty language', () => {
  assert.ok(
    failuresFor({
      'play.txt': '<en-US>\nHi\n</en-US>\n<es-ES>\n\n</es-ES>\n'
    }).includes('play es-ES empty')
  );
});

test('checkVersion reports a language not in stores.json', () => {
  assert.ok(
    failuresFor({
      'play.txt': validFiles['play.txt'] + '<fr-FR>\nSalut\n</fr-FR>\n'
    }).includes('play fr-FR not in stores.json')
  );
});

test('checkVersion reports a duplicate language', () => {
  assert.ok(
    failuresFor({ 'appstore.md': '## en-US\nOne\n\n## en-US\nTwo\n' }).includes(
      'appstore en-US duplicate'
    )
  );
});

test('checkVersion reports a language over the limit', () => {
  assert.ok(
    failuresFor({
      'play.txt': `<en-US>\n${'a'.repeat(21)}\n</en-US>\n<es-ES>\nHola\n</es-ES>\n`
    }).includes('play en-US 21/20')
  );
});

test('checkVersion counts an emoji as one character', () => {
  assert.deepEqual(
    failuresFor({
      'play.txt': `<en-US>\n${'🎉'.repeat(20)}\n</en-US>\n<es-ES>\nHola\n</es-ES>\n`
    }),
    []
  );
});

test('checkVersion reports stray text', () => {
  assert.ok(
    failuresFor({ 'windows.md': 'intro\n## en-us\nHi\n' }).includes(
      'windows stray text'
    )
  );
});

test('checkVersion reports a Discord mention', () => {
  for (const mention of ['@everyone', '@here', '<@123>', '<@&456>']) {
    assert.ok(
      failuresFor({ 'discord.md': `Hi ${mention}\n` }).includes(
        `discord en mention ${mention}`
      ),
      mention
    );
  }
});

test('checkVersion reports a missing channel file', () => {
  assert.ok(
    failuresFor({ 'windows.md': null }).includes(
      'windows missing file windows.md'
    )
  );
});

test('checkReleaseNotes passes with no version folders', () => {
  const root = tempDir();
  fs.writeFileSync(path.join(root, 'stores.json'), JSON.stringify(stores));
  assert.equal(
    silenced(() => checkReleaseNotes(root)),
    0
  );
  assert.equal(
    silenced(() => checkReleaseNotes(path.join(root, 'missing'))),
    0
  );
});

test('checkReleaseNotes fails without stores.json', () => {
  const root = tempDir();
  writeVersion(path.join(root, '1.43.0'));
  assert.equal(
    silenced(() => checkReleaseNotes(root)),
    1
  );
});

test('checkReleaseNotes passes a valid version', () => {
  const root = tempDir();
  fs.writeFileSync(path.join(root, 'stores.json'), JSON.stringify(stores));
  writeVersion(path.join(root, '1.43.0'));
  assert.equal(
    silenced(() => checkReleaseNotes(root)),
    0
  );
});

test('checkReleaseNotes fails when any version fails', () => {
  const root = tempDir();
  fs.writeFileSync(path.join(root, 'stores.json'), JSON.stringify(stores));
  writeVersion(path.join(root, '1.43.0'));
  writeVersion(path.join(root, '1.44.0'), { 'discord.md': '@here\n' });
  assert.equal(
    silenced(() => checkReleaseNotes(root)),
    1
  );
});

test('checkReleaseNotes checks only the folders it is given', () => {
  const root = tempDir();
  fs.writeFileSync(path.join(root, 'stores.json'), JSON.stringify(stores));
  const good = writeVersion(path.join(root, '1.43.0'));
  writeVersion(path.join(root, '1.44.0'), { 'discord.md': '@here\n' });
  assert.equal(
    silenced(() => checkReleaseNotes(root, [good])),
    0
  );
});

test('checkVersion reports a legacy Discord mention', () => {
  assert.ok(
    failuresFor({ 'discord.md': 'Hi <@!123>\n' }).includes(
      'discord en mention <@!123>'
    )
  );
});

test('checkVersion reports an unknown channel in stores.json', () => {
  const dir = writeVersion(tempDir());
  assert.deepEqual(
    checkVersion(dir, { appStore: { limit: 10, locales: ['en-US'] } }).failures,
    ['appStore unknown channel']
  );
});

test('checkVersion reports a channel without locales or limit', () => {
  const dir = writeVersion(tempDir());
  assert.deepEqual(checkVersion(dir, { discord: { limit: 60 } }).failures, [
    'discord missing locales or limit in stores.json'
  ]);
});

test('checkReleaseNotes fails on malformed stores.json', () => {
  const root = tempDir();
  fs.writeFileSync(path.join(root, 'stores.json'), '{ "play": ');
  writeVersion(path.join(root, '1.43.0'));
  assert.equal(
    silenced(() => checkReleaseNotes(root)),
    1
  );
});

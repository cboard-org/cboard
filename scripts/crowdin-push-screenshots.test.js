const { test } = require('node:test');
const assert = require('node:assert/strict');

const {
  findMissingFiles,
  parseLimit,
  planUploads
} = require('./crowdin-push-screenshots');

const symbols = [
  { id: 'symbol.food.apple', src: '/symbols/mulberry/apple.svg' },
  { id: 'symbol.food.knife', src: '/symbols/mulberry/knife.svg' },
  { id: 'symbol.food.knife', src: '/symbols/mulberry/knife_2.svg' }
];
const strings = [
  { id: 1, identifier: '"symbol.food.apple"' },
  { id: 2, identifier: '"symbol.food.knife"' }
];

test('plans every picture of a symbol, matched by identifier', () => {
  const { uploads, unmatched } = planUploads({
    symbols,
    strings,
    screenshots: []
  });
  assert.deepEqual(
    uploads.map(({ name, stringId }) => [name, stringId]),
    [
      ['mulberry/apple.png', 1],
      ['mulberry/knife.png', 2],
      ['mulberry/knife_2.png', 2]
    ]
  );
  assert.deepEqual(unmatched, []);
});

test('matches identifiers that Crowdin did not quote', () => {
  const { uploads } = planUploads({
    symbols: symbols.slice(0, 1),
    strings: [{ id: 1, identifier: 'symbol.food.apple' }],
    screenshots: []
  });
  assert.equal(uploads[0].stringId, 1);
});

test('reports symbols that have no string', () => {
  const { uploads, unmatched } = planUploads({
    symbols,
    strings: strings.slice(1),
    screenshots: []
  });
  assert.equal(uploads.length, 2);
  assert.deepEqual(unmatched, ['symbol.food.apple']);
});

test('skips tagged pictures and reuses untagged ones', () => {
  const { uploads } = planUploads({
    symbols,
    strings,
    screenshots: [
      { id: 10, name: 'mulberry/apple.png', tags: [{ stringId: 1 }] },
      { id: 11, name: 'mulberry/knife.png', tags: [] }
    ]
  });
  assert.deepEqual(
    uploads.map(({ name, screenshotId }) => [name, screenshotId]),
    [
      ['mulberry/knife.png', 11],
      ['mulberry/knife_2.png', undefined]
    ]
  );
});

test('skips a tagged picture that also has an untagged copy', () => {
  const { uploads } = planUploads({
    symbols: symbols.slice(0, 1),
    strings,
    screenshots: [
      { id: 10, name: 'mulberry/apple.png', tags: [{ stringId: 1 }] },
      { id: 12, name: 'mulberry/apple.png', tags: [] }
    ]
  });
  assert.deepEqual(uploads, []);
});

test('finds symbols whose picture file is missing', () => {
  assert.deepEqual(
    findMissingFiles([
      { src: '/symbols/mulberry/apple.svg' },
      { src: '/symbols/mulberry/not-a-picture.svg' }
    ]),
    ['/symbols/mulberry/not-a-picture.svg']
  );
});

test('reads --limit and refuses anything else', () => {
  assert.equal(parseLimit([]), Infinity);
  assert.equal(parseLimit(['--limit', '20']), 20);
  for (const args of [['--limit'], ['--limit', '0'], ['--limt', '20']]) {
    assert.throws(() => parseLimit(args), /Usage/);
  }
});

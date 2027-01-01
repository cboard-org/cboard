const { test } = require('node:test');
const assert = require('node:assert/strict');
const {
  parseOptions,
  selectPictures,
  planUploads
} = require('./crowdin-push-screenshots');
const catalog = require('../src/api/mulberry-symbols.json');
const boards = require('../src/api/defaultBoards');
const source = require('../src/translations/src/cboard.json');

const apple = {
  id: 'symbol.foodFruit.apple',
  src: '/symbols/mulberry/apple.svg'
};
const knife = 'symbol.foodFeedingAndEating.adaptedKnife';
const symbols = [
  apple,
  { id: knife, src: '/symbols/mulberry/adapted_knife.svg' },
  { id: knife, src: '/symbols/mulberry/adapted_knife_2.svg' }
];
const strings = [
  { id: 1, identifier: `"${apple.id}"`, text: source[apple.id] },
  { id: 2, identifier: knife, text: source[knife] }
];
const { pictures } = selectPictures(symbols, {});
const tagged = { name: 'mulberry/apple.png', tags: [{ stringId: 1 }] };

test('defaults to offline even with a limit and requires an explicit upload target', () => {
  assert.deepEqual(parseOptions([]), { projectId: null, limit: Infinity });
  assert.deepEqual(parseOptions(['--limit', '20']), {
    projectId: null,
    limit: 20
  });
  assert.equal(parseOptions(['--dry-run']).projectId, null);
  assert.deepEqual(parseOptions(['--upload', '123', '--limit', '1']), {
    projectId: 123,
    limit: 1
  });
  for (const args of [
    ['--upload'],
    ['--upload', '0'],
    ['--upload='],
    ['--upload', '1', '--dry-run'],
    ['--upload', '1', '--upload', '2'],
    ['--limit', '1', '--limit', '20'],
    ['--limit'],
    ['--limit', '0'],
    ['--limt', '20'],
    ['--upload', '1', '--dryrun']
  ]) {
    assert.throws(() => parseOptions(args));
  }
});

test('excludes keys used by other symbol sets on any bundled board', () => {
  const { pictures, excluded } = selectPictures(catalog, boards);
  assert.ok(excluded.has('symbol.descriptiveState.no'));
  assert.ok(!pictures.some((p) => excluded.has(p.id)));
  assert.ok(pictures.some((p) => p.id === 'symbol.clothesGeneral.cap'));
  assert.ok(
    pictures.some((p) => p.id === 'symbol.healthcareMedicalItems.plaster')
  );
  assert.equal(new Set(pictures.map((p) => p.name)).size, pictures.length);
});

test('drops all variants of a shared key and deduplicates repeated entries', () => {
  const tiles = [{ labelKey: knife, image: '/symbols/cboard/knife.svg' }];
  const result = selectPictures([...symbols, apple], {
    other: { boards: [{ tiles }] }
  });
  assert.deepEqual(result.pictures, [pictures[0]]);
  assert.deepEqual([...result.excluded], [knife]);
});

test('rejects invalid sources, missing files and conflicting mappings before upload', () => {
  for (const src of [
    '/symbols/arasaac/no.png',
    '/symbols/cboard/apple.svg',
    '/symbols/mulberry/../cboard/apple.svg',
    '/symbols/mulberry/not-a-picture.svg'
  ]) {
    assert.throws(() => selectPictures([{ ...apple, src }], {}), /Mulberry/);
  }
  for (const id of [knife, 'cboard.symbol.yes', 'symbol.missing']) {
    assert.throws(() => selectPictures([apple, { ...apple, id }], {}));
  }
});

test('matches quoted and unquoted identifiers and preserves multiple pictures', () => {
  const uploads = planUploads(pictures, strings, []);
  assert.deepEqual(
    uploads.map(({ name, stringId }) => [name, stringId]),
    [
      ['mulberry/apple.png', 1],
      ['mulberry/adapted_knife.png', 2],
      ['mulberry/adapted_knife_2.png', 2]
    ]
  );
  const screenshots = uploads.map(({ name, stringId }) => ({
    name,
    tags: [{ stringId }]
  }));
  assert.deepEqual(planUploads(pictures, strings, screenshots), []);
  assert.deepEqual(
    planUploads(pictures, strings, screenshots.slice(0, 2)),
    uploads.slice(2)
  );
});

test('rejects missing, ambiguous and stale Crowdin strings', () => {
  assert.throws(() => planUploads(pictures, strings.slice(1), []), /Missing/);
  assert.throws(
    () =>
      planUploads(
        pictures,
        [...strings, { ...strings[0], id: 3, identifier: apple.id }],
        []
      ),
    /Ambiguous/
  );
  assert.throws(
    () =>
      planUploads(pictures, [{ ...strings[0], text: 'pear' }, strings[1]], []),
    /mismatched/
  );
});

test('never tags an existing screenshot based on its name alone', () => {
  const untagged = { ...tagged, tags: [] };
  for (const screenshots of [
    [untagged],
    [untagged, untagged],
    [tagged, untagged],
    [untagged, tagged],
    [{ ...tagged, tagsCount: 2 }],
    [{ ...tagged, tags: [{ stringId: 2 }] }],
    [{ ...tagged, tags: [{ stringId: 1 }, { stringId: 2 }] }]
  ]) {
    assert.throws(
      () => planUploads(pictures, strings, screenshots),
      /conflicting screenshot/
    );
  }
});

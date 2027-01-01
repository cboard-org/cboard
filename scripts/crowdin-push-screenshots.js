const fs = require('node:fs');
const path = require('node:path');
const { parseArgs } = require('node:util');
const { chromium } = require('@playwright/test');
const boardSets = require('../src/api/defaultBoards');
const catalog = require('../src/api/mulberry-symbols.json');
const source = require('../src/translations/src/cboard.json');

const PUBLIC_PATH = path.resolve(__dirname, '../public');
const SOURCE_FILE_NAME = 'cboard.json';
const CONCURRENCY = 5;
const isMulberry = (src) => /^\/symbols\/mulberry\/[\w.,-]+\.svg$/.test(src);

function parseOptions(args) {
  const { values, tokens } = parseArgs({
    args,
    tokens: true,
    options: {
      'dry-run': { type: 'boolean' },
      upload: { type: 'string' },
      limit: { type: 'string' }
    }
  });
  const positiveInteger = (value) =>
    /^[1-9]\d*$/.test(value) && Number.isSafeInteger(Number(value));
  if (
    tokens.length !== Object.keys(values).length ||
    (values.upload !== undefined &&
      (values['dry-run'] || !positiveInteger(values.upload))) ||
    (values.limit !== undefined && !positiveInteger(values.limit))
  ) {
    throw new Error(
      'Use [--dry-run | --upload <project-id>] [--limit <pictures>]'
    );
  }
  return {
    projectId: values.upload === undefined ? null : Number(values.upload),
    limit: values.limit === undefined ? Infinity : Number(values.limit)
  };
}

// A tag belongs to a translation key, even when another set uses that key.
function selectPictures(symbols, sets) {
  const shared = new Set();
  for (const { boards } of Object.values(sets)) {
    for (const board of boards) {
      for (const { labelKey, image } of board.tiles) {
        if (!isMulberry(image)) shared.add(labelKey);
      }
    }
  }

  const byPath = new Map();
  const excluded = new Set();
  for (const { id, src } of symbols) {
    if (
      !isMulberry(src) ||
      !id.startsWith('symbol.') ||
      typeof source[id] !== 'string'
    ) {
      throw new Error(`Invalid Mulberry entry: ${id} ${src}`);
    }
    if (byPath.has(src) && byPath.get(src) !== id) {
      throw new Error(`Conflicting identifiers for ${src}`);
    }
    byPath.set(src, id);
  }

  const pictures = [];
  for (const [src, id] of byPath) {
    if (shared.has(id)) {
      excluded.add(id);
      continue;
    }
    const file = path.join(PUBLIC_PATH, src);
    if (
      !fs.lstatSync(file, { throwIfNoEntry: false })?.isFile() ||
      fs.realpathSync(file) !== file
    ) {
      throw new Error(`Missing or unsafe Mulberry file: ${src}`);
    }
    pictures.push({
      id,
      src,
      name: `mulberry/${path.basename(src, '.svg')}.png`
    });
  }
  return { pictures, excluded };
}

function planUploads(pictures, strings, screenshots) {
  const keys = new Set(pictures.map((p) => p.id));
  const stringIds = new Map();
  for (const { identifier, id, text } of strings) {
    // Crowdin may quote JSON keys containing dots.
    const key = identifier?.replace(/^"(.*)"$/, '$1');
    if (!keys.has(key)) continue;
    if (
      stringIds.has(key) ||
      text !== source[key] ||
      !Number.isSafeInteger(id) ||
      id < 1
    ) {
      throw new Error(`Ambiguous or mismatched Crowdin string: ${key}`);
    }
    stringIds.set(key, id);
  }

  const existing = new Map();
  for (const screenshot of screenshots) {
    const { name } = screenshot;
    if (!existing.has(name)) existing.set(name, []);
    existing.get(name).push(screenshot);
  }

  const uploads = [];
  for (const picture of pictures) {
    const stringId = stringIds.get(picture.id);
    if (!stringId) throw new Error(`Missing Crowdin string: ${picture.id}`);
    const matches = existing.get(picture.name);
    if (!matches) {
      uploads.push({ ...picture, stringId });
      continue;
    }
    // A name alone cannot prove an untagged picture is ours.
    const [{ tags, tagsCount }] = matches;
    if (
      matches.length !== 1 ||
      (tagsCount !== undefined && tagsCount !== 1) ||
      tags.length !== 1 ||
      tags[0].stringId !== stringId
    ) {
      throw new Error(
        `Review conflicting screenshot in Crowdin: ${picture.name}`
      );
    }
  }
  return uploads;
}

async function prepareUpload(projectId, pictures) {
  const token = process.env.CROWDIN_PERSONAL_TOKEN;
  if (!token) throw new Error('CROWDIN_PERSONAL_TOKEN is required for upload.');
  const {
    Screenshots,
    SourceFiles,
    SourceStrings,
    UploadStorage
  } = require('@crowdin/crowdin-api-client');
  const credentials = { token };
  // Keep the client's zero-retry default. An interrupted POST may have succeeded.
  const screenshotsApi = new Screenshots(credentials);
  const storageApi = new UploadStorage(credentials);
  const files = await new SourceFiles(credentials)
    .withFetchAll()
    .listProjectFiles(projectId, { filter: SOURCE_FILE_NAME });
  const matches = files.data.filter(
    ({ data }) => data.name === SOURCE_FILE_NAME
  );
  if (matches.length !== 1) {
    throw new Error(
      `Expected one ${SOURCE_FILE_NAME} in project ${projectId}.`
    );
  }

  const strings = await new SourceStrings(credentials)
    .withFetchAll()
    .listProjectStrings(projectId, { fileId: matches[0].data.id });
  const screenshots = await screenshotsApi
    .withFetchAll()
    .listScreenshots(projectId);
  const queue = planUploads(
    pictures,
    strings.data.map(({ data }) => data),
    screenshots.data.map(({ data }) => data)
  );

  async function upload({ name, stringId }, png) {
    const storage = await storageApi.addStorage(
      path.basename(name),
      png,
      'image/png'
    );
    const screenshot = await screenshotsApi.addScreenshot(projectId, {
      storageId: storage.data.id,
      name,
      autoTag: false
    });
    await screenshotsApi.addTag(projectId, screenshot.data.id, [{ stringId }]);
  }
  return { queue, upload };
}

// Keep the credit with the picture when a translator views it outside Cboard.
async function renderPng(page, src) {
  const svg = fs.readFileSync(path.join(PUBLIC_PATH, src));
  await page.setContent(
    `<style>body{margin:0;text-align:center;font:13px/18px sans-serif}
     img{display:block;width:300px;height:300px;object-fit:contain}</style>
     <img src="data:image/svg+xml;base64,${svg.toString('base64')}">
     Mulberry Symbols by Steve Lee<br>mulberrysymbols.org · CC BY-SA 4.0`
  );
  await page.locator('img').evaluate((img) => img.decode());
  return page.screenshot({ type: 'png' });
}

async function main() {
  const { projectId, limit } = parseOptions(process.argv.slice(2));
  const { pictures, excluded } = selectPictures(catalog, boardSets);
  const keys = new Set(pictures.map((p) => p.id));
  console.log(
    `Mulberry: ${pictures.length} pictures, ${keys.size} keys. Excluded ${excluded.size} shared keys.`
  );
  const { queue, upload } = projectId
    ? await prepareUpload(projectId, pictures)
    : { queue: pictures };
  const total = Math.min(limit, queue.length);
  console.log(
    upload
      ? `Uploading ${total} pictures to project ${projectId}.`
      : `Offline dry run: rendering ${total} pictures. No Crowdin requests.`
  );
  if (!total) return;

  const browser = await chromium.launch();
  try {
    const pages = await Promise.all(
      Array.from({ length: Math.min(CONCURRENCY, total) }, () =>
        browser.newPage({
          offline: true,
          viewport: { width: 300, height: 340 }
        })
      )
    );
    for (let i = 0; i < total; i += pages.length) {
      const batch = queue.slice(i, Math.min(i + pages.length, total));
      await Promise.all(
        batch.map(async (picture, index) => {
          const png = await renderPng(pages[index], picture.src);
          if (upload) await upload(picture, png);
        })
      );
      const done = i + batch.length;
      if (done % 100 === 0 || done === total) console.log(`${done}/${total}`);
    }
  } finally {
    await browser.close();
  }
}

if (require.main === module) {
  main().catch((error) => {
    console.error('Error:', error.message);
    process.exitCode = 1;
  });
}

module.exports = { parseOptions, selectPictures, planUploads };

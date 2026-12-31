const fs = require('fs');
const path = require('path');
const {
  Screenshots,
  SourceFiles,
  SourceStrings,
  UploadStorage
} = require('@crowdin/crowdin-api-client');
const { chromium } = require('@playwright/test');

const CROWDIN_PROJECT_ID = Number(process.env.CROWDIN_PROJECT_ID || 262825);
const SOURCE_FILE_NAME = 'cboard.json';
const SYMBOLS_PATH = path.resolve(
  __dirname,
  '../src/api/mulberry-symbols.json'
);
const PUBLIC_PATH = path.resolve(__dirname, '../public');
const PICTURE_SIZE = 300;
const CONCURRENCY = 5;

const pictureName = (src) =>
  src.replace(/^\/symbols\//, '').replace(/\.svg$/, '.png');

function parseLimit(args) {
  if (args.length === 0) return Infinity;
  const limit = Number(args[1]);
  if (
    args.length !== 2 ||
    args[0] !== '--limit' ||
    !Number.isInteger(limit) ||
    limit < 1
  ) {
    throw new Error('Usage: crowdin-push-screenshots.js [--limit <pictures>]');
  }
  return limit;
}

// Crowdin wraps identifiers that contain dots in double quotes.
const unquote = (identifier) => identifier.replace(/^"(.*)"$/, '$1');

function planUploads({ symbols, strings, screenshots }) {
  const stringIds = new Map(strings.map((s) => [unquote(s.identifier), s.id]));
  const uploadedIds = new Map(screenshots.map((s) => [s.name, s.id]));
  const tagged = new Set(
    screenshots.flatMap((s) => s.tags.map((tag) => `${tag.stringId} ${s.name}`))
  );
  const uploads = [];
  const unmatched = [];

  for (const { id, src } of symbols) {
    const stringId = stringIds.get(id);
    if (stringId === undefined) {
      unmatched.push(id);
      continue;
    }
    const name = pictureName(src);
    if (tagged.has(`${stringId} ${name}`)) continue;
    uploads.push({ name, src, stringId, screenshotId: uploadedIds.get(name) });
  }
  return { uploads, unmatched };
}

const findMissingFiles = (symbols) =>
  symbols
    .map(({ src }) => src)
    .filter((src) => !fs.existsSync(path.join(PUBLIC_PATH, src)));

// Crowdin accepts JPEG, PNG and GIF screenshots, but not SVG.
async function renderPng(page, src) {
  const svg = fs.readFileSync(path.join(PUBLIC_PATH, src));
  await page.setContent(
    `<style>body{margin:0}img{display:block;width:100vw;height:100vh;object-fit:contain}</style>
     <img src="data:image/svg+xml;base64,${svg.toString('base64')}">`
  );
  await page.locator('img').evaluate((img) => img.decode());
  return page.screenshot({ type: 'png' });
}

async function main() {
  const limit = parseLimit(process.argv.slice(2));
  const token = process.env.CROWDIN_PERSONAL_TOKEN;
  if (!token) {
    throw new Error('CROWDIN_PERSONAL_TOKEN environment variable is not set.');
  }

  const symbols = JSON.parse(fs.readFileSync(SYMBOLS_PATH, 'utf8'));
  const missingFiles = findMissingFiles(symbols);
  if (missingFiles.length > 0) {
    throw new Error(`Missing picture files:\n${missingFiles.join('\n')}`);
  }

  const credentials = { token };
  const config = {
    retryConfig: { retries: 3, waitInterval: 2000, conditions: [] }
  };
  const screenshotsApi = new Screenshots(credentials, config);
  const storageApi = new UploadStorage(credentials, config);

  const files = await new SourceFiles(credentials, config).listProjectFiles(
    CROWDIN_PROJECT_ID,
    { filter: SOURCE_FILE_NAME }
  );
  const file = files.data.find(({ data }) => data.name === SOURCE_FILE_NAME);
  if (!file) {
    throw new Error(
      `'${SOURCE_FILE_NAME}' was not found in Crowdin project ${CROWDIN_PROJECT_ID}.`
    );
  }

  console.log('Reading strings and screenshots from Crowdin...');
  const strings = await new SourceStrings(credentials, config)
    .withFetchAll()
    .listProjectStrings(CROWDIN_PROJECT_ID, { fileId: file.data.id });
  const screenshots = await screenshotsApi
    .withFetchAll()
    .listScreenshots(CROWDIN_PROJECT_ID);

  const { uploads, unmatched } = planUploads({
    symbols,
    strings: strings.data.map(({ data }) => data),
    screenshots: screenshots.data.map(({ data }) => data)
  });
  if (unmatched.length > 0) {
    console.warn(
      `No Crowdin string for ${unmatched.length} symbols:\n${unmatched.join('\n')}`
    );
  }

  const queue = uploads.slice(0, limit);
  const total = queue.length;
  console.log(`Uploading ${total} of ${uploads.length} missing pictures...`);
  if (total === 0) return;

  let done = 0;
  const uploadNext = async (page) => {
    for (let item = queue.shift(); item; item = queue.shift()) {
      let { screenshotId } = item;
      if (!screenshotId) {
        const storage = await storageApi.addStorage(
          path.basename(item.name),
          await renderPng(page, item.src),
          'image/png'
        );
        const screenshot = await screenshotsApi.addScreenshot(
          CROWDIN_PROJECT_ID,
          { storageId: storage.data.id, name: item.name }
        );
        screenshotId = screenshot.data.id;
      }
      await screenshotsApi.addTag(CROWDIN_PROJECT_ID, screenshotId, [
        { stringId: item.stringId }
      ]);
      done += 1;
      if (done % 100 === 0 || done === total) console.log(`${done}/${total}`);
    }
  };

  const browser = await chromium.launch();
  try {
    const pages = await Promise.all(
      Array.from({ length: CONCURRENCY }, () =>
        browser.newPage({
          viewport: { width: PICTURE_SIZE, height: PICTURE_SIZE }
        })
      )
    );
    await Promise.all(pages.map(uploadNext));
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

module.exports = { findMissingFiles, parseLimit, planUploads };

/*
 * check-release-notes.js
 *
 * Checks the release notes in release-notes/<version>/ against
 * release-notes/stores.json: every store language present, none extra, each
 * within its channel's limit, and no mentions in the Discord announcement.
 */

const fs = require('fs');
const path = require('path');

const CHANNEL_FILES = {
  play: 'play.txt',
  appstore: 'appstore.md',
  windows: 'windows.md',
  discord: 'discord.md'
};

const MENTION = /@everyone|@here|<@[!&]?\d+>/g;

function nonBlankLines(text) {
  return text
    .split('\n')
    .map((line) => line.trim())
    .filter(Boolean);
}

function splitPlay(text) {
  const sections = [];
  const block = /<([A-Za-z0-9-]+)>([\s\S]*?)<\/\1>/g;
  const outside = text.replace(block, (_, locale, body) => {
    sections.push({ locale, text: body.trim() });
    return '\n';
  });
  return { sections, stray: nonBlankLines(outside) };
}

function splitMarkdown(text) {
  const sections = [];
  const stray = [];
  let current = null;
  for (const line of text.split('\n')) {
    const heading = line.match(/^## (\S+)\s*$/);
    if (heading) {
      current = { locale: heading[1], lines: [] };
      sections.push(current);
    } else if (current) {
      current.lines.push(line);
    } else if (line.trim()) {
      stray.push(line.trim());
    }
  }
  return {
    sections: sections.map(({ locale, lines }) => ({
      locale,
      text: lines.join('\n').trim()
    })),
    stray
  };
}

function splitLocales(channel, text) {
  if (channel === 'play') return splitPlay(text);
  if (channel === 'discord') {
    return { sections: [{ locale: 'en', text: text.trim() }], stray: [] };
  }
  return splitMarkdown(text);
}

function checkVersion(versionDir, stores) {
  const failures = [];
  const lengths = [];

  for (const [channel, { limit, locales }] of Object.entries(stores)) {
    const file = CHANNEL_FILES[channel];
    if (!file) {
      failures.push(`${channel} unknown channel`);
      continue;
    }
    if (!Array.isArray(locales) || typeof limit !== 'number') {
      failures.push(`${channel} missing locales or limit in stores.json`);
      continue;
    }
    const filePath = path.join(versionDir, file);
    if (!fs.existsSync(filePath)) {
      failures.push(`${channel} missing file ${file}`);
      continue;
    }

    const { sections, stray } = splitLocales(
      channel,
      fs.readFileSync(filePath, 'utf8')
    );
    if (stray.length) failures.push(`${channel} stray text`);

    const seen = new Set();
    for (const { locale, text } of sections) {
      if (seen.has(locale)) {
        failures.push(`${channel} ${locale} duplicate`);
        continue;
      }
      seen.add(locale);
      if (!locales.includes(locale)) {
        failures.push(`${channel} ${locale} not in stores.json`);
        continue;
      }
      const length = [...text].length;
      lengths.push({ channel, locale, length, limit });
      if (!length) failures.push(`${channel} ${locale} empty`);
      if (length > limit) {
        failures.push(`${channel} ${locale} ${length}/${limit}`);
      }
      if (channel === 'discord') {
        for (const match of text.match(MENTION) || []) {
          failures.push(`discord ${locale} mention ${match}`);
        }
      }
    }

    for (const locale of locales) {
      if (!seen.has(locale)) failures.push(`${channel} ${locale} missing`);
    }
  }

  return { failures, lengths };
}

function versionFolders(rootDir) {
  if (!fs.existsSync(rootDir)) return [];
  return fs
    .readdirSync(rootDir, { withFileTypes: true })
    .filter((entry) => entry.isDirectory())
    .map((entry) => path.join(rootDir, entry.name));
}

function checkReleaseNotes(rootDir, versionDirs) {
  const dirs =
    versionDirs && versionDirs.length ? versionDirs : versionFolders(rootDir);
  if (!dirs.length) {
    console.log('No release notes to check.');
    return 0;
  }

  const storesPath = path.join(rootDir, 'stores.json');
  if (!fs.existsSync(storesPath)) {
    console.error(`Missing ${storesPath}`);
    return 1;
  }
  let stores;
  try {
    stores = JSON.parse(fs.readFileSync(storesPath, 'utf8'));
  } catch (error) {
    console.error(`Invalid ${storesPath}: ${error.message}`);
    return 1;
  }

  let failed = false;
  for (const dir of dirs) {
    const { failures, lengths } = checkVersion(dir, stores);
    console.log(path.basename(dir));
    for (const failure of failures) console.error(`  ${failure}`);
    for (const { channel, locale, length, limit } of lengths) {
      console.log(`  ${channel} ${locale} ${length}/${limit}`);
    }
    if (failures.length) failed = true;
  }
  return failed ? 1 : 0;
}

module.exports = {
  CHANNEL_FILES,
  splitLocales,
  checkVersion,
  checkReleaseNotes
};

if (require.main === module) {
  process.exitCode = checkReleaseNotes(
    path.join(__dirname, '..', 'release-notes'),
    process.argv.slice(2).map((dir) => path.resolve(dir))
  );
}

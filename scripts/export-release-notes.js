/*
 * export-release-notes.js
 *
 * Writes the notes in release-notes/<version>/ for one channel in the format
 * its uploader expects:
 *
 *   node scripts/export-release-notes.js <version> <channel> <out-dir>
 */

const fs = require('fs');
const path = require('path');

const {
  CHANNEL_FILES,
  splitLocales,
  checkVersion
} = require('./check-release-notes');

const RELEASE_URL = 'https://github.com/cboard-org/cboard/releases/tag/';
const RELEASE_LINK =
  /https:\/\/github\.com\/cboard-org\/cboard\/releases\/tag\/[^\s<>()]*[^\s<>().,;:!?*_]/g;

function outputFiles(channel, sections) {
  const byLocale = () =>
    Object.fromEntries(sections.map(({ locale, text }) => [locale, text]));

  switch (channel) {
    case 'play':
      return sections.map(({ locale, text }) => [
        path.join(locale, 'changelogs', 'default.txt'),
        text
      ]);
    case 'appstore':
      return sections.map(({ locale, text }) => [
        path.join(locale, 'release_notes.txt'),
        text
      ]);
    case 'windows':
      return [['windows.json', JSON.stringify(byLocale())]];
    case 'discord':
      return [
        [
          'discord.json',
          JSON.stringify({
            content: sections[0].text,
            allowed_mentions: { parse: [] }
          })
        ]
      ];
    default:
      throw new Error(`No export format for channel: ${channel}`);
  }
}

function exportReleaseNotes({ rootDir, version, channel, outDir }) {
  if (!/^\d+\.\d+\.\d+$/.test(version)) {
    throw new Error(`Invalid version: ${version}`);
  }
  const stores = JSON.parse(
    fs.readFileSync(path.join(rootDir, 'stores.json'), 'utf8')
  );
  if (
    !Object.prototype.hasOwnProperty.call(CHANNEL_FILES, channel) ||
    !stores[channel]
  ) {
    throw new Error(`Unknown channel: ${channel}`);
  }
  const versionDir = path.join(rootDir, version);
  if (!fs.existsSync(versionDir)) {
    throw new Error(
      `No release notes for ${version}: ${versionDir} does not exist`
    );
  }
  const { failures } = checkVersion(versionDir, stores);
  if (failures.length) {
    throw new Error(
      `Invalid release notes for ${version}:\n  ${failures.join('\n  ')}`
    );
  }

  const { sections } = splitLocales(
    channel,
    fs.readFileSync(path.join(versionDir, CHANNEL_FILES[channel]), 'utf8')
  );
  const link = `${RELEASE_URL}${version}`;
  if (
    channel === 'discord' &&
    !(sections[0].text.match(RELEASE_LINK) || []).includes(link)
  ) {
    throw new Error(`The discord message must link to ${link}`);
  }
  return outputFiles(channel, sections).map(([name, content]) => {
    const file = path.join(outDir, name);
    fs.mkdirSync(path.dirname(file), { recursive: true });
    fs.writeFileSync(file, content);
    return file;
  });
}

module.exports = { exportReleaseNotes };

if (require.main === module) {
  const [version, channel, outDir] = process.argv.slice(2);
  try {
    if (!outDir) {
      throw new Error(
        'Usage: node scripts/export-release-notes.js <version> <channel> <out-dir>'
      );
    }
    const written = exportReleaseNotes({
      rootDir: path.join(__dirname, '..', 'release-notes'),
      version,
      channel,
      outDir
    });
    console.log(written.join('\n'));
  } catch (error) {
    console.error(error.message);
    process.exitCode = 1;
  }
}

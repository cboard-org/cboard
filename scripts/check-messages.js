/*
 * check-messages.js
 *
 * Verifies that every translation string defined in *.messages.js files and
 * default board manifests under src/ is present in src/translations/src/cboard.json.
 *
 * Usage:
 *   node scripts/check-messages.js           # report missing keys; exit 1 if any
 *   node scripts/check-messages.js --write   # report and add missing keys
 */
const fs = require('fs');
const path = require('path');

const srcDir = path.join(__dirname, '..', 'src');
const cboardPath = path.join(
  __dirname,
  '..',
  'src',
  'translations',
  'src',
  'cboard.json'
);

function walk(dir, acc = []) {
  for (const entry of fs.readdirSync(dir, { withFileTypes: true })) {
    const full = path.join(dir, entry.name);
    if (entry.isDirectory()) {
      if (entry.name === 'node_modules') continue;
      walk(full, acc);
    } else if (
      entry.name.endsWith('.messages.js') ||
      entry.name === 'manifest.json'
    ) {
      acc.push(full);
    }
  }
  return acc;
}

// Remove /* */ block comments and // line comments (respecting string literals).
function stripComments(src) {
  let out = '';
  let i = 0;
  const n = src.length;
  while (i < n) {
    const c = src[i];
    if (c === "'" || c === '"' || c === '`') {
      const quote = c;
      out += c;
      i++;
      while (i < n && src[i] !== quote) {
        if (src[i] === '\\') {
          out += src[i] + (src[i + 1] || '');
          i += 2;
        } else {
          out += src[i];
          i++;
        }
      }
      out += src[i] || '';
      i++;
    } else if (c === '/' && src[i + 1] === '/') {
      while (i < n && src[i] !== '\n') i++;
    } else if (c === '/' && src[i + 1] === '*') {
      i += 2;
      while (i < n && !(src[i] === '*' && src[i + 1] === '/')) i++;
      i += 2;
    } else {
      out += c;
      i++;
    }
  }
  return out;
}

// Extract { id, defaultMessage } pairs from a messages file using a JS-ish parser.
function extractMessages(content) {
  content = stripComments(content);
  const results = [];
  // Matches id: '...', id: "..." and id: `...`. A backtick id with `${` is
  // built at runtime, so it can't be checked and is skipped.
  const idRegex = /\bid:\s*(['"`])((?:(?!\1)[^\\]|\\.)*)\1/g;
  let m;
  const idPositions = [];
  while ((m = idRegex.exec(content)) !== null) {
    if (m[1] === '`' && m[2].includes('${')) continue;
    idPositions.push({ id: m[2], index: m.index, end: idRegex.lastIndex });
  }
  for (let i = 0; i < idPositions.length; i++) {
    const { id, end } = idPositions[i];
    const nextIndex =
      i + 1 < idPositions.length ? idPositions[i + 1].index : content.length;
    const slice = content.slice(end, nextIndex);
    const dmMatch = slice.match(/defaultMessage:\s*([\s\S]*)/);
    let defaultMessage = null;
    if (dmMatch) {
      defaultMessage = parseStringValue(dmMatch[1]);
    }
    results.push({ id, defaultMessage });
  }
  return results;
}

// Parse a string value that may be a single quoted string, possibly concatenated
// across multiple lines with '+'. Stops at the trailing comma/brace.
function parseStringValue(raw) {
  let parts = [];
  let i = 0;
  while (i < raw.length) {
    // skip whitespace and '+'
    while (i < raw.length && /[\s+]/.test(raw[i])) i++;
    if (raw[i] !== "'" && raw[i] !== '"' && raw[i] !== '`') break;
    const quote = raw[i];
    i++;
    let str = '';
    while (i < raw.length && raw[i] !== quote) {
      if (raw[i] === '\\') {
        str += raw[i] + raw[i + 1];
        i += 2;
      } else {
        str += raw[i];
        i++;
      }
    }
    i++; // skip closing quote
    parts.push(str);
    // skip whitespace to check for continuation '+'
    while (i < raw.length && /\s/.test(raw[i])) i++;
    if (raw[i] !== '+') break;
  }
  // Resolve the JS escape sequences that were preserved from the source string.
  const joined = parts.join('');
  return joined.replace(/\\(u[0-9a-fA-F]{4}|x[0-9a-fA-F]{2}|.)/g, (_, esc) => {
    switch (esc[0]) {
      case 'n':
        return '\n';
      case 't':
        return '\t';
      case 'r':
        return '\r';
      case 'b':
        return '\b';
      case 'f':
        return '\f';
      case 'v':
        return '\v';
      case '0':
        return '\0';
      case 'u':
      case 'x':
        return String.fromCodePoint(parseInt(esc.slice(1), 16));
      default:
        return esc;
    }
  });
}

function findMissingMessages(srcDir, catalogPath) {
  const files = walk(srcDir);
  const catalog = JSON.parse(fs.readFileSync(catalogPath, 'utf8'));

  const missing = [];
  const allIds = new Set();
  for (const file of files) {
    const content = fs.readFileSync(file, 'utf8');
    const msgs = file.endsWith('.json')
      ? [JSON.parse(content).description]
      : extractMessages(content);
    for (const msg of msgs) {
      allIds.add(msg.id);
      if (!(msg.id in catalog)) {
        missing.push({ id: msg.id, defaultMessage: msg.defaultMessage, file });
      }
    }
  }

  return { files, ids: allIds, catalog, missing };
}

// Prints a report and returns the process exit code: 1 if any id is missing
// and `write` is off.
function checkMessages(srcDir, catalogPath, { write = false } = {}) {
  const { files, ids, catalog, missing } = findMissingMessages(
    srcDir,
    catalogPath
  );

  console.log('Total message files:', files.length);
  console.log('Total message ids found:', ids.size);
  console.log('Missing from cboard.json:', missing.length);
  for (const { id, file } of missing) {
    console.log(`  ${id} (${path.relative(process.cwd(), file)})`);
  }

  if (!missing.length) return 0;

  if (write) {
    for (const { id, defaultMessage } of missing) {
      catalog[id] = defaultMessage == null ? '' : defaultMessage;
    }
    fs.writeFileSync(
      catalogPath,
      JSON.stringify(catalog, null, 2) + '\n',
      'utf8'
    );
    console.log('Added', missing.length, 'keys to cboard.json');
    return 0;
  }

  console.error(
    'Add these ids to src/translations/src/cboard.json, or run with --write.'
  );
  return 1;
}

module.exports = { checkMessages };

if (require.main === module) {
  process.exitCode = checkMessages(srcDir, cboardPath, {
    write: process.argv.includes('--write')
  });
}

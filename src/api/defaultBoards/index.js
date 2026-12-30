// The default board sets, in the order the gallery shows them.
//
// Don't release a new set yet: existing users would see it in the gallery, but
// choosing it does nothing, because their saved boards don't include it (#2249).
// Until that's solved, defaultBoards.test.js fails if a set is added.
//
// To add a set:
// 1. Create a folder with `boards.json`, home board first, and `manifest.json`,
//    which holds the gallery description: { description: { id, defaultMessage } }.
// 2. Add the folder here, using its name as the key.
// 3. Run `npm run i18n:check -- --write` to add the description to cboard.json.
// 4. Run `npm test -- src/api`, which checks the boards and their pictures.
//
// Never rename a key or change a board ID: both are saved on devices and on the
// server.
//
// This file is CommonJS because sw-precache-config.js loads it in plain Node.
module.exports = {
  advanced: {
    manifest: require('./advanced/manifest.json'),
    boards: require('./advanced/boards.json')
  },
  picSeePal: {
    manifest: require('./picSeePal/manifest.json'),
    boards: require('./picSeePal/boards.json')
  }
};

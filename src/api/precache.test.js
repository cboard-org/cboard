import path from 'path';

import { DEFAULT_BOARDS } from '../helpers';
import { staticFileGlobs } from '../../sw-precache-config';

const precached = new Set(
  staticFileGlobs.map((glob) => path.posix.normalize(glob))
);

describe('service worker precache', () => {
  it.each(Object.entries(DEFAULT_BOARDS))(
    'includes every picture of the %s boards',
    (setName, boards) => {
      const missing = boards
        .flatMap((board) => board.tiles)
        .filter((tile) => tile.image && !precached.has(`build${tile.image}`))
        .map((tile) => `${tile.id}: ${tile.image}`);

      expect(missing).toEqual([]);
    }
  );
});

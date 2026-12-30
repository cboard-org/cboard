import fs from 'fs';
import path from 'path';

import { DEFAULT_BOARDS } from '../helpers';
import { isDefaultBoard, isLocalBoard } from '../components/Board/Board.utils';
import { DEFAULT_BOARD_EMAIL } from '../components/Board/Board.constants';
import boardReducer from '../components/Board/Board.reducer';
import defaultBoardSets from './defaultBoards';
import defaultCommunicators from './communicators';
import sourceMessages from '../translations/src/cboard.json';

const publicDir = path.join(__dirname, '..', '..', 'public');

// Compare names from the directory listing: a file system that ignores case, as
// on macOS, finds `Yes.png` for `yes.png`, but the server and Android don't.
const symbolFiles = new Set(
  fs
    .readdirSync(path.join(publicDir, 'symbols'), { recursive: true })
    .map((file) => `/symbols/${file.split(path.sep).join('/')}`)
);

const duplicates = (values) =>
  values.filter((value, index) => values.indexOf(value) !== index);

const tilesOf = (boards) =>
  boards.flatMap((board) =>
    board.tiles.map((tile) => ({ ...tile, at: `${board.id} > ${tile.id}` }))
  );

// Each check collects every problem, so one run lists all that need fixing.
describe.each(Object.entries(DEFAULT_BOARDS))(
  'default board set "%s"',
  (setName, boards) => {
    const [rootBoard] = boards;

    it('has a root board that the gallery can show', () => {
      // DefaultBoardsGallery hides sets with a single board.
      expect(boards.length).toBeGreaterThan(1);
      expect(rootBoard.name).toBeTruthy();
      expect(symbolFiles).toContain(rootBoard.caption);
    });

    it('has a description in cboard.json', () => {
      const { id, defaultMessage } =
        defaultBoardSets[setName].manifest.description;

      expect(defaultMessage).toBeTruthy();
      expect(sourceMessages[id]).toBe(defaultMessage);
    });

    it('is available to new users', () => {
      const { boards: initialBoards } = boardReducer(undefined, { type: '' });
      const initialIds = initialBoards.map(({ id }) => id);

      expect(
        boards
          .filter(({ id }) => !initialIds.includes(id))
          .map(({ id }) => `${id}: not in initialBoardsState, Board.reducer.js`)
      ).toEqual([]);
    });

    it('is recognized as default boards, so sync does not upload it', () => {
      expect(
        boards
          .filter((board) => !isDefaultBoard(board))
          .map(({ id, email }) =>
            email === DEFAULT_BOARD_EMAIL
              ? `${id}: not in DEFAULT_BOARD_IDS, Board.utils.js`
              : `${id}: email is not ${DEFAULT_BOARD_EMAIL}`
          )
      ).toEqual([]);
    });

    it('has board IDs short enough for sync to treat them as local', () => {
      expect(
        boards.filter((board) => !isLocalBoard(board)).map(({ id }) => id)
      ).toEqual([]);
    });

    it('has a unique ID for each tile of a board', () => {
      expect(
        boards.flatMap((board) =>
          duplicates(board.tiles.map(({ id }) => id)).map(
            (id) => `${board.id} > ${id}`
          )
        )
      ).toEqual([]);
    });

    it('links only to boards of the same set', () => {
      const ids = boards.map(({ id }) => id);

      expect(
        tilesOf(boards)
          .filter(({ loadBoard }) => loadBoard && !ids.includes(loadBoard))
          .map(({ at, loadBoard }) => `${at}: ${loadBoard}`)
      ).toEqual([]);
    });

    it('uses pictures that exist', () => {
      expect(
        tilesOf(boards)
          .filter(({ image }) => !symbolFiles.has(image))
          .map(({ at, image }) => `${at}: ${image}`)
      ).toEqual([]);
    });

    it('has a source string for every board name and tile label', () => {
      const names = boards
        .filter(({ name, nameKey }) => !name || nameKey)
        .map(({ id, nameKey }) => ({ at: id, key: nameKey }));
      const labels = tilesOf(boards)
        .filter(({ label, labelKey }) => !label || labelKey)
        .map(({ at, labelKey }) => ({ at, key: labelKey }));

      expect(
        [...names, ...labels]
          .filter(({ key }) => !sourceMessages[key])
          .map(({ at, key }) =>
            key
              ? `${at}: ${key} is not in cboard.json`
              : `${at}: no text or key`
          )
      ).toEqual([]);
    });

    it('places every tile of a fixed board in its grid once', () => {
      const problems = boards
        .filter(({ isFixed }) => isFixed)
        .flatMap(({ id, tiles, grid }) => {
          const { rows, columns, order } = grid;
          const placed = order.flat().filter(Boolean);
          const tileIds = tiles.map((tile) => tile.id);
          const fits =
            order.length === rows &&
            order.every((row) => row.length === columns);

          return [
            ...(fits ? [] : [`${id}: order is not ${rows}x${columns}`]),
            ...tileIds
              .filter((tileId) => !placed.includes(tileId))
              .map((tileId) => `${id} > ${tileId}: not in the grid`),
            ...placed
              .filter((tileId) => !tileIds.includes(tileId))
              .map((tileId) => `${id} > ${tileId}: no such tile`),
            ...duplicates(placed).map(
              (tileId) => `${id} > ${tileId}: placed more than once`
            )
          ];
        });

      expect(problems).toEqual([]);
    });
  }
);

describe('default board sets', () => {
  it('has every folder registered under its own name', () => {
    const folders = fs
      .readdirSync(path.join(__dirname, 'defaultBoards'), {
        withFileTypes: true
      })
      .filter((entry) => entry.isDirectory())
      .map(({ name }) => name);

    expect(Object.keys(defaultBoardSets).sort()).toEqual(folders.sort());
  });

  // Existing users would see a new set in the gallery, but choosing it does
  // nothing, because their saved boards don't include it. Remove this test once
  // they can receive new sets (#2249).
  it('has no new sets until existing users can receive them', () => {
    expect(Object.keys(defaultBoardSets)).toEqual(['advanced', 'picSeePal']);
  });

  // Devices and the server have these saved.
  it('keeps the keys and home boards of the released sets', () => {
    expect(DEFAULT_BOARDS.advanced[0].id).toBe('root');
    expect(DEFAULT_BOARDS.picSeePal[0].id).toBe('jjmlUcQs19');
  });

  it('do not share board IDs', () => {
    const ids = Object.values(DEFAULT_BOARDS)
      .flat()
      .map(({ id }) => id);

    expect(duplicates(ids)).toEqual([]);
  });

  it('do not share descriptions', () => {
    const ids = Object.values(defaultBoardSets).map(
      ({ manifest }) => manifest.description.id
    );

    expect(duplicates(ids)).toEqual([]);
  });

  it('are all included in the default communicator', () => {
    const [{ defaultBoardsIncluded }] = defaultCommunicators;

    expect(defaultBoardsIncluded).toEqual(
      Object.entries(DEFAULT_BOARDS).map(([nameOnJSON, [rootBoard]]) => ({
        nameOnJSON,
        homeBoard: rootBoard.id
      }))
    );
  });
});

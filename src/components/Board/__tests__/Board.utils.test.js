import {
  extractBoardName,
  hasUnsyncedChildReference,
  processTileClick
} from '../Board.utils';
import { DEFAULT_BOARD_EMAIL } from '../Board.constants';

const localChild = { id: 'local1', tiles: [] };
const serverChild = { id: 'server-board-id-123456', tiles: [] };
const defaultBoard = { id: 'root', email: DEFAULT_BOARD_EMAIL, tiles: [] };

const parentLinkingTo = (childId) => ({
  id: 'parent1',
  tiles: [{ id: 't1', loadBoard: childId }]
});

describe('hasUnsyncedChildReference', () => {
  it('returns false when board is missing', () => {
    expect(hasUnsyncedChildReference(undefined, [localChild])).toBe(false);
    expect(hasUnsyncedChildReference(null, [localChild])).toBe(false);
  });

  it('returns false when board has no tiles array', () => {
    expect(hasUnsyncedChildReference({ id: 'parent1' }, [localChild])).toBe(
      false
    );
    expect(
      hasUnsyncedChildReference({ id: 'parent1', tiles: null }, [localChild])
    ).toBe(false);
  });

  it('returns false when board has an empty tiles array', () => {
    expect(
      hasUnsyncedChildReference({ id: 'parent1', tiles: [] }, [localChild])
    ).toBe(false);
  });

  it('returns false when there are no unsynced local boards', () => {
    const parent = parentLinkingTo('server-board-id-123456');
    expect(hasUnsyncedChildReference(parent, [serverChild])).toBe(false);
  });

  it('returns true when a tile points to a local (unsynced) child board', () => {
    const parent = parentLinkingTo('local1');
    expect(hasUnsyncedChildReference(parent, [localChild])).toBe(true);
  });

  it('returns false when the referenced child is a server board', () => {
    const parent = parentLinkingTo('server-board-id-123456');
    expect(hasUnsyncedChildReference(parent, [localChild, serverChild])).toBe(
      false
    );
  });

  it('ignores references to shipped default boards', () => {
    const parent = parentLinkingTo('root');
    expect(hasUnsyncedChildReference(parent, [defaultBoard])).toBe(false);
  });

  it('returns false when no tile has a loadBoard reference', () => {
    const parent = { id: 'parent1', tiles: [{ id: 't1', loadBoard: '' }] };
    expect(hasUnsyncedChildReference(parent, [localChild])).toBe(false);
  });

  it('ignores null tiles when scanning for references', () => {
    const parent = {
      id: 'parent1',
      tiles: [null, { id: 't1', loadBoard: 'local1' }]
    };
    expect(hasUnsyncedChildReference(parent, [localChild])).toBe(true);
  });

  it('defaults boards to an empty list', () => {
    const parent = parentLinkingTo('local1');
    expect(hasUnsyncedChildReference(parent)).toBe(false);
  });
});

describe('processTileClick', () => {
  const symbol = { id: 't1', label: 'yes' };
  const folder = { id: 't2', label: 'Food', loadBoard: 'food' };
  const boards = [{ id: 'root' }, { id: 'food', name: 'Food' }];

  function click(overrides) {
    const callbacks = {
      speak: rs.fn(),
      changeBoard: rs.fn(),
      changeOutput: rs.fn(),
      onBoardNotFound: rs.fn()
    };
    const result = processTileClick({
      tile: symbol,
      boards,
      output: [],
      ...callbacks,
      ...overrides
    });
    return { ...callbacks, result };
  }

  it('speaks a symbol and adds it to the output', () => {
    const previous = { id: 't0', label: 'I' };
    const { speak, changeOutput, changeBoard } = click({ output: [previous] });

    expect(speak).toHaveBeenCalledWith('yes');
    expect(changeOutput).toHaveBeenCalledWith([previous, symbol]);
    expect(changeBoard).not.toHaveBeenCalled();
  });

  it('speaks the vocalization instead of the label', () => {
    const { speak } = click({
      tile: { ...symbol, vocalization: 'yes please' }
    });

    expect(speak).toHaveBeenCalledWith('yes please');
  });

  it('adds to the output without speaking in quiet builder mode', () => {
    const { speak, changeOutput } = click({
      navigationSettings: { quietBuilderMode: true }
    });

    expect(speak).not.toHaveBeenCalled();
    expect(changeOutput).toHaveBeenCalledWith([symbol]);
  });

  it('opens a folder without speaking or changing the output', () => {
    const { speak, changeBoard, changeOutput, result } = click({
      tile: folder
    });

    expect(changeBoard).toHaveBeenCalledWith('food');
    expect(speak).not.toHaveBeenCalled();
    expect(changeOutput).not.toHaveBeenCalled();
    expect(result).toEqual({ navigated: true, nextBoardId: 'food' });
  });

  it('speaks a folder when vocalize folders is on', () => {
    const { speak } = click({
      tile: folder,
      navigationSettings: { vocalizeFolders: true }
    });

    expect(speak).toHaveBeenCalledWith('Food');
  });

  it('reports a folder whose board is missing', () => {
    const tile = { id: 't3', label: 'Drinks', loadBoard: 'nope' };
    const { onBoardNotFound, changeBoard } = click({ tile });

    expect(onBoardNotFound).toHaveBeenCalledWith(tile);
    expect(changeBoard).not.toHaveBeenCalled();
  });

  describe('vibration', () => {
    beforeEach(() => {
      navigator.vibrate = rs.fn();
    });

    afterEach(() => {
      delete navigator.vibrate;
    });

    it.each([
      ['a symbol', symbol],
      ['a folder', folder]
    ])('vibrates once for %s when it is on', (_, tile) => {
      click({ tile, navigationSettings: { vibrateOnTilePress: true } });

      expect(navigator.vibrate.mock.calls).toEqual([[100]]);
    });

    it('does not vibrate when settings saved earlier have no value for it', () => {
      click({ navigationSettings: {} });

      expect(navigator.vibrate).not.toHaveBeenCalled();
    });

    it('still adds the symbol when the device cannot vibrate', () => {
      delete navigator.vibrate;
      const { speak, changeOutput } = click({
        navigationSettings: { vibrateOnTilePress: true }
      });

      expect(speak).toHaveBeenCalledWith('yes');
      expect(changeOutput).toHaveBeenCalledWith([symbol]);
    });
  });

  it('adds a live tile after the symbol in live mode', () => {
    const { changeOutput } = click({
      isLiveMode: true,
      generateId: () => 'live1'
    });

    expect(changeOutput).toHaveBeenCalledWith([
      symbol,
      expect.objectContaining({ id: 'live1', type: 'live' })
    ]);
  });
});

describe('extractBoardName', () => {
  const board = { nameKey: 'cboard.symbol.people' };
  const messages = { 'cboard.symbol.people': 'gente' };

  it.each([
    ['the name it has', { ...board, name: 'Family' }, messages, 'Family'],
    ['its translation', board, messages, 'gente'],
    ['the end of nameKey without a translation', board, {}, 'people'],
    ['nothing without a nameKey', {}, messages, '']
  ])('uses %s', (_, input, translations, expected) => {
    expect(extractBoardName(input, translations)).toBe(expected);
  });
});

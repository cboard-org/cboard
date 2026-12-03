import {
  hasUnsyncedChildReference,
  isDefaultBoard,
  isUnloggedCreatedBoard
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

describe('isDefaultBoard', () => {
  const downloaded = {
    id: 'jjmlUcQs19',
    email: DEFAULT_BOARD_EMAIL,
    tiles: []
  };
  const starterPacks = {
    picSeePal: {
      key: 'picSeePal',
      version: 1,
      boardIds: ['jjmlUcQs19', 'bMmp7j1Iof'],
      rootBoardId: 'jjmlUcQs19'
    }
  };

  it('keeps Classic boards in the default set', () => {
    expect(isDefaultBoard(defaultBoard)).toBe(true);
    expect(isUnloggedCreatedBoard(defaultBoard)).toBe(false);
  });

  it('includes ids recorded from a downloaded starter pack', () => {
    expect(isDefaultBoard(downloaded, starterPacks)).toBe(true);
    expect(isUnloggedCreatedBoard(downloaded, starterPacks)).toBe(false);
  });

  it('leaves an unregistered downloaded id for sync to create as the user board', () => {
    expect(isDefaultBoard(downloaded)).toBe(false);
    expect(isUnloggedCreatedBoard(downloaded)).toBe(true);
  });

  it('does not treat a pack id as default when the email is not the default one', () => {
    expect(
      isDefaultBoard(
        { ...downloaded, email: 'person@example.com' },
        starterPacks
      )
    ).toBe(false);
  });

  it('ignores a downloaded child once its id is registered', () => {
    const parent = parentLinkingTo('jjmlUcQs19');
    expect(hasUnsyncedChildReference(parent, [downloaded], starterPacks)).toBe(
      false
    );
    expect(hasUnsyncedChildReference(parent, [downloaded])).toBe(true);
  });
});

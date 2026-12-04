import { buildGalleryEntries } from './DefaultBoardsGallery';

describe('buildGalleryEntries', () => {
  it('shows Classic when the catalog is empty', () => {
    const entries = buildGalleryEntries({ catalog: [] });

    expect(entries.map((entry) => entry.key)).toEqual(['advanced']);
    expect(entries[0].rootBoard.id).toBe('root');
  });

  it('adds a catalog pack once and does not duplicate Classic', () => {
    const entries = buildGalleryEntries({
      catalog: [
        {
          key: 'advanced',
          version: 1,
          label: 'Classic',
          rootBoardId: 'root'
        },
        {
          key: 'picSeePal',
          version: 1,
          label: 'Universal Core',
          rootBoardId: 'jjmlUcQs19'
        }
      ]
    });

    expect(entries.map((entry) => entry.key)).toEqual([
      'advanced',
      'picSeePal'
    ]);
    expect(entries[1].rootBoard.name).toBe('Universal Core');
  });

  it('uses the saved root board when the pack is already stored', () => {
    const savedRoot = {
      id: 'jjmlUcQs19',
      name: 'Universal Core 11x6',
      caption: '/symbols/cboard/picseepal.png',
      description: 'picSeePalBoardDescription'
    };
    const entries = buildGalleryEntries({
      catalog: [
        {
          key: 'picSeePal',
          version: 4,
          label: 'Universal Core',
          rootBoardId: 'jjmlUcQs19'
        }
      ],
      boards: [savedRoot],
      starterPacks: {
        picSeePal: {
          key: 'picSeePal',
          version: 1,
          boardIds: ['jjmlUcQs19'],
          rootBoardId: 'jjmlUcQs19'
        }
      }
    });

    expect(entries[1].rootBoard).toBe(savedRoot);
  });

  it('shows a saved pack when the catalog request came back empty', () => {
    const savedRoot = {
      id: 'jjmlUcQs19',
      name: 'Universal Core 11x6',
      caption: '/symbols/cboard/picseepal.png',
      description: 'picSeePalBoardDescription'
    };
    const entries = buildGalleryEntries({
      catalog: [],
      boards: [savedRoot],
      starterPacks: {
        picSeePal: {
          key: 'picSeePal',
          version: 1,
          boardIds: ['jjmlUcQs19'],
          rootBoardId: 'jjmlUcQs19'
        }
      }
    });

    expect(entries.map((entry) => entry.key)).toEqual([
      'advanced',
      'picSeePal'
    ]);
    expect(entries[1].rootBoard).toBe(savedRoot);
  });
});

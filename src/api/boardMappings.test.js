import boards from './boards.json';
import picSeePal from './corePicSeePal.json';

const classic = Object.values(boards).flat();

describe('built-in board symbol mappings', () => {
  it.each([
    'symbol.leisureToys.toys',
    'symbol.electricalGeneral.technology',
    'symbol.peopleRelationship.family'
  ])('uses the possessive picture for "your" on %s', (nameKey) => {
    const board = classic.find((item) => item.nameKey === nameKey);
    expect(board.tiles).toContainEqual(
      expect.objectContaining({
        labelKey: 'cboard.symbol.your',
        image: '/symbols/arasaac/your.png'
      })
    );
  });

  it('labels the room on PicSeePal Describe as "inside"', () => {
    const board = picSeePal.find(
      (item) => item.nameKey === 'cboard.symbol.describe'
    );
    expect(board.tiles).toContainEqual(
      expect.objectContaining({
        image: '/symbols/mulberry/inside_room.svg',
        labelKey: 'symbol.descriptivePosition.insideRoom'
      })
    );
  });
});

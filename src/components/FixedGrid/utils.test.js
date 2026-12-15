import {
  getGridOrderForPage,
  moveOrderItem,
  updateGridOrderForPage
} from './utils';

describe('Fixed grid order by page', () => {
  const rows = 2;
  const columns = 2;
  const firstPageTiles = [{ id: 'a' }, { id: 'b' }, { id: 'c' }, { id: 'd' }];
  const secondPageTiles = [{ id: 'e' }, { id: 'f' }];
  const tileItems = [...firstPageTiles, ...secondPageTiles];

  it('updates order on the second page without mutating the first page order', () => {
    const grid = {
      rows,
      columns,
      order: [
        ['a', 'b'],
        ['c', 'd']
      ]
    };

    const pageOrder = getGridOrderForPage(
      grid,
      1,
      secondPageTiles,
      rows,
      columns
    );
    const swappedPageOrder = moveOrderItem(
      'e',
      { row: 0, column: 1 },
      pageOrder
    );
    const updatedGrid = updateGridOrderForPage({
      grid,
      page: 1,
      pageOrder: swappedPageOrder,
      tileItems
    });

    expect(updatedGrid.order).toEqual([
      ['a', 'b'],
      ['c', 'd']
    ]);
    expect(updatedGrid.orders[0]).toEqual(updatedGrid.order);
    expect(updatedGrid.orders[1][0]).toEqual(['f', 'e']);
    expect(
      getGridOrderForPage(updatedGrid, 0, firstPageTiles, rows, columns)
    ).toEqual(updatedGrid.order);
  });
});

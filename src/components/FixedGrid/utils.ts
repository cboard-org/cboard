import lodash from 'lodash';
import { TileItem } from './../../types';
export type GridOrder = (string | null)[][];

export type FixedBoardGrid = {
  order?: GridOrder;
  orders?: GridOrder[];
  rows: number;
  columns: number;
};

function createMatrix(rows: number, columns: number): any[][] {
  const matrix = [...Array(rows)].map(() => [...Array(columns)]);

  return matrix;
}

function chunkTileItems<T>(tileItems: T[], pageSize: number): T[][] {
  const chunks: T[][] = [];

  for (let index = 0; index < tileItems.length; index += pageSize) {
    chunks.push(tileItems.slice(index, index + pageSize));
  }

  return chunks.length ? chunks : [[]];
}

export function derivePageOrderFromItems(
  items: { id: string }[],
  rows: number,
  columns: number
): GridOrder {
  const order = createMatrix(rows, columns);

  items.forEach((item, index) => {
    const row = Math.floor(index / columns);
    const column = index % columns;

    if (row < rows && item) {
      order[row][column] = item.id;
    }
  });

  return order;
}

export function getGridOrderForPage(
  grid: FixedBoardGrid,
  page: number,
  items: { id: string }[],
  rows: number,
  columns: number
): GridOrder {
  if (grid.orders && grid.orders[page]) {
    return grid.orders[page];
  }

  if (page === 0 && grid.order && grid.order.length) {
    return grid.order;
  }

  return derivePageOrderFromItems(items, rows, columns);
}

export function updateGridOrderForPage({
  grid,
  page,
  pageOrder,
  tileItems
}: {
  grid: FixedBoardGrid;
  page: number;
  pageOrder: GridOrder;
  tileItems: Array<TileItem>;
}): FixedBoardGrid {
  const { rows, columns } = grid;
  const pageSize = rows * columns;
  const pages = chunkTileItems(tileItems, pageSize);
  const orders = grid.orders ? [...grid.orders] : [];

  if (!orders.length) {
    pages.forEach((pageItems, pageIndex) => {
      orders[pageIndex] = getGridOrderForPage(
        grid,
        pageIndex,
        pageItems,
        rows,
        columns
      );
    });
  }

  while (orders.length < pages.length) {
    const pageIndex = orders.length;
    orders.push(
      derivePageOrderFromItems(pages[pageIndex] || [], rows, columns)
    );
  }

  orders[page] = pageOrder;

  return {
    ...grid,
    order: orders[0],
    orders
  };
}

// TODO: refactor below??

export function moveOrderItem(
  itemId: string,
  position: { row: number; column: number },
  order: GridOrder
) {
  const mappedOrder = order.map((row) => {
    return row.map((cell) => {
      return cell;
    });
  });

  const oldItem = mappedOrder[position.row][position.column];

  for (let i = 0; i < mappedOrder.length; i++) {
    const itemIndex = mappedOrder[i].indexOf(itemId);

    if (itemIndex !== -1) {
      mappedOrder[i][itemIndex] = oldItem;
      break;
    }
  }

  mappedOrder[position.row][position.column] = itemId;

  return mappedOrder;
}

export function sortGrid({
  columns,
  rows,
  order,
  items
}: {
  columns: number;
  rows: number;
  order: GridOrder;
  items: { id: string; [key: string]: any }[];
}) {
  const grid = createMatrix(rows, columns);
  const itemsToSort = [...items];

  iterateGridItems(order, (id, rowIndex, columnIndex) => {
    const itemIndex = itemsToSort.findIndex((item) => item.id === id);
    const itemExists = itemIndex > -1;

    const exceedsBoundaries = rowIndex >= rows || columnIndex >= columns;

    if (itemExists && !exceedsBoundaries) {
      const item = itemsToSort.splice(itemIndex, 1)[0];
      grid[rowIndex][columnIndex] = item;
    }
  });

  return fillEmptyGridCells(grid, itemsToSort);
}

function iterateGridItems(
  grid: any[][],
  callback: (item: any, rowIndex: number, columnIndex: number) => void
) {
  grid.forEach((row, rowIndex) => {
    row.forEach((item, columnIndex) => {
      callback(item, rowIndex, columnIndex);
    });
  });
}

function fillEmptyGridCells(grid: any[][], items: any[]) {
  const itemQueue = [...items];

  return grid.map((row) =>
    row.map((item) => {
      return item || itemQueue.shift();
    })
  );
}

export function getNewOrder({
  columns,
  rows,
  order,
  items
}: {
  columns: number;
  rows: number;
  order: GridOrder;
  items: { id: string; [key: string]: any }[];
}): string[][] {
  const grid = sortGrid({ columns, rows, order, items });
  iterateGridItems(grid, (tile, rowIndex, columnIndex) => {
    grid[rowIndex][columnIndex] = tile?.id;
  });
  return grid;
}

function getDeprecatedOrderedPages({
  tileItems,
  order
}: {
  tileItems: Array<TileItem>;
  order: GridOrder;
}): TileItem[][] {
  const firstPageItemsInOrder = order.map((row) =>
    row.map((id) => tileItems.find((item) => item.id === id) || null)
  );

  const firstPageIds = order.flat();
  const orderedIds = new Set(order.flat());
  const unorderedTiles = tileItems.filter((item) => !orderedIds.has(item.id));
  const fillEmptyPositionsWithUnorderedTilesForOldBoards = ({
    firstPageItemsInOrder,
    unorderedTiles
  }: {
    firstPageItemsInOrder: (TileItem | null)[][];
    unorderedTiles: Array<TileItem>;
  }) => {
    let index = 0;
    const deprecatedFirstPageItemsInOrder = firstPageItemsInOrder.map((row) =>
      row.map((item) => {
        if (item) return item;
        index++;
        return unorderedTiles[index - 1] || null;
      })
    );
    const deprecatedFirstPage = deprecatedFirstPageItemsInOrder
      .flat()
      .filter((item) => item !== null);
    const restOfTiles = unorderedTiles.slice(index);

    return { deprecatedFirstPage, restOfTiles };
  };

  const { deprecatedFirstPage, restOfTiles } =
    fillEmptyPositionsWithUnorderedTilesForOldBoards({
      firstPageItemsInOrder,
      unorderedTiles
    });

  const size = firstPageIds.length;
  const restOfPages = lodash.chunk(restOfTiles, size);

  return [deprecatedFirstPage, ...restOfPages];
}

export function getTilesListForNewOrder({
  tileItems,
  order
}: {
  tileItems: Array<TileItem>;
  order: GridOrder;
}): TileItem[] {
  const newPages = getDeprecatedOrderedPages({
    order,
    tileItems
  });
  const tilesListForNewOrder = newPages.flat();
  return tilesListForNewOrder;
}

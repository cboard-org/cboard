import lodash from 'lodash';
import { TileItem } from './../../types';
export type GridOrder = (string | null)[][];

function createMatrix(rows: number, columns: number): any[][] {
  const matrix = [...Array(rows)].map(() => [...Array(columns)]);

  return matrix;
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

/**
 * Order-aware, multi-page layout.
 *
 * Generalizes `sortGrid` to a "tall" grid whose height is a multiple of `rows`
 * big enough to hold both the `order` matrix and every item. Items referenced
 * by `order` land at their stored position; the rest (orphans) backfill the
 * remaining cells row-major. Slicing the result into blocks of `rows` rows
 * yields the pages.
 *
 * For boards whose `order` only describes page 0 (every board today), the first
 * page of the returned grid is identical to the legacy
 * `chunks(items) -> sortGrid` pipeline, because the page-0 holes are the first
 * empty cells and therefore receive the same first orphans. Pages 2+, which the
 * legacy pipeline never positioned via `order`, are filled the same row-major
 * way they render today.
 */
export function getPagedGrid({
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
  const itemRowsNeeded = Math.ceil(items.length / columns);
  const minRows = Math.max(order.length, itemRowsNeeded, rows);
  const totalRows = Math.ceil(minRows / rows) * rows;

  const grid = createMatrix(totalRows, columns);
  const itemsToSort = [...items];

  iterateGridItems(order, (id, rowIndex, columnIndex) => {
    const itemIndex = itemsToSort.findIndex((item) => item.id === id);
    const itemExists = itemIndex > -1;

    const exceedsBoundaries = rowIndex >= totalRows || columnIndex >= columns;

    if (itemExists && !exceedsBoundaries) {
      const item = itemsToSort.splice(itemIndex, 1)[0];
      grid[rowIndex][columnIndex] = item;
    }
  });

  return fillEmptyGridCells(grid, itemsToSort);
}

/**
 * Splits a tall grid into pages of `rows` rows each.
 */
export function chunkGridRows<T>(grid: T[][], rows: number): T[][][] {
  const pages = [];
  for (let i = 0; i < grid.length; i += rows) {
    pages.push(grid.slice(i, i + rows));
  }
  return pages;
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

/**
 * Returns the "tall" order that reproduces exactly what is on screen today:
 * every visible tile pinned to its current cell, holes kept as `null`. This is
 * the persisted, multi-page equivalent of the derive-on-read layout and the
 * prerequisite for page-aware edits (drop on page 2+, per-page resize) on
 * boards whose stored `order` is still single-page.
 */
export function materializeOrder({
  columns,
  rows,
  order,
  tiles
}: {
  columns: number;
  rows: number;
  order: GridOrder;
  tiles: { id: string; [key: string]: any }[];
}): GridOrder {
  const grid = getPagedGrid({ columns, rows, order, items: tiles });
  return grid.map((row) => row.map((cell) => (cell ? cell.id : null)));
}

/**
 * Re-derives a board's `order` and `tiles` from the order-aware render so the
 * two stay perfectly consistent after a structural edit (avoids the
 * order <-> tiles divergence of #1109). Tiles dropped from `order` by the edit
 * become orphans and are reflowed row-major into the resulting layout; no tile
 * is lost.
 */
export function normalizeBoardOrder({
  columns,
  rows,
  order,
  tiles
}: {
  columns: number;
  rows: number;
  order: GridOrder;
  tiles: { id: string; [key: string]: any }[];
}): { order: GridOrder; tiles: any[] } {
  const grid = getPagedGrid({ columns, rows, order, items: tiles });
  const newOrder = grid.map((row) =>
    row.map((cell) => (cell ? cell.id : null))
  );
  const newTiles = grid.reduce((acc, row) => {
    row.forEach((cell) => {
      if (cell) acc.push(cell);
    });
    return acc;
  }, [] as any[]);
  return { order: newOrder, tiles: newTiles };
}

/**
 * Adds/removes a row inside every page of a (tall) order. Rows are paginated,
 * so the edit is applied per page, not globally. `atTop` inserts/removes at the
 * top of each page; otherwise at the bottom.
 */
export function addOrderRowPerPage(
  order: GridOrder,
  rows: number,
  columns: number,
  atTop: boolean = false
): GridOrder {
  const emptyRow = (): (string | null)[] => Array(columns).fill(null);
  const pages = chunkGridRows(order, rows);
  const newPages = pages.map((page) =>
    atTop ? [emptyRow(), ...page] : [...page, emptyRow()]
  );
  return newPages.reduce((acc, page) => acc.concat(page), [] as GridOrder);
}

export function removeOrderRowPerPage(
  order: GridOrder,
  rows: number,
  atTop: boolean = false
): GridOrder {
  const pages = chunkGridRows(order, rows);
  const newPages = pages.map((page) => {
    const next = [...page];
    if (atTop) next.shift();
    else next.pop();
    return next;
  });
  return newPages.reduce((acc, page) => acc.concat(page), [] as GridOrder);
}

/**
 * Adds/removes a column. Columns are not paginated, so the edit applies
 * uniformly to every row. `atStart` inserts/removes the leftmost column;
 * otherwise the rightmost.
 */
export function addOrderColumn(
  order: GridOrder,
  atStart: boolean = false
): GridOrder {
  return order.map((row) => (atStart ? [null, ...row] : [...row, null]));
}

export function removeOrderColumn(
  order: GridOrder,
  atStart: boolean = false
): GridOrder {
  return order.map((row) => {
    const next = [...row];
    if (atStart) next.shift();
    else next.pop();
    return next;
  });
}

/**
 * Places a newly created tile into the first empty cell of a fixed board's
 * order so it is persisted at a stable position instead of living as an orphan.
 * If the order is already full it is left untouched: the order-aware renderer
 * deterministically backfills the orphan onto the next page, and the next
 * structural edit will materialize it.
 */
export function insertTileIdInOrder(
  order: GridOrder,
  columns: number,
  tileId: string
): GridOrder {
  const next = order.map((row) => [...row]);
  for (let i = 0; i < next.length; i++) {
    for (let j = 0; j < columns; j++) {
      if (next[i][j] === null || next[i][j] === undefined) {
        next[i][j] = tileId;
        return next;
      }
    }
  }
  return next;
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

import lodash from 'lodash';
import { TileItem } from './../../types';

// Pixels between cells: the 6px margins of two DroppableCells.
export const CELL_GAP = 12;
export type GridOrder = (string | null)[][];
type GridItem = { id: string; [key: string]: any };
export interface GridCell {
  row: number;
  column: number;
}
export interface PlacedTile extends GridCell {
  item: GridItem;
  rowSpan: number;
  colSpan: number;
}
export interface GridPage {
  tiles: PlacedTile[];
  emptyCells: GridCell[];
}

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
  items: GridItem[];
}) {
  const { grid, unplacedItems } = placeOrderedItems({
    columns,
    rows,
    order,
    items
  });

  return fillEmptyGridCells(grid, unplacedItems);
}

function placeOrderedItems({
  columns,
  rows,
  order,
  items
}: {
  columns: number;
  rows: number;
  order: GridOrder;
  items: GridItem[];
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

  return { grid, unplacedItems: itemsToSort };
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
  items: GridItem[];
}): string[][] {
  const grid = sortGrid({ columns, rows, order, items });
  iterateGridItems(grid, (tile, rowIndex, columnIndex) => {
    grid[rowIndex][columnIndex] = tile?.id;
  });
  return grid;
}

function getValidSpan(span: unknown): number {
  return typeof span === 'number' && Number.isInteger(span) && span >= 1
    ? span
    : 1;
}

// Saved boards can have null tiles.
export function getWantedSpans(item?: GridItem | null) {
  return {
    rowSpan: getValidSpan(item?.rowSpan),
    colSpan: getValidSpan(item?.colSpan)
  };
}

export function hasTileSpans(items: GridItem[]): boolean {
  return items.some((item) => {
    const { rowSpan, colSpan } = getWantedSpans(item);
    return rowSpan > 1 || colSpan > 1;
  });
}

function getEmptyCells(grid: any[][]): GridCell[] {
  const emptyCells: GridCell[] = [];
  iterateGridItems(grid, (item, row, column) => {
    if (!item) emptyCells.push({ row, column });
  });
  return emptyCells;
}

function toGridPage(grid: any[][]): GridPage {
  const tiles: PlacedTile[] = [];
  iterateGridItems(grid, (item, row, column) => {
    if (item) tiles.push({ item, row, column, rowSpan: 1, colSpan: 1 });
  });
  return { tiles, emptyCells: getEmptyCells(grid) };
}

// Fills the cells it grows into in `grid`.
function growTile(tile: PlacedTile, grid: any[][]): PlacedTile {
  const { item, row, column } = tile;
  const wanted = getWantedSpans(item);
  const isFree = (r: number, c: number) =>
    (r === row && c === column) || !grid[r][c];

  let rowSpan = 1;
  let colSpan = 1;
  let widest = Math.min(wanted.colSpan, grid[row].length - column);
  const tallest = Math.min(wanted.rowSpan, grid.length - row);

  for (let height = 1; height <= tallest; height++) {
    let width = 0;
    while (width < widest && isFree(row + height - 1, column + width)) width++;
    widest = width;
    // Rectangles only get narrower going down, so a tie keeps the wider one.
    if (height * width > rowSpan * colSpan) {
      rowSpan = height;
      colSpan = width;
    }
  }

  for (let r = row; r < row + rowSpan; r++) {
    grid[r].fill(item, column, column + colSpan);
  }
  return { ...tile, rowSpan, colSpan };
}

export function getGridPages({
  columns,
  rows,
  order,
  items
}: {
  columns: number;
  rows: number;
  order?: GridOrder | null;
  items: GridItem[];
}): GridPage[] {
  const savedOrder = order || [];
  const getUniformPages = (pageItems: GridItem[], pageOrder: GridOrder) =>
    lodash
      .chunk(pageItems, rows * columns)
      .map((chunk) =>
        toGridPage(sortGrid({ columns, rows, order: pageOrder, items: chunk }))
      );

  if (items.length === 0) return [toGridPage(createMatrix(rows, columns))];
  if (!hasTileSpans(items)) return getUniformPages(items, savedOrder);

  const { grid, unplacedItems } = placeOrderedItems({
    columns,
    rows,
    order: savedOrder,
    items: items.filter(Boolean)
  });
  const orderedTiles = toGridPage(grid).tiles.map((tile) =>
    growTile(tile, grid)
  );

  const freeCells = getEmptyCells(grid);
  const backfilledGrid = fillEmptyGridCells(grid, unplacedItems);
  const backfilledTiles = freeCells
    .slice(0, unplacedItems.length)
    .map(({ row, column }, index) =>
      growTile(
        { item: unplacedItems[index], row, column, rowSpan: 1, colSpan: 1 },
        backfilledGrid
      )
    );

  const firstPage = {
    tiles: [...orderedTiles, ...backfilledTiles].sort(
      (a, b) => a.row - b.row || a.column - b.column
    ),
    emptyCells: getEmptyCells(backfilledGrid)
  };
  // Positions on later pages aren't saved, so tiles there stay 1x1 in list order.
  return [
    firstPage,
    ...getUniformPages(unplacedItems.slice(freeCells.length), [])
  ];
}

// The cells to draw in each row. A big tile is only in its top row.
export function getPageRows({ tiles, emptyCells }: GridPage, rows: number) {
  const cells: (GridCell & Partial<PlacedTile>)[] = [...tiles, ...emptyCells];
  return lodash
    .range(rows)
    .map((rowIndex) =>
      cells
        .filter(({ row }) => row === rowIndex)
        .sort((a, b) => a.column - b.column)
    );
}

// Cell IDs are `column-row`, with rows counted across pages.
export function getCellId(column: number, row: number): string {
  return `${column}-${row}`;
}

// Maps the ID of every cell a tile covers to the ID of its top-left cell.
export function getTileCellIds(
  pages: GridPage[],
  rows: number
): Record<string, string> {
  const ids: Record<string, string> = {};
  pages.forEach(({ tiles }, pageIndex) => {
    tiles.forEach(({ row, column, rowSpan, colSpan }) => {
      const top = pageIndex * rows + row;
      for (let r = top; r < top + rowSpan; r++) {
        for (let c = column; c < column + colSpan; c++) {
          ids[getCellId(c, r)] = getCellId(column, top);
        }
      }
    });
  });
  return ids;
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

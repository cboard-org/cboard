import lodash from 'lodash';
import {
  DEFAULT_COLUMNS_NUMBER,
  DEFAULT_ROWS_NUMBER
} from '../Board/Board.constants';
import {
  getGridPages,
  getWantedSpans,
  GridCell,
  GridOrder,
  PlacedTile
} from './utils';

type Tile = PlacedTile['item'];
interface GridSize {
  rows: number;
  columns: number;
}
interface FixedBoard {
  tiles: (Tile | null)[];
  grid?: GridSize & { order?: GridOrder | null; [key: string]: any };
  [key: string]: any;
}
export interface TileSize {
  rowSpan: number;
  colSpan: number;
}
export type ResizeBlock =
  'notOnFirstPage' | 'invalidSize' | 'offBoard' | 'occupied';
// The new top-left cell. Rows are counted within the page.
export interface DropTarget extends GridCell {
  page?: number;
}
interface LayoutTile extends PlacedTile {
  page: number;
}

export function getGridSize({ grid }: FixedBoard): GridSize {
  return {
    rows: grid ? grid.rows : DEFAULT_ROWS_NUMBER,
    columns: grid ? grid.columns : DEFAULT_COLUMNS_NUMBER
  };
}

// What the user sees: page 1 in list order, then later pages as shown.
function getLayout(board: FixedBoard): LayoutTile[] {
  const items = lodash.compact(board.tiles);
  const pages = getGridPages({
    ...getGridSize(board),
    order: board.grid?.order,
    items
  });
  const layout = lodash.flatMap(pages, ({ tiles }, page) =>
    tiles.map((tile) => ({ ...tile, page }))
  );
  return lodash.sortBy(layout, [
    'page',
    ({ page, item }) => (page === 0 ? items.indexOf(item) : 0)
  ]);
}

function isBig({ rowSpan, colSpan }: TileSize) {
  return rowSpan > 1 || colSpan > 1;
}

function hasSameSize(a: TileSize, b: TileSize) {
  return a.rowSpan === b.rowSpan && a.colSpan === b.colSpan;
}

function fitsOnBoard(tile: PlacedTile, { rows, columns }: GridSize) {
  const { row, column, rowSpan, colSpan } = tile;
  return (
    row >= 0 &&
    column >= 0 &&
    row + rowSpan <= rows &&
    column + colSpan <= columns
  );
}

function overlap(a: LayoutTile, b: LayoutTile) {
  return (
    a.page === b.page &&
    a.row < b.row + b.rowSpan &&
    b.row < a.row + a.rowSpan &&
    a.column < b.column + b.colSpan &&
    b.column < a.column + a.colSpan
  );
}

function getItemAtDrawnSize({ item, rowSpan, colSpan }: PlacedTile): Tile {
  if (!isBig({ rowSpan, colSpan })) {
    return 'rowSpan' in item || 'colSpan' in item
      ? (lodash.omit(item, ['rowSpan', 'colSpan']) as Tile)
      : item;
  }
  return hasSameSize(getWantedSpans(item), { rowSpan, colSpan })
    ? item
    : { ...item, rowSpan, colSpan };
}

// Page 1 tiles outside the new size lose their place but stay in the list.
function setLayout<B extends FixedBoard>(
  board: B,
  { rows, columns }: GridSize,
  layout: LayoutTile[]
): B {
  const isOutside = ({ row, column }: GridCell) =>
    row >= rows || column >= columns;
  const order: GridOrder = lodash.times(rows, () =>
    lodash.times(columns, () => null)
  );
  const [firstPage, laterPages] = lodash.partition(
    layout,
    ({ page }) => page === 0
  );
  const items = lodash
    .sortBy(firstPage, [isOutside, 'row', 'column'])
    .map((tile) => {
      if (!isOutside(tile)) order[tile.row][tile.column] = tile.item.id;
      return getItemAtDrawnSize(tile);
    });

  // Boards without big tiles fill pages by tile count, so with more tiles than
  // cells the ones that lost their place go after those that kept it.
  const listed =
    layout.length > rows * columns
      ? lodash.sortBy(firstPage, isOutside)
      : firstPage;
  // Tiles that share an id take their cells in list order, so list them that way.
  const itemsById = lodash.groupBy(items, 'id');
  return {
    ...board,
    tiles: [
      ...listed.map(({ item }) => itemsById[item.id].shift()),
      ...laterPages.map(({ item }) => item)
    ],
    grid: { ...board.grid, rows, columns, order }
  };
}

function saveLayout<B extends FixedBoard>(
  board: B,
  size: GridSize,
  layout: LayoutTile[]
): B {
  const edited = setLayout(board, size, layout);
  // Unplaced and later tiles may have filled free cells. Save where they landed.
  return setLayout(edited, size, getLayout(edited));
}

function findTile(layout: LayoutTile[], tileId: string) {
  return layout.find(({ item }) => item.id === tileId);
}

// The tile as drawn, or undefined when it isn't on page 1.
export function getFirstPageTile(
  board: FixedBoard,
  tileId: string
): PlacedTile | undefined {
  const tile = findTile(getLayout(board), tileId);
  return tile?.page === 0 ? tile : undefined;
}

// Why a tile can't get a size, or null when it can.
export function getResizeBlock(
  board: FixedBoard,
  tileId: string,
  { rowSpan, colSpan }: TileSize
): ResizeBlock | null {
  const layout = getLayout(board);
  const tile = findTile(layout, tileId);
  if (!tile || tile.page !== 0) return 'notOnFirstPage';

  const isValid = (span: number) => Number.isInteger(span) && span >= 1;
  if (!isValid(rowSpan) || !isValid(colSpan)) return 'invalidSize';

  const resized = { ...tile, rowSpan, colSpan };
  if (!fitsOnBoard(resized, getGridSize(board))) return 'offBoard';

  return layout.some((other) => other !== tile && overlap(resized, other))
    ? 'occupied'
    : null;
}

// Returns the same board when the size is blocked or is the current one.
export function resizeTile<B extends FixedBoard>(
  board: B,
  tileId: string,
  { rowSpan, colSpan }: TileSize
): B {
  if (getResizeBlock(board, tileId, { rowSpan, colSpan })) return board;

  const layout = getLayout(board);
  const tile = findTile(layout, tileId)!;
  if (hasSameSize(tile, { rowSpan, colSpan })) return board;

  return saveLayout(
    board,
    getGridSize(board),
    layout.map((other) =>
      other === tile ? { ...tile, rowSpan, colSpan } : other
    )
  );
}

function getLayoutAfterDrop(
  board: FixedBoard,
  tileId: string,
  { page = 0, row, column }: DropTarget
): LayoutTile[] | null {
  const layout = getLayout(board);
  const tile = findTile(layout, tileId);
  if (!tile) return null;
  if (tile.page === page && tile.row === row && tile.column === column) {
    return null;
  }

  const moved = { ...tile, page, row, column };
  const other = layout.find((t) => t !== tile && overlap(moved, t));
  if (!other) {
    // Positions on later pages aren't saved.
    return page === 0 && fitsOnBoard(moved, getGridSize(board))
      ? layout.map((t) => (t === tile ? moved : t))
      : null;
  }
  if (isBig(tile) || isBig(other)) return null;

  // On page 1 the order sets the position. On later pages, the list does.
  const isWithinFirstPage = tile.page === 0 && page === 0;
  const swap = (from: LayoutTile, to: LayoutTile) =>
    isWithinFirstPage
      ? { ...from, row: to.row, column: to.column }
      : { ...from, item: to.item };
  return layout.map((t) => {
    if (t === tile) return swap(tile, other);
    return t === other ? swap(other, tile) : t;
  });
}

// For boards with big tiles. False for the tile's own position.
export function canDropTile(
  board: FixedBoard,
  tileId: string,
  target: DropTarget
): boolean {
  return getLayoutAfterDrop(board, tileId, target) !== null;
}

// For boards with big tiles. Returns the same board when the drop is refused.
export function dropTile<B extends FixedBoard>(
  board: B,
  tileId: string,
  target: DropTarget
): B {
  const layout = getLayoutAfterDrop(board, tileId, target);
  return layout ? saveLayout(board, getGridSize(board), layout) : board;
}

// For boards with big tiles. Returns the same board when the new edge would cut
// through one.
export function resizeGrid<B extends FixedBoard>(board: B, size: GridSize): B {
  const layout = getLayout(board);
  const isCut = layout.some(
    ({ row, column, rowSpan, colSpan }) =>
      (row < size.rows && row + rowSpan > size.rows) ||
      (column < size.columns && column + colSpan > size.columns)
  );
  return isCut ? board : saveLayout(board, size, layout);
}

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

function getPages(board: FixedBoard) {
  return getGridPages({
    ...getGridSize(board),
    order: board.grid?.order,
    items: lodash.compact(board.tiles)
  });
}

// The tiles as drawn, with their page. Page 1 goes back into list order, so
// that saving keeps the list.
function getLayout(board: FixedBoard): LayoutTile[] {
  const items = lodash.compact(board.tiles);
  const layout = lodash.flatMap(getPages(board), ({ tiles }, page) =>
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

// Saves the position of every tile. Tiles outside the new size lose their place
// but stay in the list.
function setLayout<B extends FixedBoard>(
  board: B,
  { rows, columns }: GridSize,
  layout: LayoutTile[]
): B {
  const isOutside = ({ row, column }: GridCell) =>
    row >= rows || column >= columns;
  const pageCount = Math.max(0, ...layout.map(({ page }) => page)) + 1;
  const order: GridOrder = lodash.times(pageCount * rows, () =>
    lodash.times(columns, () => null)
  );
  layout.forEach((tile) => {
    if (isOutside(tile)) return;
    order[tile.page * rows + tile.row][tile.column] = tile.item.id;
  });
  const [firstPage, laterPages] = lodash.partition(
    layout,
    ({ page }) => page === 0
  );
  const items = lodash
    .sortBy(firstPage, [isOutside, 'row', 'column'])
    .map(getItemAtDrawnSize);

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
      ...lodash
        .sortBy(laterPages, ['page', 'row', 'column'])
        .map(({ item }) => item)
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
  // Unplaced tiles may have filled free cells. Save where they landed.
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
    const pageExists = page >= 0 && page < getPages(board).length;
    // Big tiles are only drawn on page 1.
    const canBeDrawn = page === 0 || !isBig(tile);
    return pageExists && canBeDrawn && fitsOnBoard(moved, getGridSize(board))
      ? layout.map((t) => (t === tile ? moved : t))
      : null;
  }
  if (isBig(tile) || isBig(other)) return null;

  return layout.map((t) => {
    if (t === tile) return moved;
    return t === other
      ? { ...other, page: tile.page, row: tile.row, column: tile.column }
      : t;
  });
}

// False for the tile's own position.
export function canDropTile(
  board: FixedBoard,
  tileId: string,
  target: DropTarget
): boolean {
  return getLayoutAfterDrop(board, tileId, target) !== null;
}

// Returns the same board when the drop is refused.
export function dropTile<B extends FixedBoard>(
  board: B,
  tileId: string,
  target: DropTarget
): B {
  const layout = getLayoutAfterDrop(board, tileId, target);
  return layout ? saveLayout(board, getGridSize(board), layout) : board;
}

// Whether that size would leave any tile, on any page, without its place.
export function hasTilesOutside(board: FixedBoard, size: GridSize): boolean {
  return getLayout(board).some((tile) => !fitsOnBoard(tile, size));
}

// Returns the same board when a big tile doesn't fit in the new size where it is.
export function resizeGrid<B extends FixedBoard>(board: B, size: GridSize): B {
  const layout = getLayout(board);
  const isBlocked = layout.some(
    (tile) => isBig(tile) && !fitsOnBoard(tile, size)
  );
  return isBlocked ? board : saveLayout(board, size, layout);
}

// On a fixed board, the tile takes the first empty cell and no other moves.
export function addTile<B extends FixedBoard>(board: B, tile: Tile): B {
  const newBoard = { ...board, tiles: [...board.tiles, tile] };
  return newBoard.isFixed
    ? saveLayout(newBoard, getGridSize(newBoard), getLayout(newBoard))
    : newBoard;
}

// On a fixed board, the cells of the removed tiles stay empty.
export function removeTiles<B extends FixedBoard>(
  board: B,
  tileIds: string[]
): B {
  const isKept = (tile: Tile | null) => !tile || !tileIds.includes(tile.id);
  return board.isFixed
    ? saveLayout(
        board,
        getGridSize(board),
        getLayout(board).filter(({ item }) => isKept(item))
      )
    : { ...board, tiles: board.tiles.filter(isKept) };
}

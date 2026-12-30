// 'A' is a 1x1 tile and 'A2x4' a tile that wants 2 rows and 4 columns.
const tile = (text) => {
  const [, id, rowSpan, colSpan] = text.match(/^(\w)(?:(\d+)x(\d+))?$/);
  return rowSpan
    ? { id, rowSpan: Number(rowSpan), colSpan: Number(colSpan) }
    : { id };
};
export const tiles = (text) => text.split(' ').filter(Boolean).map(tile);
export const toOrder = (rows) =>
  rows.map((row) => row.split('').map((id) => (id === '.' ? null : id)));

// Draws each page as one string per row, with '.' for an empty cell.
export const draw = (pages, rows, columns) =>
  pages.map((page) => {
    const cells = Array.from({ length: rows }, () => Array(columns).fill('?'));
    page.emptyCells.forEach(({ row, column }) => {
      cells[row][column] = '.';
    });
    page.tiles.forEach(({ item, row, column, rowSpan, colSpan }) => {
      for (let r = row; r < row + rowSpan; r++) {
        for (let c = column; c < column + colSpan; c++) cells[r][c] = item.id;
      }
    });
    return cells.map((row) => row.join(''));
  });

// mulberry32: repeatable random numbers.
export const createRandom = (seed) => {
  let state = seed;
  return () => {
    state = (state + 0x6d2b79f5) | 0;
    let t = Math.imul(state ^ (state >>> 15), 1 | state);
    t = (t + Math.imul(t ^ (t >>> 7), 61 | t)) ^ t;
    return ((t ^ (t >>> 14)) >>> 0) / 4294967296;
  };
};

import React, { useEffect } from 'react';
import PropTypes from 'prop-types';
import { useDragLayer, useDrop } from 'react-dnd';

import { CELL_GAP } from '../utils.ts';
import styles from './PageDropTarget.module.css';

const readDrag = (monitor) => ({
  item: monitor.getItem(),
  pointer: monitor.getClientOffset(),
  // Where the pointer and the top-left corner of the tile were at the start.
  grabPoint: monitor.getInitialClientOffset(),
  tileCorner: monitor.getInitialSourceClientOffset()
});

const getCellIndex = (offset, cellSize) =>
  Math.floor((offset + CELL_GAP / 2) / cellSize);

const clamp = (index, count) => Math.max(0, Math.min(index, count - 1));

// The browser reports a drag that ends on the tile it started from as a click.
function ignoreNextClick() {
  const stopClick = (event) => event.stopPropagation();
  window.addEventListener('click', stopClick, true);
  setTimeout(() => window.removeEventListener('click', stopClick, true));
}

/**
 * Makes a whole page a drop target, for boards with big tiles. The cell comes
 * from the pointer, because covered cells have no element. It is a component
 * of its own so that a pointer move only renders the highlight.
 */
function PageDropTarget(props) {
  const {
    accept,
    canDropItem,
    columns,
    gridPage,
    onItemDrop,
    page,
    pageRef,
    rows
  } = props;

  const findPlacedTile = (id) =>
    gridPage.tiles.find(({ item }) => item.id === id);

  // The new top-left cell: the cell that was grabbed is what follows the pointer.
  const getTarget = ({ pointer, grabPoint, tileCorner }) => {
    const box = pageRef.current.getBoundingClientRect();
    // The page padding equals a cell's margin: half of CELL_GAP. So CELL_GAP is
    // both the padding of two sides and the distance to the first tile.
    const cellWidth = (box.width - CELL_GAP) / columns;
    const cellHeight = (box.height - CELL_GAP) / rows;
    const left = box.left + CELL_GAP;
    const top = box.top + CELL_GAP;

    return {
      page,
      row:
        clamp(getCellIndex(pointer.y - top, cellHeight), rows) -
        getCellIndex(grabPoint.y - tileCorner.y, cellHeight),
      column:
        clamp(getCellIndex(pointer.x - left, cellWidth), columns) -
        getCellIndex(grabPoint.x - tileCorner.x, cellWidth)
    };
  };

  const drag = useDragLayer(readDrag);
  const [{ isOver }, drop] = useDrop({
    accept,
    drop: (item, monitor) => {
      const target = getTarget(readDrag(monitor));
      const tile = findPlacedTile(item.id);
      const isMoved =
        tile && (tile.row !== target.row || tile.column !== target.column);
      if (isMoved) ignoreNextClick();
      if (canDropItem(item, target)) onItemDrop(item, target);
    },
    collect: (monitor) => ({ isOver: monitor.isOver() })
  });

  useEffect(() => {
    drop(pageRef);
    // The page stays when its last big tile goes away. Without this, the touch
    // backend keeps this target and every later drag throws.
    return () => {
      drop(null);
    };
  }, [drop, pageRef]);

  // A drop clears the pointer before the item.
  if (!isOver || !drag.pointer) return null;
  const target = getTarget(drag);
  if (!canDropItem(drag.item, target)) return null;

  const { rowSpan = 1, colSpan = 1 } = findPlacedTile(drag.item.id) || {};
  const share = (cells, total) => `${(100 * cells) / total}%`;
  return (
    <div className={styles.cells}>
      <div
        className={styles.highlight}
        data-testid="drop-highlight"
        style={{
          left: share(target.column, columns),
          top: share(target.row, rows),
          width: `calc(${share(colSpan, columns)} - ${CELL_GAP}px)`,
          height: `calc(${share(rowSpan, rows)} - ${CELL_GAP}px)`
        }}
      />
    </div>
  );
}

PageDropTarget.propTypes = {
  accept: PropTypes.string.isRequired,
  /**
   * Whether an item can take a new top-left cell, `{ page, row, column }`.
   */
  canDropItem: PropTypes.func.isRequired,
  columns: PropTypes.number.isRequired,
  gridPage: PropTypes.shape({ tiles: PropTypes.array.isRequired }).isRequired,
  onItemDrop: PropTypes.func,
  page: PropTypes.number.isRequired,
  /**
   * Ref to the element of the page, which must be positioned.
   */
  pageRef: PropTypes.object.isRequired,
  rows: PropTypes.number.isRequired
};

export default PageDropTarget;

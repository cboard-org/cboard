import React, { useMemo } from 'react';
import PropTypes from 'prop-types';
import classNames from 'classnames';
import { Scannable } from 'react-scannable';

import * as utils from './utils.ts';
import Row from './Row/Row';
import DroppableCell from './DroppableCell/DroppableCell';
import DraggableItem from './DraggableItem/DraggableItem';
import styles from './GridBase.module.css';
import spanStyles from './SpanLayout.module.css';

// Matches the 6px margin of DroppableCell on both sides.
const CELL_GAP = 12;

function getSpanStyle({ column, rowSpan = 1, colSpan = 1 }, columns) {
  return {
    left: `${(100 * column) / columns}%`,
    width: `calc(${(100 * colSpan) / columns}% - ${CELL_GAP}px)`,
    height: `calc(${100 * rowSpan}% - ${CELL_GAP}px)`
  };
}

function GridBase(props) {
  const {
    className,
    columns,
    dragAndDropEnabled,
    gridPage,
    items,
    onItemDrop,
    order,
    renderEmptyCell,
    renderItem,
    rows,
    page,
    rowScanning,
    ...other
  } = props;

  const gridClassName = classNames(styles.root, className);

  const grid = useMemo(
    () =>
      gridPage
        ? utils.getPageRows(gridPage, rows)
        : utils
            .sortGrid({ columns, rows, order, items })
            .map((row) => row.map((item, column) => ({ item, column }))),
    [gridPage, columns, rows, order, items]
  );

  let itemIndex = 0;

  return (
    <div className={gridClassName} {...other}>
      {grid.map((row, rowIndex) => {
        const rowHasItem = row.some(({ item }) => item);
        const cells = row.map((cell) => {
          const { item, column } = cell;
          return (
            <DroppableCell
              key={column}
              id={utils.getCellId(column, page * rows + rowIndex)}
              className={gridPage && spanStyles.cell}
              style={gridPage && getSpanStyle(cell, columns)}
              accept={'grid-item'}
              onDrop={(item) => {
                const position = { row: rowIndex, column };

                onItemDrop(item, position);
              }}
            >
              {item ? (
                <DraggableItem
                  key={item.id}
                  type={'grid-item'}
                  id={item.id}
                  disabled={!dragAndDropEnabled}
                >
                  {renderItem(item, itemIndex++)}
                </DraggableItem>
              ) : (
                renderEmptyCell && renderEmptyCell()
              )}
            </DroppableCell>
          );
        });

        const rowClassName = gridPage && spanStyles.row;

        // During scanning, wrap each non-empty row in a Scannable so the scanner
        // iterates rows first and descends into a row's tiles when selected
        // (row-column scanning). Scannable renders no wrapper node, so the CSS
        // grid layout is preserved.
        if (rowScanning && rowHasItem) {
          return (
            <Scannable key={rowIndex}>
              <Row className={classNames('BoardScanRow', rowClassName)}>
                {cells}
              </Row>
            </Scannable>
          );
        }

        return (
          <Row key={rowIndex} className={rowClassName}>
            {cells}
          </Row>
        );
      })}
    </div>
  );
}

GridBase.propTypes = {
  /**
   * Number of columns.
   */
  columns: PropTypes.number.isRequired,
  /**
   * If `true`, items can be dragged and dropped.
   */
  dragAndDropEnabled: PropTypes.bool,
  /**
   * Resolved page from `getGridPages`, for boards with big tiles. Replaces
   * `items` and `order`.
   */
  gridPage: PropTypes.shape({
    tiles: PropTypes.array.isRequired,
    emptyCells: PropTypes.array.isRequired
  }),
  /**
   * Items to render.
   */
  items: PropTypes.arrayOf(
    PropTypes.shape({
      /**
       * Item ID.
       */
      id: PropTypes.string.isRequired
    })
  ),
  /**
   * Items order by ID.
   */
  order: PropTypes.arrayOf(PropTypes.arrayOf(PropTypes.string)),
  /**
   * Item renderer.
   */
  renderItem: PropTypes.func.isRequired,
  /**
   * Number of rows.
   */
  rows: PropTypes.number.isRequired,
  /**
   * If `true`, wrap each non-empty row in a Scannable for row-column scanning.
   */
  rowScanning: PropTypes.bool
};

GridBase.defaultProps = {
  items: [],
  order: []
};

export default GridBase;

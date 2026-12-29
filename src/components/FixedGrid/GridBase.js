import React, { useMemo } from 'react';
import PropTypes from 'prop-types';
import classNames from 'classnames';
import { Scannable } from 'react-scannable';

import * as utils from './utils.ts';
import Row from './Row/Row';
import DroppableCell from './DroppableCell/DroppableCell';
import DraggableItem from './DraggableItem/DraggableItem';
import styles from './GridBase.module.css';

function GridBase(props) {
  const {
    className,
    columns,
    dragAndDropEnabled,
    items,
    onItemDrop,
    order,
    resolvedGrid,
    renderEmptyCell,
    renderItem,
    rows,
    page,
    rowScanning,
    ...other
  } = props;

  const gridClassName = classNames(styles.root, className);

  // `resolvedGrid` is the page already positioned by the order-aware paginator
  // in Grid.js. Falling back to `sortGrid` keeps GridBase usable on its own
  // (e.g. the empty-board branch).
  const grid = useMemo(
    () => resolvedGrid || utils.sortGrid({ columns, rows, order, items }),
    [resolvedGrid, columns, rows, order, items]
  );

  let itemIndex = 0;

  return (
    <div className={gridClassName} {...other}>
      {grid.map((row, rowIndex) => {
        const rowHasItem = row.some((item) => item);
        const cells = row.map((item, columnIndex) => {
          const yPosition = page * rows + rowIndex;
          const idWithPosition = `${columnIndex}-${yPosition}`;
          return (
            <DroppableCell
              key={columnIndex}
              id={idWithPosition}
              accept={'grid-item'}
              onDrop={(item) => {
                const position = { row: yPosition, column: columnIndex };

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

        // During scanning, wrap each non-empty row in a Scannable so the scanner
        // iterates rows first and descends into a row's tiles when selected
        // (row-column scanning). Scannable renders no wrapper node, so the CSS
        // grid layout is preserved.
        if (rowScanning && rowHasItem) {
          return (
            <Scannable key={rowIndex}>
              <Row className="BoardScanRow">{cells}</Row>
            </Scannable>
          );
        }

        return <Row key={rowIndex}>{cells}</Row>;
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
   * Pre-positioned page grid (rows x columns of tiles or null). When provided,
   * it is rendered as-is instead of recomputing the layout from `order`.
   */
  resolvedGrid: PropTypes.arrayOf(PropTypes.array),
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

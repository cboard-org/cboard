import React, { useMemo, useRef } from 'react';
import PropTypes from 'prop-types';
import classNames from 'classnames';
import { Scannable } from 'react-scannable';

import * as utils from './utils.ts';
import Row from './Row/Row';
import DroppableCell from './DroppableCell/DroppableCell';
import DraggableItem from './DraggableItem/DraggableItem';
import PageDropTarget from './PageDropTarget/PageDropTarget';
import styles from './GridBase.module.css';
import spanStyles from './SpanLayout.module.css';

const ITEM_TYPE = 'grid-item';

function getSpanStyle({ column, rowSpan = 1, colSpan = 1 }, columns) {
  return {
    left: `${(100 * column) / columns}%`,
    width: `calc(${(100 * colSpan) / columns}% - ${utils.CELL_GAP}px)`,
    height: `calc(${100 * rowSpan}% - ${utils.CELL_GAP}px)`
  };
}

function GridBase(props) {
  const {
    canDropItem,
    className,
    columns,
    dragAndDropEnabled,
    gridPage,
    hasSpans,
    onItemDrop,
    renderEmptyCell,
    renderItem,
    rows,
    page,
    rowScanning,
    ...other
  } = props;

  const pageRef = useRef(null);
  const gridClassName = classNames(
    styles.root,
    hasSpans && spanStyles.page,
    className
  );

  const grid = useMemo(
    () => utils.getPageRows(gridPage, rows),
    [gridPage, rows]
  );

  let itemIndex = 0;

  return (
    <div className={gridClassName} {...other} ref={pageRef}>
      {grid.map((row, rowIndex) => {
        const rowHasItem = row.some(({ item }) => item);
        const cells = row.map((cell) => {
          const { item, column } = cell;
          return (
            <DroppableCell
              key={column}
              id={utils.getCellId(column, page * rows + rowIndex)}
              className={hasSpans && spanStyles.cell}
              style={hasSpans ? getSpanStyle(cell, columns) : undefined}
              accept={ITEM_TYPE}
              // Boards with big tiles drop on PageDropTarget instead.
              disabled={hasSpans}
              onDrop={(item) => {
                const position = { page, row: rowIndex, column };

                onItemDrop(item, position);
              }}
            >
              {item ? (
                <DraggableItem
                  key={item.id}
                  type={ITEM_TYPE}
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

        const rowClassName = hasSpans && spanStyles.row;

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
      {hasSpans && (
        <PageDropTarget
          accept={ITEM_TYPE}
          canDropItem={canDropItem}
          columns={columns}
          gridPage={gridPage}
          onItemDrop={onItemDrop}
          page={page}
          pageRef={pageRef}
          rows={rows}
        />
      )}
    </div>
  );
}

GridBase.propTypes = {
  /**
   * On boards with big tiles, whether an item can take a new top-left cell.
   */
  canDropItem: PropTypes.func,
  /**
   * Number of columns.
   */
  columns: PropTypes.number.isRequired,
  /**
   * If `true`, items can be dragged and dropped.
   */
  dragAndDropEnabled: PropTypes.bool,
  /**
   * Page from `getGridPages`.
   */
  gridPage: PropTypes.shape({
    tiles: PropTypes.array.isRequired,
    emptyCells: PropTypes.array.isRequired
  }).isRequired,
  /**
   * Whether the board has big tiles.
   */
  hasSpans: PropTypes.bool,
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
  canDropItem: () => false,
  hasSpans: false
};

export default GridBase;

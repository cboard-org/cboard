import React, { useEffect, useMemo } from 'react';
import PropTypes from 'prop-types';
import classNames from 'classnames';

import GridBase from './GridBase';
import { getPagedGrid, chunkGridRows } from './utils.ts';
import styles from './Grid.module.css';

const focusPosition = {
  x: 0,
  y: 0
};

// Arrow keys that belong to the browser, a text field or an open dialog.
function isArrowForSomethingElse(event) {
  const { ctrlKey, altKey, metaKey, shiftKey, target } = event;
  if (ctrlKey || altKey || metaKey || shiftKey) return true;
  if (target.closest?.('input, textarea, select, [contenteditable]'))
    return true;
  // Closed keepMounted dialogs stay in the DOM, under aria-hidden.
  return Array.from(document.querySelectorAll('[role="dialog"]')).some(
    (dialog) => !dialog.closest('[aria-hidden="true"]')
  );
}
function Grid(props) {
  const {
    className,
    items,
    style,
    setIsScroll,
    fixedRef,
    isBigScrollBtns,
    isNavigationButtonsOnTheSide,
    ...other
  } = props;

  // Order-aware pagination (#1878): position every tile in a single tall grid
  // derived from `order`, then split it into pages of `rows` rows. Each page is
  // a fully resolved `rows x columns` matrix of tiles (or empty cells), so the
  // page index is the source of truth for vertical position.
  const pages = useMemo(() => {
    const grid = getPagedGrid({
      columns: other.columns,
      rows: other.rows,
      order: other.order || [],
      items
    });
    return chunkGridRows(grid, other.rows);
  }, [items, other.rows, other.columns, other.order]);

  const gridClassName = classNames(styles.grid, className);

  const findPressedArrow = (event) => {
    const code = event.code;
    const right = code === 'ArrowRight';
    const left = code === 'ArrowLeft';
    const up = code === 'ArrowUp';
    const down = code === 'ArrowDown';

    if (!(right || left || up || down)) return null;
    if (isArrowForSomethingElse(event)) return null;
    event.preventDefault();
    if (event.repeat) return null;
    return { right, left, up, down };
  };

  const setFocusPositionFromFocusedButton = (buttonElement) => {
    const setFocusPositionFromId = (id) => {
      const divider = '-';
      const positionArrayXY = id.split(divider);
      const xPosition = parseInt(positionArrayXY[0]);
      const yPosition = parseInt(positionArrayXY[1]);
      focusPosition.x = xPosition;
      focusPosition.y = yPosition;
    };
    if (buttonElement) {
      const activeDraggableItem = buttonElement.parentNode;
      const activeDroppableCellId = activeDraggableItem?.parentNode?.id;
      if (activeDroppableCellId) setFocusPositionFromId(activeDroppableCellId);
    }
  };

  const handleOnKeyDown = (event) => {
    const keycode = event.code;

    const manageArrows = (event) => {
      const setFocusPosition = (pressedArrow) => {
        const { columns, rows } = other;
        const totalRows = pages.length * rows;
        const { right, left, up, down } = pressedArrow;
        const rightLimit = focusPosition.x >= columns - 1;
        const leftLimit = focusPosition.x <= 0;
        const topLimit = focusPosition.y <= 0;
        const bottomLimit = focusPosition.y >= totalRows - 1;
        if (right) {
          if (rightLimit) {
            focusPosition.x = 0;
            return;
          }
          focusPosition.x = focusPosition.x + 1;
          return;
        }
        if (left) {
          if (leftLimit) {
            focusPosition.x = columns - 1;
            return;
          }
          focusPosition.x = focusPosition.x - 1;
          return;
        }
        if (up) {
          if (topLimit) {
            focusPosition.y = totalRows - 1;
            return;
          }
          focusPosition.y = focusPosition.y - 1;
          return;
        }
        if (down) {
          if (bottomLimit) {
            focusPosition.y = 0;
            return;
          }
          focusPosition.y = focusPosition.y + 1;
          return;
        }
      };

      const pressedArrow = findPressedArrow(event);
      if (!pressedArrow) return;

      // At most one full pass along the axis: it may hold no tile at all.
      const steps =
        pressedArrow.left || pressedArrow.right
          ? other.columns
          : pages.length * other.rows;

      for (let step = 0; step < steps; step++) {
        setFocusPosition(pressedArrow);
        const currentId = `${focusPosition.x}-${focusPosition.y}`;
        const tile = document.getElementById(currentId)?.firstChild;
        if (tile) {
          tile.querySelector('button').focus();
          return;
        }
      }
    };

    const manageTabs = () => {
      const tabIsPressed = () => {
        const tab = keycode === 'Tab';
        if (tab) return true;
        return false;
      };
      if (tabIsPressed()) {
        const awaitTabSetNewFocus = () => {
          const refreshFocusPosition = () => {
            const activeButtonElement = document.activeElement;
            setFocusPositionFromFocusedButton(activeButtonElement);
          };
          setTimeout(refreshFocusPosition, 0);
        };
        awaitTabSetNewFocus();
      }
    };

    manageArrows(event);
    manageTabs();
  };

  useEffect(() => {
    const manageKeyDown = (event) => {
      if (findPressedArrow(event)) {
        const focusIsNotOnTile = () => {
          const activeElement = document.activeElement;
          const activeElementChildsArray = Array.from(
            activeElement?.childNodes || []
          );
          if (
            activeElementChildsArray.find(
              (element) => element.className === 'Symbol'
            )
          )
            return false;
          return true;
        };

        if (focusIsNotOnTile()) {
          const focusFirstTile = () => {
            const firstTile = document.getElementsByClassName('Tile')[0];
            if (!firstTile) return;
            firstTile.focus();
            setFocusPositionFromFocusedButton(firstTile);
          };

          focusFirstTile();
        }
      }
    };

    window.addEventListener('keydown', manageKeyDown);

    return () => {
      window.removeEventListener('keydown', manageKeyDown);
    };
  }, []);

  useEffect(() => {
    if (isBigScrollBtns) {
      const isScroll = pages.length > 1 ? true : false;
      const totalRows = pages.length * other.rows;
      setIsScroll(isScroll, totalRows);
    }
  }, [items, pages, setIsScroll, other.rows, isBigScrollBtns]);

  return (
    <div
      className={classNames(styles.root, {
        FixedGridScrollButtonsOnTheSides:
          isNavigationButtonsOnTheSide && isBigScrollBtns
      })}
      style={style}
      onKeyDown={handleOnKeyDown}
      ref={props.fixedRef}
    >
      {pages.length > 0 ? (
        pages.map((pageGrid, i) => (
          <GridBase
            {...other}
            className={gridClassName}
            resolvedGrid={pageGrid}
            key={i}
            page={i}
          />
        ))
      ) : (
        <GridBase {...other} className={gridClassName} page={0} />
      )}
    </div>
  );
}

Grid.propTypes = {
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
  onItemDrop: PropTypes.func,
  /**
   * Items order by ID.
   */
  order: PropTypes.arrayOf(PropTypes.arrayOf(PropTypes.string)),
  /**
   * Item empty cell.
   */
  renderEmptyCell: PropTypes.func,
  /**
   * Item renderer.
   */
  renderItem: PropTypes.func.isRequired,
  /**
   * Number of rows.
   */
  rows: PropTypes.number.isRequired,
  /**
   * Funtion for change isScroll state
   */
  setIsScroll: PropTypes.func,
  /**
   * Ref to fixed grid container
   */
  fixedRef: PropTypes.object,
  /**
   * Big scroll buttons active
   */
  isBigScrollBtns: PropTypes.bool,
  /**
   * Is navigation buttons on the side
   */
  isNavigationButtonsOnTheSide: PropTypes.bool
};

export default Grid;

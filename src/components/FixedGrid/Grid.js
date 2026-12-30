import React, { useEffect, useMemo } from 'react';
import PropTypes from 'prop-types';
import classNames from 'classnames';

import * as utils from './utils.ts';
import GridBase from './GridBase';
import styles from './Grid.module.css';

function chunks(array, size) {
  const newArray = [...array];
  const results = [];

  while (newArray.length) {
    results.push(newArray.splice(0, size));
  }

  return results;
}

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

  const { columns, rows, order } = other;
  const hasSpans = useMemo(() => utils.hasTileSpans(items), [items]);
  const pages = useMemo(
    () =>
      hasSpans
        ? utils.getGridPages({ columns, rows, order, items })
        : chunks(items, rows * columns),
    [hasSpans, columns, rows, order, items]
  );
  const tileCellIds = useMemo(
    () => (hasSpans ? utils.getTileCellIds(pages, rows) : {}),
    [hasSpans, pages, rows]
  );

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

  // The cell that holds the tile at the focus position.
  const getCurrentCellId = () => {
    const id = utils.getCellId(focusPosition.x, focusPosition.y);
    return tileCellIds[id] || id;
  };

  const handleOnKeyDown = (event) => {
    const keycode = event.code;

    const manageArrows = (event) => {
      const setFocusPosition = (pressedArrow) => {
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

      // The position can be stale: a click moves focus without updating it.
      // Sync it only if focus is in another cell: inside a big tile, it keeps
      // the row or column the arrows came from.
      const { activeElement } = document;
      if (
        hasSpans &&
        activeElement.parentNode?.parentNode?.id !== getCurrentCellId()
      ) {
        setFocusPositionFromFocusedButton(activeElement);
      }
      const startCellId = getCurrentCellId();

      // At most one full pass along the axis: it may hold no tile at all.
      const steps =
        pressedArrow.left || pressedArrow.right ? columns : pages.length * rows;

      for (let step = 0; step < steps; step++) {
        setFocusPosition(pressedArrow);
        const currentId = getCurrentCellId();
        const isLastStep = step === steps - 1;
        // Still inside the big tile it started from.
        if (currentId === startCellId && !isLastStep) continue;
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
      const totalRows = pages.length * rows;
      setIsScroll(isScroll, totalRows);
    }
  }, [items, pages.length, setIsScroll, rows, isBigScrollBtns]);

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
        pages.map((page, i) => (
          <GridBase
            {...other}
            className={gridClassName}
            {...(hasSpans ? { gridPage: page } : { items: page })}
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
  /**
   * On boards with big tiles, called as `(item, { page, row, column })` to ask
   * if an item can take a new top-left cell.
   */
  canDropItem: PropTypes.func,
  /**
   * Called as `(item, { row, column })`, plus `page` on boards with big tiles.
   */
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

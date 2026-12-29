import React, { useState } from 'react';
import PropTypes from 'prop-types';
import { minBy } from 'lodash';
import { injectIntl, intlShape } from 'react-intl';
import MUIIconButton from '@material-ui/core/IconButton';
import Popover from '@material-ui/core/Popover';
import Typography from '@material-ui/core/Typography';
import AddIcon from '@material-ui/icons/Add';
import AspectRatioIcon from '@material-ui/icons/AspectRatio';
import RemoveIcon from '@material-ui/icons/Remove';

import { getFirstPageTile, getResizeBlock } from '../../../FixedGrid/editing';
import { getCellId } from '../../../FixedGrid/utils';
import IconButton from '../../../UI/IconButton';
import messages from './TileSize.messages';
import styles from './TileSize.module.css';

const SIDES = [
  { name: 'width', span: 'colSpan', grow: 'makeWider', shrink: 'makeNarrower' },
  { name: 'height', span: 'rowSpan', grow: 'makeTaller', shrink: 'makeShorter' }
];

// About the size it is drawn at, to choose its place before opening it.
const POPOVER = { width: 280, height: 200 };

const getOverlap = (a, b) =>
  Math.max(0, Math.min(a.right, b.right) - Math.max(a.left, b.left)) *
  Math.max(0, Math.min(a.bottom, b.bottom) - Math.max(a.top, b.top));

// The corner of the board that hides the least of the tile and of the cells to
// its right and below, where it grows. On a tie, the closest one to the button.
function getPopoverPosition(button, tile) {
  const { innerWidth, innerHeight } = window;
  const { left, right, bottom } = button.getBoundingClientRect();
  const rightSide = innerWidth - POPOVER.width;
  const bottomSide = innerHeight - POPOVER.height;
  const [near, far] =
    left + right > innerWidth ? [rightSide, 0] : [0, rightSide];
  const corners = [
    { left: near, top: bottom },
    { left: near, top: bottomSide },
    { left: far, top: bottom },
    { left: far, top: bottomSide }
  ];

  const cell = document.getElementById(getCellId(tile.column, tile.row));
  if (!cell) return corners[0];
  const box = cell.getBoundingClientRect();
  const wider = {
    left: box.left,
    top: box.top,
    right: innerWidth,
    bottom: box.bottom
  };
  const taller = {
    left: box.left,
    top: box.top,
    right: box.right,
    bottom: innerHeight
  };
  return minBy(corners, (corner) => {
    const popover = {
      ...corner,
      right: corner.left + POPOVER.width,
      bottom: corner.top + POPOVER.height
    };
    return getOverlap(popover, wider) + getOverlap(popover, taller);
  });
}

/**
 * Edit toolbar button with the width and height controls of a tile. Give it
 * the board and the tile as `key`, so that it closes when either changes.
 */
function TileSize({ board, intl, isSaving, onTileResize, tileId }) {
  const [position, setPosition] = useState(null);
  const close = () => setPosition(null);

  const tile = tileId && getFirstPageTile(board, tileId);
  if (position && !tile) close();

  const title = intl.formatMessage(messages.tileSize);
  const open = (event) =>
    setPosition(getPopoverPosition(event.currentTarget, tile));

  // Stays focusable when it can't be pressed, so that a press that makes it
  // unavailable doesn't lose the focus.
  const renderButton = ({ label, icon, size, note }) => {
    const isDisabled = Boolean(isSaving || note);
    return (
      <MUIIconButton
        className={styles.button}
        aria-label={intl.formatMessage(messages[label])}
        aria-disabled={isDisabled}
        aria-describedby={isSaving ? 'tile-size-saving' : note && note.id}
        disableTouchRipple={isDisabled}
        onClick={() => {
          if (!isDisabled) onTileResize(tileId, size);
        }}
      >
        {icon}
      </MUIIconButton>
    );
  };

  const renderSide = ({ name, span, grow, shrink }) => {
    const { rowSpan, colSpan } = tile;
    const cells = tile[span];
    const smaller = { rowSpan, colSpan, [span]: cells - 1 };
    const larger = { rowSpan, colSpan, [span]: cells + 1 };
    const block = getResizeBlock(board, tileId, larger);
    const shrinkNote = cells === 1 && {
      id: `tile-size-${name}-smallest`,
      text: intl.formatMessage(messages.smallest)
    };
    const growNote = block && {
      id: `tile-size-${name}-blocked`,
      text: intl.formatMessage(messages[block])
    };
    const label = intl.formatMessage(messages[name]);

    return (
      <div key={name}>
        <div className={styles.row}>
          <Typography aria-hidden="true">{label}</Typography>
          <div className={styles.controls}>
            {renderButton({
              label: shrink,
              icon: <RemoveIcon />,
              size: smaller,
              note: shrinkNote
            })}
            <Typography className={styles.value} aria-live="polite" aria-atomic>
              <span className={styles.visuallyHidden}>{label} </span>
              {cells}
            </Typography>
            {renderButton({
              label: grow,
              icon: <AddIcon />,
              size: larger,
              note: growNote
            })}
          </div>
        </div>
        <div className={styles.notes}>
          {[shrinkNote, growNote].filter(Boolean).map(({ id, text }) => (
            <Typography key={id} id={id} variant="body2" color="textSecondary">
              {text}
            </Typography>
          ))}
        </div>
      </div>
    );
  };

  return (
    <>
      <IconButton label={title} disabled={!tile} onClick={open}>
        <AspectRatioIcon />
      </IconButton>
      {tile && (
        <Popover
          open={Boolean(position)}
          onClose={close}
          anchorReference="anchorPosition"
          anchorPosition={position || undefined}
          PaperProps={{
            className: styles.popover,
            role: 'dialog',
            'aria-labelledby': 'tile-size-title'
          }}
        >
          <div className={styles.header}>
            <Typography id="tile-size-title" variant="subtitle1" component="h2">
              {title}
            </Typography>
            {isSaving && (
              <Typography
                id="tile-size-saving"
                variant="body2"
                color="textSecondary"
              >
                {intl.formatMessage(messages.saving)}
              </Typography>
            )}
          </div>
          {SIDES.map(renderSide)}
        </Popover>
      )}
    </>
  );
}

TileSize.propTypes = {
  board: PropTypes.object.isRequired,
  /**
   * @ignore
   */
  intl: intlShape.isRequired,
  isSaving: PropTypes.bool,
  /**
   * Called as `(tileId, { rowSpan, colSpan })`.
   */
  onTileResize: PropTypes.func.isRequired,
  /**
   * The only selected tile, if there is one.
   */
  tileId: PropTypes.string
};

export default injectIntl(TileSize);

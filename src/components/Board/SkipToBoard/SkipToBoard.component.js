import React from 'react';
import PropTypes from 'prop-types';
import { FormattedMessage } from 'react-intl';
import classNames from 'classnames';
import { withStyles } from '@material-ui/core/styles';

import messages from './SkipToBoard.messages';

import './SkipToBoard.css';

const styles = (theme) => ({
  link: {
    background: theme.palette.background.paper,
    color: theme.palette.text.primary,
    outline: `3px solid ${theme.palette.primary.main}`
  }
});

/**
 * A link for keyboard users that stays hidden until it receives focus.
 * Activating it moves focus straight to the first tile of the board.
 */
const SkipToBoard = ({ classes, getTarget }) => {
  const handleClick = (event) => {
    event.preventDefault();
    const container = getTarget();
    if (!container) return;

    const firstTile = container.querySelector('.Tile');
    if (firstTile) {
      firstTile.focus();
      return;
    }
    container.setAttribute('tabindex', '-1');
    container.focus();
  };

  return (
    <a
      className={classNames('SkipToBoard', classes.link)}
      href="#board"
      onClick={handleClick}
    >
      <FormattedMessage {...messages.skipToBoard} />
    </a>
  );
};

SkipToBoard.propTypes = {
  classes: PropTypes.object.isRequired,
  /** Returns the DOM element that holds the board tiles */
  getTarget: PropTypes.func.isRequired
};

export default withStyles(styles)(SkipToBoard);

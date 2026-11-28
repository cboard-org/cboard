import React from 'react';
import PropTypes from 'prop-types';
import { FormattedMessage } from 'react-intl';

import messages from './SkipToBoard.messages';

import './SkipToBoard.css';

/**
 * A link for keyboard users that stays hidden until it receives focus.
 * Activating it moves focus straight to the first tile of the board.
 */
const SkipToBoard = ({ getTarget }) => {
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
    <a className="SkipToBoard" href="#board" onClick={handleClick}>
      <FormattedMessage {...messages.skipToBoard} />
    </a>
  );
};

SkipToBoard.propTypes = {
  /** Returns the DOM element that holds the board tiles */
  getTarget: PropTypes.func.isRequired
};

export default SkipToBoard;

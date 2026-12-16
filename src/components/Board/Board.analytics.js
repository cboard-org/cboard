import { trackEvent } from '@redux-beacon/google-analytics-gtag';
import { isCordova, cvaTrackEvent } from '../../cordova-util';

import {
  CREATE_BOARD,
  CHANGE_BOARD,
  CREATE_TILE,
  DELETE_TILES,
  EDIT_TILES,
  CLICK_SYMBOL,
  CLICK_OUTPUT
} from './Board.constants';

// Events carry a category and an action only. Board names, tile labels and
// output phrases are the user's own words, so they are never sent as a label.
// src/analytics.test.js fails if an event here gains a label.

const changeBoard = trackEvent((action, prevState, nextState) => {
  const gaEvent = {
    category: 'Navigation',
    action: 'Change Board'
  };
  if (isCordova()) {
    cvaTrackEvent(gaEvent.category, gaEvent.action);
  }
  return gaEvent;
});

const createBoard = trackEvent((action, prevState, nextState) => {
  const gaEvent = {
    category: 'Editing',
    action: 'Create Board'
  };
  if (isCordova()) {
    cvaTrackEvent(gaEvent.category, gaEvent.action);
  }
  return gaEvent;
});

const createTile = trackEvent((action, prevState, nextState) => {
  const gaEvent = {
    category: 'Editing',
    action: 'Create Tile'
  };
  if (isCordova()) {
    cvaTrackEvent(gaEvent.category, gaEvent.action);
  }
  return gaEvent;
});

const deleteTiles = trackEvent((action, prevState, nextState) => {
  const gaEvent = {
    category: 'Editing',
    action: 'Delete Tiles'
  };
  if (isCordova()) {
    cvaTrackEvent(gaEvent.category, gaEvent.action);
  }
  return gaEvent;
});

const editTiles = trackEvent((action, prevState, nextState) => {
  const gaEvent = {
    category: 'Editing',
    action: 'Edit Tiles'
  };
  if (isCordova()) {
    cvaTrackEvent(gaEvent.category, gaEvent.action);
  }
  return gaEvent;
});

const clickSymbol = trackEvent((action, prevState, nextState) => {
  const gaEvent = {
    category: 'Navigation',
    action: 'Click Symbol'
  };
  if (isCordova()) {
    cvaTrackEvent(gaEvent.category, gaEvent.action);
  }
  return gaEvent;
});

const clickOutput = trackEvent((action, prevState, nextState) => {
  const gaEvent = {
    category: 'Speech',
    action: 'Click Output'
  };
  if (isCordova()) {
    cvaTrackEvent(gaEvent.category, gaEvent.action);
  }
  return gaEvent;
});

const eventsMap = {
  [CREATE_BOARD]: createBoard,
  [CHANGE_BOARD]: changeBoard,
  [CREATE_TILE]: createTile,
  [DELETE_TILES]: deleteTiles,
  [EDIT_TILES]: editTiles,
  [CLICK_SYMBOL]: clickSymbol,
  [CLICK_OUTPUT]: clickOutput
};

export default eventsMap;

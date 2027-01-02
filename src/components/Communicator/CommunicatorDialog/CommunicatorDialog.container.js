import { connect } from 'react-redux';
import { injectIntl } from 'react-intl';

import CommunicatorDialog from './CommunicatorDialog.component';
import { pushCommunicator } from '../Communicator.actions';
import {
  deleteBoard,
  deleteApiBoard,
  addBoards,
  copyBoardTree,
  updateBoard,
  updateApiBoard,
  switchBoard
} from '../../Board/Board.actions';
import { showNotification } from '../../Notifications/Notifications.actions';
import {
  getVisibleBoards,
  getCommunicatorBoards
} from '../../Board/Board.selectors';
import { disableTour } from '../../App/App.actions';
import { isLogged } from '../../App/App.selectors';

export const mapStateToProps = ({ board, communicator, language, app }) => {
  const activeCommunicatorId = communicator.activeCommunicatorId;
  const currentCommunicator = communicator.communicators.find(
    (c) => c.id === activeCommunicatorId
  );

  const communicatorTour = app.liveHelp.communicatorTour || {
    isCommBoardsEnabled: true,
    isPublicBoardsEnabled: true,
    isAllMyBoardsEnabled: true
  };

  return {
    communicators: communicator.communicators,
    currentCommunicator,
    communicatorBoards: getCommunicatorBoards({ board, communicator }),
    availableBoards: getVisibleBoards({ board }),
    userData: app.userData,
    isLogged: isLogged({ app }),
    language,
    activeBoardId: board.activeBoardId,
    dark: app.displaySettings.darkThemeActive,
    communicatorTour,
    isSymbolSearchTourEnabled: app.liveHelp.isSymbolSearchTourEnabled
  };
};

const mapDispatchToProps = {
  addBoards,
  showNotification,
  deleteBoard,
  deleteApiBoard,
  copyBoardTree,
  updateBoard,
  updateApiBoard,
  disableTour,
  pushCommunicator,
  switchBoard
};

export default connect(
  mapStateToProps,
  mapDispatchToProps
)(injectIntl(CommunicatorDialog));

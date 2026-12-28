import React from 'react';
import { withRouter } from 'react-router-dom';
import { connect } from 'react-redux';
import { injectIntl } from 'react-intl';
import CommunicatorToolbar from './CommunicatorToolbar.component';
import CommunicatorDialog from '../CommunicatorDialog';
import ErrorBoundary from '../../ErrorBoundary';
import ErrorFallback from '../../ErrorBoundary/ErrorFallback';
import {
  switchBoard,
  replaceBoard,
  changeDefaultBoard
} from '../../Board/Board.actions';
import { showNotification } from '../../Notifications/Notifications.actions';
import { getCommunicatorBoards } from '../../Board/Board.selectors';
import {
  importCommunicator,
  deleteCommunicator,
  pushCommunicator
} from '../Communicator.actions';

class CommunicatorContainer extends React.Component {
  constructor(props) {
    super(props);

    this.state = {
      openDialog: false
    };
  }

  openCommunicatorDialog() {
    this.setState({ openDialog: true });
  }

  closeCommunicatorDialog() {
    this.setState({ openDialog: false });
  }

  editCommunicatorTitle = async (name) => {
    const { currentCommunicator, pushCommunicator } = this.props;

    const updatedCommunicatorData = {
      ...currentCommunicator,
      name
    };

    try {
      await pushCommunicator(updatedCommunicatorData);
    } catch (err) {
      console.error('Error upserting communicator', err);
    }
  };

  render() {
    const toolbarProps = {
      ...this.props,
      isLoggedIn: !!this.props.userData.email,
      editCommunicatorTitle: this.editCommunicatorTitle,
      openCommunicatorDialog: this.openCommunicatorDialog.bind(this)
    };

    return (
      <React.Fragment>
        <CommunicatorToolbar {...toolbarProps} />
        {this.state.openDialog && (
          <ErrorBoundary
            area="communicator"
            fallback={
              <ErrorFallback
                variant="dialog"
                onAction={this.closeCommunicatorDialog.bind(this)}
              />
            }
          >
            <CommunicatorDialog
              open={this.state.openDialog}
              onClose={this.closeCommunicatorDialog.bind(this)}
            />
          </ErrorBoundary>
        )}
      </React.Fragment>
    );
  }
}

export const mapStateToProps = (
  { board, communicator, app: { userData, displaySettings } },
  ownProps
) => {
  const activeCommunicatorId = communicator.activeCommunicatorId;
  const currentCommunicator = communicator.communicators.find(
    (communicator) => communicator.id === activeCommunicatorId
  );
  const activeBoardId = board.activeBoardId;
  // Same list and order as the Quick access tray.
  const boards = getCommunicatorBoards({ board, communicator });
  const currentBoard = boards.find((board) => board.id === activeBoardId);

  return {
    communicators: communicator.communicators,
    boards,
    currentCommunicator,
    currentBoard,
    userData,
    isDark: displaySettings.darkThemeActive,
    ...ownProps
  };
};

const mapDispatchToProps = {
  importCommunicator,
  pushCommunicator,
  deleteCommunicator,
  showNotification,
  switchBoard,
  replaceBoard,
  changeDefaultBoard
};

export default connect(
  mapStateToProps,
  mapDispatchToProps
)(injectIntl(withRouter(CommunicatorContainer)));

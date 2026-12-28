import React from 'react';
import PropTypes from 'prop-types';
import classNames from 'classnames';
import { connect } from 'react-redux';
import { injectIntl } from 'react-intl';
import Button from '@material-ui/core/Button';
import IconButton from '@material-ui/core/IconButton';
import CircularProgress from '@material-ui/core/CircularProgress';
import CloudDoneIcon from '@material-ui/icons/CloudDone';
import CloudOffIcon from '@material-ui/icons/CloudOff';
import OfflinePinIcon from '@material-ui/icons/OfflinePin';
import SyncProblemIcon from '@material-ui/icons/SyncProblem';
import green from '@material-ui/core/colors/green';
import amber from '@material-ui/core/colors/amber';
import { SYNC_STATUS } from '../../../Board/Board.constants';
import { hasPendingSyncBoards } from '../../../Board/Board.selectors';
import { hasPendingSyncCommunicators } from '../../Communicator.selectors';
import { getApiObjects } from '../../../Board/Board.actions';
import messages from './SyncButton.messages';
import { DISPLAY_STATE } from './SyncButton.constants';
import './SyncButton.css';

const { SYNCED, PENDING, SYNCING } = SYNC_STATUS;
const {
  OFFLINE,
  WORKING_OFFLINE,
  SAVED_LOCALLY,
  SAVING,
  SYNCED: DISPLAY_SYNCED
} = DISPLAY_STATE;

const SyncButton = ({
  intl,
  isOnline,
  isSyncing,
  isFetching,
  isSaving,
  hasPendingChanges,
  onSyncClick
}) => {
  const getSyncStatus = () => {
    if (isSyncing || isFetching || isSaving) return SYNCING;
    if (hasPendingChanges) return PENDING;
    return SYNCED;
  };

  const syncStatus = getSyncStatus();

  const getDisplayState = () => {
    if (!isOnline && hasPendingChanges) return WORKING_OFFLINE;
    if (!isOnline) return OFFLINE;
    if (syncStatus === SYNCING) return SAVING;
    if (syncStatus === PENDING) return SAVED_LOCALLY;
    return DISPLAY_SYNCED;
  };

  const displayState = getDisplayState();
  const isSyncDisabled = syncStatus === SYNCING;
  const baseClassName = classNames('SyncButton', `SyncButton--${displayState}`);

  const getAriaLabel = () => {
    switch (displayState) {
      case OFFLINE:
        return intl.formatMessage(messages.offline);
      case WORKING_OFFLINE:
        return intl.formatMessage(messages.workingOffline);
      case SAVED_LOCALLY:
        return intl.formatMessage(messages.savedLocally);
      case SAVING:
        return intl.formatMessage(messages.saving);
      case DISPLAY_SYNCED:
      default:
        return intl.formatMessage(messages.synced);
    }
  };

  if (displayState === OFFLINE) {
    return (
      <Button
        className={baseClassName}
        aria-label={getAriaLabel()}
        style={{ color: amber[500] }}
      >
        <span className="SyncButton__label">
          {intl.formatMessage(messages.offline)}
        </span>
        <CloudOffIcon className="SyncButton__icon" />
      </Button>
    );
  }

  if (displayState === WORKING_OFFLINE) {
    return (
      <Button
        className={baseClassName}
        aria-label={getAriaLabel()}
        style={{ color: amber[500] }}
      >
        <span className="SyncButton__label">
          {intl.formatMessage(messages.workingOffline)}
        </span>
        <OfflinePinIcon className="SyncButton__icon" />
      </Button>
    );
  }

  if (displayState === SAVED_LOCALLY) {
    return (
      <Button
        className={baseClassName}
        aria-label={getAriaLabel()}
        disabled={isSyncDisabled}
        onClick={onSyncClick}
        style={{ color: amber[500] }}
      >
        <span className="SyncButton__label">
          {intl.formatMessage(messages.savedLocally)}
        </span>
        <SyncProblemIcon className="SyncButton__icon" />
      </Button>
    );
  }

  if (displayState === SAVING) {
    return (
      <IconButton
        className={baseClassName}
        aria-label={getAriaLabel()}
        disabled={isSyncDisabled}
        onClick={onSyncClick}
        color="inherit"
      >
        <CircularProgress
          size={21}
          thickness={7}
          className="SyncButton__spinner"
        />
      </IconButton>
    );
  }

  return (
    <IconButton
      className={baseClassName}
      aria-label={getAriaLabel()}
      style={{ color: green[500] }}
      disableRipple
    >
      <CloudDoneIcon className="SyncButton__icon" />
    </IconButton>
  );
};

SyncButton.propTypes = {
  intl: PropTypes.object.isRequired,
  isOnline: PropTypes.bool,
  isSyncing: PropTypes.bool,
  isFetching: PropTypes.bool,
  isSaving: PropTypes.bool,
  hasPendingChanges: PropTypes.bool,
  onSyncClick: PropTypes.func
};

SyncButton.defaultProps = {
  isOnline: true,
  isSyncing: false,
  isFetching: false,
  isSaving: false,
  hasPendingChanges: false,
  onSyncClick: () => {}
};

const mapStateToProps = (state) => ({
  isOnline: state.app.isConnected,
  isSyncing: state.board.isSyncing,
  isFetching: state.board.isFetching,
  isSaving: state.board.isSaving,
  hasPendingChanges:
    hasPendingSyncBoards(state) || hasPendingSyncCommunicators(state)
});

const mapDispatchToProps = {
  onSyncClick: () => getApiObjects('Sync button')
};

export default connect(
  mapStateToProps,
  mapDispatchToProps
)(injectIntl(SyncButton));

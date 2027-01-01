import React from 'react';
import Dialog from '@material-ui/core/Dialog';
import DialogTitle from '@material-ui/core/DialogTitle';
import DialogActions from '@material-ui/core/DialogActions';
import DialogContent from '@material-ui/core/DialogContent';
import DialogContentText from '@material-ui/core/DialogContentText';
import Button from '@material-ui/core/Button';
import CircularProgress from '@material-ui/core/CircularProgress';

import { intlShape, injectIntl } from 'react-intl';
import messages from './Symbols.messages';

import PropTypes from 'prop-types';

DeleteArasaacDialog.propTypes = {
  intl: intlShape.isRequired,
  open: PropTypes.bool.isRequired,
  onClose: PropTypes.func.isRequired,
  onDialogAcepted: PropTypes.func.isRequired,
  isDeleting: PropTypes.bool.isRequired
};

function DeleteArasaacDialog(props) {
  const { open, onClose, onDialogAcepted, intl, isDeleting } = props;

  const handleDialogAccepted = () => {
    onDialogAcepted();
  };

  const handleClose = () => {
    onClose();
  };

  return (
    <Dialog
      onClose={handleClose}
      aria-labelledby="delete-arasaac-dialog-title"
      aria-describedby="delete-arasaac-dialog-description"
      open={open}
    >
      <DialogTitle id="delete-arasaac-dialog-title">
        {intl.formatMessage(messages.deleteArasaac)}
      </DialogTitle>
      <DialogContent>
        <DialogContentText id="delete-arasaac-dialog-description">
          {intl.formatMessage(messages.deleteArasaacSecondary)}
        </DialogContentText>
      </DialogContent>
      <DialogActions>
        <Button
          autoFocus
          onClick={handleClose}
          color="primary"
          disabled={isDeleting}
        >
          {intl.formatMessage(messages.cancel)}
        </Button>
        <Button
          onClick={handleDialogAccepted}
          variant="contained"
          color="primary"
          disabled={isDeleting}
        >
          {isDeleting ? (
            <CircularProgress size={25} thickness={7} />
          ) : (
            intl.formatMessage(messages.delete)
          )}
        </Button>
      </DialogActions>
    </Dialog>
  );
}

export default injectIntl(DeleteArasaacDialog);

import React, { useRef } from 'react';
import PropTypes from 'prop-types';
import { FormattedMessage } from 'react-intl';
import Button from '@material-ui/core/Button';
import Dialog from '@material-ui/core/Dialog';
import Typography from '@material-ui/core/Typography';
import { makeStyles, useTheme } from '@material-ui/core/styles';

import messages from './ErrorBoundary.messages';

const useStyles = makeStyles((theme) => ({
  root: {
    height: '100%',
    width: '100%',
    padding: theme.spacing(3),
    display: 'flex',
    overflowY: 'auto',
    backgroundColor: theme.palette.background.default,
    color: theme.palette.text.primary
  },
  card: {
    margin: 'auto',
    maxWidth: theme.spacing(56),
    width: '100%',
    textAlign: 'center'
  },
  title: {
    marginBottom: theme.spacing(1.5)
  },
  message: {
    marginBottom: theme.spacing(3),
    color: theme.palette.text.secondary
  },
  button: {
    minWidth: theme.spacing(17.5),
    minHeight: theme.spacing(6),
    padding: theme.spacing(1.5, 3.5)
  }
}));

const VARIANT_MESSAGES = {
  reload: {
    message: messages.reloadMessage,
    action: messages.reload
  },
  route: {
    message: messages.routeMessage,
    action: messages.backToBoard
  },
  dialog: {
    message: messages.dialogMessage,
    action: messages.close
  }
};

let nextDialogTitleId = 0;

export function ErrorFallback({ variant, onAction }) {
  const classes = useStyles();
  const theme = useTheme();
  const copy = VARIANT_MESSAGES[variant];
  const titleIdRef = useRef(null);
  if (titleIdRef.current === null) {
    nextDialogTitleId += 1;
    titleIdRef.current = `error-boundary-dialog-title-${nextDialogTitleId}`;
  }
  const titleId = titleIdRef.current;

  const handleAction = () => {
    if (onAction) {
      onAction();
    } else if (variant === 'reload') {
      window.location.reload();
    }
  };

  const content = (
    <div className={classes.card} role="alert">
      <Typography
        id={titleId}
        variant="h5"
        component="h1"
        className={classes.title}
      >
        <FormattedMessage {...messages.title} />
      </Typography>
      <Typography variant="body1" className={classes.message}>
        <FormattedMessage {...copy.message} />
      </Typography>
      <Button
        type="button"
        variant="contained"
        color="primary"
        autoFocus
        className={classes.button}
        onClick={handleAction}
      >
        <FormattedMessage {...copy.action} />
      </Button>
    </div>
  );

  if (variant === 'dialog') {
    return (
      <Dialog
        fullScreen
        open
        dir={theme.direction}
        aria-labelledby={titleId}
        onClose={handleAction}
      >
        <div className={classes.root}>{content}</div>
      </Dialog>
    );
  }

  return (
    <main className={classes.root} dir={theme.direction}>
      {content}
    </main>
  );
}

ErrorFallback.propTypes = {
  variant: PropTypes.oneOf(['reload', 'route', 'dialog']).isRequired,
  onAction: PropTypes.func
};

export default ErrorFallback;

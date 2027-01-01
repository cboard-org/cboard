import { defineMessages } from 'react-intl';

export default defineMessages({
  title: {
    id: 'cboard.components.ErrorBoundary.title',
    defaultMessage: 'Something went wrong'
  },
  reloadMessage: {
    id: 'cboard.components.ErrorBoundary.reloadMessage',
    defaultMessage: 'Cboard ran into an unexpected error. Reload to try again.'
  },
  reload: {
    id: 'cboard.components.ErrorBoundary.reload',
    defaultMessage: 'Reload'
  },
  routeMessage: {
    id: 'cboard.components.ErrorBoundary.routeMessage',
    defaultMessage:
      'Cboard ran into an unexpected error on this screen. You can go back to your board.'
  },
  backToBoard: {
    id: 'cboard.components.ErrorBoundary.backToBoard',
    defaultMessage: 'Back to board'
  },
  dialogMessage: {
    id: 'cboard.components.ErrorBoundary.dialogMessage',
    defaultMessage:
      'Cboard ran into an unexpected error here. Close this window to return to your board.'
  },
  close: {
    id: 'cboard.components.ErrorBoundary.close',
    defaultMessage: 'Close'
  }
});

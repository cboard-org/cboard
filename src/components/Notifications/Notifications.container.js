import React, { Component } from 'react';
import PropTypes from 'prop-types';
import { connect } from 'react-redux';
import { hideNotification, showNotification } from './Notifications.actions';
import Notifications from './Notifications.component';

class NotificationsContainer extends Component {
  static propTypes = {
    /**
     * If true, notification bar is open, used by showNotification
     */
    open: PropTypes.bool.isRequired,
    /**
     * The Message to display
     */
    message: PropTypes.string.isRequired,
    /**
     * The Kind of notification bar
     */
    kind: PropTypes.string,
    /**
     * Shows notification bar
     */
    showNotification: PropTypes.func.isRequired,
    /**
     * Hids notification bar
     */
    hideNotification: PropTypes.func.isRequired
  };

  static defaultProps = {
    anchorOrigin: {
      vertical: 'bottom',
      horizontal: 'center'
    },
    autoHideDuration: 5000, // ms
    open: false
  };

  // maintain queued notifications
  // a notification is queued if already another
  // notification is already displayed
  // this is not part of the state beacuase
  // we do not want a change in this to re-render
  // our component
  queuedNotifications = [];
  dequeuingNotification = null;
  notificationKey = 0;
  isDismissing = false;

  shouldComponentUpdate(nextProps) {
    // following the material design guidelines
    // we can only show one notification at a time
    // here we ignore updates to an already displayed
    // notification and instead queue them to be shown
    // after the present one transitions out
    if (
      this.dequeuingNotification &&
      nextProps.open &&
      nextProps.message === this.dequeuingNotification.message &&
      nextProps.kind === this.dequeuingNotification.kind
    ) {
      this.dequeuingNotification = null;
      return true;
    }
    if (!nextProps.open) {
      this.dequeuingNotification = null;
      if (!this.isDismissing) {
        this.queuedNotifications = [];
      }
      return true;
    }
    if (
      this.props.open &&
      nextProps.open &&
      (this.props.message !== nextProps.message ||
        this.props.kind !== nextProps.kind)
    ) {
      this.queuedNotifications.push({
        message: nextProps.message,
        kind: nextProps.kind
      });
      return false;
    } else {
      return true;
    }
  }

  handleNotificationDismissal = (event, reason) => {
    const { hideNotification } = this.props;
    if (reason === 'clickaway') {
      return;
    }
    this.isDismissing = true;
    try {
      hideNotification();
      this.showQueuedNotificationIfAny();
    } finally {
      this.isDismissing = false;
    }
  };

  showQueuedNotificationIfAny = () => {
    if (this.queuedNotifications.length !== 0) {
      const nextNotification = this.queuedNotifications.shift();
      this.dequeuingNotification = nextNotification;
      this.notificationKey += 1;
      this.props.showNotification(
        nextNotification.message,
        nextNotification.kind
      );
    }
  };

  render() {
    const {
      open,
      message,
      kind,
      showNotification,
      hideNotification,
      ...config
    } = this.props;

    if (message && message.length < 1) {
      return null;
    }

    return (
      <Notifications
        key={this.notificationKey}
        config={config}
        open={open}
        message={message}
        kind={kind}
        handleNotificationDismissal={this.handleNotificationDismissal}
      />
    );
  }
}

const mapStateToProps = ({ notification: { message, open, kind } }) => ({
  message,
  open,
  kind
});

const mapDispatchToProps = {
  showNotification,
  hideNotification
};

export default connect(
  mapStateToProps,
  mapDispatchToProps
)(NotificationsContainer);

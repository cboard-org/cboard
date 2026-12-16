import React, { Component } from 'react';
import PropTypes from 'prop-types';

import { reportError } from '../../utils/reportError';
import './ErrorBoundary.css';

export class ErrorBoundary extends Component {
  static propTypes = {
    children: PropTypes.node
  };

  constructor(props) {
    super(props);
    this.state = { hasError: false };
    this.hasReported = false;
  }

  static getDerivedStateFromError() {
    return { hasError: true };
  }

  componentDidCatch(error, errorInfo) {
    if (this.hasReported) {
      return;
    }
    this.hasReported = true;
    // Send now: the user may tap Reload before the SDK's next batch.
    reportError(
      error,
      {
        boundary: 'root',
        componentStack: errorInfo?.componentStack || ''
      },
      { flush: true }
    );
  }

  handleReload = () => {
    window.location.reload();
  };

  render() {
    if (this.state.hasError) {
      return (
        <main className="ErrorBoundary" lang="en" dir="ltr">
          <div className="ErrorBoundary__card" role="alert">
            <h1 className="ErrorBoundary__title">Something went wrong</h1>
            <p className="ErrorBoundary__message">
              Cboard ran into an unexpected error. Reload to try again.
            </p>
            {/* Focused so a keyboard or switch user can reload: nothing else
                is focusable once the app has unmounted. */}
            <button
              type="button"
              autoFocus
              className="ErrorBoundary__button"
              onClick={this.handleReload}
            >
              Reload
            </button>
          </div>
        </main>
      );
    }

    return this.props.children;
  }
}

export default ErrorBoundary;

import React, { Component } from 'react';
import PropTypes from 'prop-types';

import { reportError } from '../../utils/reportError';
import './ErrorBoundary.css';

export class ErrorBoundary extends Component {
  static propTypes = {
    children: PropTypes.node,
    area: PropTypes.string,
    fallback: PropTypes.oneOfType([PropTypes.node, PropTypes.func]),
    resetKey: PropTypes.any,
    flush: PropTypes.bool
  };

  static defaultProps = {
    area: 'root',
    flush: true
  };

  constructor(props) {
    super(props);
    this.state = { hasError: false, error: null };
    this.hasReported = false;
  }

  static getDerivedStateFromError(error) {
    return { hasError: true, error };
  }

  componentDidUpdate(prevProps, prevState) {
    if (
      prevState.hasError &&
      this.state.hasError &&
      prevProps.resetKey !== this.props.resetKey
    ) {
      this.reset();
    }
  }

  componentDidCatch(error, errorInfo) {
    if (this.hasReported) {
      return;
    }
    this.hasReported = true;
    // Send now when flushing: the user may tap Reload before the SDK's next batch.
    reportError(
      error,
      {
        boundary: this.props.area,
        componentStack: errorInfo?.componentStack || ''
      },
      { flush: this.props.flush }
    );
  }

  reset = () => {
    this.hasReported = false;
    this.setState({ hasError: false, error: null });
  };

  handleReload = () => {
    window.location.reload();
  };

  render() {
    if (this.state.hasError) {
      const { fallback } = this.props;
      if (fallback !== undefined) {
        return typeof fallback === 'function'
          ? fallback({ error: this.state.error, reset: this.reset })
          : fallback;
      }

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

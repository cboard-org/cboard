import React from 'react';
import PropTypes from 'prop-types';
import { withRouter } from 'react-router-dom';

import ErrorBoundary from './ErrorBoundary';
import ErrorFallback from './ErrorFallback';

export function RouteErrorBoundary({ area, children, history, location }) {
  const handleBackToBoard = () => {
    if (location.state?.isAccessViewerMode) {
      history.goBack();
    } else {
      history.replace('/');
    }
  };

  return (
    <ErrorBoundary
      area={area}
      resetKey={location.pathname}
      fallback={<ErrorFallback variant="route" onAction={handleBackToBoard} />}
    >
      {children}
    </ErrorBoundary>
  );
}

RouteErrorBoundary.propTypes = {
  area: PropTypes.string.isRequired,
  children: PropTypes.node,
  history: PropTypes.shape({
    replace: PropTypes.func.isRequired,
    goBack: PropTypes.func.isRequired
  }).isRequired,
  location: PropTypes.shape({
    pathname: PropTypes.string.isRequired,
    state: PropTypes.shape({
      isAccessViewerMode: PropTypes.bool
    })
  }).isRequired
};

export default withRouter(RouteErrorBoundary);

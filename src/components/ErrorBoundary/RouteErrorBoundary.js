import React from 'react';
import PropTypes from 'prop-types';
import { withRouter } from 'react-router-dom';

import ErrorBoundary from './ErrorBoundary';
import ErrorFallback from './ErrorFallback';

export function RouteErrorBoundary({ area, children, history, location }) {
  return (
    <ErrorBoundary
      area={area}
      resetKey={location.pathname}
      fallback={
        <ErrorFallback variant="route" onAction={() => history.replace('/')} />
      }
    >
      {children}
    </ErrorBoundary>
  );
}

RouteErrorBoundary.propTypes = {
  area: PropTypes.string.isRequired,
  children: PropTypes.node,
  history: PropTypes.shape({
    replace: PropTypes.func.isRequired
  }).isRequired,
  location: PropTypes.shape({
    pathname: PropTypes.string.isRequired
  }).isRequired
};

export default withRouter(RouteErrorBoundary);

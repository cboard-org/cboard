import React from 'react';
import PropTypes from 'prop-types';

import ErrorBoundary from './ErrorBoundary';
import ErrorFallback from './ErrorFallback';

export function RouterErrorBoundary({ children }) {
  return (
    <ErrorBoundary area="router" fallback={<ErrorFallback variant="reload" />}>
      {children}
    </ErrorBoundary>
  );
}

RouterErrorBoundary.propTypes = {
  children: PropTypes.node
};

export default RouterErrorBoundary;

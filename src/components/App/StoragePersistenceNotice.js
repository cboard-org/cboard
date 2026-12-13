import React from 'react';
import PropTypes from 'prop-types';
import Alert from '@material-ui/lab/Alert';
import { FormattedMessage } from 'react-intl';

import { hasBlockedStorageWrites } from '../../reducers';
import messages from './App.messages';

export default function StoragePersistenceNotice({ children }) {
  // PersistGate mounts this after both storage reads have settled. A blocked
  // key stays blocked until the next launch, so no subscription is needed.
  if (!hasBlockedStorageWrites()) return <>{children}</>;

  return (
    <div className="App__storage-warning-layout">
      <Alert severity="warning">
        <FormattedMessage {...messages.storageWritesBlocked} />
      </Alert>
      <div className="App__storage-warning-content">{children}</div>
    </div>
  );
}

StoragePersistenceNotice.propTypes = {
  children: PropTypes.node.isRequired
};

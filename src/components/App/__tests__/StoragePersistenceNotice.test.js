import React from 'react';
import { render, screen } from '@testing-library/react';
import { IntlProvider } from 'react-intl';

import { hasBlockedStorageWrites } from '../../../reducers';
import StoragePersistenceNotice from '../StoragePersistenceNotice';

jest.mock('../../../reducers', () => ({
  hasBlockedStorageWrites: jest.fn()
}));

const renderNotice = (blocked) => {
  hasBlockedStorageWrites.mockReturnValue(blocked);
  render(
    <IntlProvider locale="en">
      <StoragePersistenceNotice>
        <button type="button">Speak</button>
      </StoragePersistenceNotice>
    </IntlProvider>
  );
};

it('warns that changes will not save without hiding the app controls', () => {
  renderNotice(true);

  expect(screen.getByRole('alert')).toHaveTextContent(
    'Some changes will not be saved in this session.'
  );
  expect(screen.getByRole('button', { name: 'Speak' })).toBeEnabled();
});

it('does not show a warning when persistence is available', () => {
  renderNotice(false);

  expect(screen.queryByRole('alert')).not.toBeInTheDocument();
  expect(screen.getByRole('button', { name: 'Speak' })).toBeEnabled();
});

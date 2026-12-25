import React from 'react';
import { render, screen } from '@testing-library/react';
import userEvent from '@testing-library/user-event';
import { IntlProvider, injectIntl } from 'react-intl';

import PublishBoardDialog from './PublishBoardDialog';

jest.mock(
  '../../../PremiumFeature',
  () =>
    ({ children }) =>
      children
);

const PublishBoardDialogWithIntl = injectIntl(PublishBoardDialog);
const board = { id: 'b1', name: 'Food', description: 'Meals', tiles: [] };

const renderDialog = () => {
  const calls = [];
  render(
    <IntlProvider locale="en">
      <PublishBoardDialogWithIntl
        open
        board={board}
        onUpdateBoard={async (...args) => calls.push(['update', ...args])}
        onPublish={async (...args) => calls.push(['publish', ...args])}
        onClose={jest.fn()}
      />
    </IntlProvider>
  );
  return calls;
};

describe('PublishBoardDialog', () => {
  it('saves a new description before publishing', async () => {
    const user = userEvent.setup();
    const calls = renderDialog();

    await user.type(screen.getByRole('textbox'), ' and snacks');
    await user.click(screen.getByRole('button', { name: 'Accept' }));

    expect(calls).toEqual([
      ['update', board, { description: 'Meals and snacks' }],
      ['publish', board]
    ]);
  });

  it('only publishes when the description is unchanged', async () => {
    const user = userEvent.setup();
    const calls = renderDialog();

    await user.click(screen.getByRole('button', { name: 'Accept' }));

    expect(calls).toEqual([['publish', board]]);
  });
});

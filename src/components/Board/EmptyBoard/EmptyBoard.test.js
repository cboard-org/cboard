import React from 'react';
import { render, screen } from '@testing-library/react';
import { IntlProvider } from 'react-intl';

import EmptyBoard from './EmptyBoard.component';

// src/__mocks__/react-intl.js replaces react-intl in every test.
jest.unmock('react-intl');

describe('EmptyBoard', () => {
  it('tells the user the board is empty', () => {
    render(
      <IntlProvider locale="en">
        <EmptyBoard />
      </IntlProvider>
    );

    expect(screen.getByText('This board is empty')).toBeInTheDocument();
  });
});

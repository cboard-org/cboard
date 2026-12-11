import React from 'react';
import { render } from '@testing-library/react';
import { IntlProvider } from 'react-intl';

import SelectedCounter from './SelectedCounter.component';

// src/__mocks__/react-intl.js replaces react-intl in every test.
jest.unmock('react-intl');

describe('SelectedCounter', () => {
  it('shows how many items are selected', () => {
    const { container } = render(
      <IntlProvider locale="en">
        <SelectedCounter count={3} />
      </IntlProvider>
    );

    // The number and the translated word sit in separate text nodes, so
    // match the whole rendered text rather than a single element.
    expect(container).toHaveTextContent(/^3 items$/);
  });

  it('shows zero items when no count is given', () => {
    const { container } = render(
      <IntlProvider locale="en">
        <SelectedCounter />
      </IntlProvider>
    );

    expect(container).toHaveTextContent(/^0 items$/);
  });
});

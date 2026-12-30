import React from 'react';
import { fireEvent, render, screen, within } from '@testing-library/react';
import { IntlProvider, injectIntl } from 'react-intl';

import DefaultBoardsGallery from './DefaultBoardsGallery';

const Gallery = injectIntl(DefaultBoardsGallery);

describe('DefaultBoardsGallery', () => {
  it.each([
    ['advanced', 'Cboard Classic Home', /^Fluent board with folders/],
    ['picSeePal', 'Universal Core 11x6', /^Fixed board with core vocabulary/]
  ])('shows the %s set and selects it by its key', (key, name, description) => {
    const onOptionClick = rs.fn();
    render(
      <IntlProvider locale="en">
        <Gallery onOptionClick={onOptionClick} />
      </IntlProvider>
    );

    const title = screen.getByText(name);
    expect(
      within(title.parentElement).getByText(description)
    ).toBeInTheDocument();
    fireEvent.click(title);
    expect(onOptionClick).toHaveBeenCalledWith(key);
  });
});

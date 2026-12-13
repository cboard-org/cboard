import React from 'react';
import { render, screen } from '@testing-library/react';
import userEvent from '@testing-library/user-event';
import { IntlProvider } from 'react-intl';

import ColorSelect from './ColorSelect';

// src/__mocks__/react-intl.js replaces react-intl in every test.
jest.unmock('react-intl');

function renderColorSelect(props) {
  render(
    <IntlProvider locale="en">
      <ColorSelect
        selectedColor="#bbdefb"
        defaultColor="#bbdefb"
        onChange={jest.fn()}
        {...props}
      />
    </IntlProvider>
  );
}

describe('ColorSelect', () => {
  it('checks the selected color', () => {
    renderColorSelect({ selectedColor: '#fff176' });

    expect(screen.getByDisplayValue('#fff176')).toBeChecked();
    expect(screen.getByDisplayValue('#bbdefb')).not.toBeChecked();
  });

  it('fills each swatch with its color', () => {
    renderColorSelect();

    // The swatch is a decorative SVG next to its radio input.
    ['#fff176', '#4CAF50'].forEach((color) => {
      const swatch = screen
        .getByDisplayValue(color)
        .parentElement.querySelector('circle');
      expect(swatch).toHaveAttribute('fill', color);
    });
  });

  it('calls onChange with the color the user picks', async () => {
    const user = userEvent.setup();
    const onChange = jest.fn();
    renderColorSelect({ onChange });

    await user.click(screen.getByDisplayValue('#4CAF50'));

    expect(onChange).toHaveBeenCalledWith({ target: { value: '#4CAF50' } });
  });

  it('resets to the default color when the selection is cleared', async () => {
    const user = userEvent.setup();
    const onChange = jest.fn();
    renderColorSelect({ selectedColor: '#fff176', onChange });

    await user.click(screen.getByRole('button', { name: 'Clear selection' }));

    expect(onChange).toHaveBeenCalledWith({ target: { value: '#bbdefb' } });
  });

  it('hides the clear button while the default color is selected', () => {
    renderColorSelect();

    expect(
      screen.queryByRole('button', { name: 'Clear selection' })
    ).not.toBeInTheDocument();
  });
});

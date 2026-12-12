import React from 'react';
import { render, screen } from '@testing-library/react';
import userEvent from '@testing-library/user-event';
import { IntlProvider } from 'react-intl';

import HairColorSelect from './HairColorSelect';

// src/__mocks__/react-intl.js replaces react-intl in every test.
jest.unmock('react-intl');

function renderHairColorSelect(props) {
  render(
    <IntlProvider locale="en">
      <HairColorSelect selectedColor="brown" onChange={jest.fn()} {...props} />
    </IntlProvider>
  );
}

describe('HairColorSelect', () => {
  it('checks the selected option', () => {
    renderHairColorSelect();

    expect(screen.getByDisplayValue('brown')).toBeChecked();
    expect(screen.getByDisplayValue('red')).not.toBeChecked();
  });

  it('calls onChange with the option the user picks', async () => {
    const user = userEvent.setup();
    const onChange = jest.fn();
    renderHairColorSelect({ onChange });

    await user.click(screen.getByDisplayValue('red'));

    expect(onChange).toHaveBeenCalledTimes(1);
    expect(onChange.mock.calls[0][0].target.value).toBe('red');
  });

  it('disables its button when disabled', () => {
    renderHairColorSelect({ disabled: true });

    expect(screen.getByRole('button')).toBeDisabled();
  });
});

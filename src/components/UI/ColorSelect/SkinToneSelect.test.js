import React from 'react';
import { render, screen } from '@testing-library/react';
import userEvent from '@testing-library/user-event';
import { IntlProvider } from 'react-intl';

import SkinToneSelect from './SkinToneSelect';

// src/__mocks__/react-intl.js replaces react-intl in every test.
jest.unmock('react-intl');

function renderSkinToneSelect(props) {
  render(
    <IntlProvider locale="en">
      <SkinToneSelect selectedColor="black" onChange={jest.fn()} {...props} />
    </IntlProvider>
  );
}

describe('SkinToneSelect', () => {
  it('checks the selected option', () => {
    renderSkinToneSelect();

    expect(screen.getByDisplayValue('black')).toBeChecked();
    expect(screen.getByDisplayValue('aztec')).not.toBeChecked();
  });

  it('calls onChange with the option the user picks', async () => {
    const user = userEvent.setup();
    const onChange = jest.fn();
    renderSkinToneSelect({ onChange });

    await user.click(screen.getByDisplayValue('aztec'));

    expect(onChange).toHaveBeenCalledTimes(1);
    expect(onChange.mock.calls[0][0].target.value).toBe('aztec');
  });

  it('disables its button when disabled', () => {
    renderSkinToneSelect({ disabled: true });

    expect(screen.getByRole('button')).toBeDisabled();
  });
});

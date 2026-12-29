import React from 'react';
import { render, screen, within } from '@testing-library/react';
import userEvent from '@testing-library/user-event';
import { IntlProvider, injectIntl } from 'react-intl';

import Display from './Display.component';
import {
  DISPLAY_SIZE_STANDARD,
  DISPLAY_SIZE_LARGE,
  LABEL_POSITION_BELOW,
  LABEL_POSITION_HIDDEN
} from './Display.constants';

const DisplayWithIntl = injectIntl(Display);

const DISPLAY_SETTINGS = {
  uiSize: DISPLAY_SIZE_STANDARD,
  fontFamily: 'Montserrat',
  fontSize: DISPLAY_SIZE_STANDARD,
  hideOutputActive: false,
  increaseOutputButtons: false,
  labelPosition: LABEL_POSITION_BELOW,
  darkThemeActive: false
};

function renderDisplay(displaySettings) {
  const callbacks = {
    updateDisplaySettings: rs.fn(),
    onClose: rs.fn()
  };
  render(
    <IntlProvider locale="en">
      <DisplayWithIntl
        displaySettings={{ ...DISPLAY_SETTINGS, ...displaySettings }}
        {...callbacks}
      />
    </IntlProvider>
  );
  return callbacks;
}

// The selects and switches are named by a sibling list item text, not a
// <label>. Find the list row by its text and take its control.
function getRow(label) {
  return within(screen.getByText(label).closest('li'));
}

function getSelect(label) {
  return getRow(label).getByRole('button');
}

function getSwitch(label) {
  return getRow(label).getByRole('checkbox');
}

async function choose(user, label, option) {
  await user.click(getSelect(label));
  await user.click(screen.getByRole('option', { name: option }));
}

async function save(user) {
  await user.click(screen.getByRole('button', { name: 'Save' }));
}

describe('Display', () => {
  it('shows the current settings from props', () => {
    renderDisplay({
      uiSize: DISPLAY_SIZE_LARGE,
      fontFamily: 'Oswald',
      labelPosition: LABEL_POSITION_HIDDEN,
      hideOutputActive: true,
      increaseOutputButtons: true,
      darkThemeActive: true
    });

    expect(getSelect('UI Size')).toHaveTextContent('Large');
    expect(getSelect('Font family')).toHaveTextContent('Oswald');
    expect(getSelect('Font Size')).toHaveTextContent('Standard');
    expect(getSelect('Label Position')).toHaveTextContent('Hidden');
    expect(getSwitch('Hide the output bar')).toBeChecked();
    expect(
      getSwitch('Increase the size of action buttons on the output bar')
    ).toBeChecked();
    expect(getSwitch('Enable dark theme')).toBeChecked();
  });

  it('falls back to the default font for an unknown font', () => {
    renderDisplay({ fontFamily: 'Comic Sans' });

    expect(getSelect('Font family')).toHaveTextContent('Montserrat');
  });

  it('saves the changed settings and closes', async () => {
    const user = userEvent.setup();
    const { updateDisplaySettings, onClose } = renderDisplay();

    await choose(user, 'UI Size', 'Extra Large');
    await choose(user, 'Font family', 'Roboto');
    await choose(user, 'Font Size', 'Large');
    await choose(user, 'Label Position', 'Above');
    await user.click(getSwitch('Hide the output bar'));
    await user.click(
      getSwitch('Increase the size of action buttons on the output bar')
    );
    await user.click(getSwitch('Enable dark theme'));

    expect(getSelect('UI Size')).toHaveTextContent('Extra Large');
    expect(updateDisplaySettings).not.toHaveBeenCalled();

    await save(user);

    expect(updateDisplaySettings).toHaveBeenCalledTimes(1);
    expect(updateDisplaySettings).toHaveBeenCalledWith({
      uiSize: 'ExtraLarge',
      fontFamily: 'Roboto',
      fontSize: 'Large',
      labelPosition: 'Above',
      hideOutputActive: true,
      increaseOutputButtons: true,
      darkThemeActive: true
    });
    expect(onClose).toHaveBeenCalledTimes(1);
  });

  it('toggles a switch with the Enter key', async () => {
    const user = userEvent.setup();
    renderDisplay();

    const hideOutput = getSwitch('Hide the output bar');
    hideOutput.focus();
    await user.keyboard('{Enter}');
    expect(hideOutput).toBeChecked();

    await user.keyboard('{Enter}');
    expect(hideOutput).not.toBeChecked();
  });

  it('calls onClose without saving when going back', async () => {
    const user = userEvent.setup();
    const { updateDisplaySettings, onClose } = renderDisplay();

    await user.click(screen.getByRole('button', { name: 'Go back' }));

    expect(onClose).toHaveBeenCalledTimes(1);
    expect(updateDisplaySettings).not.toHaveBeenCalled();
  });
});

import React from 'react';
import { render, screen, within } from '@testing-library/react';
import userEvent from '@testing-library/user-event';
import { IntlProvider } from 'react-intl';

import Navigation from './Navigation.component';
import {
  NAVIGATION_BUTTONS_STYLE_SIDES,
  NAVIGATION_BUTTONS_STYLE_TOP
} from './Navigation.constants';

// Both are Redux containers; they are not what this screen's tests are about.
rs.mock('../../UI/ResetToursItem', () => () => null);
rs.mock(
  '../../PremiumFeature',
  () =>
    ({ children }) =>
      children
);

const NAVIGATION_SETTINGS = {
  active: false,
  shareShowActive: false,
  caBackButtonActive: false,
  bigScrollButtonsActive: false,
  navigationButtonsStyle: NAVIGATION_BUTTONS_STYLE_SIDES,
  quickUnlockActive: false,
  removeOutputActive: false,
  vocalizeFolders: false,
  quietBuilderMode: false,
  pinLockEnabled: false,
  pinCode: ''
};

const SWITCH_LABELS = [
  'Enable context aware back button',
  'Enable big scroll buttons',
  'Show the share phrase button',
  'Remove symbols from the output bar',
  'Enable quick settings unlock',
  'Enable PIN lock',
  'Enable folder vocalization',
  'Enable Quiet Builder mode',
  'Use the Live Mode',
  'Use the Improve Phrase'
];

const ALL_ON = {
  caBackButtonActive: true,
  bigScrollButtonsActive: true,
  shareShowActive: true,
  removeOutputActive: true,
  quickUnlockActive: true,
  pinLockEnabled: true,
  vocalizeFolders: true,
  quietBuilderMode: true,
  liveMode: true,
  improvePhraseActive: true
};

function renderNavigation({ navigationSettings, ...props } = {}) {
  const callbacks = {
    updateNavigationSettings: rs.fn(),
    changeLiveMode: rs.fn(),
    onClose: rs.fn()
  };
  render(
    <IntlProvider locale="en">
      <Navigation
        navigationSettings={{ ...NAVIGATION_SETTINGS, ...navigationSettings }}
        {...callbacks}
        {...props}
      />
    </IntlProvider>
  );
  return callbacks;
}

// The switches have no accessible name: their label is a sibling list item
// text, not a <label>. Find the list row by its text and take its checkbox.
// closest('li') rather than getAllByRole('listitem'): querying every row by
// role made the toggle test exceed CI's 5 s timeout on this long screen.
function getSwitch(label) {
  return within(screen.getByText(label).closest('li')).getByRole('checkbox');
}

function getPinInput() {
  return screen.getByPlaceholderText('****');
}

async function save(user) {
  await user.click(screen.getByRole('button', { name: 'Save' }));
}

describe('Navigation', () => {
  it('shows the settings from props', () => {
    renderNavigation({ navigationSettings: ALL_ON });

    expect(
      screen.getByRole('heading', { name: 'Navigation & Buttons' })
    ).toBeInTheDocument();
    for (const label of SWITCH_LABELS) {
      expect(getSwitch(label)).toBeChecked();
    }
  });

  it('shows switches as off when the settings are off', () => {
    renderNavigation();

    for (const label of SWITCH_LABELS) {
      expect(getSwitch(label)).not.toBeChecked();
    }
  });

  it('turns switches off and saves them as off', async () => {
    const user = userEvent.setup();
    const { updateNavigationSettings } = renderNavigation({
      navigationSettings: ALL_ON
    });

    const labels = [
      'Remove symbols from the output bar',
      'Enable folder vocalization',
      'Enable Quiet Builder mode'
    ];
    for (const label of labels) {
      await user.click(getSwitch(label));
      expect(getSwitch(label)).not.toBeChecked();
    }
    await save(user);

    expect(updateNavigationSettings).toHaveBeenCalledWith(
      expect.objectContaining({
        removeOutputActive: false,
        vocalizeFolders: false,
        quietBuilderMode: false
      })
    );
  });

  it('toggles switches and saves the new settings', async () => {
    const user = userEvent.setup();
    const { updateNavigationSettings, onClose } = renderNavigation();

    const labels = [
      'Enable context aware back button',
      'Enable big scroll buttons',
      'Show the share phrase button',
      'Remove symbols from the output bar',
      'Enable folder vocalization',
      'Enable Quiet Builder mode',
      'Use the Improve Phrase'
    ];
    for (const label of labels) {
      await user.click(getSwitch(label));
    }
    expect(updateNavigationSettings).not.toHaveBeenCalled();

    await save(user);

    expect(updateNavigationSettings).toHaveBeenCalledTimes(1);
    expect(updateNavigationSettings).toHaveBeenCalledWith(
      expect.objectContaining({
        caBackButtonActive: true,
        bigScrollButtonsActive: true,
        shareShowActive: true,
        removeOutputActive: true,
        vocalizeFolders: true,
        quietBuilderMode: true,
        improvePhraseActive: true
      })
    );
    expect(updateNavigationSettings.mock.calls[0][0]).not.toHaveProperty(
      'pinCodeVisible'
    );
    expect(onClose).toHaveBeenCalledTimes(1);
  });

  it('calls onClose without saving when going back', async () => {
    const user = userEvent.setup();
    const { updateNavigationSettings, onClose } = renderNavigation();

    await user.click(screen.getByRole('button', { name: 'Go back' }));

    expect(onClose).toHaveBeenCalledTimes(1);
    expect(updateNavigationSettings).not.toHaveBeenCalled();
  });

  it.each(['Enable context aware back button', 'Enable big scroll buttons'])(
    'enables the buttons style select once "%s" is on',
    async (label) => {
      const user = userEvent.setup();
      const { updateNavigationSettings } = renderNavigation();

      const select = screen.getByRole('button', { name: /On the sides/ });
      expect(select).toHaveAttribute('aria-disabled', 'true');

      await user.click(getSwitch(label));
      expect(select).not.toHaveAttribute('aria-disabled');

      await user.click(select);
      await user.click(screen.getByRole('option', { name: 'On top' }));
      await save(user);

      expect(updateNavigationSettings).toHaveBeenCalledWith(
        expect.objectContaining({
          navigationButtonsStyle: NAVIGATION_BUTTONS_STYLE_TOP
        })
      );
    }
  );

  describe('PIN lock', () => {
    it('keeps the PIN field disabled until PIN lock is on', async () => {
      const user = userEvent.setup();
      renderNavigation();

      expect(getPinInput()).toBeDisabled();

      await user.click(getSwitch('Enable PIN lock'));

      expect(getPinInput()).toBeEnabled();
    });

    it('disables PIN lock while quick unlock is on', async () => {
      const user = userEvent.setup();
      renderNavigation({ navigationSettings: { pinLockEnabled: true } });

      await user.click(getSwitch('Enable quick settings unlock'));

      expect(getSwitch('Enable PIN lock')).toBeDisabled();
      expect(getPinInput()).toBeDisabled();
    });

    // The input's maxLength also stops typing past four characters, so this
    // cannot tell that apart from the component's own truncation.
    it('keeps only digits, at most four, and saves a valid PIN', async () => {
      const user = userEvent.setup();
      const { updateNavigationSettings } = renderNavigation({
        navigationSettings: { pinLockEnabled: true }
      });

      await user.type(getPinInput(), '1a2b345');

      expect(getPinInput()).toHaveValue('1234');
      expect(
        screen.queryByText('PIN must be exactly 4 digits')
      ).not.toBeInTheDocument();

      await save(user);

      expect(updateNavigationSettings).toHaveBeenCalledWith(
        expect.objectContaining({ pinLockEnabled: true, pinCode: '1234' })
      );
    });

    it('warns about a short PIN and saves PIN lock as off', async () => {
      const user = userEvent.setup();
      const { updateNavigationSettings } = renderNavigation({
        navigationSettings: { pinLockEnabled: true }
      });

      await user.type(getPinInput(), '12');

      expect(
        screen.getByText('PIN must be exactly 4 digits')
      ).toBeInTheDocument();
      expect(getPinInput()).toHaveAttribute('aria-invalid', 'true');

      await save(user);

      expect(updateNavigationSettings).toHaveBeenCalledWith(
        expect.objectContaining({ pinLockEnabled: false, pinCode: '12' })
      );
    });

    it('saves PIN lock as off when it is turned off, even with a valid PIN', async () => {
      const user = userEvent.setup();
      const { updateNavigationSettings } = renderNavigation({
        navigationSettings: { pinLockEnabled: true, pinCode: '1234' }
      });

      await user.click(getSwitch('Enable PIN lock'));
      await save(user);

      expect(updateNavigationSettings).toHaveBeenCalledWith(
        expect.objectContaining({ pinLockEnabled: false })
      );
    });

    it('shows and hides the PIN', async () => {
      const user = userEvent.setup();
      renderNavigation({
        navigationSettings: { pinLockEnabled: true, pinCode: '1234' }
      });
      const toggle = screen.getByRole('button', {
        name: 'Toggle PIN visibility'
      });

      // A masked input has no accessible role, so check its type.
      expect(getPinInput()).toHaveAttribute('type', 'password');

      await user.click(toggle);
      expect(getPinInput()).toHaveAttribute('type', 'text');

      await user.click(toggle);
      expect(getPinInput()).toHaveAttribute('type', 'password');
    });
  });

  describe('vibration', () => {
    const label = 'Vibrate when a tile is pressed';

    afterEach(() => {
      delete navigator.vibrate;
    });

    it('is off for settings saved before it existed, and can be turned on', async () => {
      navigator.vibrate = rs.fn();
      const user = userEvent.setup();
      const { updateNavigationSettings } = renderNavigation();
      const vibrationSwitch = screen.getByRole('checkbox', { name: label });

      expect(vibrationSwitch).not.toBeChecked();
      await user.click(vibrationSwitch);
      await save(user);

      expect(updateNavigationSettings).toHaveBeenCalledWith(
        expect.objectContaining({ vibrateOnTilePress: true })
      );
    });

    it('is disabled where vibration is unavailable, but keeps the saved value', async () => {
      const user = userEvent.setup();
      const { updateNavigationSettings } = renderNavigation({
        navigationSettings: { vibrateOnTilePress: true }
      });

      expect(screen.getByRole('checkbox', { name: label })).toBeDisabled();
      expect(
        screen.getByText('Vibration is not available on this device or browser')
      ).toBeInTheDocument();
      await save(user);

      expect(updateNavigationSettings).toHaveBeenCalledWith(
        expect.objectContaining({ vibrateOnTilePress: true })
      );
    });
  });

  describe('live mode', () => {
    it('leaves live mode when saving with the switch off', async () => {
      const user = userEvent.setup();
      const { changeLiveMode, updateNavigationSettings } = renderNavigation({
        isLiveMode: true
      });

      await save(user);

      expect(changeLiveMode).toHaveBeenCalledTimes(1);
      expect(updateNavigationSettings).toHaveBeenCalledTimes(1);
    });

    it('leaves live mode alone when saving outside live mode', async () => {
      const user = userEvent.setup();
      const { changeLiveMode, updateNavigationSettings } = renderNavigation({
        isLiveMode: false
      });

      await save(user);

      expect(changeLiveMode).not.toHaveBeenCalled();
      expect(updateNavigationSettings).toHaveBeenCalledTimes(1);
    });

    it('stays in live mode when saving with the switch on', async () => {
      const user = userEvent.setup();
      const { changeLiveMode, updateNavigationSettings } = renderNavigation({
        isLiveMode: true
      });

      await user.click(getSwitch('Use the Live Mode'));
      await save(user);

      expect(changeLiveMode).not.toHaveBeenCalled();
      expect(updateNavigationSettings).toHaveBeenCalledWith(
        expect.objectContaining({ liveMode: true })
      );
    });
  });
});

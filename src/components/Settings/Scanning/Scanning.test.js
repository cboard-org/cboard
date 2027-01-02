import React from 'react';
import { render, screen } from '@testing-library/react';
import userEvent from '@testing-library/user-event';
import { IntlProvider } from 'react-intl';

import Scanning from './Scanning.component';
import messages from './Scanning.messages';

const scanningSettings = {
  active: false,
  delay: 2000,
  strategy: 'automatic'
};

const gazeSwitchSettings = {
  active: false,
  blinkThreshold: 0.5,
  dwellMs: 500,
  cooldownMs: 900,
  showPreview: false
};

function renderScanning(props, translations) {
  const handlers = {
    onClose: rs.fn(),
    updateScannerSettings: rs.fn(),
    updateGazeSwitchSettings: rs.fn()
  };
  render(
    <IntlProvider locale="en" messages={translations}>
      <Scanning
        scanningSettings={scanningSettings}
        gazeSwitchSettings={gazeSwitchSettings}
        {...handlers}
        {...props}
      />
    </IntlProvider>
  );
  return { ...handlers, ...props };
}

function switchFor(rowLabel) {
  return screen.getByRole('checkbox', { name: rowLabel });
}

function selectFor(rowLabel) {
  return screen.getByRole('button', { name: new RegExp('^' + rowLabel) });
}

async function choose(user, rowLabel, option) {
  await user.click(selectFor(rowLabel));
  await user.click(screen.getByRole('option', { name: option }));
}

describe('Scanning', () => {
  it('names each checkbox using the translated visible label', () => {
    renderScanning(
      {},
      {
        [messages.enable.id]: 'Activar',
        [messages.eyeControlEnable.id]: 'Seleccionar con un parpadeo',
        [messages.eyeControlShowPreview.id]: 'Mostrar vista previa'
      }
    );

    expect(switchFor('Activar')).toBeEnabled();
    expect(switchFor('Seleccionar con un parpadeo')).toBeDisabled();
    expect(switchFor('Mostrar vista previa')).toBeDisabled();
  });

  it('shows the saved scanning settings', () => {
    renderScanning({
      scanningSettings: { active: true, delay: 750, strategy: 'manual' }
    });

    expect(
      screen.getByRole('heading', { name: 'Scanning' })
    ).toBeInTheDocument();
    expect(
      screen.getByRole('heading', { name: 'Eye control', level: 2 })
    ).toBeInTheDocument();
    expect(switchFor('Use scanning')).toBeChecked();
    expect(
      screen.getByText('Start highlighting items when you save.')
    ).toBeInTheDocument();
    expect(selectFor('Time per item')).toHaveTextContent('0.75 seconds');
    expect(selectFor('Scan method')).toHaveTextContent('Manual');
    expect(
      screen.getByText('Press Space to move and Enter to select.')
    ).toBeInTheDocument();
    expect(
      screen.getByText('Press Escape four times to stop scanning.')
    ).toBeInTheDocument();
  });

  it('saves scanning as enabled after the switch is turned on, keeping delay and method', async () => {
    const user = userEvent.setup();
    const { updateScannerSettings } = renderScanning();

    expect(switchFor('Use scanning')).not.toBeChecked();
    await user.click(switchFor('Use scanning'));
    expect(switchFor('Use scanning')).toBeChecked();
    await user.click(screen.getByRole('button', { name: 'Save' }));

    expect(updateScannerSettings).toHaveBeenCalledTimes(1);
    expect(updateScannerSettings).toHaveBeenCalledWith({
      active: true,
      delay: 2000,
      strategy: 'automatic'
    });
  });

  it('saves the chosen time delay and scan method', async () => {
    const user = userEvent.setup();
    const { updateScannerSettings } = renderScanning();

    await choose(user, 'Time per item', '5 seconds');
    await choose(user, 'Scan method', 'Manual');

    expect(selectFor('Time per item')).toHaveTextContent('5 seconds');
    expect(selectFor('Scan method')).toHaveTextContent('Manual');

    await user.click(screen.getByRole('button', { name: 'Save' }));

    expect(updateScannerSettings).toHaveBeenCalledWith({
      active: false,
      delay: 5000,
      strategy: 'manual'
    });
  });

  it('explains the chosen scan method', async () => {
    const user = userEvent.setup();
    renderScanning();

    expect(
      screen.getByText('Press a key to select the highlighted item.')
    ).toBeInTheDocument();

    await choose(user, 'Scan method', 'Manual');

    expect(
      screen.getByText('Press Space to move and Enter to select.')
    ).toBeInTheDocument();
    expect(
      screen.queryByText('Press a key to select the highlighted item.')
    ).not.toBeInTheDocument();
  });

  it('keeps eye control disabled until scanning is enabled', async () => {
    const user = userEvent.setup();
    renderScanning();

    expect(switchFor('Select with a blink')).toBeDisabled();
    expect(
      screen.getByText('Turn on scanning first to use eye control.')
    ).toBeInTheDocument();

    await user.click(switchFor('Use scanning'));

    expect(switchFor('Select with a blink')).toBeEnabled();
    expect(
      screen.queryByText('Turn on scanning first to use eye control.')
    ).not.toBeInTheDocument();
  });

  it('keeps the blink options disabled until eye control is on', async () => {
    const user = userEvent.setup();
    renderScanning({ scanningSettings: { ...scanningSettings, active: true } });

    expect(selectFor('Blink duration')).toHaveAttribute(
      'aria-disabled',
      'true'
    );
    expect(selectFor('Sensitivity')).toHaveAttribute('aria-disabled', 'true');
    expect(switchFor('Show camera preview')).toBeDisabled();

    await user.click(switchFor('Select with a blink'));

    expect(selectFor('Blink duration')).not.toHaveAttribute('aria-disabled');
    expect(selectFor('Sensitivity')).not.toHaveAttribute('aria-disabled');
    expect(switchFor('Show camera preview')).toBeEnabled();
  });

  it('saves the chosen eye control settings', async () => {
    const user = userEvent.setup();
    const { updateGazeSwitchSettings } = renderScanning({
      scanningSettings: { ...scanningSettings, active: true }
    });

    await user.click(switchFor('Select with a blink'));
    await choose(user, 'Blink duration', '1000 ms');
    await choose(user, 'Sensitivity', 'High');
    await user.click(switchFor('Show camera preview'));

    expect(switchFor('Select with a blink')).toBeChecked();
    expect(selectFor('Blink duration')).toHaveTextContent('1000 ms');
    expect(selectFor('Sensitivity')).toHaveTextContent('High');
    expect(switchFor('Show camera preview')).toBeChecked();

    await user.click(screen.getByRole('button', { name: 'Save' }));

    expect(updateGazeSwitchSettings).toHaveBeenCalledTimes(1);
    expect(updateGazeSwitchSettings).toHaveBeenCalledWith({
      active: true,
      blinkThreshold: 0.35,
      dwellMs: 1000,
      cooldownMs: 900,
      showPreview: true
    });
  });

  it('turns eye control and its preview off when scanning is turned off', async () => {
    const user = userEvent.setup();
    const { updateScannerSettings, updateGazeSwitchSettings } = renderScanning({
      scanningSettings: { ...scanningSettings, active: true },
      gazeSwitchSettings: {
        ...gazeSwitchSettings,
        active: true,
        showPreview: true
      }
    });

    expect(switchFor('Select with a blink')).toBeChecked();
    expect(switchFor('Show camera preview')).toBeChecked();

    await user.click(switchFor('Use scanning'));

    expect(switchFor('Select with a blink')).not.toBeChecked();
    expect(switchFor('Show camera preview')).not.toBeChecked();

    await user.click(screen.getByRole('button', { name: 'Save' }));

    expect(updateScannerSettings).toHaveBeenCalledWith(
      expect.objectContaining({ active: false })
    );
    expect(updateGazeSwitchSettings).toHaveBeenCalledWith(
      expect.objectContaining({ active: false, showPreview: false })
    );
  });

  it('turns the camera preview off when eye control is turned off', async () => {
    const user = userEvent.setup();
    const { updateGazeSwitchSettings } = renderScanning({
      scanningSettings: { ...scanningSettings, active: true },
      gazeSwitchSettings: {
        ...gazeSwitchSettings,
        active: true,
        showPreview: true
      }
    });

    expect(switchFor('Show camera preview')).toBeChecked();

    await user.click(switchFor('Select with a blink'));

    expect(switchFor('Show camera preview')).not.toBeChecked();

    await user.click(screen.getByRole('button', { name: 'Save' }));

    expect(updateGazeSwitchSettings).toHaveBeenCalledWith(
      expect.objectContaining({ active: false, showPreview: false })
    );
  });

  it('saves scanning settings when no eye control callback is given', async () => {
    const user = userEvent.setup();
    const { updateScannerSettings, onClose } = renderScanning({
      updateGazeSwitchSettings: undefined
    });

    await user.click(screen.getByRole('button', { name: 'Save' }));

    expect(updateScannerSettings).toHaveBeenCalledTimes(1);
    expect(onClose).toHaveBeenCalledTimes(1);
  });

  it('closes without saving when the back button is clicked', async () => {
    const user = userEvent.setup();
    const { onClose, updateScannerSettings, updateGazeSwitchSettings } =
      renderScanning();

    await user.click(screen.getByRole('button', { name: 'Go back' }));

    expect(onClose).toHaveBeenCalledTimes(1);
    expect(updateScannerSettings).not.toHaveBeenCalled();
    expect(updateGazeSwitchSettings).not.toHaveBeenCalled();
  });
});

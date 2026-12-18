import React from 'react';
import { IntlProvider } from 'react-intl';
import { render, screen } from '@testing-library/react';
import userEvent from '@testing-library/user-event';

import NavigationButtons from './NavigationButtons.component';

function renderNavigationButtons(props, messages) {
  const callbacks = { previousBoard: jest.fn(), toRootBoard: jest.fn() };
  render(
    <IntlProvider locale="en" messages={messages}>
      <NavigationButtons active {...callbacks} {...props} />
    </IntlProvider>
  );
  return callbacks;
}

function getButtons() {
  return [
    screen.getByRole('button', { name: 'Root Board' }),
    screen.getByRole('button', { name: 'Go back' })
  ];
}

describe('NavigationButtons', () => {
  it('renders nothing when navigation buttons are turned off', () => {
    render(
      <IntlProvider locale="en">
        <NavigationButtons
          navHistory={['root', 'child', 'grandchild']}
          previousBoard={jest.fn()}
          toRootBoard={jest.fn()}
        />
      </IntlProvider>
    );

    expect(screen.queryByRole('button')).not.toBeInTheDocument();
  });

  it('shows no buttons on the root board', () => {
    renderNavigationButtons({ navHistory: ['root'] });

    expect(screen.queryByRole('button')).not.toBeInTheDocument();
  });

  it('shows only the back button with localized accessible label one board deep', async () => {
    const user = userEvent.setup();
    const { previousBoard, toRootBoard } = renderNavigationButtons({
      navHistory: ['root', 'child']
    });

    expect(screen.getAllByRole('button')).toHaveLength(1);
    const backButton = screen.getByRole('button', { name: 'Go back' });

    await user.click(backButton);
    expect(previousBoard).toHaveBeenCalledTimes(1);
    expect(toRootBoard).not.toHaveBeenCalled();
  });

  it('goes to the root board or back one board two or more boards deep', async () => {
    const user = userEvent.setup();
    const { previousBoard, toRootBoard } = renderNavigationButtons({
      navHistory: ['root', 'child', 'grandchild']
    });

    const [rootButton, backButton] = getButtons();

    await user.click(rootButton);
    expect(toRootBoard).toHaveBeenCalledTimes(1);
    expect(previousBoard).not.toHaveBeenCalled();

    await user.click(backButton);
    expect(previousBoard).toHaveBeenCalledTimes(1);
  });

  it('localizes aria-labels from IntlProvider messages', () => {
    renderNavigationButtons(
      { navHistory: ['root', 'child', 'grandchild'] },
      {
        'cboard.components.CommunicatorDialog.rootBoard': 'Tablero raíz',
        'cboard.components.BackButton.back': 'Volver'
      }
    );

    expect(
      screen.getByRole('button', { name: 'Tablero raíz' })
    ).toBeInTheDocument();
    expect(screen.getByRole('button', { name: 'Volver' })).toBeInTheDocument();
  });

  describe('on the sides of the board', () => {
    it('always shows both buttons, greyed out on the root board', () => {
      renderNavigationButtons({
        navHistory: ['root'],
        isNavigationButtonsOnTheSide: true
      });

      const [rootButton, backButton] = getButtons();
      // The greyed-out look is a class on the wrapper, not a disabled
      // attribute, so there is no accessible state to query.
      expect(rootButton.parentElement).toHaveClass('disable');
      expect(backButton.parentElement).toHaveClass('disable');
    });

    it('greys out only the root button one board deep', () => {
      renderNavigationButtons({
        navHistory: ['root', 'child'],
        isNavigationButtonsOnTheSide: true
      });

      const [rootButton, backButton] = getButtons();
      expect(rootButton.parentElement).toHaveClass('disable');
      expect(backButton.parentElement).not.toHaveClass('disable');
    });

    it('greys out neither button two boards deep', () => {
      renderNavigationButtons({
        navHistory: ['root', 'child', 'grandchild'],
        isNavigationButtonsOnTheSide: true
      });

      const [rootButton, backButton] = getButtons();
      expect(rootButton.parentElement).not.toHaveClass('disable');
      expect(backButton.parentElement).not.toHaveClass('disable');
    });

    it('greys out both buttons while the board is saving', () => {
      renderNavigationButtons({
        navHistory: ['root', 'child', 'grandchild'],
        isNavigationButtonsOnTheSide: true,
        isSaving: true
      });

      const [rootButton, backButton] = getButtons();
      expect(rootButton.parentElement).toHaveClass('disable');
      expect(backButton.parentElement).toHaveClass('disable');
    });
  });
});

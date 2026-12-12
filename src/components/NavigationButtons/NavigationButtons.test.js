import React from 'react';
import { render, screen } from '@testing-library/react';
import userEvent from '@testing-library/user-event';

import NavigationButtons from './NavigationButtons.component';

function renderNavigationButtons(props) {
  const callbacks = { previousBoard: jest.fn(), toRootBoard: jest.fn() };
  render(<NavigationButtons active {...callbacks} {...props} />);
  return callbacks;
}

// The buttons hold only an icon and have no accessible name, so they are
// told apart by order: "to root board" comes before "previous board".
function getButtons() {
  return screen.getAllByRole('button');
}

describe('NavigationButtons', () => {
  it('renders nothing when navigation buttons are turned off', () => {
    render(
      <NavigationButtons
        navHistory={['root', 'child', 'grandchild']}
        previousBoard={jest.fn()}
        toRootBoard={jest.fn()}
      />
    );

    expect(screen.queryByRole('button')).not.toBeInTheDocument();
  });

  it('shows no buttons on the root board', () => {
    renderNavigationButtons({ navHistory: ['root'] });

    expect(screen.queryByRole('button')).not.toBeInTheDocument();
  });

  it('shows only the back button one board deep', async () => {
    const user = userEvent.setup();
    const { previousBoard, toRootBoard } = renderNavigationButtons({
      navHistory: ['root', 'child']
    });

    expect(getButtons()).toHaveLength(1);

    await user.click(screen.getByRole('button'));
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

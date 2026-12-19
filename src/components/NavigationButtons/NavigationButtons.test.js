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
    it('always shows both buttons, greyed out and disabled on the root board', () => {
      renderNavigationButtons({
        navHistory: ['root'],
        isNavigationButtonsOnTheSide: true
      });

      const [rootButton, backButton] = getButtons();
      expect(rootButton.parentElement).toHaveClass('disable');
      expect(backButton.parentElement).toHaveClass('disable');
      expect(rootButton).toBeDisabled();
      expect(backButton).toBeDisabled();
    });

    it('greys out and disables only the root button one board deep', () => {
      renderNavigationButtons({
        navHistory: ['root', 'child'],
        isNavigationButtonsOnTheSide: true
      });

      const [rootButton, backButton] = getButtons();
      expect(rootButton.parentElement).toHaveClass('disable');
      expect(backButton.parentElement).not.toHaveClass('disable');
      expect(rootButton).toBeDisabled();
      expect(backButton).not.toBeDisabled();
    });

    it('greys out and disables neither button two boards deep', () => {
      renderNavigationButtons({
        navHistory: ['root', 'child', 'grandchild'],
        isNavigationButtonsOnTheSide: true
      });

      const [rootButton, backButton] = getButtons();
      expect(rootButton.parentElement).not.toHaveClass('disable');
      expect(backButton.parentElement).not.toHaveClass('disable');
      expect(rootButton).not.toBeDisabled();
      expect(backButton).not.toBeDisabled();
    });

    it('greys out and disables both buttons while the board is saving', () => {
      renderNavigationButtons({
        navHistory: ['root', 'child', 'grandchild'],
        isNavigationButtonsOnTheSide: true,
        isSaving: true
      });

      const [rootButton, backButton] = getButtons();
      expect(rootButton.parentElement).toHaveClass('disable');
      expect(backButton.parentElement).toHaveClass('disable');
      expect(rootButton).toBeDisabled();
      expect(backButton).toBeDisabled();
    });

    it('skips disabled buttons when tabbing', async () => {
      const user = userEvent.setup();
      const { rerender } = render(
        <>
          <NavigationButtons
            active
            navHistory={['root']}
            previousBoard={jest.fn()}
            toRootBoard={jest.fn()}
            isNavigationButtonsOnTheSide
          />
          <button type="button">After</button>
        </>
      );

      await user.tab();
      expect(screen.getByRole('button', { name: 'After' })).toHaveFocus();

      rerender(
        <>
          <NavigationButtons
            active
            navHistory={['root', 'child']}
            previousBoard={jest.fn()}
            toRootBoard={jest.fn()}
            isNavigationButtonsOnTheSide
          />
          <button type="button">After</button>
        </>
      );

      const [, backButton] = getButtons();
      screen.getByRole('button', { name: 'After' }).blur();
      await user.tab();
      expect(backButton).toHaveFocus();
    });

    it('ignores Enter and Space on disabled buttons', async () => {
      const user = userEvent.setup();
      const { previousBoard, toRootBoard } = renderNavigationButtons({
        navHistory: ['root', 'child', 'grandchild'],
        isNavigationButtonsOnTheSide: true,
        isSaving: true
      });

      const [rootButton, backButton] = getButtons();

      rootButton.focus();
      await user.keyboard('{Enter}');
      await user.keyboard(' ');
      backButton.focus();
      await user.keyboard('{Enter}');
      await user.keyboard(' ');

      expect(toRootBoard).not.toHaveBeenCalled();
      expect(previousBoard).not.toHaveBeenCalled();
    });

    it('activates enabled buttons with Enter and Space', async () => {
      const user = userEvent.setup();
      const { previousBoard, toRootBoard } = renderNavigationButtons({
        navHistory: ['root', 'child', 'grandchild'],
        isNavigationButtonsOnTheSide: true
      });

      const [rootButton, backButton] = getButtons();

      await user.tab();
      expect(rootButton).toHaveFocus();
      await user.keyboard('{Enter}');
      expect(toRootBoard).toHaveBeenCalledTimes(1);

      await user.tab();
      expect(backButton).toHaveFocus();
      await user.keyboard(' ');
      expect(previousBoard).toHaveBeenCalledTimes(1);
    });

    it('does not activate when saving starts while Space is held', async () => {
      const user = userEvent.setup();
      const previousBoard = jest.fn();
      const toRootBoard = jest.fn();
      const { rerender } = render(
        <NavigationButtons
          active
          navHistory={['root', 'child', 'grandchild']}
          previousBoard={previousBoard}
          toRootBoard={toRootBoard}
          isNavigationButtonsOnTheSide
          isSaving={false}
        />
      );

      const [rootButton] = getButtons();
      await user.tab();
      expect(rootButton).toHaveFocus();

      await user.keyboard('{ >}');
      expect(toRootBoard).not.toHaveBeenCalled();

      rerender(
        <NavigationButtons
          active
          navHistory={['root', 'child', 'grandchild']}
          previousBoard={previousBoard}
          toRootBoard={toRootBoard}
          isNavigationButtonsOnTheSide
          isSaving
        />
      );

      await user.keyboard('{/ }');
      expect(toRootBoard).not.toHaveBeenCalled();
      expect(previousBoard).not.toHaveBeenCalled();
      expect(rootButton).toBeDisabled();
    });
  });
});

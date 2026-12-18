import fs from 'fs';
import path from 'path';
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

  describe('side button contrast (WCAG 1.4.11)', () => {
    // jsdom does not compute styles from the imported CSS, so read the rules
    // directly. Translucent colours are composited over the white board,
    // which is the lightest backdrop and so the worst case.
    function parseColour(value) {
      const hex = value.match(/^#([0-9a-f]{6})$/i);
      if (hex) {
        const n = parseInt(hex[1], 16);
        return [(n >> 16) & 255, (n >> 8) & 255, n & 255, 1];
      }
      const rgba = value.match(/^rgba?\(([^)]+)\)$/);
      if (rgba) {
        const [r, g, b, a = 1] = rgba[1].split(',').map(Number);
        return [r, g, b, a];
      }
      throw new Error(`Unsupported colour: ${value}`);
    }

    function luminance([r, g, b]) {
      const lin = (c) => {
        const s = c / 255;
        return s <= 0.03928 ? s / 12.92 : ((s + 0.055) / 1.055) ** 2.4;
      };
      return 0.2126 * lin(r) + 0.7152 * lin(g) + 0.0722 * lin(b);
    }

    // Contrast of the white icon against the background set by `selector`.
    function iconContrast(selector) {
      const css = fs.readFileSync(
        path.join(__dirname, 'NavigationButtons.css'),
        'utf8'
      );
      const escaped = selector.replace(/\./g, '\\.');
      const rule = css.match(
        new RegExp(`${escaped}\\s*\\{[^}]*?background(?:-color)?:\\s*([^;]+);`)
      );
      const [r, g, b, a] = parseColour(rule[1].trim());
      const background = [r, g, b].map((c) => a * c + (1 - a) * 255);
      return 1.05 / (luminance(background) + 0.05);
    }

    it('gives the white icons at least 3:1 in the enabled state', () => {
      expect(iconContrast('.SideNavigationButton')).toBeGreaterThanOrEqual(3);
    });

    it('keeps the white icons at least 3:1 on hover', () => {
      expect(
        iconContrast('.SideNavigationButton:hover')
      ).toBeGreaterThanOrEqual(3);
    });

    it('keeps the white icons at least 3:1 when greyed out', () => {
      expect(
        iconContrast('.SideNavigationButton.disable')
      ).toBeGreaterThanOrEqual(3);
    });
  });
});

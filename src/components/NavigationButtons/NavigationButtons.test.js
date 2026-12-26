import fs from 'fs';
import path from 'path';
import React from 'react';
import { IntlProvider } from 'react-intl';
import { render, screen } from '@testing-library/react';
import userEvent from '@testing-library/user-event';

import NavigationButtons from './NavigationButtons.component';

function renderNavigationButtons(props, messages) {
  const callbacks = { previousBoard: rs.fn(), toRootBoard: rs.fn() };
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
          previousBoard={rs.fn()}
          toRootBoard={rs.fn()}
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
        <IntlProvider locale="en">
          <>
            <NavigationButtons
              active
              navHistory={['root']}
              previousBoard={rs.fn()}
              toRootBoard={rs.fn()}
              isNavigationButtonsOnTheSide
            />
            <button type="button">After</button>
          </>
        </IntlProvider>
      );

      await user.tab();
      expect(screen.getByRole('button', { name: 'After' })).toHaveFocus();

      rerender(
        <IntlProvider locale="en">
          <>
            <NavigationButtons
              active
              navHistory={['root', 'child']}
              previousBoard={rs.fn()}
              toRootBoard={rs.fn()}
              isNavigationButtonsOnTheSide
            />
            <button type="button">After</button>
          </>
        </IntlProvider>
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
      const previousBoard = rs.fn();
      const toRootBoard = rs.fn();
      const { rerender } = render(
        <IntlProvider locale="en">
          <NavigationButtons
            active
            navHistory={['root', 'child', 'grandchild']}
            previousBoard={previousBoard}
            toRootBoard={toRootBoard}
            isNavigationButtonsOnTheSide
            isSaving={false}
          />
        </IntlProvider>
      );

      const [rootButton] = getButtons();
      await user.tab();
      expect(rootButton).toHaveFocus();

      await user.keyboard('{ >}');
      expect(toRootBoard).not.toHaveBeenCalled();

      rerender(
        <IntlProvider locale="en">
          <NavigationButtons
            active
            navHistory={['root', 'child', 'grandchild']}
            previousBoard={previousBoard}
            toRootBoard={toRootBoard}
            isNavigationButtonsOnTheSide
            isSaving
          />
        </IntlProvider>
      );

      await user.keyboard('{/ }');
      expect(toRootBoard).not.toHaveBeenCalled();
      expect(previousBoard).not.toHaveBeenCalled();
      expect(rootButton).toBeDisabled();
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

import React from 'react';
import { render, screen } from '@testing-library/react';
import userEvent from '@testing-library/user-event';
import { Scanner } from 'react-scannable';

import Tile from './Tile.component';

function renderTile({ children = 'Hello', ...props } = {}) {
  render(
    <Tile id="42" {...props}>
      {children}
    </Tile>
  );
}

// Manual scanning as a switch user drives it: a click anywhere advances the
// highlight, a right click selects the highlighted tile.
function renderScanningBoard(secondTileProps) {
  render(
    <Scanner active strategy="manual">
      <Tile id="1">Yes</Tile>
      <Tile id="2" {...secondTileProps}>
        No
      </Tile>
    </Scanner>
  );
}

// The scanner's highlight is a class; it is the only observable of which
// tile the scanner is on.
const SCAN_HIGHLIGHT = 'scanner__focused';

describe('Tile', () => {
  it('is a button named by its content that reports clicks', async () => {
    const user = userEvent.setup();
    const onClick = jest.fn();
    renderTile({ onClick, children: <span>Hello</span> });

    await user.click(screen.getByRole('button', { name: 'Hello' }));

    expect(onClick).toHaveBeenCalledTimes(1);
  });

  it('does not submit a form it sits in', async () => {
    const user = userEvent.setup();
    const onSubmit = jest.fn((event) => event.preventDefault());
    render(
      <form onSubmit={onSubmit}>
        <Tile id="42">Hello</Tile>
      </form>
    );

    await user.click(screen.getByRole('button', { name: 'Hello' }));

    expect(onSubmit).not.toHaveBeenCalled();
  });

  it('reports keyboard focus and passes ARIA attributes to the button', async () => {
    const user = userEvent.setup();
    const onFocus = jest.fn();
    renderTile({ onFocus, 'aria-pressed': 'true' });

    await user.tab();

    const button = screen.getByRole('button', { name: 'Hello', pressed: true });
    expect(button).toHaveFocus();
    expect(onFocus).toHaveBeenCalledTimes(1);
  });

  it('paints its border and background colors', () => {
    renderTile({ borderColor: 'red', backgroundColor: 'blue' });

    // The colored shape is an empty decorative div with no accessible handle.
    const shape = screen.getByRole('button', { name: 'Hello' }).firstChild;
    expect(shape).toHaveStyle({ borderColor: 'red', backgroundColor: 'blue' });
  });

  it('gives a folder tile the folder look', () => {
    renderTile({ variant: 'folder' });

    // The folder tab is drawn purely by these classes in Tile.css.
    const button = screen.getByRole('button', { name: 'Hello' });
    expect(button).toHaveClass('Tile', 'Tile--folder');
    expect(button.firstChild).toHaveClass('TileShape--folder');
  });

  it('keeps the plain look for a button tile', () => {
    renderTile({ variant: 'button', className: 'extra' });

    const button = screen.getByRole('button', { name: 'Hello' });
    expect(button).toHaveClass('Tile', 'extra');
    expect(button).not.toHaveClass('Tile--folder');
    expect(button.firstChild).not.toHaveClass('TileShape--folder');
  });

  describe('while scanning', () => {
    // The scanner scrolls the highlighted tile into view; jsdom implements
    // neither call.
    const { scrollTo } = window;
    beforeAll(() => {
      window.scrollTo = () => {};
      Element.prototype.scrollIntoView = () => {};
    });
    afterAll(() => {
      window.scrollTo = scrollTo;
      delete Element.prototype.scrollIntoView;
    });

    it('activates the highlighted tile on select and keeps scanning from it', async () => {
      const user = userEvent.setup();
      const onClick = jest.fn();
      renderScanningBoard({ variant: 'button', onClick });

      expect(screen.getByRole('button', { name: 'Yes' })).toHaveClass(
        SCAN_HIGHLIGHT
      );
      await user.click(document.body);
      expect(screen.getByRole('button', { name: 'No' })).toHaveClass(
        SCAN_HIGHLIGHT
      );

      await user.pointer({ keys: '[MouseRight]', target: document.body });

      expect(onClick).toHaveBeenCalledTimes(1);
      expect(screen.getByRole('button', { name: 'No' })).toHaveClass(
        SCAN_HIGHLIGHT
      );
    });

    it('restarts scanning from the first tile after selecting a folder', async () => {
      const user = userEvent.setup();
      const onClick = jest.fn();
      renderScanningBoard({ variant: 'folder', onClick });

      await user.click(document.body);
      expect(screen.getByRole('button', { name: 'No' })).toHaveClass(
        SCAN_HIGHLIGHT
      );

      await user.pointer({ keys: '[MouseRight]', target: document.body });

      expect(onClick).toHaveBeenCalledTimes(1);
      expect(screen.getByRole('button', { name: 'Yes' })).toHaveClass(
        SCAN_HIGHLIGHT
      );
      expect(screen.getByRole('button', { name: 'No' })).not.toHaveClass(
        SCAN_HIGHLIGHT
      );
    });
  });
});

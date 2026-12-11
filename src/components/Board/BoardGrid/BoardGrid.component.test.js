import React from 'react';
import { render, screen } from '@testing-library/react';
import userEvent from '@testing-library/user-event';

import BoardGrid, { LOCKED_ROW_TILES } from './BoardGrid.component';
import enMessages from '../../../translations/en-US.json';

// The free/fixed grids measure and paginate themselves; capture the props
// BoardGrid hands them instead (regression: isBigScrollBtns must not be
// renamed on either grid).
jest.mock('../../Grid', () => (props) => (
  <div data-testid="grid" data-is-big-scroll-btns={props.isBigScrollBtns}>
    {props.children}
  </div>
));
jest.mock('../../FixedGrid', () => (props) => (
  <div data-testid="fixed-grid" data-is-big-scroll-btns={props.isBigScrollBtns}>
    {props.items.map((item) => (
      <div key={item.id}>{props.renderItem(item)}</div>
    ))}
  </div>
));
jest.mock('../../NavigationButtons', () => () => null);
jest.mock('../../EditGridButtons', () => () => null);
jest.mock('../../ScrollButtons', () => () => null);
jest.mock('../EmptyBoard', () => () => null);

const intl = {
  messages: enMessages,
  formatMessage: ({ id }) => enMessages[id] || id
};

const boardTiles = [
  { id: 'tile-cat', label: 'cat', image: '/symbols/mulberry/cat.svg' }
];

const fixedBoard = {
  id: 'root',
  name: 'home',
  isFixed: true,
  grid: { rows: 1, columns: 1, order: [['tile-cat']] },
  tiles: boardTiles
};

const freeBoard = { id: 'root', name: 'home', tiles: boardTiles };

function renderBoardGrid({
  board = fixedBoard,
  navigationSettings,
  ...props
} = {}) {
  const callbacks = {
    onTileClick: jest.fn(),
    onFocusTile: jest.fn(),
    ...props
  };
  const utils = render(
    <BoardGrid
      board={board}
      displaySettings={{ uiSize: 'Standard', labelPosition: 'Below' }}
      navigationSettings={navigationSettings}
      scannerSettings={{ active: false }}
      intl={intl}
      {...callbacks}
    />
  );
  return { ...utils, ...callbacks };
}

describe('BoardGrid locked row (issue #893)', () => {
  it('is hidden by default (no opt-in)', () => {
    const { container } = renderBoardGrid({
      navigationSettings: { bigScrollButtonsActive: true }
    });

    expect(container.querySelector('.BoardLockedRow')).not.toBeInTheDocument();
    expect(
      screen.queryByRole('button', { name: enMessages['cboard.symbol.yes'] })
    ).not.toBeInTheDocument();
    expect(screen.getByRole('button', { name: 'cat' })).toBeInTheDocument();
  });

  it('is hidden when opted out, and shown for every locked tile when opted in', () => {
    const { container, rerender } = renderBoardGrid({
      navigationSettings: { lockedRowActive: false }
    });
    expect(container.querySelector('.BoardLockedRow')).not.toBeInTheDocument();

    rerender(
      <BoardGrid
        board={fixedBoard}
        displaySettings={{ uiSize: 'Standard', labelPosition: 'Below' }}
        navigationSettings={{ lockedRowActive: true }}
        scannerSettings={{ active: false }}
        intl={intl}
        onTileClick={jest.fn()}
        onFocusTile={jest.fn()}
      />
    );

    const row = container.querySelector('.BoardLockedRow');
    expect(row).toBeInTheDocument();
    for (const tile of LOCKED_ROW_TILES) {
      expect(
        screen.getByRole('button', { name: enMessages[tile.labelKey] })
      ).toBeInTheDocument();
    }
    // Locking in the emergency tile first (calling for help).
    expect(row.querySelectorAll('button')).toHaveLength(
      LOCKED_ROW_TILES.length
    );
  });

  it('wires locked tiles through the existing tile click/speak action', async () => {
    const user = userEvent.setup();
    const { onTileClick } = renderBoardGrid({
      navigationSettings: { lockedRowActive: true }
    });

    await user.click(
      screen.getByRole('button', { name: enMessages['cboard.symbol.yes'] })
    );

    // Board.container's onTileClick vocalizes the tile label via
    // processTileClick/vocalizeTile and appends it to the output; the locked
    // tile must arrive there with its resolved label, not as a static div.
    expect(onTileClick).toHaveBeenCalledTimes(1);
    expect(onTileClick).toHaveBeenCalledWith(
      expect.objectContaining({
        id: 'locked-row-yes',
        label: enMessages['cboard.symbol.yes']
      })
    );
  });

  it('hides the locked row while selecting/editing tiles', () => {
    const { container } = renderBoardGrid({
      navigationSettings: { lockedRowActive: true },
      isSelecting: true
    });

    expect(container.querySelector('.BoardLockedRow')).not.toBeInTheDocument();
  });

  it.each([
    ['fixed', fixedBoard, 'fixed-grid'],
    ['free', freeBoard, 'grid']
  ])(
    'passes isBigScrollBtns unchanged to the %s grid',
    (_label, board, testId) => {
      renderBoardGrid({
        board,
        navigationSettings: {
          lockedRowActive: true,
          bigScrollButtonsActive: true
        }
      });

      expect(screen.getByTestId(testId)).toHaveAttribute(
        'data-is-big-scroll-btns',
        'true'
      );
    }
  );
});

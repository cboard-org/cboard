import React from 'react';
import { fireEvent, render, screen } from '@testing-library/react';
import userEvent from '@testing-library/user-event';
import { IntlProvider, injectIntl, addLocaleData } from 'react-intl';
import sqLocaleData from 'react-intl/locale-data/sq';
import { DndProvider } from 'react-dnd';
import { TouchBackend } from 'react-dnd-touch-backend';

import Board from '../Board.component';
import picSeePal from '../../../api/defaultBoards/picSeePal/boards.json';
import albanianMessages from '../../../translations/sq-AL.json';
import englishMessages from '../../../translations/en-US.json';

addLocaleData(sqLocaleData);

// These pull in Redux containers; this test covers the tile grid.
rs.mock('../Navbar', () => () => null);
rs.mock('../Output', () => () => null);
rs.mock('../../Communicator/CommunicatorToolbar', () => () => null);
rs.mock(
  '../../PremiumFeature',
  () =>
    ({ children }) =>
      children
);

const BoardWithIntl = injectIntl(Board);

// A fixed board: the free-layout grid measures its width, which jsdom
// reports as zero, so it renders no tiles here.
const board = {
  id: 'root',
  name: 'home',
  isFixed: true,
  grid: { rows: 1, columns: 2, order: [['tile-yes', 'tile-no']] },
  tiles: [
    { id: 'tile-yes', label: 'yes', image: '/symbols/mulberry/correct.svg' },
    { id: 'tile-no', label: 'no', image: '/symbols/mulberry/no.svg' }
  ]
};

function renderBoard(props, locale = 'en', messages = {}) {
  render(
    <IntlProvider locale={locale} messages={messages}>
      <DndProvider backend={TouchBackend}>
        <BoardWithIntl
          board={board}
          onTileClick={rs.fn()}
          onFocusTile={rs.fn()}
          onAddRemoveColumn={rs.fn()}
          onAddRemoveRow={rs.fn()}
          disableTour={rs.fn()}
          changeDefaultBoard={rs.fn()}
          {...props}
        />
      </DndProvider>
    </IntlProvider>
  );
}

describe('Board', () => {
  it('renders a button for each tile', () => {
    renderBoard();

    expect(screen.getByRole('button', { name: 'yes' })).toBeInTheDocument();
    expect(screen.getByRole('button', { name: 'no' })).toBeInTheDocument();
  });

  it('calls onTileClick with the clicked tile', async () => {
    const user = userEvent.setup();
    const onTileClick = rs.fn();
    renderBoard({ onTileClick });

    await user.click(screen.getByRole('button', { name: 'yes' }));

    expect(onTileClick).toHaveBeenCalledTimes(1);
    expect(onTileClick).toHaveBeenCalledWith(
      expect.objectContaining({ id: 'tile-yes' })
    );
  });

  it('shows and passes the same English fallback label when a tile is clicked', async () => {
    const user = userEvent.setup();
    const onTileClick = rs.fn();
    const sourceBoard = picSeePal[0];
    const missingKey = 'symbol.pronouns.I';
    const localizedKey = 'cboard.symbol.yes';
    const tiles = [missingKey, localizedKey].map((key) =>
      sourceBoard.tiles.find((tile) => tile.labelKey === key)
    );
    const messages = { ...albanianMessages };
    delete messages[missingKey];
    renderBoard(
      {
        board: {
          ...sourceBoard,
          grid: { rows: 1, columns: 2, order: [tiles.map((tile) => tile.id)] },
          tiles
        },
        onTileClick
      },
      'sq-AL',
      messages
    );

    const fallbackLabel = englishMessages[missingKey];
    const localizedLabel = albanianMessages[localizedKey];
    expect(
      screen.getByRole('button', { name: localizedLabel })
    ).toBeInTheDocument();
    await user.click(screen.getByRole('button', { name: fallbackLabel }));
    expect(onTileClick).toHaveBeenCalledWith(
      expect.objectContaining({ id: tiles[0].id, label: fallbackLabel })
    );
  });

  it('tells the user when the board has no tiles', () => {
    renderBoard({ board: { id: 'root', name: 'home', tiles: [] } });

    expect(screen.getByText('This board is empty')).toBeInTheDocument();
  });

  describe('when editing a board with a big tile', () => {
    // `yes` fills columns 0 and 1, `no` is in column 2, and column 3 is empty.
    const editing = {
      board: {
        ...board,
        grid: {
          rows: 1,
          columns: 4,
          order: [['tile-yes', null, 'tile-no', null]]
        },
        tiles: [{ ...board.tiles[0], colSpan: 2 }, board.tiles[1]]
      },
      isFixedBoard: true,
      isSelecting: true,
      copiedTiles: [],
      onTileResize: rs.fn()
    };

    afterEach(() => {
      rs.restoreAllMocks();
      delete document.elementsFromPoint;
      delete document.elementFromPoint;
    });

    it('calls onTileDrop with the cell that a tile is dragged to', () => {
      const onTileDrop = rs.fn();
      renderBoard({ ...editing, onTileDrop });
      const tile = screen.getByRole('button', { name: 'no' });
      // jsdom has no layout. Here everything has the size of the page, with
      // cells of 100 x 100, and the finger always touches the tile.
      rs.spyOn(Element.prototype, 'getBoundingClientRect').mockReturnValue({
        left: 0,
        top: 0,
        width: 412,
        height: 112
      });
      document.elementsFromPoint = () => [tile];
      document.elementFromPoint = () => tile;
      const touchAt = (clientX) => {
        const touches = [{ clientX, clientY: 50, target: tile }];
        return { touches, targetTouches: touches };
      };

      fireEvent.touchStart(tile, touchAt(50));
      fireEvent.touchMove(tile, touchAt(51));
      fireEvent.touchMove(tile, touchAt(350));
      fireEvent.touchEnd(tile);

      expect(onTileDrop.mock.calls).toEqual([
        [
          expect.objectContaining({ id: 'tile-no' }),
          { page: 0, row: 0, column: 3 }
        ]
      ]);
    });

    it('calls onTileResize when a size button is pressed', async () => {
      const user = userEvent.setup();
      const onTileResize = rs.fn();
      renderBoard({ ...editing, selectedTileIds: ['tile-no'], onTileResize });

      await user.click(screen.getByRole('button', { name: 'Tile size' }));
      await user.click(screen.getByRole('button', { name: 'Make wider' }));

      expect(onTileResize.mock.calls).toEqual([
        ['tile-no', { rowSpan: 1, colSpan: 2 }]
      ]);
    });
  });
});

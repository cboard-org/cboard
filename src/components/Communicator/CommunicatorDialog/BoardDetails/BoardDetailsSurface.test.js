import React from 'react';
import { render, screen } from '@testing-library/react';
import userEvent from '@testing-library/user-event';
import { IntlProvider, injectIntl } from 'react-intl';
import BoardDetailsSurface from './BoardDetailsSurface';

// src/__mocks__/react-intl.js replaces react-intl in every test.
jest.unmock('react-intl');

const BoardDetailsSurfaceWithIntl = injectIntl(BoardDetailsSurface);

const setViewport = (matches) => {
  window.matchMedia = jest.fn().mockImplementation((query) => ({
    matches,
    media: query,
    addListener: jest.fn(),
    removeListener: jest.fn(),
    addEventListener: jest.fn(),
    removeEventListener: jest.fn()
  }));
};

const board = {
  id: 'b1',
  name: 'Comidas',
  tiles: [],
  lastEdited: '2026-01-01T00:00:00.000Z'
};

const surface = (props) => (
  <IntlProvider locale="en">
    <BoardDetailsSurfaceWithIntl
      board={board}
      actions={[]}
      busy={false}
      onClose={jest.fn()}
      {...props}
    />
  </IntlProvider>
);

// Bottom-sheet placement is only exposed through MUI's class name.
const bottomSheet = () =>
  document.querySelector('.MuiDrawer-paperAnchorBottom');

describe('BoardDetailsSurface', () => {
  afterEach(() => {
    delete window.matchMedia;
  });

  it('renders an inline panel on wide viewports', () => {
    setViewport(false);
    render(surface());

    expect(
      screen.getByRole('complementary', { name: 'Board details' })
    ).toBeInTheDocument();
    expect(screen.getByText(/^0 Tiles/)).toBeInTheDocument();
    expect(bottomSheet()).not.toBeInTheDocument();
  });

  it('renders a bottom drawer on narrow viewports', () => {
    setViewport(true);
    render(surface());

    expect(bottomSheet()).toBeInTheDocument();
    expect(screen.queryByRole('complementary')).not.toBeInTheDocument();
  });

  it('renders a prompt when nothing is selected', () => {
    setViewport(false);
    render(surface({ board: null }));

    expect(
      screen.getByText('Select a board to see its details and actions')
    ).toBeInTheDocument();
  });

  it('renders the board name and its metadata', () => {
    setViewport(false);
    render(surface());

    expect(
      screen.getByRole('heading', { name: 'Comidas' })
    ).toBeInTheDocument();
    // The meta items share one line, split by aria-hidden dots.
    expect(screen.getByText(/^0 Tiles/)).toHaveTextContent(/^0 Tiles·/);
  });

  it('renders the board language and its last edit date', () => {
    setViewport(false);
    render(
      surface({
        // No offset, so it is read as local time and the date holds in any
        // timezone; a day past 12 tells DD/MM from MM/DD.
        board: { ...board, locale: 'es-ES', lastEdited: '2026-03-14T12:00:00' }
      })
    );

    expect(screen.getByText(/^0 Tiles/)).toHaveTextContent(
      '0 Tiles·Spanish·14/03/2026'
    );
  });

  it('marks the root and the active board', () => {
    setViewport(false);
    render(
      surface({
        communicator: { rootBoard: 'b1', boards: ['b1'] },
        activeBoardId: 'b1'
      })
    );

    expect(screen.getByText('Private')).toBeInTheDocument();
    expect(screen.getByText('Root')).toBeInTheDocument();
    expect(screen.getByText('Active')).toBeInTheDocument();
  });

  it('leaves out the root and active marks for other boards', () => {
    setViewport(false);
    render(
      surface({
        communicator: { rootBoard: 'b2', boards: ['b1', 'b2'] },
        activeBoardId: 'b2'
      })
    );

    expect(screen.getByText('Private')).toBeInTheDocument();
    expect(screen.queryByText('Root')).not.toBeInTheDocument();
    expect(screen.queryByText('Active')).not.toBeInTheDocument();
  });

  it('renders no status chips without a communicator', () => {
    setViewport(false);
    render(surface());

    expect(screen.queryByText('Private')).not.toBeInTheDocument();
  });

  it('opens the drawer only when a board is selected', () => {
    setViewport(true);
    const { rerender } = render(surface({ board: null }));

    expect(bottomSheet()).not.toBeInTheDocument();

    rerender(surface());

    expect(bottomSheet()).toBeInTheDocument();
  });

  it('closes the drawer from the close button', async () => {
    setViewport(true);
    const user = userEvent.setup();
    const onClose = jest.fn();
    render(surface({ onClose }));

    await user.click(screen.getByRole('button', { name: 'Close details' }));

    expect(onClose).toHaveBeenCalled();
  });

  it('closes on Escape', async () => {
    setViewport(false);
    const user = userEvent.setup();
    const onClose = jest.fn();
    render(surface({ onClose }));

    await user.keyboard('{Escape}');

    expect(onClose).toHaveBeenCalled();
  });

  it('does not re-take focus when the selected board object is replaced', () => {
    setViewport(false);
    const { rerender } = render(
      <>
        <button>Outside</button>
        {surface()}
      </>
    );
    const outside = screen.getByRole('button', { name: 'Outside' });

    outside.focus();
    rerender(
      <>
        <button>Outside</button>
        {surface({ board: { ...board, isPublic: true } })}
      </>
    );

    expect(outside).toHaveFocus();
  });

  it('moves focus into the details when a different board is selected', () => {
    setViewport(false);
    const { rerender } = render(
      <>
        <button>Outside</button>
        {surface()}
      </>
    );

    screen.getByRole('button', { name: 'Outside' }).focus();
    rerender(
      <>
        <button>Outside</button>
        {surface({ board: { ...board, id: 'b2', name: 'Escuela' } })}
      </>
    );

    expect(screen.getByRole('heading', { name: 'Escuela' })).toHaveFocus();
  });
});

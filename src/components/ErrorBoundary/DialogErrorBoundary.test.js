import React from 'react';
import { render, screen } from '@testing-library/react';
import userEvent from '@testing-library/user-event';
import { Provider } from 'react-redux';
import { createStore, applyMiddleware } from 'redux';
import thunk from 'redux-thunk';
import { IntlProvider } from 'react-intl';
import { MuiThemeProvider, createTheme } from '@material-ui/core/styles';
import { MemoryRouter } from 'react-router-dom';
import { DndProvider } from 'react-dnd';
import { TouchBackend } from 'react-dnd-touch-backend';

import ErrorBoundary from './ErrorBoundary';
import { reportError } from '../../utils/reportError';
import CommunicatorToolbar from '../Communicator/CommunicatorToolbar';
import BoardContainer from '../Board/Board.container';
import tts from '../../providers/SpeechProvider/tts';

rs.mock('../../utils/reportError', () => ({
  reportError: rs.fn()
}));

const dialogErrors = {
  communicator: null,
  tileEditorOpen: null,
  tileEditorClosed: null
};

const mockSpeak = rs.fn();

rs.mock('../Communicator/CommunicatorDialog', () => ({ open }) => {
  if (open && dialogErrors.communicator) {
    throw dialogErrors.communicator;
  }
  return open ? <div role="dialog">CommunicatorDialog OK</div> : null;
});

rs.mock('../Board/TileEditor', () => ({ open, onClose }) => {
  if (open && dialogErrors.tileEditorOpen) {
    throw dialogErrors.tileEditorOpen;
  }
  if (!open && dialogErrors.tileEditorClosed) {
    throw dialogErrors.tileEditorClosed;
  }
  return open ? (
    <div role="dialog">
      <span>TileEditor OK</span>
      <button type="button" onClick={onClose}>
        Cancel
      </button>
    </div>
  ) : null;
});

rs.mock(
  '../Board/Board.component',
  () =>
    ({
      board,
      isSelecting,
      selectedTileIds,
      onAddClick,
      onEditClick,
      onSelectClick,
      onSelectAllToggle,
      onTileClick
    }) => (
      <div
        data-testid="board-surface"
        data-selecting={String(Boolean(isSelecting))}
        data-selected={selectedTileIds.join(',')}
      >
        <button type="button" onClick={onAddClick}>
          Add tile
        </button>
        <button type="button" onClick={onSelectClick}>
          Select
        </button>
        <button type="button" onClick={onSelectAllToggle}>
          Select all
        </button>
        <button type="button" onClick={onEditClick}>
          Edit selected tiles
        </button>
        <button type="button" onClick={() => onTileClick(board.tiles[0])}>
          {board.tiles[0].label}
        </button>
        <button type="button" onClick={() => onTileClick(board.tiles[1])}>
          {board.tiles[1].label}
        </button>
      </div>
    )
);

const testBoard = {
  id: 'root',
  name: 'Home',
  tiles: [
    { id: 'tile-1', label: 'yes' },
    { id: 'tile-2', label: 'no', vocalization: 'No thank you' }
  ]
};

const testCommunicator = {
  id: 'comm-1',
  name: 'Default',
  rootBoard: 'root',
  boards: ['root']
};

function createTestStore() {
  const initialState = {
    app: {
      isConnected: true,
      userData: { name: 'Guest' },
      displaySettings: {
        uiSize: 'Standard',
        fontFamily: 'Montserrat',
        fontSize: 'Standard',
        darkThemeActive: false
      },
      navigationSettings: {
        caBackButtonActive: false,
        bigScrollButtonsActive: false
      },
      liveHelp: {
        isRootBoardTourEnabled: false,
        isSymbolSearchTourEnabled: false,
        isUnlockedTourEnabled: false
      },
      unauthEditModalDismissed: true
    },
    board: {
      boards: [testBoard],
      activeBoardId: 'root',
      navHistory: ['root'],
      output: [],
      isLiveMode: false,
      improvedPhrase: '',
      syncMeta: {}
    },
    communicator: {
      activeCommunicatorId: 'comm-1',
      communicators: [testCommunicator]
    },
    language: {
      lang: 'en-US',
      dir: 'ltr'
    },
    scanner: {
      active: false
    },
    speech: {
      voices: [{ voiceURI: 'test', lang: 'en-US', name: 'Test' }],
      options: { voiceURI: 'test', isCloud: false }
    },
    subscription: {
      isInFreeCountry: true,
      isSubscribed: false,
      isOnTrialPeriod: false,
      premiumRequiredModalState: { open: false }
    }
  };

  return createStore((state = initialState) => state, applyMiddleware(thunk));
}

function renderWithProviders(ui) {
  const store = createTestStore();
  return render(
    <ErrorBoundary>
      <Provider store={store}>
        <IntlProvider locale="en">
          <MuiThemeProvider theme={createTheme()}>
            <MemoryRouter>
              <DndProvider backend={TouchBackend}>{ui}</DndProvider>
            </MemoryRouter>
          </MuiThemeProvider>
        </IntlProvider>
      </Provider>
    </ErrorBoundary>
  );
}

describe('Dialog and editor error boundaries', () => {
  let consoleErrorSpy;
  let speakSpy;
  // jsdom prints an uncaught error unless a listener cancels the event.
  const cancelError = (event) => event.preventDefault();

  beforeEach(() => {
    dialogErrors.communicator = null;
    dialogErrors.tileEditorOpen = null;
    dialogErrors.tileEditorClosed = null;
    mockSpeak.mockClear();
    reportError.mockClear();
    consoleErrorSpy = rs.spyOn(console, 'error').mockImplementation(() => {});
    speakSpy = rs.spyOn(tts, 'speak').mockImplementation(() => {});
    window.addEventListener('error', cancelError);
  });

  afterEach(() => {
    window.removeEventListener('error', cancelError);
    consoleErrorSpy.mockRestore();
    speakSpy.mockRestore();
  });

  it('catches a CommunicatorDialog crash, closes to a speaking board, and reopens cleanly', async () => {
    const user = userEvent.setup();
    const error = new Error('CommunicatorDialog render crash');
    dialogErrors.communicator = error;

    renderWithProviders(
      <div>
        <CommunicatorToolbar />
        <div data-testid="board-surface">
          <button type="button" onClick={() => mockSpeak('yes')}>
            yes
          </button>
        </div>
      </div>
    );

    const buildButton = screen.getByRole('button', { name: 'Build' });
    await user.click(buildButton);

    expect(screen.getByRole('dialog')).toBeInTheDocument();
    expect(screen.getByRole('alert')).toBeInTheDocument();
    expect(
      screen.queryByRole('button', { name: 'Reload' })
    ).not.toBeInTheDocument();

    const closeButton = screen.getByRole('button', { name: 'Close' });
    expect(closeButton).toHaveFocus();

    expect(reportError).toHaveBeenCalledTimes(1);
    expect(reportError).toHaveBeenCalledWith(
      error,
      {
        boundary: 'communicator',
        componentStack: expect.any(String)
      },
      { flush: true }
    );

    await user.click(closeButton);

    expect(window.location.reload).not.toHaveBeenCalled();
    expect(screen.queryByRole('alert')).not.toBeInTheDocument();
    expect(screen.getByTestId('board-surface')).toBeInTheDocument();

    await user.click(screen.getByRole('button', { name: 'yes' }));
    expect(mockSpeak).toHaveBeenCalledTimes(1);
    expect(mockSpeak).toHaveBeenCalledWith('yes');

    // Reopen after recovery.
    dialogErrors.communicator = null;
    await user.click(buildButton);
    expect(screen.getByText('CommunicatorDialog OK')).toBeInTheDocument();
    expect(screen.queryByRole('alert')).not.toBeInTheDocument();
  });

  it('catches a TileEditor crash while open on Add, closes to a speaking board, and reopens cleanly', async () => {
    const user = userEvent.setup();
    const error = new Error('TileEditor render crash');
    dialogErrors.tileEditorOpen = error;

    renderWithProviders(
      <BoardContainer
        history={{ replace: rs.fn(), push: rs.fn() }}
        match={{ params: { id: 'root' } }}
      />
    );

    const addButton = screen.getByRole('button', { name: 'Add tile' });
    await user.click(addButton);

    expect(screen.getByRole('dialog')).toBeInTheDocument();
    expect(screen.getByRole('alert')).toBeInTheDocument();
    expect(
      screen.queryByRole('button', { name: 'Reload' })
    ).not.toBeInTheDocument();

    const closeButton = screen.getByRole('button', { name: 'Close' });
    expect(closeButton).toHaveFocus();

    expect(reportError).toHaveBeenCalledTimes(1);
    expect(reportError).toHaveBeenCalledWith(
      error,
      {
        boundary: 'tileEditor',
        componentStack: expect.any(String)
      },
      { flush: true }
    );

    await user.click(closeButton);

    expect(window.location.reload).not.toHaveBeenCalled();
    expect(screen.queryByRole('alert')).not.toBeInTheDocument();
    expect(screen.getByTestId('board-surface')).toBeInTheDocument();

    await user.click(screen.getByRole('button', { name: 'yes' }));
    expect(speakSpy).toHaveBeenCalledTimes(1);
    expect(speakSpy).toHaveBeenCalledWith(
      'yes',
      expect.any(Object),
      expect.any(Function)
    );

    // Reopen after recovery.
    dialogErrors.tileEditorOpen = null;
    await user.click(addButton);
    expect(screen.getByText('TileEditor OK')).toBeInTheDocument();
    expect(screen.queryByRole('alert')).not.toBeInTheDocument();
  });

  it.each([
    ['single selection with Close', false, 'close'],
    ['single selection with Escape', false, 'escape'],
    ['Select All with Close', true, 'close'],
    ['Select All with Escape', true, 'escape']
  ])(
    'clears selection when dismissing a TileEditor crash from Edit (%s) so tiles speak again',
    async (_, selectAll, dismissMethod) => {
      const user = userEvent.setup();
      const error = new Error('TileEditor edit crash');
      dialogErrors.tileEditorOpen = error;

      renderWithProviders(
        <BoardContainer
          history={{ replace: rs.fn(), push: rs.fn() }}
          match={{ params: { id: 'root' } }}
        />
      );

      await user.click(screen.getByRole('button', { name: 'Select' }));
      if (selectAll) {
        await user.click(screen.getByRole('button', { name: 'Select all' }));
      } else {
        await user.click(screen.getByRole('button', { name: 'yes' }));
      }

      const boardSurface = screen.getByTestId('board-surface');
      expect(boardSurface).toHaveAttribute('data-selecting', 'true');
      expect(boardSurface).not.toHaveAttribute('data-selected', '');

      await user.click(
        screen.getByRole('button', { name: 'Edit selected tiles' })
      );

      expect(screen.getByRole('dialog')).toBeInTheDocument();
      expect(screen.getByRole('alert')).toBeInTheDocument();
      expect(reportError).toHaveBeenCalledTimes(1);
      expect(reportError).toHaveBeenCalledWith(
        error,
        {
          boundary: 'tileEditor',
          componentStack: expect.any(String)
        },
        { flush: true }
      );

      if (dismissMethod === 'close') {
        await user.click(screen.getByRole('button', { name: 'Close' }));
      } else {
        await user.keyboard('{Escape}');
      }

      expect(window.location.reload).not.toHaveBeenCalled();
      expect(screen.queryByRole('alert')).not.toBeInTheDocument();
      expect(boardSurface).toHaveAttribute('data-selecting', 'false');
      expect(boardSurface).toHaveAttribute('data-selected', '');

      await user.click(screen.getByRole('button', { name: 'no' }));
      expect(speakSpy).toHaveBeenCalledTimes(1);
      expect(speakSpy).toHaveBeenCalledWith(
        'No thank you',
        expect.any(Object),
        expect.any(Function)
      );
    }
  );

  it('keeps selection when closing TileEditor with normal Cancel', async () => {
    const user = userEvent.setup();

    renderWithProviders(
      <BoardContainer
        history={{ replace: rs.fn(), push: rs.fn() }}
        match={{ params: { id: 'root' } }}
      />
    );

    await user.click(screen.getByRole('button', { name: 'Select' }));
    await user.click(screen.getByRole('button', { name: 'yes' }));
    await user.click(
      screen.getByRole('button', { name: 'Edit selected tiles' })
    );

    expect(screen.getByText('TileEditor OK')).toBeInTheDocument();
    await user.click(screen.getByRole('button', { name: 'Cancel' }));

    const boardSurface = screen.getByTestId('board-surface');
    expect(boardSurface).toHaveAttribute('data-selecting', 'true');
    expect(boardSurface).toHaveAttribute('data-selected', 'tile-1');
    expect(reportError).not.toHaveBeenCalled();
  });

  it('does not show a stuck dialog if TileEditor throws while closed', async () => {
    const user = userEvent.setup();
    const error = new Error('TileEditor closed crash');
    dialogErrors.tileEditorClosed = error;

    renderWithProviders(
      <BoardContainer
        history={{ replace: rs.fn(), push: rs.fn() }}
        match={{ params: { id: 'root' } }}
      />
    );

    expect(screen.queryByRole('dialog')).not.toBeInTheDocument();
    expect(screen.queryByRole('alert')).not.toBeInTheDocument();
    expect(screen.getByTestId('board-surface')).toBeInTheDocument();

    expect(reportError).toHaveBeenCalledTimes(1);
    expect(reportError).toHaveBeenCalledWith(
      error,
      {
        boundary: 'tileEditor',
        componentStack: expect.any(String)
      },
      { flush: true }
    );

    await user.click(screen.getByRole('button', { name: 'yes' }));
    expect(speakSpy).toHaveBeenCalledTimes(1);
    expect(speakSpy).toHaveBeenCalledWith(
      'yes',
      expect.any(Object),
      expect.any(Function)
    );
  });
});

import { mapStateToProps, BoardContainer } from '../Board.container';
import { SYNC_STATUS } from '../Board.constants';
import { createStore, applyMiddleware } from 'redux';
import thunk from 'redux-thunk';
import boardReducer from '../Board.reducer';
import {
  changeBoard,
  previousBoard,
  historyRemoveBoard
} from '../Board.actions';
import history from '../../../history';
import picSeePal from '../../../api/defaultBoards/picSeePal/boards.json';
import englishMessages from '../../../translations/en-US.json';
import albanianMessages from '../../../translations/sq-AL.json';

rs.mock('../Board.component', () => () => null);

const createState = (boards, syncMeta = {}) => ({
  board: {
    boards,
    syncMeta,
    activeBoardId: null,
    output: [],
    navHistory: [],
    isLiveMode: false,
    improvedPhrase: null
  },
  communicator: {
    activeCommunicatorId: 'comm-1',
    communicators: [{ id: 'comm-1', boards: boards.map((b) => b.id) }]
  },
  speech: {
    voices: [],
    options: { voiceURI: null, isCloud: false }
  },
  scanner: {},
  app: {
    displaySettings: {},
    navigationSettings: {},
    userData: null,
    isConnected: true,
    liveHelp: {
      isRootBoardTourEnabled: false,
      isSymbolSearchTourEnabled: false,
      isUnlockedTourEnabled: false
    }
  },
  language: { lang: 'en-US' },
  subscription: {
    premiumRequiredModalState: null,
    isInFreeCountry: true,
    isSubscribed: false,
    isOnTrialPeriod: false
  }
});

describe('Board.container', () => {
  describe('handleTileClick label fallback', () => {
    it('speaks and adds every PicSeePal word tile in Albanian', () => {
      const tiles = picSeePal
        .flatMap((board) => board.tiles)
        .filter((tile) => tile.labelKey && !tile.label && !tile.loadBoard);
      const speak = rs.fn();
      const changeOutput = rs.fn();
      const intl = {
        messages: albanianMessages,
        formatMessage: ({ id }) => albanianMessages[id]
      };
      const instance = new BoardContainer({
        intl,
        speak,
        changeOutput,
        output: [],
        navigationSettings: { quietBuilderMode: false }
      });

      for (const tile of tiles) {
        const expected =
          albanianMessages[tile.labelKey] || englishMessages[tile.labelKey];
        expect(expected).toBeTruthy();
        instance.handleTileClick(tile);
        expect(speak).toHaveBeenLastCalledWith(expected);
        expect(changeOutput).toHaveBeenLastCalledWith([
          { ...tile, label: expected }
        ]);
      }

      expect(speak).toHaveBeenCalledTimes(tiles.length);
      expect(changeOutput).toHaveBeenCalledTimes(tiles.length);
    });
  });

  describe('mapStateToProps', () => {
    describe('active board handling', () => {
      it('returns undefined for active board that is soft-deleted', () => {
        const boards = [{ id: 'board-1' }, { id: 'board-2' }];
        const syncMeta = {
          'board-2': { status: SYNC_STATUS.PENDING, isDeleted: true }
        };
        const state = {
          ...createState(boards, syncMeta),
          board: {
            ...createState(boards, syncMeta).board,
            activeBoardId: 'board-2'
          }
        };

        const props = mapStateToProps(state);

        expect(props.board).toBeUndefined();
      });

      // Note: Basic getVisibleBoards() filtering logic is tested in Board.selectors.test.js
      // This test covers the container-specific behavior: board: getVisibleBoards(state).find(board => board.id === activeBoardId)
    });

    it('maps unauthEditModalDismissed from the app state', () => {
      const boards = [{ id: 'board-1' }];
      const base = createState(boards);
      const state = {
        ...base,
        app: { ...base.app, unauthEditModalDismissed: true }
      };

      const props = mapStateToProps(state);

      expect(props.unauthEditModalDismissed).toBe(true);
    });
  });

  describe('handleLockClick (unauthenticated edit modal gating)', () => {
    const buildInstance = (props) => {
      const instance = new BoardContainer({
        showPremiumRequired: rs.fn(),
        isSubscriptionRequired: false,
        setIsSaving: rs.fn(),
        navigationSettings: {},
        isLogged: false,
        unauthEditModalDismissed: false,
        ...props
      });
      instance.state = { ...instance.state, isLocked: true };
      instance.setState = rs.fn();
      return instance;
    };

    it('opens the modal when logged out and it has not been dismissed', () => {
      const instance = buildInstance({
        isLogged: false,
        unauthEditModalDismissed: false
      });

      instance.handleLockClick();

      expect(instance.setState).toHaveBeenCalledWith({
        showUnauthEditModal: true
      });
    });

    it('unlocks directly when logged out but already dismissed', () => {
      const instance = buildInstance({
        isLogged: false,
        unauthEditModalDismissed: true
      });

      instance.handleLockClick();

      // Should not open the modal...
      expect(instance.setState).not.toHaveBeenCalledWith({
        showUnauthEditModal: true
      });
      // ...but go straight to the unlock updater.
      const updater = instance.setState.mock.calls[0][0];
      expect(updater({ isLocked: true })).toMatchObject({ isLocked: false });
    });
  });

  describe('UNSAFE_componentWillReceiveProps (browser back detection)', () => {
    const boards = [{ id: 'root' }, { id: 'food' }, { id: 'soup' }];

    const buildInstance = (props) => {
      const instance = new BoardContainer({
        boards,
        navHistory: ['root', 'food', 'soup'],
        board: { id: 'soup' },
        match: { params: { id: 'soup' } },
        changeBoard: rs.fn(),
        previousBoard: rs.fn(),
        historyRemoveBoard: rs.fn(),
        ...props
      });
      instance.scrollToTop = rs.fn();
      return instance;
    };

    const nextPropsFor = (instance, { urlId, activeId, navHistory }) => ({
      ...instance.props,
      match: { params: { id: urlId } },
      board: activeId ? { id: activeId } : undefined,
      navHistory: navHistory || instance.props.navHistory
    });

    it('does not pop again when the in-app back arrow already moved Redux to the previous board', () => {
      const instance = buildInstance();

      instance.UNSAFE_componentWillReceiveProps(
        nextPropsFor(instance, {
          urlId: 'food',
          activeId: 'food',
          navHistory: ['root', 'food']
        })
      );

      expect(instance.props.previousBoard).not.toHaveBeenCalled();
      expect(instance.props.changeBoard).not.toHaveBeenCalled();
    });

    it('changes to the previous board on a browser back without popping again', () => {
      const instance = buildInstance();

      instance.UNSAFE_componentWillReceiveProps(
        nextPropsFor(instance, { urlId: 'food', activeId: 'soup' })
      );

      // CHANGE_BOARD truncates navHistory to the target, so no extra pop
      expect(instance.props.changeBoard).toHaveBeenCalledTimes(1);
      expect(instance.props.changeBoard).toHaveBeenCalledWith('food');
      expect(instance.props.previousBoard).not.toHaveBeenCalled();
    });

    it('does not treat a folder click forward as a back action', () => {
      const instance = buildInstance({
        navHistory: ['root', 'food'],
        board: { id: 'food' },
        match: { params: { id: 'food' } }
      });

      instance.UNSAFE_componentWillReceiveProps(
        nextPropsFor(instance, {
          urlId: 'soup',
          activeId: 'soup',
          navHistory: ['root', 'food', 'soup']
        })
      );

      expect(instance.props.previousBoard).not.toHaveBeenCalled();
      expect(instance.props.changeBoard).not.toHaveBeenCalled();
    });

    it('removes a missing board from history on a browser back', () => {
      const instance = buildInstance({
        boards: [{ id: 'root' }, { id: 'soup' }]
      });

      instance.UNSAFE_componentWillReceiveProps(
        nextPropsFor(instance, { urlId: 'food', activeId: 'soup' })
      );

      expect(instance.props.historyRemoveBoard).toHaveBeenCalledWith('food');
      expect(instance.props.previousBoard).not.toHaveBeenCalled();
    });
  });

  describe('navigation with a real store and history', () => {
    const boards = [{ id: 'root' }, { id: 'food' }, { id: 'soup' }];
    const urlId = () => history.location.pathname.split('/').pop();

    // Stands in for react-redux + react-router: builds the props the
    // container would receive and runs its lifecycle until they settle.
    const setup = () => {
      const base = boardReducer(undefined, { type: '@@INIT' });
      const store = createStore(
        (state, action) => ({ board: boardReducer(state.board, action) }),
        {
          board: {
            ...base,
            boards,
            navHistory: ['root'],
            activeBoardId: 'root'
          }
        },
        applyMiddleware(thunk)
      );
      history.replace('/board/root');

      const propsFromWorld = () => {
        const { board } = store.getState();
        return {
          boards: board.boards,
          navHistory: board.navHistory,
          board: board.boards.find((b) => b.id === board.activeBoardId),
          match: { params: { id: urlId() } },
          changeBoard: (id) => store.dispatch(changeBoard(id)),
          previousBoard: () => store.dispatch(previousBoard()),
          historyRemoveBoard: (id) => store.dispatch(historyRemoveBoard(id))
        };
      };

      const instance = new BoardContainer(propsFromWorld());
      instance.scrollToTop = rs.fn();

      // One batched render per call, repeated while the lifecycle itself
      // dispatches (as React would re-render).
      const render = () => {
        for (let i = 0; i < 10; i++) {
          const next = propsFromWorld();
          const settled =
            next.navHistory === instance.props.navHistory &&
            next.board === instance.props.board &&
            next.match.params.id === instance.props.match.params.id;
          if (settled) return;
          instance.UNSAFE_componentWillReceiveProps(next);
          instance.props = next;
        }
        throw new Error('navigation did not settle');
      };

      const clickTileTo = (id) => {
        store.dispatch(changeBoard(id));
        history.push(`/board/${id}`);
        render();
      };
      const backArrow = () => {
        instance.onRequestPreviousBoard();
        render();
      };
      const browserBackTo = (id) => {
        // jsdom's history.back() is async; a replace produces the same
        // props sequence the container sees on a popstate.
        history.replace(`/board/${id}`);
        render();
      };
      const snapshot = () => ({
        navHistory: store.getState().board.navHistory,
        active: store.getState().board.activeBoardId,
        url: urlId()
      });

      return { clickTileTo, backArrow, browserBackTo, snapshot };
    };

    const at = (navHistory) => ({
      navHistory,
      active: navHistory[navHistory.length - 1],
      url: navHistory[navHistory.length - 1]
    });

    it('browser back from level 3 goes up exactly one level each time', () => {
      const nav = setup();
      nav.clickTileTo('food');
      nav.clickTileTo('soup');

      nav.browserBackTo('food');
      expect(nav.snapshot()).toEqual(at(['root', 'food']));

      nav.browserBackTo('root');
      expect(nav.snapshot()).toEqual(at(['root']));
    });

    it('a tile linking to the parent board leaves no dead back press', () => {
      const nav = setup();
      nav.clickTileTo('food');
      nav.clickTileTo('soup');

      nav.clickTileTo('food');
      expect(nav.snapshot()).toEqual(at(['root', 'food']));

      nav.backArrow();
      expect(nav.snapshot()).toEqual(at(['root']));
    });
  });

  describe('handleCopyRemoteBoard', () => {
    const copy = async (failedIds) => {
      const props = {
        intl: { formatMessage: ({ id }) => id },
        showNotification: rs.fn(),
        history: { replace: rs.fn() },
        switchBoard: rs.fn(),
        setIsSaving: rs.fn(),
        copyBoardTree: rs.fn((board, intl, { failedBoardIds }) => {
          failedBoardIds.push(...failedIds);
          return Promise.resolve({ id: 'copy' });
        })
      };
      const container = new BoardContainer(props);
      container.setState = rs.fn();

      await container.handleCopyRemoteBoard();

      expect(props.switchBoard).toHaveBeenCalledWith('copy');
      return props.showNotification.mock.calls;
    };

    it('reports success when every folder was copied', async () => {
      expect(await copy([])).toEqual([
        ['cboard.components.Board.boardCopiedSuccessfully']
      ]);
    });

    it('says so when some folders could not be copied', async () => {
      expect(await copy(['private'])).toEqual([
        ['cboard.components.Board.boardCopiedPartially']
      ]);
    });
  });
});

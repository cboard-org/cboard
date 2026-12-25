import React, { useState, useMemo, useEffect, useRef } from 'react';
import PropTypes from 'prop-types';
import { intlShape } from 'react-intl';
import { makeStyles, useTheme } from '@material-ui/core/styles';
import useMediaQuery from '@material-ui/core/useMediaQuery';
import StarIcon from '@material-ui/icons/Star';
import DashboardIcon from '@material-ui/icons/Dashboard';
import PublicIcon from '@material-ui/icons/Public';
import { debounce } from 'lodash';

import FullScreenDialog from '../../UI/FullScreenDialog';
import { DashboardNav, SectionHeader, LiveRegion } from '../../UI/Dashboard';
import {
  SECTIONS,
  SECTION_ORDER,
  VIEW_MODES,
  VIEW_MODE_STORAGE_KEY,
  NAV_COLLAPSED_STORAGE_KEY,
  SECTION_TOUR_FLAGS
} from './CommunicatorDialog.constants';
import messages from './CommunicatorDialog.messages';

import useBoardsFetcher from '../../../hooks/useBoardsFetcher';
import useBoardActions from './hooks/useBoardActions';
import { ContentToolbar } from './Dashboard';
import BoardsView from './BoardsView';
import CommunicatorDialogTour from './CommunicatorDialogTour.component';
import useBoardSelection from './hooks/useBoardSelection';
import BoardDetailsSurface from './BoardDetails';
import QuickAccessTray from './QuickAccess';
import { getBoardActions } from './utils/boardActions';
import { isLoggedIn } from './utils/userData';

import BoardInfoDialog from './dialogs/BoardInfoDialog';
import ConfirmDialog from './dialogs/ConfirmDialog';
import EditBoardDialog from './dialogs/EditBoardDialog';
import PublishBoardDialog from './dialogs/PublishBoardDialog';
import ReportBoardDialog from './dialogs/ReportBoardDialog';

const useStyles = makeStyles((theme) => ({
  dashboard: {
    display: 'flex',
    height: '100%',
    overflow: 'hidden'
  },
  content: {
    flex: 1,
    minWidth: 0,
    display: 'flex',
    flexDirection: 'column',
    overflow: 'hidden'
  },
  header: {
    flexShrink: 0,
    display: 'grid',
    // Title block / chip / toolbar each own a track, so when the toolbar
    // track is empty (Quick Access has no ContentToolbar) the title and
    // chip stay put instead of the row re-centering around fewer children.
    gridTemplateColumns: 'minmax(0, 1fr) auto minmax(0, 1fr)',
    alignItems: 'center',
    gap: theme.spacing(1, 2),

    padding: theme.spacing(2, 2),
    backgroundColor: theme.palette.background.default,
    borderBottom: `1px solid ${theme.palette.divider}`,

    [theme.breakpoints.only('md')]: {
      gridTemplateColumns: 'none',
      gridAutoFlow: 'column',
      justifyContent: 'space-between'
    },

    [theme.breakpoints.down('xs')]: {
      gridTemplateColumns: 'minmax(0, 1fr) auto',
      '& $toolbarSlot': {
        gridColumn: '1 / -1'
      }
    }
  },
  toolbarSlot: {
    display: 'flex',
    justifyContent: 'flex-end',
    minWidth: 0
  },
  scrollArea: {
    flex: 1,
    minHeight: 0,
    overflowY: 'auto',
    padding: theme.spacing(2, 2)
  },
  scrollAreaWithPanel: {
    flex: 1,
    minHeight: 0,
    overflow: 'hidden',
    display: 'flex',
    alignItems: 'stretch'
  },
  boards: {
    flex: 1,
    minWidth: 0,
    minHeight: 0,
    display: 'flex',
    flexDirection: 'column',
    overflowY: 'auto',
    padding: theme.spacing(2, 2, 0)
  }
}));

const SECTION_ICONS = {
  [SECTIONS.MY_BOARDS]: DashboardIcon,
  [SECTIONS.MY_COMMUNICATOR]: StarIcon,
  [SECTIONS.COMMUNITY]: PublicIcon
};

const SECTION_LABELS = {
  [SECTIONS.MY_BOARDS]: {
    label: 'sectionMyBoards',
    hint: 'sectionMyBoardsHint'
  },
  [SECTIONS.MY_COMMUNICATOR]: {
    label: 'sectionQuickAccess',
    hint: 'sectionQuickAccessHint'
  },
  [SECTIONS.COMMUNITY]: {
    label: 'sectionCommunity',
    hint: 'sectionCommunityHint'
  }
};

const readStoredViewMode = () => {
  try {
    const stored = window.localStorage.getItem(VIEW_MODE_STORAGE_KEY);
    return stored === VIEW_MODES.LIST ? VIEW_MODES.LIST : VIEW_MODES.GRID;
  } catch (e) {
    return VIEW_MODES.GRID;
  }
};

const CommunicatorDialog = ({
  open,
  intl,
  onClose,
  // redux state
  userData,
  language,
  communicators,
  currentCommunicator,
  communicatorBoards,
  availableBoards,
  activeBoardId,
  dark,
  communicatorTour,
  isSymbolSearchTourEnabled,
  // dispatchers
  copyBoardTree,
  updateBoard,
  addBoards,
  deleteBoard,
  deleteApiBoard,
  updateApiBoard,
  getLatestBoard,
  pushCommunicator,
  showNotification,
  disableTour,
  switchBoard
}) => {
  const classes = useStyles();
  const theme = useTheme();
  // Matches the breakpoint BoardDetailsSurface switches on.
  const isNarrow = useMediaQuery(theme.breakpoints.down('sm'));

  const [section, setSection] = useState(SECTIONS.MY_BOARDS);
  const [viewMode, setViewMode] = useState(readStoredViewMode);
  const [searchInput, setSearchInput] = useState('');
  const [search, setSearch] = useState('');
  const [mobileNavOpen, setMobileNavOpen] = useState(false);
  const [busyBoardId, setBusyBoardId] = useState(null);
  const [dialog, setDialog] = useState({ type: null, board: null });
  const [announcement, setAnnouncement] = useState('');
  const announceTimer = useRef(null);
  const scrollAreaRef = useRef(null);

  const fetcher = useBoardsFetcher({
    section,
    search,
    communicatorBoards,
    availableBoards,
    userData
  });

  const actions = useBoardActions({
    section,
    intl,
    userData,
    language,
    communicators,
    currentCommunicator,
    availableBoards,
    copyBoardTree,
    updateBoard,
    addBoards,
    deleteBoard,
    deleteApiBoard,
    updateApiBoard,
    getLatestBoard,
    pushCommunicator,
    showNotification,
    refetch: fetcher.refetch,
    removeBoardFromList: fetcher.removeBoardFromList,
    replaceBoardInList: fetcher.replaceBoardInList,
    switchBoard,
    onClose
  });

  const selection = useBoardSelection({
    boards: fetcher.boards,
    section,
    search,
    page: fetcher.page
  });

  const tourFlag = SECTION_TOUR_FLAGS[section];
  const isTourEnabled = !!communicatorTour[tourFlag];
  const isTourReady = !fetcher.loading;

  // The details step describes the actions in the panel, which only appear
  // once a board is chosen — so the tour opens on the first board rather than
  // pointing at the empty placeholder. Not on a phone: there the details are a
  // bottom sheet that would cover the rest of the tour, and its step is
  // dropped anyway because the docked panel is not rendered.
  useEffect(() => {
    const hasDetailsPanel = section !== SECTIONS.MY_COMMUNICATOR && !isNarrow;
    if (
      hasDetailsPanel &&
      isTourEnabled &&
      isTourReady &&
      !selection.selectedId
    ) {
      const [first] = fetcher.boards;
      if (first) {
        selection.select(first.id);
      }
    }
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [isTourEnabled, isTourReady, section, isNarrow]);

  const debouncedSetSearch = useMemo(
    () => debounce((value) => setSearch(value), 400),
    []
  );

  useEffect(() => () => debouncedSetSearch.cancel(), [debouncedSetSearch]);

  useEffect(() => () => window.clearTimeout(announceTimer.current), []);

  const handleSearchChange = (value) => {
    setSearchInput(value);
    debouncedSetSearch(value);
  };

  const handleSectionChange = (nextSection) => {
    debouncedSetSearch.cancel();
    setSection(nextSection);
    setSearchInput('');
    setSearch('');
  };

  const handlePageChange = (nextPage) => {
    fetcher.goToPage(nextPage);
    const scrollArea = scrollAreaRef.current;
    if (!scrollArea) {
      return;
    }
    if (scrollArea.scrollTo) {
      scrollArea.scrollTo({ top: 0, behavior: 'smooth' });
    } else {
      scrollArea.scrollTop = 0;
    }
  };

  const handleViewModeChange = (mode) => {
    setViewMode(mode);
    try {
      window.localStorage.setItem(VIEW_MODE_STORAGE_KEY, mode);
    } catch (e) {}
  };

  const closeDialog = () => setDialog({ type: null, board: null });

  const announce = (message) => {
    setAnnouncement('');
    // Re-setting the same string would not re-announce; clearing first makes
    // repeated identical results (two exports in a row) audible.
    window.clearTimeout(announceTimer.current);
    announceTimer.current = window.setTimeout(
      () => setAnnouncement(message),
      50
    );
  };

  const runBusy = async (board, fn, pendingMessage) => {
    setBusyBoardId(board.id);
    if (pendingMessage) {
      announce(pendingMessage);
    }
    try {
      await fn(board);
    } finally {
      // A slower action finishing later must not clear the spinner of a
      // different board the user has since started acting on.
      setBusyBoardId((current) => (current === board.id ? null : current));
    }
  };

  const handlers = {
    onShow: (board) => runBusy(board, actions.showBoard),
    onSetRoot: (board) => runBusy(board, actions.setRootBoard),
    onAddRemove: (board) => runBusy(board, actions.addOrRemoveBoard),
    onShowInfo: (board) => setDialog({ type: 'info', board }),
    onReport: (board) => setDialog({ type: 'report', board }),
    onEdit: (board) => setDialog({ type: 'edit', board }),
    onDelete: (board) => setDialog({ type: 'delete', board }),
    onCopy: (board) => setDialog({ type: 'copy', board }),
    onClone: (board) => setDialog({ type: 'clone', board }),
    onExport: (board) =>
      runBusy(
        board,
        actions.exportBoard,
        intl.formatMessage(messages.exportingBoard, { name: board.name })
      ),
    onExportPdf: (board) =>
      runBusy(
        board,
        actions.exportBoardToPdf,
        intl.formatMessage(messages.exportingBoard, { name: board.name })
      ),
    onPublishToggle: (board) => {
      if (!board.isPublic && !board.description) {
        setDialog({ type: 'publish', board });
      } else {
        runBusy(board, actions.publishBoard);
      }
    }
  };

  const navSections = SECTION_ORDER.map((key) => ({
    key,
    label: intl.formatMessage(messages[SECTION_LABELS[key].label]),
    hint: intl.formatMessage(messages[SECTION_LABELS[key].hint]),
    icon: SECTION_ICONS[key]
  }));
  const currentSection = navSections.find(({ key }) => key === section);

  const selectedActions = selection.selectedBoard
    ? getBoardActions({
        section,
        board: selection.selectedBoard,
        currentId: getLatestBoard(selection.selectedBoard).id,
        communicator: currentCommunicator,
        userData,
        activeBoardId,
        handlers,
        intl
      })
    : [];

  const handleMove = async (boardId, delta, visibleIds) => {
    await actions.reorderCommunicatorBoards(boardId, delta, visibleIds);
    const board = communicatorBoards.find((item) => item.id === boardId);
    const nextPosition = visibleIds.indexOf(boardId) + 1 + delta;
    announce(
      intl.formatMessage(messages.boardMoved, {
        name: board ? board.name : boardId,
        position: nextPosition,
        total: visibleIds.length
      })
    );
  };

  return (
    <FullScreenDialog
      fullWidth
      fullHeight
      disableAppBarElevation
      open={open}
      title={intl.formatMessage(messages.title)}
      onClose={onClose}
    >
      <div className={classes.dashboard}>
        <DashboardNav
          sections={navSections}
          section={section}
          onChange={handleSectionChange}
          mobileOpen={mobileNavOpen}
          onMobileClose={() => setMobileNavOpen(false)}
          idPrefix="CommunicatorDialog"
          collapsedStorageKey={NAV_COLLAPSED_STORAGE_KEY}
        />

        <main className={classes.content}>
          <div className={classes.header}>
            <SectionHeader
              title={currentSection.label}
              hint={currentSection.hint}
              chipLabel={intl.formatMessage(messages.boardsQty, {
                qty: fetcher.total
              })}
              onOpenNav={() => setMobileNavOpen(true)}
            />
            {section !== SECTIONS.MY_COMMUNICATOR && (
              <div className={classes.toolbarSlot}>
                <ContentToolbar
                  intl={intl}
                  search={searchInput}
                  onSearchChange={handleSearchChange}
                  viewMode={viewMode}
                  onViewModeChange={handleViewModeChange}
                />
              </div>
            )}
          </div>

          {section === SECTIONS.MY_COMMUNICATOR ? (
            <div className={classes.scrollArea}>
              <QuickAccessTray
                intl={intl}
                boards={communicatorBoards}
                communicator={currentCommunicator}
                activeBoardId={activeBoardId}
                busyBoardId={busyBoardId}
                hasAuth={isLoggedIn(userData)}
                onSetRoot={(board) => runBusy(board, actions.setRootBoard)}
                onRemove={(board) => runBusy(board, actions.addOrRemoveBoard)}
                onMove={handleMove}
                onGoToMyBoards={() => handleSectionChange(SECTIONS.MY_BOARDS)}
              />
            </div>
          ) : (
            <div className={classes.scrollAreaWithPanel}>
              <div className={classes.boards} ref={scrollAreaRef}>
                <BoardsView
                  intl={intl}
                  boards={fetcher.boards}
                  viewMode={viewMode}
                  loading={fetcher.loading}
                  error={fetcher.error}
                  hasSearch={!!search}
                  page={fetcher.page}
                  totalPages={fetcher.totalPages}
                  onPageChange={handlePageChange}
                  onRetry={fetcher.refetch}
                  busyBoardId={busyBoardId}
                  communicator={currentCommunicator}
                  activeBoardId={activeBoardId}
                  selectedId={selection.selectedId}
                  onSelect={selection.select}
                  onToggleQuickAccess={(board) =>
                    runBusy(board, actions.addOrRemoveBoard)
                  }
                  showQuickAccess={section !== SECTIONS.COMMUNITY}
                  registerTrigger={selection.registerTrigger}
                />
              </div>
              <BoardDetailsSurface
                intl={intl}
                board={selection.selectedBoard}
                actions={selectedActions}
                busy={busyBoardId === selection.selectedId}
                communicator={currentCommunicator}
                activeBoardId={activeBoardId}
                onClose={selection.clear}
              />
            </div>
          )}

          <LiveRegion message={announcement} />
        </main>
      </div>

      {/* Outside the dashboard's overflow-hidden columns so Joyride's inline
          tooltip is not clipped by them. */}
      <CommunicatorDialogTour
        communicatorTour={communicatorTour}
        section={section}
        ready={isTourReady}
        disableTour={disableTour}
        intl={intl}
        dark={dark}
      />

      <BoardInfoDialog
        intl={intl}
        open={dialog.type === 'info'}
        board={dialog.board}
        onClose={closeDialog}
      />
      <ConfirmDialog
        intl={intl}
        open={dialog.type === 'delete'}
        title={intl.formatMessage(messages.deleteBoard)}
        description={intl.formatMessage(messages.deleteBoardDescription)}
        onConfirm={() => actions.deleteMyBoard(dialog.board)}
        onClose={closeDialog}
      />
      <ConfirmDialog
        intl={intl}
        open={dialog.type === 'copy'}
        premium
        title={intl.formatMessage(messages.copyBoard)}
        description={intl.formatMessage(messages.copyBoardDescription)}
        onConfirm={() => actions.copyBoard(dialog.board)}
        onClose={closeDialog}
      />
      <ConfirmDialog
        intl={intl}
        open={dialog.type === 'clone'}
        title={intl.formatMessage(messages.cloneBoardTitle)}
        description={intl.formatMessage(messages.cloneBoardDescription, {
          name: dialog.board?.name || intl.formatMessage(messages.noTitle)
        })}
        onConfirm={() => actions.cloneBoard(dialog.board)}
        onClose={closeDialog}
      />
      <PublishBoardDialog
        intl={intl}
        open={dialog.type === 'publish'}
        board={dialog.board}
        onUpdateBoard={actions.updateMyBoard}
        onPublish={actions.publishBoard}
        onClose={closeDialog}
      />
      <EditBoardDialog
        intl={intl}
        open={dialog.type === 'edit'}
        board={dialog.board}
        onUpdateBoard={actions.updateMyBoard}
        onClose={closeDialog}
        disableTour={disableTour}
        isSymbolSearchTourEnabled={isSymbolSearchTourEnabled}
      />
      <ReportBoardDialog
        intl={intl}
        open={dialog.type === 'report'}
        board={dialog.board}
        userData={userData}
        onReport={actions.boardReport}
        onClose={closeDialog}
      />
    </FullScreenDialog>
  );
};

CommunicatorDialog.defaultProps = {
  open: false,
  onClose: () => {}
};

CommunicatorDialog.propTypes = {
  open: PropTypes.bool,
  intl: intlShape.isRequired,
  onClose: PropTypes.func,
  userData: PropTypes.object,
  language: PropTypes.object,
  communicators: PropTypes.array,
  currentCommunicator: PropTypes.object,
  communicatorBoards: PropTypes.array,
  availableBoards: PropTypes.array,
  activeBoardId: PropTypes.string,
  dark: PropTypes.bool,
  communicatorTour: PropTypes.object.isRequired,
  isSymbolSearchTourEnabled: PropTypes.bool,
  copyBoardTree: PropTypes.func.isRequired,
  updateBoard: PropTypes.func.isRequired,
  addBoards: PropTypes.func.isRequired,
  deleteBoard: PropTypes.func.isRequired,
  deleteApiBoard: PropTypes.func.isRequired,
  updateApiBoard: PropTypes.func.isRequired,
  getLatestBoard: PropTypes.func.isRequired,
  pushCommunicator: PropTypes.func.isRequired,
  showNotification: PropTypes.func.isRequired,
  disableTour: PropTypes.func.isRequired,
  switchBoard: PropTypes.func.isRequired
};

export default CommunicatorDialog;

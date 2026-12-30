import shortid from 'shortid';

import moment from 'moment';

import {
  ADD_BOARDS,
  CHANGE_BOARD,
  SWITCH_BOARD,
  PREVIOUS_BOARD,
  TO_ROOT_BOARD,
  DELETE_BOARD,
  CREATE_BOARD,
  UPDATE_BOARD,
  CREATE_TILE,
  DELETE_TILES,
  EDIT_TILES,
  FOCUS_TILE,
  CLICK_SYMBOL,
  CLICK_OUTPUT,
  CHANGE_OUTPUT,
  CHANGE_IMPROVED_PHRASE,
  CHANGE_LIVE_MODE,
  REPLACE_BOARD,
  HISTORY_REMOVE_BOARD,
  UNMARK_BOARD,
  CREATE_API_BOARD_SUCCESS,
  CREATE_API_BOARD_FAILURE,
  CREATE_API_BOARD_STARTED,
  UPDATE_API_BOARD_SUCCESS,
  UPDATE_API_BOARD_FAILURE,
  UPDATE_API_BOARD_STARTED,
  DELETE_API_BOARD_SUCCESS,
  DELETE_API_BOARD_FAILURE,
  DELETE_API_BOARD_STARTED,
  GET_API_MY_BOARDS_SUCCESS,
  GET_API_MY_BOARDS_FAILURE,
  GET_API_MY_BOARDS_STARTED,
  UNMARK_SHOULD_CREATE_API_BOARD,
  SYNC_BOARDS_STARTED,
  SYNC_BOARDS_SUCCESS,
  SYNC_BOARDS_PARTIAL_SUCCESS,
  SYNC_BOARDS_FAILURE,
  SYNC_STARTED,
  SYNC_FINISHED,
  MARK_BOARDS_SYNCED,
  SYNC_STATUS,
  SET_IS_SAVING
} from './Board.constants';

import API from '../../api';
import {
  isLocalBoard,
  isServerBoard,
  hasDefaultOrNoEmail,
  isUnloggedCreatedBoard,
  classifyRemoteBoards,
  transformBoardForUser
} from './Board.utils';
import { getVisibleBoards } from './Board.selectors';
import messages from './Board.messages';

import {
  replaceBoardCommunicator,
  upsertCommunicator,
  getApiMyCommunicators,
  editCommunicator,
  upsertApiCommunicator,
  updateDefaultBoardsIncluded,
  addDefaultBoardIncluded,
  verifyAndUpsertCommunicator,
  addBoardCommunicator
} from '../Communicator/Communicator.actions';
import { DEFAULT_BOARDS } from '../../helpers';
import history from './../../history';
import { improvePhraseAbortController } from '../../api/api';
import {
  trackSyncEvent,
  trackSyncException,
  countPendingBoards,
  countUntrackedBoards,
  getManifestWatermark
} from './Board.sync.analytics';

export function addBoards(boards) {
  return {
    type: ADD_BOARDS,
    boards
  };
}

function getActiveCommunicator(getState) {
  const { communicator } = getState();

  const { communicators, activeCommunicatorId } = communicator;
  const activeCommunicator =
    communicators[
      communicators.findIndex(
        (communicator) => communicator.id === activeCommunicatorId
      )
    ];
  return activeCommunicator;
}

function replaceHistoryWithActiveBoardId(getState) {
  const { board } = getState();
  const id = board.activeBoardId;
  history.replace(`/board/${id}`);
}

export function changeDefaultBoard(selectedBoardNameOnJson) {
  return (dispatch, getState) => {
    const board = DEFAULT_BOARDS[selectedBoardNameOnJson];
    if (!board) return;

    const BOARD_ALREADY_INCLUDED_NAME = 'advanced';

    const checkUserCommunicator = () => {
      const userData = getState().app?.userData;
      const activeCommunicator = getActiveCommunicator(getState);

      if (userData.email && activeCommunicator.email !== userData?.email) {
        // Create a new communicator for the user if it doesn't exist
        dispatch(verifyAndUpsertCommunicator(activeCommunicator));
      }
      return getActiveCommunicator(getState);
    };

    const activeCommunicator = checkUserCommunicator();

    const fallbackInitialDefaultBoardsIncluded = (activeCommunicator) => {
      const oldUserHomeBoard = activeCommunicator.rootBoard;

      const boardAlreadyIncludedData = {
        nameOnJSON: BOARD_ALREADY_INCLUDED_NAME,
        homeBoard: oldUserHomeBoard
      };

      const initialDefaultBoardsIncluded = [boardAlreadyIncludedData];

      dispatch(updateDefaultBoardsIncluded(initialDefaultBoardsIncluded));
      return initialDefaultBoardsIncluded;
    };

    const hasValidDefaultBoardsIncluded =
      !!activeCommunicator.defaultBoardsIncluded?.length;

    const defaultBoardsIncluded = hasValidDefaultBoardsIncluded
      ? activeCommunicator.defaultBoardsIncluded
      : fallbackInitialDefaultBoardsIncluded(activeCommunicator);

    const defaultBoardsNamesIncluded = defaultBoardsIncluded?.map(
      (includedBoardObject) => includedBoardObject.nameOnJSON
    ) || [BOARD_ALREADY_INCLUDED_NAME];

    const availableBoards = getVisibleBoards(getState());
    const isBoardAvailable = (boardId) =>
      Boolean(boardId && availableBoards.some((b) => b.id === boardId));

    const updatedHomeBoard = defaultBoardsIncluded?.filter(
      ({ nameOnJSON }) => nameOnJSON === selectedBoardNameOnJson
    )[0]?.homeBoard;

    const bundledHomeBoardId = board[0]?.id;
    const homeBoardId = isBoardAvailable(updatedHomeBoard)
      ? updatedHomeBoard
      : isBoardAvailable(bundledHomeBoardId)
        ? bundledHomeBoardId
        : null;

    if (!homeBoardId) return;

    const includeNewBoards = ({
      defaultBoardsNamesIncluded,
      selectedBoardNameOnJson,
      board,
      homeBoardId
    }) => {
      if (!defaultBoardsNamesIncluded.includes(selectedBoardNameOnJson)) {
        dispatch(
          addDefaultBoardIncluded({
            nameOnJSON: selectedBoardNameOnJson,
            homeBoard: homeBoardId
          })
        );
      }
    };

    const switchActiveBoard = (homeBoardId) => {
      if (homeBoardId) {
        const goTo = `/board/${homeBoardId}`;

        dispatch(switchBoard(homeBoardId));
        history.replace(goTo);
      }
    };

    const replaceHomeBoard = async (homeBoardId) => {
      const {
        communicator: {
          communicators: updatedCommunicators,
          activeCommunicatorId
        },
        app
      } = getState();

      const userData = app?.userData;

      const activeCommunicator = updatedCommunicators.filter(
        (communicator) => communicator.id === activeCommunicatorId
      )[0];

      const communicatorWithRootBoardReplaced = {
        ...activeCommunicator,
        boards: activeCommunicator.boards.includes(homeBoardId)
          ? activeCommunicator.boards
          : [...activeCommunicator.boards, homeBoardId],
        rootBoard: homeBoardId
      };

      dispatch(editCommunicator(communicatorWithRootBoardReplaced));
      if (userData?.role) {
        dispatch(
          upsertApiCommunicator(communicatorWithRootBoardReplaced)
        ).catch(console.error);
      }
    };

    includeNewBoards({
      defaultBoardsNamesIncluded,
      selectedBoardNameOnJson,
      board,
      homeBoardId
    });

    switchActiveBoard(homeBoardId);

    replaceHomeBoard(homeBoardId);
  };
}

export function replaceDefaultHomeBoardIfIsNescesary(prev, current) {
  return (dispatch, getState) => {
    const activeCommunicator = getActiveCommunicator(getState);
    const defaultBoardsIncluded = activeCommunicator.defaultBoardsIncluded;

    const updatedValue = defaultBoardsIncluded?.map((defaultBoard) => {
      if (defaultBoard.homeBoard === prev) defaultBoard.homeBoard = current;
      return defaultBoard;
    });

    if (!!defaultBoardsIncluded)
      dispatch(updateDefaultBoardsIncluded(updatedValue));
  };
}

export function replaceBoard(prev, current) {
  return {
    type: REPLACE_BOARD,
    payload: { prev, current }
  };
}

export function createBoard(boardData) {
  return {
    type: CREATE_BOARD,
    boardData
  };
}

export function updateBoard(boardData, fromRemote = false) {
  return {
    type: UPDATE_BOARD,
    boardData,
    fromRemote
  };
}
/**
 * Batch-mark untracked boards as SYNCED (graduation) without touching board data.
 * Used to onboard untracked boards into the sync system in a single dispatch.
 */
export function markBoardsSynced(boardIds) {
  return {
    type: MARK_BOARDS_SYNCED,
    boardIds
  };
}
export function deleteBoard(boardId) {
  return {
    type: DELETE_BOARD,
    boardId
  };
}

export function switchBoard(boardId) {
  return {
    type: SWITCH_BOARD,
    boardId
  };
}

export function changeBoard(boardId) {
  return {
    type: CHANGE_BOARD,
    boardId
  };
}

export function previousBoard() {
  return (dispatch, getState) => {
    dispatch({
      type: PREVIOUS_BOARD
    });
    replaceHistoryWithActiveBoardId(getState);
  };
}

export function toRootBoard() {
  return (dispatch, getState) => {
    dispatch({
      type: TO_ROOT_BOARD
    });
    replaceHistoryWithActiveBoardId(getState);
  };
}

export function historyRemoveBoard(removedBoardId) {
  return {
    type: HISTORY_REMOVE_BOARD,
    removedBoardId
  };
}

export function unmarkBoard(boardId) {
  return {
    type: UNMARK_BOARD,
    boardId
  };
}

export function setIsSaving(isSaving) {
  return { type: SET_IS_SAVING, isSaving };
}

export function createTile(tile, boardId) {
  return {
    type: CREATE_TILE,
    tile,
    boardId
  };
}

export function deleteTiles(tiles, boardId) {
  return {
    type: DELETE_TILES,
    tiles,
    boardId
  };
}

export function editTiles(tiles, boardId) {
  return {
    type: EDIT_TILES,
    tiles,
    boardId
  };
}

export function focusTile(tileId, boardId) {
  return {
    type: FOCUS_TILE,
    tileId,
    boardId
  };
}

export function clickSymbol(symbolLabel) {
  return {
    type: CLICK_SYMBOL,
    symbolLabel
  };
}

export function clickOutput(outputPhrase) {
  return {
    type: CLICK_OUTPUT,
    outputPhrase
  };
}

export function changeOutput(output) {
  return async (dispatch, getState) => {
    const {
      app: {
        navigationSettings: { improvePhraseActive }
      }
    } = getState();
    if (improvePhraseActive) dispatch(improvePhrase(output));
    dispatch({
      type: CHANGE_OUTPUT,
      output
    });
  };
}

export function improvePhrase(output) {
  const fetchImprovePhrase = async (language) => {
    const MIN_TILES_TO_IMPROVE = 1;
    if (output.length <= MIN_TILES_TO_IMPROVE) return '';
    const labels = output.map((symbol) => symbol.label);
    const phrase = labels.join(' '); //this.handlePhraseToShare();
    const improvedPhrase = await API.improvePhrase({ phrase, language });
    return improvedPhrase.phrase;
  };
  return async (dispatch, getState) => {
    try {
      const language = getState().language.lang;
      if (improvePhraseAbortController?.abort)
        improvePhraseAbortController.abort();
      const improvedPhrase = await fetchImprovePhrase(language);
      dispatch({
        type: CHANGE_IMPROVED_PHRASE,
        improvedPhrase
      });
    } catch (err) {
      console.error('error', err);
    }
  };
}

export function changeLiveMode() {
  return {
    type: CHANGE_LIVE_MODE
  };
}

export function getApiMyBoardsSuccess(boards) {
  return {
    type: GET_API_MY_BOARDS_SUCCESS,
    boards
  };
}

export function getApiMyBoardsStarted() {
  return {
    type: GET_API_MY_BOARDS_STARTED
  };
}

export function getApiMyBoardsFailure(message) {
  return {
    type: GET_API_MY_BOARDS_FAILURE,
    message
  };
}

export function createApiBoardSuccess(board, boardId) {
  return {
    type: CREATE_API_BOARD_SUCCESS,
    board,
    boardId
  };
}

export function createApiBoardStarted() {
  return {
    type: CREATE_API_BOARD_STARTED
  };
}

export function createApiBoardFailure(message) {
  return {
    type: CREATE_API_BOARD_FAILURE,
    message
  };
}

export function updateApiBoardSuccess(board) {
  return (dispatch) => {
    const { isLocalUpdateNeeded, ...boardData } = board ?? {};

    if (!board || Object.keys(boardData).length === 0) {
      dispatch(updateApiBoardFailure('No board data to update'));
      return;
    }

    if (isLocalUpdateNeeded) {
      dispatch(updateBoard(boardData, true));
    }

    dispatch({
      type: UPDATE_API_BOARD_SUCCESS,
      boardData
    });
  };
}

export function updateApiBoardStarted() {
  return {
    type: UPDATE_API_BOARD_STARTED
  };
}

export function updateApiBoardFailure(message) {
  return {
    type: UPDATE_API_BOARD_FAILURE,
    message
  };
}
export function deleteApiBoardSuccess(board) {
  return {
    type: DELETE_API_BOARD_SUCCESS,
    board
  };
}

export function deleteApiBoardStarted() {
  return {
    type: DELETE_API_BOARD_STARTED
  };
}

export function deleteApiBoardFailure(message) {
  return {
    type: DELETE_API_BOARD_FAILURE,
    message
  };
}

export function getApiMyBoards() {
  return async (dispatch) => {
    dispatch(getApiMyBoardsStarted());
    try {
      const res = await API.getBoardsSync();
      dispatch(getApiMyBoardsSuccess(res));
      if (res?.data && Array.isArray(res.data)) {
        try {
          await dispatch(syncBoards(res.data));
        } catch (e) {
          console.error(e);
        }
      }
      return res;
    } catch (err) {
      dispatch(getApiMyBoardsFailure(err.message));
      throw new Error(err.message);
    }
  };
}

// Action creators for sync status
export function syncBoardsStarted() {
  return { type: SYNC_BOARDS_STARTED };
}

export function syncBoardsSuccess() {
  return { type: SYNC_BOARDS_SUCCESS };
}

/**
 * The sync ran to the end, but some boards could not be synced.
 *
 * @param {Array<{boardId: string, phase: string, error: string}>} warnings
 */
export function syncBoardsPartialSuccess(warnings) {
  return { type: SYNC_BOARDS_PARTIAL_SUCCESS, warnings };
}

export function syncBoardsFailure(error) {
  return { type: SYNC_BOARDS_FAILURE, error: error.message || error };
}

export function syncStarted() {
  return { type: SYNC_STARTED };
}

export function syncFinished() {
  return { type: SYNC_FINISHED };
}

// Keeps the message, not the error: the board state is persisted.
function createSyncWarning(boardId, phase, error) {
  return { boardId, phase, error: error?.message || String(error) };
}

/**
 * PULL: Apply remote changes to local Redux state.
 *
 * Classification runs against the lightweight sync manifest ({ id, lastEdited }
 * only), which is the authoritative list of the boards that exist on the
 * server (getBoardsSync returns the complete, unpaged set).
 *
 * - Deletions: the received boardIdsToDelete are candidates whose deletion the
 *   server already confirmed by id (see syncBoards), so they are removed
 *   locally directly.
 * - Adds / updates: the full bodies (with tiles) for every new/changed board
 *   are fetched in a single getBoardsByIds() request, then applied from the
 *   resulting in-memory map. One request regardless of how many boards changed.
 *
 * Resolves to one warning for each board that could not be downloaded.
 */
export function applyRemoteChangesToState({
  boardsToAdd,
  boardsToUpdate,
  boardIdsToDelete = []
}) {
  return async (dispatch, getState) => {
    const preFetchSyncMeta = getState().board.syncMeta;

    boardIdsToDelete.forEach((boardId) => {
      dispatch(deleteApiBoardSuccess({ id: boardId }));
    });

    const idsToFetch = [...boardsToAdd, ...boardsToUpdate].map((b) => b.id);
    if (idsToFetch.length === 0) return [];

    let bodiesById;
    try {
      const res = await API.getBoardsByIds(idsToFetch);
      if (!Array.isArray(res?.data)) {
        throw new Error('Bulk board fetch returned an unexpected shape');
      }
      bodiesById = new Map(res.data.map((b) => [b.id, b]));
    } catch (e) {
      // Transient/server failure: defer adds & updates to the next sync. The
      // deletions above are already applied (server-confirmed) and the
      // PUSH phase can still upload local edits, so we don't abort the cycle.
      console.error('Bulk board body fetch failed; deferring adds/updates:', e);
      trackSyncException(e, { phase: 'pullBulkFetch' });
      return idsToFetch.map((id) => createSyncWarning(id, 'pullBulkFetch', e));
    }

    // Resolve a fetched body, honoring a concurrent local edit: if the user
    // marked the board PENDING while we were fetching, skip overwriting their
    // changes. A requested id missing from the response (deleted in the race
    // window between the manifest and this fetch) resolves to null and is
    // skipped — it self-heals on the next sync.
    const postFetchSyncMeta = getState().board.syncMeta;
    const resolveBody = (boardId) => {
      const body = bodiesById.get(boardId) ?? null;
      if (!body) return null;
      const wasPending =
        preFetchSyncMeta[boardId]?.status === SYNC_STATUS.PENDING;
      const isNowPending =
        postFetchSyncMeta[boardId]?.status === SYNC_STATUS.PENDING;
      if (!wasPending && isNowPending) return null;
      return body;
    };

    // New boards on the server: add the ones we got bodies for.
    const addedBoards = boardsToAdd
      .map((b) => resolveBody(b.id))
      .filter(Boolean);
    if (addedBoards.length > 0) {
      dispatch(addBoards(addedBoards));
    }

    // Changed boards on the server: update the ones we got bodies for.
    boardsToUpdate.forEach((b) => {
      const body = resolveBody(b.id);
      if (body) {
        dispatch(updateBoard(body, true)); //sets syncStatus to SYNCED
      }
    });

    return [];
  };
}

/**
 * Classify boards into those needing sync (create/update) and those needing deletion.
 * Transforms default/offline boards to belong to the current user and dispatches
 * updateBoard for each transformation.
 *
 * Returns boardId + needsCreate tuples (not board objects) so the push loop
 * can re-read fresh state before each API call.
 */
function classifyBoardsForPush({
  boards,
  syncMeta,
  userEmail,
  userName,
  locale,
  remoteBoards,
  dispatch
}) {
  const boardsToSync = [];
  const boardsToDelete = [];
  const boardsToGraduate = [];

  // Helper to transform default/offline boards to belong to the current user
  const transformAndTrack = (board) => {
    if (!hasDefaultOrNoEmail(board)) return false;
    const transformedBoard = transformBoardForUser(
      board,
      userEmail,
      userName,
      locale
    );
    dispatch(updateBoard(transformedBoard, false));
    return true;
  };

  // Boards explicitly marked PENDING by the sync system.
  for (const b of boards) {
    const meta = syncMeta[b.id];
    if (meta?.status !== SYNC_STATUS.PENDING || meta?.isDeleted) continue;

    if (hasDefaultOrNoEmail(b) || b.email === userEmail) {
      const wasTransformed = transformAndTrack(b);
      boardsToSync.push({
        boardId: b.id,
        needsCreate: wasTransformed || isLocalBoard(b)
      });
    }
  }

  // Untracked boards (no syncMeta entry) that belong to the current user
  // or were created when the user was unlogged (empty email) or have the default email.
  const remoteBoardMap = new Map(remoteBoards.map((b) => [b.id, b]));

  let untrackedSeen = 0;
  let pushedNew = 0;
  let pushedUpdate = 0;

  for (const b of boards) {
    if (syncMeta[b.id] || (b.email !== userEmail && !isUnloggedCreatedBoard(b)))
      continue;

    untrackedSeen++;

    const remote = remoteBoardMap.get(b.id);
    if (remote && moment(b.lastEdited).isSameOrBefore(remote.lastEdited)) {
      // Graduate to SYNCED without pushing (board data is unchanged)
      boardsToGraduate.push(b.id);
      continue;
    }

    const needsCreate = transformAndTrack(b) || isLocalBoard(b);
    needsCreate ? pushedNew++ : pushedUpdate++;
    boardsToSync.push({ boardId: b.id, needsCreate });
  }

  if (untrackedSeen > 0) {
    trackSyncEvent('Sync_Graduation', {
      measurements: {
        untrackedSeen,
        graduated: boardsToGraduate.length,
        pushedNew,
        pushedUpdate
      }
    });
  }

  // Only delete boards explicitly marked via the sync system.
  for (const b of boards) {
    if (syncMeta[b.id]?.isDeleted === true) {
      boardsToDelete.push(b);
    }
  }

  // Graduate untracked boards to SYNCED in a single batched dispatch.
  if (boardsToGraduate.length > 0) {
    dispatch(markBoardsSynced(boardsToGraduate));
  }

  return { boardsToSync, boardsToDelete };
}

const OBJECT_ID_REGEX = /^[0-9a-fA-F]{24}$/;
// Mirrors the server's request cap on POST /board/byids; a lower server cap
// would 400 every over-sized chunk and (safely) confirm nothing.
const MAX_BOARDS_BY_IDS = 3000;

/**
 * Returns as confirmedIds the subset of boardIds whose deletion the server
 * confirms: ids absent from a fresh getBoardsByIds read. Any error or
 * unexpected shape confirms nothing for that chunk, and adds one warning for
 * each of its boards. Ids that are not valid ObjectIds are never confirmed —
 * the server filters them out, so their absence proves nothing.
 */
async function confirmServerDeletions(boardIds) {
  const verifiableIds = boardIds.filter((id) => OBJECT_ID_REGEX.test(id));
  const confirmedIds = [];
  const warnings = [];
  const addWarnings = (ids, error) =>
    warnings.push(
      ...ids.map((id) => createSyncWarning(id, 'confirmDeletions', error))
    );
  for (let i = 0; i < verifiableIds.length; i += MAX_BOARDS_BY_IDS) {
    const chunk = verifiableIds.slice(i, i + MAX_BOARDS_BY_IDS);
    try {
      const res = await API.getBoardsByIds(chunk);
      if (!Array.isArray(res?.data)) {
        addWarnings(chunk, 'Deletion check returned an unexpected shape');
        continue;
      }
      const existingIds = new Set(res.data.map((b) => b.id));
      confirmedIds.push(...chunk.filter((id) => !existingIds.has(id)));
    } catch (e) {
      console.error('Deletion confirmation failed; keeping boards:', e);
      trackSyncException(e, { phase: 'confirmDeletions' });
      addWarnings(chunk, e);
    }
  }
  return { confirmedIds, warnings };
}

/**
 * PUSH: Upload local changes to the API.
 * Pushes all boards with syncStatus: PENDING, plus untracked boards (no syncStatus)
 * that are newer than their remote version or don't exist on the server.
 * - Modified default boards (support@cboard.io) → transformed to user's boards, then CREATED on server
 * - Unlogged created boards (support@cboard.io as default) → transformed to user's boards, then CREATED on server
 * - Short ID boards (locally created) → updateApiObjectsNoChild (creates on server)
 * - Long ID boards (user's existing) → updateApiBoard (updates on server)
 *
 * A board that fails does not stop the others. Resolves to one warning for each
 * board that could not be saved or deleted.
 */
export function pushLocalChangesToApi(remoteBoards = []) {
  return async (dispatch, getState) => {
    const userEmail = getState().app?.userData?.email;
    if (!userEmail) return [];

    const userName = getState().app?.userData?.name || '';
    const locale = getState().language?.lang;
    const {
      boards,
      activeBoardId: activeBoardIdBeforePush,
      syncMeta
    } = getState().board;

    const { boardsToSync, boardsToDelete } = classifyBoardsForPush({
      boards,
      syncMeta,
      userEmail,
      userName,
      locale,
      remoteBoards,
      dispatch
    });

    // If any board needs to be created, ensure the active communicator is owned
    // by the logged-in user before any push runs. Guard on email inequality:
    // verifyAndUpsertCommunicator re-stamps lastEdited on every dispatch (via
    // EDIT_COMMUNICATOR), so re-running it on an already-owned communicator
    // would bump lastEdited and risk a spurious PUT on the next sync.
    if (boardsToSync.some((b) => b.needsCreate)) {
      const { communicators, activeCommunicatorId } = getState().communicator;
      const activeCommunicator = communicators.find(
        (c) => c.id === activeCommunicatorId
      );
      if (activeCommunicator && activeCommunicator.email !== userEmail) {
        dispatch(verifyAndUpsertCommunicator(activeCommunicator));
      }
    }

    const remoteBoardIds = new Set(remoteBoards.map((remote) => remote.id));
    const warnings = [];

    // PUSH: Create/update boards
    for (const { boardId, needsCreate } of boardsToSync) {
      // Re-read board from current state to avoid stale references
      // (prior iterations may have mutated state via CREATE_API_BOARD_SUCCESS)
      const board = getState().board.boards.find((b) => b.id === boardId);
      if (!board) continue;

      try {
        if (needsCreate) {
          if (isCopyUploadInFlight(getState, board.id)) {
            continue;
          }
          const newBoardId = await dispatch(
            updateApiObjectsNoChild(board, true)
          );
          dispatch(replaceBoard(board, { ...board, id: newBoardId }));
          if (activeBoardIdBeforePush === board.id) {
            replaceHistoryWithActiveBoardId(getState);
          }
        } else {
          await dispatch(updateApiBoard(board));
        }
      } catch (e) {
        if (
          !needsCreate &&
          e.response?.status === 404 &&
          !remoteBoardIds.has(board.id) &&
          (await confirmServerDeletions([board.id])).confirmedIds.length > 0
        ) {
          trackSyncEvent('Sync_PushNotFoundDelete', {
            properties: {
              boardId: board.id,
              tracked: String(getState().board.syncMeta[board.id] != null),
              boardLastEdited: String(board.lastEdited),
              manifestWatermark: String(getManifestWatermark(remoteBoards))
            },
            measurements: { manifestSize: remoteBoards.length }
          });
          dispatch(deleteApiBoardSuccess({ id: board.id }));
          continue;
        }
        console.error('Failed to push board to API:', board.id, e);
        trackSyncException(e, { phase: 'pushBoard', boardId: board.id });
        // A step after the upload can fail too: the board has its server ID then.
        const { id } = getCurrentBoard(getState, board);
        warnings.push(createSyncWarning(id, 'pushBoard', e));
      }
    }

    // PUSH: Delete boards from server
    for (const board of boardsToDelete) {
      if (!isServerBoard(board)) {
        // Local board without server ID: just hard delete locally
        dispatch(deleteApiBoardSuccess({ id: board.id }));
        continue;
      }

      try {
        await dispatch(deleteApiBoard(board.id));
        // DELETE_API_BOARD_SUCCESS handles hard delete
      } catch (e) {
        if (e.response?.status === 404) {
          dispatch(deleteApiBoardSuccess({ id: board.id }));
          continue;
        }
        console.error('Failed to delete board from API:', board.id, e);
        warnings.push(createSyncWarning(board.id, 'deleteBoard', e));
      }
    }

    return warnings;
  };
}

/**
 * Synchronize local boards with remote boards.
 * Order: PULL first (apply remote changes), then PUSH (upload local changes)
 */
export function syncBoards(remoteBoards) {
  return async (dispatch, getState) => {
    dispatch(syncBoardsStarted());

    const startedAt = Date.now();
    const userEmail = getState().app?.userData?.email;
    const { boards: localBoards, syncMeta } = getState().board;
    const pendingBefore = countPendingBoards(syncMeta);

    const manifestWatermark = String(getManifestWatermark(remoteBoards));
    const localServerBoards = localBoards.filter(isServerBoard).length;

    try {
      trackSyncEvent('Sync_BoardsStarted', {
        properties: { manifestWatermark },
        measurements: {
          pendingBefore,
          manifestSize: remoteBoards.length,
          localBoards: localBoards.length,
          localServerBoards,
          untrackedBefore: countUntrackedBoards(
            localBoards,
            syncMeta,
            userEmail
          )
        }
      });

      if (Object.keys(syncMeta).length === 0 && localBoards.length > 0) {
        trackSyncEvent('Sync_FirstRun', {
          measurements: {
            totalBoards: localBoards.length,
            localBoards: localBoards.length - localServerBoards,
            serverBoards: localServerBoards
          }
        });
      }

      // 1. Classify boards for PULL (remote changes + remote deletion candidates)
      const { boardsToAdd, boardsToUpdate, boardIdsToVerifyDeletion } =
        classifyRemoteBoards(localBoards, remoteBoards, syncMeta);

      const { confirmedIds: boardIdsToDelete, warnings: deletionWarnings } =
        await confirmServerDeletions(boardIdsToVerifyDeletion);

      if (boardIdsToDelete.length > 0) {
        trackSyncEvent('Sync_RemoteDeletions', {
          properties: {
            manifestWatermark,
            boardIds: boardIdsToDelete.slice(0, 50).join(',')
          },
          measurements: {
            deletedCount: boardIdsToDelete.length,
            manifestSize: remoteBoards.length,
            localServerBoards
          }
        });
      }

      // 2. PULL: Apply remote changes to local state (includes remote deletions)
      const pullWarnings = await dispatch(
        applyRemoteChangesToState({
          boardsToAdd,
          boardsToUpdate,
          boardIdsToDelete
        })
      );

      // NOTE: Two-phase state read is intentional.
      // classifyRemoteBoards uses the pre-PULL snapshot so classification
      // is not contaminated by boards PULL just added/updated.
      // pushLocalChangesToApi calls getState() internally to read post-PULL state,
      // ensuring boards added during PULL are visible to the PUSH phase.

      // 3. PUSH: Upload local changes + delete locally deleted boards from server
      const pushWarnings = await dispatch(pushLocalChangesToApi(remoteBoards));

      const warnings = [...deletionWarnings, ...pullWarnings, ...pushWarnings];
      dispatch(
        warnings.length > 0
          ? syncBoardsPartialSuccess(warnings)
          : syncBoardsSuccess()
      );
      const successState = getState().board;
      trackSyncEvent('Sync_Completed', {
        properties: { outcome: 'success' },
        measurements: {
          durationMs: Date.now() - startedAt,
          pendingBefore,
          pendingAfter: countPendingBoards(successState.syncMeta),
          untrackedAfter: countUntrackedBoards(
            successState.boards,
            successState.syncMeta,
            userEmail
          )
        }
      });
      return { success: true };
    } catch (error) {
      console.error('Sync boards failed:', error);
      dispatch(syncBoardsFailure(error));
      const failureState = getState().board;
      trackSyncEvent('Sync_Completed', {
        properties: { outcome: 'failure' },
        measurements: {
          durationMs: Date.now() - startedAt,
          pendingBefore,
          pendingAfter: countPendingBoards(failureState.syncMeta),
          untrackedAfter: countUntrackedBoards(
            failureState.boards,
            failureState.syncMeta,
            userEmail
          )
        }
      });
      trackSyncException(error, { phase: 'syncBoards' });
      return { success: false, error };
    }
  };
}

export function sanitizeBoardMedia(board) {
  return async (dispatch) => {
    const { board: sanitized, hadFailure } =
      await API.uploadBoardLocalMedia(board);
    if (sanitized !== board) {
      dispatch(updateBoard(sanitized));
    }
    if (hadFailure) {
      throw new Error('media upload failed');
    }
    return sanitized;
  };
}

// Tracks active copyBoardTree record arrays per store so concurrent createApiBoard
// completions (e.g., an independent syncBoards run) update copied ID mappings.
const activeCopyRecordsByStore = new WeakMap();

// Tracks temporary copy IDs whose initial createBoard upload is currently in flight
// so concurrent sync runs do not POST a duplicate copy before the first completes.
const inFlightCopyUploadsByStore = new WeakMap();

// Maps each local board ID to the server ID it got on upload. A screen opened
// before the upload still has the board under its old ID.
const uploadedBoardIdsByStore = new WeakMap();

function rememberUploadedBoardId(getState, localId, serverId) {
  if (!uploadedBoardIdsByStore.has(getState)) {
    uploadedBoardIdsByStore.set(getState, new Map());
  }
  uploadedBoardIdsByStore.get(getState).set(localId, serverId);
}

// Returns the stored board if the given one's ID was replaced by an upload.
function getCurrentBoard(getState, board) {
  const { boards } = getState().board;
  if (boards.some((b) => b.id === board.id)) return board;
  const serverId = uploadedBoardIdsByStore.get(getState)?.get(board.id);
  return (serverId && boards.find((b) => b.id === serverId)) || board;
}

function markCopyUploadInFlight(getState, boardId) {
  let ids = inFlightCopyUploadsByStore.get(getState);
  if (!ids) {
    ids = new Set();
    inFlightCopyUploadsByStore.set(getState, ids);
  }
  ids.add(boardId);
}

function clearCopyUploadInFlight(getState, boardId) {
  const ids = inFlightCopyUploadsByStore.get(getState);
  if (!ids) return;
  ids.delete(boardId);
  if (ids.size === 0) {
    inFlightCopyUploadsByStore.delete(getState);
  }
}

function isCopyUploadInFlight(getState, boardId) {
  return Boolean(inFlightCopyUploadsByStore.get(getState)?.has(boardId));
}

export function createApiBoard(boardData, boardId) {
  return async (dispatch, getState) => {
    dispatch(createApiBoardStarted());
    boardData = {
      ...boardData,
      isPublic: false
    };
    try {
      boardData = await dispatch(sanitizeBoardMedia(boardData));
    } catch (err) {
      dispatch(createApiBoardFailure(err.message));
      throw new Error(err.message);
    }
    return API.createBoard(boardData)
      .then((res) => {
        dispatch(createApiBoardSuccess(res, boardId));
        if (res?.id) {
          rememberUploadedBoardId(getState, boardId, res.id);
        }
        const activeRecordSets = activeCopyRecordsByStore.get(getState);
        if (activeRecordSets && res?.id) {
          for (const records of activeRecordSets) {
            const entry = records.find((r) => r.next === boardId);
            if (entry) {
              entry.next = res.id;
            }
          }
        }
        return res;
      })
      .catch((err) => {
        dispatch(createApiBoardFailure(err.message));
        throw new Error(err.message);
      });
  };
}

export function updateApiBoard(boardData) {
  return async (dispatch) => {
    dispatch(updateApiBoardStarted());
    try {
      boardData = await dispatch(sanitizeBoardMedia(boardData));
    } catch (err) {
      dispatch(updateApiBoardFailure(err.message));
      throw new Error(err.message);
    }
    return API.updateBoard(boardData)
      .then((res) => {
        dispatch(updateApiBoardSuccess(res));
        return res;
      })
      .catch((err) => {
        dispatch(updateApiBoardFailure(err.message));
        throw err;
      });
  };
}

export function deleteApiBoard(boardId) {
  return (dispatch) => {
    dispatch(deleteApiBoardStarted());

    return API.deleteBoard(boardId)
      .then((res) => {
        dispatch(deleteApiBoardSuccess(res));
        return res;
      })
      .catch((err) => {
        dispatch(deleteApiBoardFailure(err.message));
        throw err;
      });
  };
}

/*
 * Thunk asynchronous functions
 */
export function getApiObjects(source = 'Unknown') {
  return async (dispatch, getState) => {
    if (getState().board.isSyncing) {
      console.log(`Sync skipped - already in progress (${source})`);
      trackSyncEvent('Sync_FullRun', {
        properties: { source, outcome: 'skipped' }
      });
      return Promise.resolve();
    }
    console.log(`Sync dispatched - ${source}`);
    dispatch(syncStarted());

    const startedAt = Date.now();
    let boardsOk = false;
    let communicatorsOk = false;

    try {
      await dispatch(getApiMyBoards());
      boardsOk = true;
      try {
        await dispatch(getApiMyCommunicators());
        communicatorsOk = true;
      } catch (err) {
        console.error(err.message);
        trackSyncException(err, { phase: 'getApiMyCommunicators', source });
      }
    } catch (err) {
      console.error(err.message);
      trackSyncException(err, { phase: 'getApiMyBoards', source });
    } finally {
      dispatch(syncFinished());
      trackSyncEvent('Sync_FullRun', {
        properties: {
          source,
          outcome: boardsOk && communicatorsOk ? 'success' : 'failure',
          boardsOk: String(boardsOk),
          communicatorsOk: String(communicatorsOk)
        },
        measurements: { durationMs: Date.now() - startedAt }
      });
    }
  };
}

export function updateApiObjectsNoChild(
  parentBoard,
  createParentBoard = false
) {
  return async (dispatch, getState) => {
    //create - update parent board
    const action = createParentBoard ? createApiBoard : updateApiBoard;
    return await dispatch(action(parentBoard, parentBoard.id))
      .then((res) => {
        const updatedParentBoardId = res.id;
        //add new boards to the active communicator
        if (parentBoard.id !== updatedParentBoardId) {
          dispatch(
            replaceBoardCommunicator(parentBoard.id, updatedParentBoardId)
          );
        }

        dispatch(
          replaceDefaultHomeBoardIfIsNescesary(
            parentBoard.id,
            updatedParentBoardId
          )
        );

        //check if parent board is the root board of the communicator
        const comm = getState().communicator.communicators.find(
          (communicator) =>
            communicator.id === getState().communicator.activeCommunicatorId
        );
        if (comm.rootBoard === parentBoard.id) {
          comm.rootBoard = updatedParentBoardId;
          comm.activeBoardId = updatedParentBoardId;
          dispatch(upsertCommunicator(comm));
        }
        return dispatch(upsertApiCommunicator(comm))
          .then(async () => {
            await dispatch(updateApiMarkedBoards());
            return updatedParentBoardId;
          })
          .catch((e) => {
            throw new Error(e.message);
          });
      })
      .catch((e) => {
        throw new Error(e.message);
      });
  };
}

function cloneBoardGrid(grid) {
  if (!grid) return undefined;
  return {
    ...grid,
    ...(Array.isArray(grid.order)
      ? {
          order: grid.order.map((row) => (Array.isArray(row) ? [...row] : row))
        }
      : {})
  };
}

async function readBoardForCopy(boardId, snapshotState, fallbackBoard) {
  const { syncMeta } = snapshotState.board;
  const localBoard = getVisibleBoards(snapshotState).find(
    (b) => b.id === boardId
  );
  const isUnsynced =
    syncMeta?.[boardId]?.status === SYNC_STATUS.PENDING ||
    (localBoard &&
      isLocalBoard(localBoard) &&
      syncMeta?.[boardId]?.status !== SYNC_STATUS.SYNCED);

  if (localBoard && isUnsynced) {
    return localBoard;
  }
  if (fallbackBoard && fallbackBoard.id === boardId && !localBoard) {
    return fallbackBoard;
  }
  try {
    const remoteBoard = await API.getBoard(boardId);
    if (remoteBoard) {
      return remoteBoard;
    }
  } catch (err) {
    // Fall back to local store copy or caller-provided board when offline/unavailable.
  }
  return localBoard || fallbackBoard || null;
}

async function collectBoardTreeForCopy(
  rootBoard,
  snapshotState,
  failedBoardIds
) {
  if (!rootBoard) {
    return [];
  }
  const visited = new Set();
  const sourceBoards = [];

  async function visit(boardId, fallbackBoard) {
    if (!boardId || visited.has(boardId)) {
      return;
    }
    visited.add(boardId);
    const resolved = await readBoardForCopy(
      boardId,
      snapshotState,
      fallbackBoard
    );
    if (!resolved) {
      failedBoardIds?.push(boardId);
      return;
    }
    sourceBoards.push(resolved);
    const tiles = Array.isArray(resolved.tiles)
      ? resolved.tiles.filter((tile) => tile != null)
      : [];
    for (const tile of tiles) {
      if (tile.loadBoard && !tile.linkedBoard) {
        await visit(tile.loadBoard);
      }
    }
  }

  await visit(rootBoard.id, rootBoard);
  return sourceBoards;
}

function buildCopiedBoards(sourceBoards, records, intl, userData, options) {
  const { formatClonedName } = options;
  const isLogged = 'name' in userData && 'email' in userData;
  const prevToNext = new Map(records.map((entry) => [entry.prev, entry.next]));

  return sourceBoards.map((src, index) => {
    const isRoot = index === 0;
    const sourceTiles = Array.isArray(src.tiles)
      ? src.tiles.filter((tile) => tile != null)
      : [];
    const clonedGrid = cloneBoardGrid(src.grid);

    let newBoard = {
      ...src,
      ...(clonedGrid ? { grid: clonedGrid } : {}),
      tiles: sourceTiles.map((tile) =>
        tile.loadBoard && !tile.linkedBoard && prevToNext.has(tile.loadBoard)
          ? { ...tile, loadBoard: prevToNext.get(tile.loadBoard) }
          : { ...tile }
      ),
      isPublic: false,
      id: prevToNext.get(src.id),
      hidden: false,
      author: '',
      email: ''
    };
    if (!newBoard.name) {
      newBoard.name = newBoard.nameKey
        ? intl.formatMessage({ id: newBoard.nameKey })
        : intl.formatMessage(messages.noTitle);
    }
    if (isRoot && typeof formatClonedName === 'function') {
      newBoard.name = formatClonedName(newBoard.name);
    }
    if (isLogged) {
      newBoard = {
        ...newBoard,
        author: userData.name,
        email: userData.email
      };
    }
    return newBoard;
  });
}

// Sub-boards that couldn't be loaded, so weren't copied, are added to
// options.failedBoardIds.
export function copyBoardTree(board, intl, options = {}) {
  return async (dispatch, getState) => {
    if (!board) {
      return null;
    }

    // Snapshot state before async tree reads so a concurrent sync promoting an
    // unuploaded local sub-board mid-read cannot leave a dead link in the tree.
    const initialState = getState();

    // Phase 1: Read the whole board tree first (preferring unsynced local boards).
    const sourceBoards = await collectBoardTreeForCopy(
      getCurrentBoard(getState, board),
      initialState,
      options.failedBoardIds
    );
    if (sourceBoards.length === 0) {
      return null;
    }

    const { addToCommunicator = true } = options;
    const { userData } = getState().app;
    const isLogged = 'name' in userData && 'email' in userData;

    const records = sourceBoards.map((src) => ({
      prev: src.id,
      next: shortid.generate()
    }));
    const newBoards = buildCopiedBoards(
      sourceBoards,
      records,
      intl,
      userData,
      options
    );

    let activeRecordSets = activeCopyRecordsByStore.get(getState);
    if (!activeRecordSets) {
      activeRecordSets = new Set();
      activeCopyRecordsByStore.set(getState, activeRecordSets);
    }
    activeRecordSets.add(records);

    if (isLogged) {
      newBoards.forEach((copied) =>
        markCopyUploadInFlight(getState, copied.id)
      );
    }

    try {
      // Phase 2: Create all copies in Redux with their final rewritten links.
      newBoards.forEach((copied) => {
        dispatch(createBoard(copied));
      });
      if (addToCommunicator) {
        const { communicators, activeCommunicatorId } = getState().communicator;
        const communicator = communicators.find(
          (c) => c.id === activeCommunicatorId
        );
        dispatch(verifyAndUpsertCommunicator(communicator));
        dispatch(addBoardCommunicator(newBoards[0].id));
      }

      // Phase 3: Upload the copied boards once every local link is in place.
      if (isLogged) {
        for (let i = 0; i < newBoards.length; i++) {
          const localCopyId = newBoards[i].id;
          const record = records[i];
          try {
            const currentId = record.next;
            if (!isLocalBoard({ id: currentId })) {
              continue;
            }
            const storedCopy = getState().board.boards.find(
              (b) => b.id === currentId
            );
            const boardToUpload = storedCopy || newBoards[i];
            const boardId = await dispatch(
              updateApiObjectsNoChild(boardToUpload, true)
            );
            record.next = boardId;
          } catch (err) {
            console.log(err.message);
          } finally {
            clearCopyUploadInFlight(getState, localCopyId);
          }
        }
      }

      const rootId = records[0].next;
      return (
        getState().board.boards.find((b) => b.id === rootId) || {
          ...newBoards[0],
          id: rootId
        }
      );
    } finally {
      if (isLogged) {
        newBoards.forEach((copied) =>
          clearCopyUploadInFlight(getState, copied.id)
        );
      }
      activeRecordSets.delete(records);
      if (activeRecordSets.size === 0) {
        activeCopyRecordsByStore.delete(getState);
      }
    }
  };
}

export function updateApiMarkedBoards() {
  return async (dispatch, getState) => {
    const allBoards = [...getState().board.boards];
    for await (const { id } of allBoards) {
      const { boards, syncMeta } = getState().board;
      const board = boards.find((b) => b.id === id);
      if (!board || syncMeta?.[id]?.isDeleted) continue;

      if (
        isServerBoard(board) &&
        board.hasOwnProperty('email') &&
        board.email === getState().app.userData.email &&
        board.hasOwnProperty('markToUpdate') &&
        board.markToUpdate
      ) {
        try {
          await dispatch(updateApiBoard(board));
          dispatch(unmarkBoard(board.id));
        } catch (e) {
          throw new Error(e.message);
        }
      }
      if (isLocalBoard(board) && board.shouldCreateBoard) {
        if (isCopyUploadInFlight(getState, board.id)) {
          continue;
        }
        const state = getState();
        const userEmail = state.app.userData.email;
        const userName = state.app.userData.name;
        const locale = state.language?.lang;

        let boardData = transformBoardForUser(
          board,
          userEmail,
          userName,
          locale
        );
        delete boardData.shouldCreateBoard;
        dispatch(unmarkShouldCreateBoard(boardData.id));

        dispatch(updateBoard(boardData));
        try {
          const boardId = await dispatch(
            updateApiObjectsNoChild(boardData, true)
          );
          dispatch(
            replaceBoard({ ...boardData }, { ...boardData, id: boardId })
          );
        } catch (err) {
          console.log(err.message);
        }
      }
    }
  };
}

function unmarkShouldCreateBoard(boardId) {
  return {
    type: UNMARK_SHOULD_CREATE_API_BOARD,
    boardId
  };
}

export function updateApiObjects(
  childBoard,
  parentBoard,
  createParentBoard = false
) {
  return (dispatch, getState) => {
    //create child board
    return dispatch(createApiBoard(childBoard, childBoard.id))
      .then((res) => {
        const updatedChildBoardId = res.id;
        //create - update parent board
        const updateTilesParentBoard = () =>
          parentBoard.tiles.map((tile) => {
            if (tile.loadBoard === childBoard.id)
              return { ...tile, loadBoard: updatedChildBoardId };
            return tile;
          });
        const updatedParentBoard = {
          ...parentBoard,
          tiles: createParentBoard
            ? updateTilesParentBoard()
            : parentBoard.tiles
        };
        const action = createParentBoard ? createApiBoard : updateApiBoard;
        return dispatch(action(updatedParentBoard, parentBoard.id))
          .then((res) => {
            const updatedParentBoardId = res.id;
            //add new boards to the active communicator
            dispatch(
              replaceBoardCommunicator(childBoard.id, updatedChildBoardId)
            );
            if (parentBoard.id !== updatedParentBoardId) {
              dispatch(
                replaceBoardCommunicator(parentBoard.id, updatedParentBoardId)
              );
            }

            dispatch(
              replaceDefaultHomeBoardIfIsNescesary(
                parentBoard.id,
                updatedParentBoardId
              )
            );

            //check if parent board is the root board of the communicator
            const comm = getState().communicator.communicators.find(
              (communicator) =>
                communicator.id === getState().communicator.activeCommunicatorId
            );
            if (comm.rootBoard === parentBoard.id) {
              comm.rootBoard = updatedParentBoardId;
              comm.activeBoardId = updatedParentBoardId;
              dispatch(upsertCommunicator(comm));
            }
            return dispatch(upsertApiCommunicator(comm))
              .then(() => {
                dispatch(updateApiMarkedBoards());
                return updatedParentBoardId;
              })
              .catch((e) => {
                throw new Error(e.message);
              });
          })
          .catch((e) => {
            throw new Error(e.message);
          });
      })
      .catch((e) => {
        throw new Error(e.message);
      });
  };
}

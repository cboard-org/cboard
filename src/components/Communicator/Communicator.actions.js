import {
  IMPORT_COMMUNICATOR,
  CREATE_COMMUNICATOR,
  EDIT_COMMUNICATOR,
  DELETE_COMMUNICATOR,
  CHANGE_COMMUNICATOR,
  ADD_BOARD_COMMUNICATOR,
  REPLACE_BOARD_COMMUNICATOR,
  ADD_DEFAULT_BOARD_INCLUDED,
  UPDATE_DEFAULT_BOARDS_INCLUDED,
  CREATE_API_COMMUNICATOR_SUCCESS,
  CREATE_API_COMMUNICATOR_FAILURE,
  CREATE_API_COMMUNICATOR_STARTED,
  UPDATE_API_COMMUNICATOR_SUCCESS,
  UPDATE_API_COMMUNICATOR_FAILURE,
  UPDATE_API_COMMUNICATOR_STARTED,
  GET_API_MY_COMMUNICATORS_SUCCESS,
  GET_API_MY_COMMUNICATORS_FAILURE,
  GET_API_MY_COMMUNICATORS_STARTED,
  SYNC_COMMUNICATORS
} from './Communicator.constants';
import { defaultCommunicatorID } from './Communicator.reducer';
import API from '../../api';
import shortid from 'shortid';
import moment from 'moment';
import { switchBoard } from '../Board/Board.actions';
import { SYNC_STATUS } from '../Board/Board.constants';
import { trackSyncException } from '../Board/Board.sync.analytics';
import { getPendingSyncCommunicators } from './Communicator.selectors';
import history from './../../history';

// The save of each communicator that the server has not answered yet, by id.
// Two at once could reach the server in the wrong order, so that the older edit
// wins, or create the same communicator twice.
const savesInProgress = new Map();

const trackSave = (id, save) => {
  const saving = save.finally(() => savesInProgress.delete(id));
  savesInProgress.set(id, saving);
  return saving;
};

const getSyncEntry = (getState, id) => getState().communicator.syncMeta?.[id];

// Each local edit replaces the syncMeta entry, so if the entry waiting now is
// not the one that was there when the save started, the save missed an edit.
const wasEditedWhileSaving = (getState, id, entryWhenSent) => {
  const entry = getSyncEntry(getState, id);
  return entry?.status === SYNC_STATUS.PENDING && entry !== entryWhenSent;
};

export function importCommunicator(communicator) {
  return {
    type: IMPORT_COMMUNICATOR,
    payload: communicator
  };
}

export function createCommunicator(communicator) {
  return {
    type: CREATE_COMMUNICATOR,
    payload: communicator
  };
}

export function upsertCommunicator(communicator) {
  return (dispatch, getState) => {
    const {
      communicator: { communicators }
    } = getState();
    const action =
      communicators.findIndex((c) => c.id === communicator.id) >= 0
        ? editCommunicator
        : createCommunicator;

    dispatch(action(communicator));
  };
}

export function upsertApiCommunicator(communicator) {
  return async (dispatch, getState) => {
    const SHORT_ID_MAX_LENGTH = 15;
    const findLocalCopy = (id) =>
      getState().communicator.communicators.find((c) => c.id === id);

    // Wait for the save in progress, then send the latest local copy. Of several
    // saves that wait, the first sends all the edits and the others have nothing
    // left to do, unless it fails.
    while (savesInProgress.has(communicator.id)) {
      const saved = await savesInProgress
        .get(communicator.id)
        .catch(() => null);
      // The first save of a new communicator gives it the server's id.
      const id = saved?.id ?? communicator.id;
      communicator = findLocalCopy(id) ?? { id };
      if (getSyncEntry(getState, id)?.status === SYNC_STATUS.SYNCED)
        return communicator;
    }

    // If the communicator is not on the local state return
    if (!findLocalCopy(communicator.id))
      return Promise.reject({
        message: 'Communicator not found on local state'
      });

    return communicator.id.length < SHORT_ID_MAX_LENGTH ||
      communicator.id === defaultCommunicatorID
      ? dispatch(createApiCommunicator(communicator, communicator.id)).catch(
          (error) => {
            throw new Error(error);
          }
        )
      : dispatch(updateApiCommunicator(communicator)).catch((error) => {
          throw new Error(error);
        });
  };
}

export function editCommunicator(communicator) {
  return {
    type: EDIT_COMMUNICATOR,
    payload: communicator
  };
}

export function deleteCommunicator(id) {
  return {
    type: DELETE_COMMUNICATOR,
    payload: id
  };
}

export function changeCommunicator(id) {
  return {
    type: CHANGE_COMMUNICATOR,
    payload: id
  };
}

export function addBoardCommunicator(boardId) {
  return {
    type: ADD_BOARD_COMMUNICATOR,
    boardId
  };
}

export function replaceBoardCommunicator(prevBoardId, nextBoardId) {
  return {
    type: REPLACE_BOARD_COMMUNICATOR,
    prevBoardId,
    nextBoardId
  };
}

export function getApiMyCommunicatorsSuccess(communicators) {
  return {
    type: GET_API_MY_COMMUNICATORS_SUCCESS,
    communicators
  };
}

export function getApiMyCommunicatorsStarted() {
  return {
    type: GET_API_MY_COMMUNICATORS_STARTED
  };
}

export function getApiMyCommunicatorsFailure(message) {
  return {
    type: GET_API_MY_COMMUNICATORS_FAILURE,
    message
  };
}
export function createApiCommunicatorSuccess(
  communicator,
  communicatorId,
  editedWhileSaving
) {
  return {
    type: CREATE_API_COMMUNICATOR_SUCCESS,
    communicator,
    communicatorId,
    editedWhileSaving
  };
}

export function createApiCommunicatorStarted() {
  return {
    type: CREATE_API_COMMUNICATOR_STARTED
  };
}

export function createApiCommunicatorFailure(message) {
  return {
    type: CREATE_API_COMMUNICATOR_FAILURE,
    message
  };
}
export function updateApiCommunicatorSuccess(communicator, editedWhileSaving) {
  return {
    type: UPDATE_API_COMMUNICATOR_SUCCESS,
    communicator,
    editedWhileSaving
  };
}

export function updateApiCommunicatorStarted() {
  return {
    type: UPDATE_API_COMMUNICATOR_STARTED
  };
}

export function updateApiCommunicatorFailure(message) {
  return {
    type: UPDATE_API_COMMUNICATOR_FAILURE,
    message
  };
}

export function verifyAndUpsertCommunicator(
  communicator,
  needToChangeCommunicator = true
) {
  return (dispatch, getState) => {
    const {
      app: { userData }
    } = getState();

    const getActiveCommunicator = (getState) => {
      return getState().communicator.communicators.find(
        (c) => c.id === getState().communicator.activeCommunicatorId
      );
    };

    const updatedCommunicatorData = communicator.hasOwnProperty('id')
      ? { ...communicator }
      : { ...getActiveCommunicator(getState) };

    if (
      'name' in userData &&
      'email' in userData &&
      communicator.email !== userData.email
    ) {
      //need to create a new communicator
      updatedCommunicatorData.author = userData.name;
      updatedCommunicatorData.email = userData.email;
      updatedCommunicatorData.id = shortid.generate();
      updatedCommunicatorData.boards = [...communicator.boards];

      const hasValidDefaultBoardsIncluded =
        !!communicator.defaultBoardsIncluded?.length;

      if (hasValidDefaultBoardsIncluded) {
        updatedCommunicatorData.defaultBoardsIncluded =
          communicator.defaultBoardsIncluded.map((item) => ({ ...item }));
      }
    }

    dispatch(upsertCommunicator(updatedCommunicatorData));

    if (needToChangeCommunicator)
      dispatch(changeCommunicator(updatedCommunicatorData.id));

    return updatedCommunicatorData;
  };
}

/*
 * Ensures the communicator belongs to the logged-in user, then persists it.
 * Single call site for every communicator push — the ownership invariant
 * cannot be forgotten by a future caller.
 */
export function pushCommunicator(communicator, { changeActive = true } = {}) {
  return async (dispatch, getState) => {
    const owned = dispatch(
      verifyAndUpsertCommunicator(communicator, changeActive)
    );
    const { userData } = getState().app;
    if ('name' in userData && 'email' in userData) {
      await dispatch(upsertApiCommunicator(owned));
    }
    return owned;
  };
}

/**
 * Takes a deleted board out of every communicator. A sync can change them while
 * the deletion or a save is in progress, so each one is read from the store
 * right before it is saved.
 */
export function removeBoardFromCommunicators(boardId) {
  return async (dispatch, getState) => {
    const handledIds = new Set();
    const findNext = () =>
      getState().communicator.communicators.find(
        ({ id, boards, defaultBoardsIncluded }) =>
          !handledIds.has(id) &&
          (boards.includes(boardId) ||
            defaultBoardsIncluded?.some(
              ({ homeBoard }) => homeBoard === boardId
            ))
      );

    for (let comm = findNext(); comm; comm = findNext()) {
      handledIds.add(comm.id);
      const filteredCommunicator = {
        ...comm,
        boards: comm.boards.filter((id) => id !== boardId),
        ...(comm.defaultBoardsIncluded && {
          defaultBoardsIncluded: comm.defaultBoardsIncluded.filter(
            ({ homeBoard }) => homeBoard !== boardId
          )
        })
      };
      try {
        await dispatch(
          pushCommunicator(filteredCommunicator, { changeActive: false })
        );
      } catch (err) {
        console.error('Error upserting communicator', err);
      }
    }
  };
}

/*
 * Thunk functions
 */

export function getApiMyCommunicators() {
  return async (dispatch) => {
    dispatch(getApiMyCommunicatorsStarted());
    try {
      const res = await API.getCommunicators();
      dispatch(getApiMyCommunicatorsSuccess(res));
      if (Array.isArray(res?.data)) {
        try {
          await dispatch(syncCommunicators(res.data));
        } catch (e) {
          console.error(e);
        }
      }

      return res;
    } catch (err) {
      dispatch(getApiMyCommunicatorsFailure(err.message));
      throw new Error(err.message);
    }
  };
}

export function createApiCommunicator(communicatorData, communicatorId) {
  return (dispatch, getState) => {
    dispatch(createApiCommunicatorStarted());
    const entryWhenSent = getSyncEntry(getState, communicatorId);
    communicatorData = {
      ...communicatorData,
      isPublic: false
    };
    const save = API.createCommunicator(communicatorData)
      .then((res) => {
        dispatch(
          createApiCommunicatorSuccess(
            res,
            communicatorId,
            wasEditedWhileSaving(getState, communicatorId, entryWhenSent)
          )
        );
        return res;
      })
      .catch((err) => {
        dispatch(createApiCommunicatorFailure(err.message));
        throw new Error(err.message);
      });
    return trackSave(communicatorId, save);
  };
}

export function updateApiCommunicator(communicatorData) {
  return async (dispatch, getState) => {
    dispatch(updateApiCommunicatorStarted());
    const entryWhenSent = getSyncEntry(getState, communicatorData.id);
    const save = API.updateCommunicator(communicatorData)
      .then((res) => {
        dispatch(
          updateApiCommunicatorSuccess(
            res,
            wasEditedWhileSaving(getState, communicatorData.id, entryWhenSent)
          )
        );
        return res;
      })
      .catch((err) => {
        dispatch(updateApiCommunicatorFailure(err.message));
        throw new Error(err.message);
      });
    return trackSave(communicatorData.id, save);
  };
}

export function addDefaultBoardIncluded(defaultBoardData) {
  return {
    type: ADD_DEFAULT_BOARD_INCLUDED,
    defaultBoardData
  };
}

export function updateDefaultBoardsIncluded(boardAlreadyIncludedData) {
  return {
    type: UPDATE_DEFAULT_BOARDS_INCLUDED,
    defaultBoardsIncluded: boardAlreadyIncludedData
  };
}

/**
 * PUSH: send the communicators that the server does not have yet, active or
 * not. One that fails stays PENDING, so the next sync sends it again.
 */
function pushPendingCommunicators(remoteCommunicators, newerActiveIds) {
  return async (dispatch, getState) => {
    const remoteIds = new Set(remoteCommunicators.map(({ id }) => id));
    const ids = new Set([
      ...newerActiveIds,
      ...getPendingSyncCommunicators(getState()).map(({ id }) => id)
    ]);
    for (const id of ids) {
      // Read it again: it can change while an earlier one is being saved.
      const communicator = getState().communicator.communicators.find(
        (c) => c.id === id
      );
      // One that is being saved is skipped, so a slow save can't hold up the sync.
      if (!communicator || savesInProgress.has(id)) continue;
      const save = remoteIds.has(id)
        ? updateApiCommunicator
        : upsertApiCommunicator;
      try {
        await dispatch(save(communicator));
      } catch (e) {
        console.error('Failed to push communicator to API:', id, e);
        trackSyncException(e, { phase: 'pushCommunicator' });
      }
    }
  };
}

/**
 * Last write wins, as for boards. On a tie the server copy is kept, unless the
 * local one has an edit that was never saved.
 */
function isLocalCommunicatorNewer(local, remote, isPending) {
  if (!local.lastEdited || !remote.lastEdited) return true;
  return isPending
    ? moment(local.lastEdited).isSameOrAfter(remote.lastEdited)
    : moment(local.lastEdited).isAfter(remote.lastEdited);
}

/**
 * Synchronize local communicators with the server's.
 * Order: PULL first (apply newer server copies), then PUSH (send local edits).
 */
export function syncCommunicators(remoteCommunicators) {
  const getActiveCommunicator = (getState) => {
    return getState().communicator.communicators.find(
      (c) => c.id === getState().communicator.activeCommunicatorId
    );
  };

  return async (dispatch, getState) => {
    const localCommunicators = getState().communicator.communicators;
    const updatedCommunicators = [...localCommunicators];
    const activeCommunicatorId = getActiveCommunicator(getState).id ?? null;
    const pendingIds = new Set(
      getPendingSyncCommunicators(getState()).map(({ id }) => id)
    );
    const pulledIds = [];
    // The active communicator is sent whenever it is newer, even if it was
    // edited before syncMeta existed and is not marked PENDING.
    const newerActiveIds = [];

    for (const remote of remoteCommunicators) {
      // The server copy may come from the save in progress and lack later edits.
      if (savesInProgress.has(remote.id)) continue;

      const localIndex = localCommunicators.findIndex(
        (local) => local.id === remote.id
      );

      if (localIndex === -1) {
        updatedCommunicators.push(remote);
        pulledIds.push(remote.id);
      } else if (
        isLocalCommunicatorNewer(
          localCommunicators[localIndex],
          remote,
          pendingIds.has(remote.id)
        )
      ) {
        if (remote.id === activeCommunicatorId) newerActiveIds.push(remote.id);
      } else {
        updatedCommunicators[localIndex] = remote;
        pulledIds.push(remote.id);
      }
    }

    const lastRemoteSavedCommunicatorId = remoteCommunicators[0]?.id ?? null; //The last communicator saved on the server
    const needToChangeActiveCommunicator =
      activeCommunicatorId === defaultCommunicatorID &&
      // activeCommunicatorId !== lastRemoteSavedCommunicatorId &&
      // TODO - Fix mulitple communicators creation on the server
      updatedCommunicators.length &&
      lastRemoteSavedCommunicatorId &&
      updatedCommunicators.findIndex(
        (communicator) => communicator.id === lastRemoteSavedCommunicatorId
      ) !== -1;

    dispatch({
      type: SYNC_COMMUNICATORS,
      communicators: updatedCommunicators,
      pulledIds,
      activeCommunicatorId: needToChangeActiveCommunicator
        ? lastRemoteSavedCommunicatorId
        : activeCommunicatorId
    });

    if (needToChangeActiveCommunicator) {
      const newActiveCommunicator = getActiveCommunicator(getState);
      const rootBoard = newActiveCommunicator.rootBoard;
      dispatch(switchBoard(rootBoard));
      history.replace(`/board/${rootBoard}`);
    }

    await dispatch(
      pushPendingCommunicators(remoteCommunicators, newerActiveIds)
    );
  };
}

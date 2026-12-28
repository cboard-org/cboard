import defaultCommunicators from '../../api/communicators.json';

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
import { SYNC_STATUS } from '../Board/Board.constants';
import { LOGIN_SUCCESS, LOGOUT } from '../Account/Login/Login.constants';
import moment from 'moment';
import { deepCopy } from '../../helpers';

export const defaultCommunicatorID = 'cboard_default';
const initialState = {
  communicators: deepCopy(defaultCommunicators),
  activeCommunicatorId: defaultCommunicatorID,
  // Which communicators still have to reach the server: { [id]: { status } }.
  syncMeta: {}
};

function setSyncStatus(syncMeta, ids, status) {
  const next = { ...syncMeta };
  ids.forEach((id) => {
    next[id] = { status };
  });
  return next;
}

// A save that missed a later edit leaves the entry of that edit as it is.
function setSaved(syncMeta, sentId, savedId, editedWhileSaving) {
  return {
    ...removeSyncMeta(syncMeta, [sentId]),
    [savedId]: editedWhileSaving
      ? syncMeta[sentId]
      : { status: SYNC_STATUS.SYNCED }
  };
}

function removeSyncMeta(syncMeta, ids) {
  const next = { ...syncMeta };
  ids.forEach((id) => {
    delete next[id];
  });
  return next;
}

const hasCommunicator = (state, communicatorId) =>
  state.communicators.some(({ id }) => id === communicatorId);

// Some cases below mutate state in place, and handleApiUpdates in
// Board.container.js relies on it: after a folder is added, it reads the
// communicator from props that haven't updated yet. Fix that caller before
// making this reducer immutable, or the new folder can be dropped from the
// user's communicator. The current tests don't catch it.
function communicatorReducer(state = initialState, action) {
  const activeCommunicator = state.communicators.find(
    (communicator) => communicator.id === state.activeCommunicatorId
  );
  switch (action.type) {
    case LOGIN_SUCCESS: {
      const userCommunicators = action.payload.communicators || [];
      const activeCommunicatorId = userCommunicators.length
        ? userCommunicators[userCommunicators.length - 1].id
        : state.activeCommunicatorId;
      const remoteIds = new Set(userCommunicators.map((c) => c.id));
      const base = (
        action.payload.discardLocalChanges
          ? deepCopy(defaultCommunicators)
          : state.communicators
      ).filter((c) => !remoteIds.has(c.id));
      return {
        ...state,
        activeCommunicatorId,
        communicators: base.concat(userCommunicators),
        syncMeta: action.payload.discardLocalChanges
          ? {}
          : removeSyncMeta(state.syncMeta, remoteIds)
      };
    }

    case LOGOUT:
      return {
        ...initialState,
        communicators: deepCopy(defaultCommunicators)
      };

    case IMPORT_COMMUNICATOR:
      return {
        ...state,
        communicators: state.communicators.concat(action.payload)
      };

    case CREATE_COMMUNICATOR:
      const newCommunicator = {
        ...action.payload,
        lastEdited: moment().format()
      };
      return {
        ...state,
        communicators: state.communicators.concat(newCommunicator),
        syncMeta: setSyncStatus(
          state.syncMeta,
          [newCommunicator.id],
          SYNC_STATUS.PENDING
        )
      };

    case EDIT_COMMUNICATOR:
      const communicatorIndex = state.communicators.findIndex(
        (c) => c.id === action.payload.id
      );
      let newState = { ...state };

      if (communicatorIndex >= 0) {
        const updatedCommunicator = {
          ...action.payload,
          lastEdited: moment().format()
        };
        newState.communicators[communicatorIndex] = updatedCommunicator;
        newState.syncMeta = setSyncStatus(
          state.syncMeta,
          [updatedCommunicator.id],
          SYNC_STATUS.PENDING
        );
      }

      return newState;

    case DELETE_COMMUNICATOR:
      return {
        ...state,
        communicators: state.communicators.filter(
          ({ id }) => id !== action.payload
        ),
        syncMeta: removeSyncMeta(state.syncMeta, [action.payload])
      };

    case CHANGE_COMMUNICATOR:
      return {
        ...state,
        activeCommunicatorId: state.communicators.find(
          ({ id }) => id === action.payload
        )
          ? action.payload
          : state.activeCommunicatorId
      };

    case ADD_BOARD_COMMUNICATOR:
      if (activeCommunicator) {
        const index = state.communicators.indexOf(activeCommunicator);
        if (index !== -1) {
          const updatedCommunicators = [...state.communicators];
          updatedCommunicators[index].boards.push(action.boardId);
          updatedCommunicators[index].lastEdited = moment().format();
          return {
            ...state,
            communicators: updatedCommunicators,
            syncMeta: setSyncStatus(
              state.syncMeta,
              [activeCommunicator.id],
              SYNC_STATUS.PENDING
            )
          };
        }
      }
      return { ...state };

    case REPLACE_BOARD_COMMUNICATOR:
      if (activeCommunicator) {
        const index = state.communicators.indexOf(activeCommunicator);
        if (index !== -1) {
          const updatedCommunicators = [...state.communicators];
          const boardIndex = updatedCommunicators[index].boards.indexOf(
            action.prevBoardId
          );
          if (boardIndex !== -1) {
            updatedCommunicators[index].boards.splice(
              boardIndex,
              1,
              action.nextBoardId
            );
            updatedCommunicators[index].lastEdited = moment().format();
            return {
              ...state,
              communicators: updatedCommunicators,
              syncMeta: setSyncStatus(
                state.syncMeta,
                [activeCommunicator.id],
                SYNC_STATUS.PENDING
              )
            };
          }
        }
      }
      return { ...state };

    case ADD_DEFAULT_BOARD_INCLUDED:
      if (activeCommunicator) {
        const index = state.communicators.indexOf(activeCommunicator);
        if (index !== -1) {
          const BOARD_ALREADY_INCLUDED_DATA = {
            nameOnJSON: 'advanced',
            homeBoard: 'root'
          };

          const hasValidDefaultBoardsIncluded =
            !!activeCommunicator.defaultBoardsIncluded?.length;

          const defaultBoardsIncluded = hasValidDefaultBoardsIncluded
            ? [
                ...activeCommunicator.defaultBoardsIncluded,
                action.defaultBoardData
              ]
            : [BOARD_ALREADY_INCLUDED_DATA, action.defaultBoardData];

          const updatedCommunicators = [...state.communicators];
          updatedCommunicators[index].defaultBoardsIncluded =
            defaultBoardsIncluded;
          updatedCommunicators[index].lastEdited = moment().format();

          return {
            ...state,
            communicators: updatedCommunicators,
            syncMeta: setSyncStatus(
              state.syncMeta,
              [activeCommunicator.id],
              SYNC_STATUS.PENDING
            )
          };
        }
      }
      return { ...state };

    case UPDATE_DEFAULT_BOARDS_INCLUDED:
      if (activeCommunicator) {
        const index = state.communicators.indexOf(activeCommunicator);
        if (index !== -1) {
          const updatedCommunicators = [...state.communicators];
          updatedCommunicators[index].defaultBoardsIncluded =
            action.defaultBoardsIncluded;
          updatedCommunicators[index].lastEdited = moment().format();

          return {
            ...state,
            communicators: updatedCommunicators,
            syncMeta: setSyncStatus(
              state.syncMeta,
              [activeCommunicator.id],
              SYNC_STATUS.PENDING
            )
          };
        }
      }
      return { ...state };

    case CREATE_API_COMMUNICATOR_SUCCESS:
      // Gone since the save started, for example because the user logged out.
      if (!hasCommunicator(state, action.communicatorId))
        return { ...state, isFetching: false };

      // need to check if it was the active communicator as well.

      return {
        ...state,
        isFetching: false,
        activeCommunicatorId:
          state.activeCommunicatorId === action.communicatorId
            ? action.communicator.id
            : state.activeCommunicatorId,
        communicators: state.communicators
          // A sync can add the server's copy before this answer arrives. The
          // local one stays, because it has the edits made since the save.
          .filter(
            ({ id }) =>
              id === action.communicatorId || id !== action.communicator.id
          )
          .map((communicator) =>
            communicator.id === action.communicatorId
              ? {
                  ...communicator,
                  id: action.communicator.id,
                  email: action.communicator.email,
                  author: action.communicator.author,
                  lastEdited: action.communicator.lastEdited
                }
              : communicator
          ),
        syncMeta: setSaved(
          state.syncMeta,
          action.communicatorId,
          action.communicator.id,
          action.editedWhileSaving
        )
      };
    case CREATE_API_COMMUNICATOR_FAILURE:
      return {
        ...state,
        isFetching: false
      };
    case CREATE_API_COMMUNICATOR_STARTED:
      return {
        ...state,
        isFetching: true
      };
    case UPDATE_API_COMMUNICATOR_SUCCESS:
      if (!hasCommunicator(state, action.communicator.id))
        return { ...state, isFetching: false };

      return {
        ...state,
        isFetching: false,
        communicators: state.communicators.map((communicator) =>
          communicator.id === action.communicator.id
            ? {
                ...communicator,
                lastEdited: action.communicator.lastEdited
              }
            : communicator
        ),
        syncMeta: setSaved(
          state.syncMeta,
          action.communicator.id,
          action.communicator.id,
          action.editedWhileSaving
        )
      };
    case UPDATE_API_COMMUNICATOR_FAILURE:
      return {
        ...state,
        isFetching: false
      };
    case UPDATE_API_COMMUNICATOR_STARTED:
      return {
        ...state,
        isFetching: true
      };
    case GET_API_MY_COMMUNICATORS_SUCCESS:
      return {
        ...state,
        isFetching: false
      };
    case GET_API_MY_COMMUNICATORS_FAILURE:
      return {
        ...state,
        isFetching: false
      };
    case GET_API_MY_COMMUNICATORS_STARTED:
      return {
        ...state,
        isFetching: true
      };
    case SYNC_COMMUNICATORS:
      return {
        ...state,
        communicators: action.communicators,
        activeCommunicatorId: action.activeCommunicatorId,
        syncMeta: setSyncStatus(
          state.syncMeta,
          action.pulledIds,
          SYNC_STATUS.SYNCED
        )
      };
    default:
      return state;
  }
}

export default communicatorReducer;

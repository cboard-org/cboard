import { SYNC_STATUS } from '../Board/Board.constants';

/**
 * Get the communicators with edits that still have to reach the server.
 * Only the logged-in user's own ones: the built-in communicator can be edited
 * too, but it is copied to the user before anything is saved.
 * Not memoized: the communicator reducer mutates some state in place.
 * @param {Object} state - Redux state
 * @returns {Array} The user's communicators with syncMeta status: PENDING
 */
export const getPendingSyncCommunicators = (state) => {
  const { communicators, syncMeta } = state.communicator;
  const userEmail = state.app?.userData?.email;
  if (!userEmail) return [];
  return communicators.filter(
    ({ id, email }) =>
      email === userEmail && syncMeta?.[id]?.status === SYNC_STATUS.PENDING
  );
};

/**
 * Check if there are any communicators pending sync
 * @param {Object} state - Redux state
 * @returns {boolean} True if any of the user's communicators needs sync
 */
export const hasPendingSyncCommunicators = (state) =>
  getPendingSyncCommunicators(state).length > 0;

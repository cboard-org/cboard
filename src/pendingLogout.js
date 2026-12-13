import { isRootWriteBlocked, isRootReadTrusted } from './reducers';
import { LOGOUT } from './components/Account/Login/Login.constants';
import { UPDATE_NAVIGATION_SETTINGS } from './components/App/App.constants';

// When the saved state could not be read, nothing is written for the session
// (see createMigratingStorage), so a logout would be undone by the next
// launch. This marker lives outside that state and repeats the logout then.
export const PENDING_LOGOUT_KEY = 'cboard_pending_logout';

const readMarker = () => {
  try {
    return window.localStorage.getItem(PENDING_LOGOUT_KEY);
  } catch (err) {
    return null;
  }
};

const clearMarker = () => {
  try {
    window.localStorage.removeItem(PENDING_LOGOUT_KEY);
  } catch (err) {
    console.warn('Cboard: could not clear the pending logout', err);
  }
};

const isSameUser = (userId, pendingUserId) =>
  Boolean(userId) && String(userId) === pendingUserId;

/**
 * Remembers a logout that this session cannot save.
 */
export function markPendingLogout(userId) {
  if (!userId || !isRootWriteBlocked()) return;
  try {
    window.localStorage.setItem(PENDING_LOGOUT_KEY, String(userId));
  } catch (err) {
    console.warn('Cboard: could not record the pending logout', err);
  }
}

/**
 * Forgets the pending logout when the same user logs in again. Another
 * user's login leaves it, so the user who logged out stays logged out.
 */
export function cancelPendingLogout(userId) {
  if (isSameUser(userId, readMarker())) clearMarker();
}

/**
 * Repeats a logout that an earlier session could not save. Call it once the
 * store has rehydrated. Only the user who logged out is logged out, so a
 * guest's or another user's boards are left alone.
 *
 * The marker is not cleared here after the logout: redux-persist does not
 * report a failed write. It is cleared by a later launch that reads the
 * saved state and finds that user gone.
 */
export function applyPendingLogout(store) {
  const pendingUserId = readMarker();
  if (!pendingUserId) return;

  const userId = store.getState().app?.userData?.id;
  if (isSameUser(userId, pendingUserId)) {
    store.dispatch({
      type: UPDATE_NAVIGATION_SETTINGS,
      payload: { improvePhraseActive: false }
    });
    store.dispatch({ type: LOGOUT });
    return;
  }

  if (isRootReadTrusted()) clearMarker();
}

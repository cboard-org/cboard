import { isRootWriteBlocked } from './reducers';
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
 * Repeats a logout that an earlier session could not save. Call it once the
 * store has rehydrated. Only the user who logged out is logged out, so a
 * guest's or another user's boards are left alone.
 */
export function applyPendingLogout(store, persistor) {
  const pendingUserId = readMarker();
  if (!pendingUserId) return;

  const userId = store.getState().app?.userData?.id;
  if (userId && String(userId) === pendingUserId) {
    store.dispatch({
      type: UPDATE_NAVIGATION_SETTINGS,
      payload: { improvePhraseActive: false }
    });
    store.dispatch({ type: LOGOUT });
  }

  // Keep the marker while this session cannot save either.
  if (isRootWriteBlocked()) return;
  persistor.flush().then(clearMarker, () => {});
}

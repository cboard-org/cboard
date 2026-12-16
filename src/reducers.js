import {
  persistCombineReducers,
  persistReducer,
  createMigrate,
  createTransform
} from 'redux-persist';

import localForage from 'localforage';
import localStorage from 'redux-persist/lib/storage';
import { appInsights } from './appInsights';

import appReducer from './components/App/App.reducer';
import languageProviderReducer from './providers/LanguageProvider/LanguageProvider.reducer';
import scannerProviderReducer from './providers/ScannerProvider/ScannerProvider.reducer';
import gazeSwitchProviderReducer from './providers/GazeSwitchProvider/GazeSwitchProvider.reducer';
import speechProviderReducer from './providers/SpeechProvider/SpeechProvider.reducer';
import boardReducer from './components/Board/Board.reducer';
import communicatorReducer from './components/Communicator/Communicator.reducer';
import notificationsReducer from './components/Notifications/Notifications.reducer';
import subscriptionProviderReducer from './providers/SubscriptionProvider/SubscriptionProvider.reducer';
import { DEFAULT_BOARDS } from '../src/helpers';

localForage.config({
  name: 'cboard',
  storeName: 'cboard_store'
});

// Upper bound for the IndexedDB read and the migration write. redux-persist's own timeout is disabled
// (timeout: 0) so a slow read on a large profile is waited for, not replaced
// by defaults after 5 seconds.
const READ_TIMEOUT_MS = 30000;

const LARGE_VALUE_READ_FAILED = /failed to read large indexeddb value/i;

const chromiumMajorVersion = () => {
  const match = /\bChrome\/(\d+)/.exec(navigator.userAgent);
  return match ? Number(match[1]) : null;
};

// Whether the browser reports the stored record as gone for good, as Chromium
// does when the blob file of a large value is missing: NotReadableError from
// version 132, NotFoundError in 130 and 131. Before 130, including Chromium 93
// in the Windows app, a missing file and a transient failure raise the same
// DataError, which counts as lost there since nothing tells them apart; in 130
// and 131 that DataError means a transient failure. A lost record fails the
// same way on every launch, so skipping writes would never recover it, only
// lose new data.
const isLostRecordError = (err) => {
  if (err?.name === 'NotReadableError') return true;
  if (!LARGE_VALUE_READ_FAILED.test(err?.message)) return false;
  if (err.name === 'NotFoundError') return true;
  const chromium = chromiumMajorVersion();
  return err.name === 'DataError' && chromium !== null && chromium < 130;
};

/**
 * Creates a storage wrapper that migrates data from old storage to new storage.
 *
 * @param {Object} oldStorage - The legacy storage engine (localStorage)
 * @param {Object} newStorage - The new storage engine (localForage/IndexedDB)
 * @returns {Object} A storage engine compatible with redux-persist
 */
export const createMigratingStorage = (
  oldStorage,
  newStorage,
  { readTimeoutMs = READ_TIMEOUT_MS } = {}
) => {
  // Keys whose read failed or timed out. redux-persist cannot tell that from
  // "nothing saved", so it starts on defaults; writing them would overwrite
  // the stored data. Writes to these keys are skipped for the session.
  // A lost record is not added: it is treated as empty, so the next write
  // replaces it instead of every session starting on defaults.
  const unreadKeys = new Set();

  // Keys that stay in the old storage for the session. When IndexedDB cannot
  // be opened, localForage silently falls back to WebSQL or localStorage.
  // Migrating into that store would strand the data: the next launch reads
  // IndexedDB and finds nothing. They migrate on a later launch.
  const legacyKeys = new Set();

  const isOnFallbackDriver = () =>
    typeof newStorage.driver === 'function' &&
    newStorage.driver() !== localForage.INDEXEDDB;

  const withTimeout = (promise, action) => {
    let timer;
    const timeout = new Promise((_, reject) => {
      timer = setTimeout(
        () =>
          reject(
            new Error(`storage ${action} timed out after ${readTimeoutMs}ms`)
          ),
        readTimeoutMs
      );
    });
    return Promise.race([promise, timeout]).finally(() => clearTimeout(timer));
  };

  return {
    /**
     * Retrieves a value from storage, migrating from old to new if necessary.
     * Called by redux-persist on app initialization.
     */
    async getItem(key) {
      let readFailed = false;
      try {
        const newValue = await withTimeout(newStorage.getItem(key), 'read');
        if (newValue !== null && newValue !== undefined) {
          return newValue;
        }
      } catch (err) {
        const lost = isLostRecordError(err);
        if (!lost) {
          readFailed = true;
          unreadKeys.add(key);
        }
        console.warn('Cboard: IndexedDB read failed', err);
        appInsights.trackException({
          exception: err,
          properties: { key, step: 'indexeddb_read', lost: String(lost) }
        });
      }

      try {
        const oldValue = await oldStorage.getItem(key);
        if (oldValue !== null && oldValue !== undefined) {
          if (unreadKeys.has(key)) {
            return oldValue;
          }
          if (isOnFallbackDriver()) {
            console.warn(
              `Cboard: IndexedDB is unavailable, keeping ${key} in localStorage`
            );
            legacyKeys.add(key);
            return oldValue;
          }
          console.log(
            `Cboard: Migrating ${key} from localStorage to IndexedDB...`
          );
          appInsights.trackEvent({
            name: 'StorageMigration_Started',
            properties: { key }
          });
          try {
            await withTimeout(newStorage.setItem(key, oldValue), 'write');
            console.log(`Cboard: Successfully migrated ${key}`);
            appInsights.trackEvent({
              name: 'StorageMigration_Success',
              properties: { key }
            });
            await oldStorage.removeItem(key);
            console.log(`Cboard: Cleaned up ${key} from localStorage`);
            appInsights.trackEvent({
              name: 'StorageMigration_Cleanup',
              properties: { key }
            });
          } catch (writeErr) {
            console.warn('Cboard: Migration write failed', writeErr);
            appInsights.trackException({
              exception: writeErr,
              properties: { key, step: 'migration_write' }
            });
          }
          return oldValue;
        }
      } catch (err) {
        readFailed = true;
        console.warn('Cboard: localStorage read failed', err);
        appInsights.trackException({
          exception: err,
          properties: { key, step: 'localstorage_read' }
        });
      }

      if (readFailed) {
        unreadKeys.add(key);
      }
      return null;
    },

    /**
     * Saves a value to storage.
     * Called by redux-persist whenever Redux state changes.
     * Skipped when the stored value could not be read, so defaults never
     * replace the user's data.
     */
    async setItem(key, value) {
      if (unreadKeys.has(key)) {
        console.warn(`Cboard: skipping write of ${key}, its read failed`);
        return undefined;
      }
      if (legacyKeys.has(key)) {
        return await oldStorage.setItem(key, value);
      }
      return await newStorage.setItem(key, value);
    },

    /**
     * Removes a value from storage.
     * Called by redux-persist when purging state.
     */
    async removeItem(key) {
      if (legacyKeys.has(key)) {
        return await oldStorage.removeItem(key);
      }
      return await newStorage.removeItem(key);
    }
  };
};

const migratingStorage = createMigratingStorage(localStorage, localForage);

export const boardMigrations = {
  0: (state) => {
    return {
      ...state,
      board: {
        ...state.board,
        boards: [...state.board.boards, ...DEFAULT_BOARDS.picSeePal]
      }
    };
  },
  1: (state) => ({
    ...state,
    board: {
      ...state.board,
      syncMeta: state.board?.syncMeta ?? {}
    }
  })
};

// A sync, fetch, or save in flight belongs to the previous process.
// Clear those flags on rehydrate without dropping pending board changes.
export const boardSyncTransform = createTransform(
  null,
  (outboundState) => ({
    ...outboundState,
    isSyncing: false,
    isFetching: false,
    isSaving: false
  }),
  { whitelist: ['board'] }
);

const config = {
  key: 'root',
  storage: migratingStorage,
  blacklist: ['language'],
  version: 1,
  timeout: 0,
  migrate: createMigrate(boardMigrations, { debug: false }),
  transforms: [boardSyncTransform]
};

const languagePersistConfig = {
  key: 'language',
  storage: migratingStorage,
  blacklist: ['langsFetched'],
  timeout: 0
};

export default function createReducer() {
  return persistCombineReducers(config, {
    app: appReducer,
    language: persistReducer(languagePersistConfig, languageProviderReducer),
    speech: speechProviderReducer,
    board: boardReducer,
    communicator: communicatorReducer,
    scanner: scannerProviderReducer,
    gazeSwitch: gazeSwitchProviderReducer,
    notification: notificationsReducer,
    subscription: subscriptionProviderReducer
  });
}

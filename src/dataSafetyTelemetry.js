import { appInsights } from './appInsights';
import { SYNC_STATUS } from './components/Board/Board.constants';
import { isDefaultBoard } from './components/Board/Board.utils';

function trackCounts(name, measurements) {
  try {
    appInsights.trackEvent({ name, measurements });
  } catch {
    // Losing telemetry must not interrupt login, storage or sync.
  }
}

export function trackBoardResetCounts(name, boardState = {}) {
  if (
    name !== 'Login_DiscardedLocalBoards' &&
    name !== 'Logout_DroppedPendingBoards'
  ) {
    return;
  }

  const { boards = [], syncMeta = {} } = boardState;
  const localBoards = boards.filter((board) => board && !isDefaultBoard(board));
  const pendingBoards = localBoards.filter((board) => {
    const meta = syncMeta[board.id];
    return meta?.status === SYNC_STATUS.PENDING && !meta.isDeleted;
  }).length;

  trackCounts(
    name,
    name === 'Login_DiscardedLocalBoards'
      ? { nonDefaultBoards: localBoards.length, pendingBoards }
      : { pendingBoards }
  );
}

function nonNegativeNumber(value) {
  return Number.isFinite(value) && value >= 0;
}

// Read and transmit only these fields. Storage estimates can also contain
// browser-specific usageDetails, which are not part of this telemetry.
export async function reportStorageHealth(forage, storage) {
  const [driver, persisted, estimate] = await Promise.allSettled([
    Promise.resolve().then(async () => {
      await forage.ready();
      return forage.driver();
    }),
    Promise.resolve().then(() => storage?.persisted?.()),
    Promise.resolve().then(() => storage?.estimate?.())
  ]);

  const measurements = {};
  if (driver.status === 'fulfilled' && typeof driver.value === 'string') {
    measurements.nonIndexedDb = Number(driver.value !== forage.INDEXEDDB);
  }
  if (
    persisted.status === 'fulfilled' &&
    typeof persisted.value === 'boolean'
  ) {
    measurements.persisted = Number(persisted.value);
  }
  if (estimate.status === 'fulfilled') {
    const { usage, quota } = estimate.value ?? {};
    if (nonNegativeNumber(usage)) measurements.usageBytes = usage;
    if (nonNegativeNumber(quota)) measurements.quotaBytes = quota;
  }

  if (Object.keys(measurements).length > 0) {
    trackCounts('Storage_Health', measurements);
  }
}

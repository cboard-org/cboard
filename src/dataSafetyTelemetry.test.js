import { appInsights } from './appInsights';
import {
  DEFAULT_BOARD_EMAIL,
  SYNC_STATUS
} from './components/Board/Board.constants';
import {
  reportStorageHealth,
  trackBoardResetCounts
} from './dataSafetyTelemetry';

jest.mock('./appInsights', () => ({ appInsights: { trackEvent: jest.fn() } }));

beforeEach(() => {
  jest.clearAllMocks();
});

test('board reset events are counts only, and count edited defaults but not tombstones', () => {
  const state = {
    boards: [
      // A default board edited while logged out keeps its default id.
      { id: 'root', email: DEFAULT_BOARD_EMAIL },
      { id: 'private-id-1', name: 'Private communication board' },
      { id: 'private-id-2', tiles: [{ label: 'Private symbol' }] }
    ],
    syncMeta: {
      root: { status: SYNC_STATUS.PENDING },
      'private-id-1': { status: SYNC_STATUS.PENDING },
      'private-id-2': { status: SYNC_STATUS.SYNCED },
      'deleted-id': { status: SYNC_STATUS.PENDING, isDeleted: true }
    }
  };

  trackBoardResetCounts('Login_DiscardedLocalBoards', state);
  trackBoardResetCounts('Logout_DroppedPendingBoards', state);

  expect(appInsights.trackEvent.mock.calls).toEqual([
    [
      {
        name: 'Login_DiscardedLocalBoards',
        measurements: { nonDefaultBoards: 2, pendingBoards: 2 }
      }
    ],
    [
      {
        name: 'Logout_DroppedPendingBoards',
        measurements: { pendingBoards: 2 }
      }
    ]
  ]);
});

test('storage reads are optional and telemetry excludes storage breakdown and driver strings', async () => {
  await reportStorageHealth(
    {
      ready: async () => {},
      driver: () => 'localStorageWrapper',
      INDEXEDDB: 'asyncStorage'
    },
    {
      persisted: async () => false,
      estimate: async () => ({
        usage: 13,
        quota: 100,
        usageDetails: { caches: 5 }
      })
    }
  );
  expect(appInsights.trackEvent.mock.calls).toEqual([
    [
      {
        name: 'Storage_Health',
        measurements: {
          nonIndexedDb: 1,
          persisted: 0,
          usageBytes: 13,
          quotaBytes: 100
        }
      }
    ]
  ]);
});

test('unsupported or rejected storage APIs do not turn unknown measurements into zero', async () => {
  await reportStorageHealth(
    {
      ready: async () => {
        throw new Error('unavailable');
      }
    },
    { persisted: async () => true }
  );
  expect(appInsights.trackEvent.mock.calls).toEqual([
    [{ name: 'Storage_Health', measurements: { persisted: 1 } }]
  ]);
});

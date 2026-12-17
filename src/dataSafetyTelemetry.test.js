import { appInsights } from './appInsights';
import { SYNC_STATUS } from './components/Board/Board.constants';
import { isDefaultBoard } from './components/Board/Board.utils';
import {
  reportStorageHealth,
  trackBoardResetCounts
} from './dataSafetyTelemetry';

jest.mock('./appInsights', () => ({ appInsights: { trackEvent: jest.fn() } }));
jest.mock('./components/Board/Board.utils', () => ({
  isDefaultBoard: jest.fn()
}));

beforeEach(() => {
  jest.clearAllMocks();
  isDefaultBoard.mockImplementation((board) => board.id === 'default-id');
});

test('board reset events are counts only, and count edited defaults but not tombstones', () => {
  const state = {
    boards: [
      { id: 'default-id' },
      { id: 'private-id-1', name: 'Private communication board' },
      { id: 'private-id-2', tiles: [{ label: 'Private symbol' }] }
    ],
    syncMeta: {
      'default-id': { status: SYNC_STATUS.PENDING },
      'private-id-1': { status: SYNC_STATUS.PENDING },
      'private-id-2': { status: SYNC_STATUS.SYNCED },
      'deleted-id': { status: SYNC_STATUS.PENDING, isDeleted: true }
    }
  };

  trackBoardResetCounts('Login_DiscardedLocalBoards', state);
  trackBoardResetCounts('Logout_DroppedPendingBoards', state);

  expect(isDefaultBoard).toHaveBeenCalled();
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

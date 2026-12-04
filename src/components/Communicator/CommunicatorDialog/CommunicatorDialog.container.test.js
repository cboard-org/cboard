import { mapStateToProps } from './CommunicatorDialog.container';
import { SYNC_STATUS } from '../../Board/Board.constants';

const createState = (
  boards,
  syncMeta = {},
  communicatorBoards = boards.map((b) => b.id)
) => ({
  board: {
    boards,
    syncMeta,
    activeBoardId: null
  },
  communicator: {
    activeCommunicatorId: 'comm-1',
    communicators: [{ id: 'comm-1', boards: communicatorBoards }]
  },
  language: { lang: 'en-US' },
  app: {
    userData: null,
    displaySettings: {},
    liveHelp: {
      communicatorTour: null,
      isSymbolSearchTourEnabled: false
    }
  }
});

describe('CommunicatorDialog.container', () => {
  describe('mapStateToProps', () => {
    describe('communicatorBoards filtering', () => {
      it('excludes soft-deleted boards from communicator board list', () => {
        const boards = [{ id: 'board-1' }, { id: 'board-2' }];
        const syncMeta = {
          'board-2': { status: SYNC_STATUS.PENDING, isDeleted: true }
        };
        const state = createState(boards, syncMeta);

        const props = mapStateToProps(state, {});

        expect(props.communicatorBoards).toHaveLength(1);
        expect(props.communicatorBoards[0].id).toBe('board-1');
      });

      it('lists communicator boards in communicator order', () => {
        const boards = [{ id: 'b1' }, { id: 'b2' }, { id: 'b3' }];
        const state = createState(boards, {}, ['b3', 'b1', 'b2']);

        const props = mapStateToProps(state, {});

        expect(props.communicatorBoards.map((b) => b.id)).toEqual([
          'b3',
          'b1',
          'b2'
        ]);
      });

      // Note: ordering and filtering are tested with getCommunicatorBoards in
      // Board.selectors.test.js
    });
  });
});

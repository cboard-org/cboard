import { useCallback, useRef } from 'react';
import API from '../../../../api';
import { SECTIONS } from '../CommunicatorDialog.constants';
import messages from '../CommunicatorDialog.messages';
import { moveVisibleBoard } from '../utils/quickAccessOrder';

/**
 * Membership of boards in the active communicator: adding, removing, choosing
 * the root board and reordering. Every write goes through
 * persistCommunicatorBoardIds so the local upsert and the API upsert stay in
 * one place.
 */
const useCommunicatorBoards = ({
  section,
  intl,
  currentCommunicator,
  availableBoards,
  addBoards,
  pushCommunicator,
  showNotification,
  refetch
}) => {
  // Writes that wait for a board to load must build on the communicator as it
  // is when they land, not as it was on click, or they undo the writes that
  // finished in the meantime.
  const currentCommunicatorRef = useRef(currentCommunicator);
  currentCommunicatorRef.current = currentCommunicator;

  const persistCommunicatorBoardIds = useCallback(
    async (boardIds) => {
      try {
        await pushCommunicator({
          ...currentCommunicatorRef.current,
          boards: boardIds
        });
      } catch (err) {
        console.error('Error upserting communicator', err);
      }
    },
    [pushCommunicator]
  );

  /**
   * My Boards and Community list boards straight from the API, but the tray
   * and the board view only resolve boards that are in the local store. Pull
   * in a board before it joins the communicator so it can be shown. Resolves
   * false, after telling the user, when the board could not be fetched.
   */
  const ensureBoardIsLocal = useCallback(
    async (board) => {
      if (availableBoards.findIndex((b) => b.id === board.id) >= 0) {
        return true;
      }
      try {
        const boardData = await API.getBoard(board.id);
        addBoards([boardData]);
        return true;
      } catch (e) {
        showNotification(intl.formatMessage(messages.boardCopyError));
        return false;
      }
    },
    [availableBoards, addBoards, showNotification, intl]
  );

  const addOrRemoveFromCommunicator = useCallback(
    async (board) => {
      // Add or remove is decided by what the user clicked; the ids to write
      // are read after the board has loaded.
      const isMember = currentCommunicator.boards.includes(board.id);
      if (!isMember && !(await ensureBoardIsLocal(board))) {
        return;
      }
      const currentIds = currentCommunicatorRef.current.boards;
      let nextIds = currentIds;
      if (isMember) {
        nextIds = currentIds.filter((id) => id !== board.id);
      } else if (!currentIds.includes(board.id)) {
        nextIds = [...currentIds, board.id];
      }

      showNotification(
        intl.formatMessage(
          isMember
            ? messages.boardRemovedFromCommunicator
            : messages.boardAddedToCommunicator
        )
      );

      await persistCommunicatorBoardIds(nextIds);
    },
    [
      currentCommunicator,
      persistCommunicatorBoardIds,
      ensureBoardIsLocal,
      showNotification,
      intl
    ]
  );

  const addOrRemoveBoard = useCallback(
    async (board) => {
      if (section === SECTIONS.MY_COMMUNICATOR) {
        await persistCommunicatorBoardIds(
          currentCommunicator.boards.filter((id) => id !== board.id)
        );
        refetch();
        return;
      }
      await addOrRemoveFromCommunicator(board);
    },
    [
      section,
      currentCommunicator,
      persistCommunicatorBoardIds,
      addOrRemoveFromCommunicator,
      refetch
    ]
  );

  /**
   * Home can be set from My Boards on a board that is not in Quick access yet.
   * The root must always be a member of the communicator: the tray only lists
   * member boards, and the add-to-Quick-access action is disabled for the
   * root, so a non-member root could never be added afterwards.
   */
  const setRootBoard = useCallback(
    async (board) => {
      if (!(await ensureBoardIsLocal(board))) {
        return;
      }
      const communicator = currentCommunicatorRef.current;
      const currentIds = communicator.boards;
      const updatedCommunicatorData = {
        ...communicator,
        rootBoard: board.id,
        boards: currentIds.includes(board.id)
          ? currentIds
          : [...currentIds, board.id]
      };
      try {
        await pushCommunicator(updatedCommunicatorData);
      } catch (err) {
        console.error('Error upserting communicator', err);
      }
    },
    [pushCommunicator, ensureBoardIsLocal]
  );

  /**
   * Moves a board one slot up (delta -1) or down (delta 1) among the ids the
   * tray is actually showing, leaving ids with no visible board untouched at
   * their current index. Skips the write entirely when the move is a no-op.
   */
  const reorderCommunicatorBoards = useCallback(
    async (boardId, delta, visibleIds) => {
      const currentIds = currentCommunicator.boards;
      const nextIds = moveVisibleBoard(currentIds, visibleIds, boardId, delta);
      if (nextIds === currentIds) {
        return;
      }
      await persistCommunicatorBoardIds(nextIds);
    },
    [currentCommunicator, persistCommunicatorBoardIds]
  );

  return {
    addOrRemoveBoard,
    setRootBoard,
    reorderCommunicatorBoards,
    ensureBoardIsLocal
  };
};

export default useCommunicatorBoards;

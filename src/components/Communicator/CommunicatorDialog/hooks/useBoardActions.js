import { useCallback } from 'react';
import history from '../../../../history';
import useCommunicatorBoards from './useCommunicatorBoards';
import useBoardCrud from './useBoardCrud';
import useBoardExport from './useBoardExport';

/**
 * All the board/communicator business logic, extracted from the old
 * CommunicatorDialog container. Receives the redux state/dispatchers as deps
 * (the container stays the redux boundary) plus the active section and the
 * fetcher mutators so the visible list stays in sync after each operation.
 *
 * Composes three hooks along the seams of what they touch: communicator
 * membership, board lifecycle and export.
 */
const useBoardActions = ({
  section,
  intl,
  userData,
  language,
  communicators,
  currentCommunicator,
  availableBoards,
  // dispatchers
  createBoard,
  updateBoard,
  addBoards,
  deleteBoard,
  deleteApiBoard,
  updateApiBoard,
  updateApiObjectsNoChild,
  addBoardCommunicator,
  verifyAndUpsertCommunicator,
  pushCommunicator,
  showNotification,
  // fetcher mutators
  refetch,
  removeBoardFromList,
  replaceBoardInList,
  switchBoard,
  onClose
}) => {
  const { ensureBoardIsLocal, ...communicatorActions } = useCommunicatorBoards({
    section,
    intl,
    currentCommunicator,
    availableBoards,
    addBoards,
    pushCommunicator,
    showNotification,
    refetch
  });

  const crudActions = useBoardCrud({
    intl,
    userData,
    language,
    communicators,
    currentCommunicator,
    availableBoards,
    createBoard,
    updateBoard,
    deleteBoard,
    deleteApiBoard,
    updateApiBoard,
    updateApiObjectsNoChild,
    addBoardCommunicator,
    verifyAndUpsertCommunicator,
    pushCommunicator,
    showNotification,
    removeBoardFromList,
    replaceBoardInList
  });

  const exportActions = useBoardExport({ intl, showNotification });

  // The mounted board view does not fetch a board it cannot find, so switching
  // to one that is not in the store would leave it loading forever.
  const showBoard = useCallback(
    async (board) => {
      if (!(await ensureBoardIsLocal(board))) {
        return;
      }
      switchBoard(board.id);
      history.replace(`/board/${board.id}`);
      onClose();
    },
    [ensureBoardIsLocal, switchBoard, onClose]
  );

  return {
    ...communicatorActions,
    ...crudActions,
    ...exportActions,
    showBoard
  };
};

export default useBoardActions;

import { useCallback } from 'react';
import API from '../../../../api';
import messages from '../CommunicatorDialog.messages';
import { isLoggedIn } from '../utils/userData';

/**
 * Lifecycle of the boards themselves: copying (which walks the whole linked
 * board tree), publishing, deleting, updating and reporting. Communicator
 * membership lives in useCommunicatorBoards; the only overlap is that copying a
 * board also drops the copy into the active communicator, and that deleting one
 * takes it out of all of them.
 */
const useBoardCrud = ({
  intl,
  userData,
  language,
  copyBoardTree,
  updateBoard,
  deleteBoard,
  deleteApiBoard,
  updateApiBoard,
  removeBoardFromCommunicators,
  showNotification,
  refetch,
  removeBoardFromList,
  replaceBoardInList
}) => {
  const copyBoard = useCallback(
    async (board) => {
      try {
        const failedBoardIds = [];
        await copyBoardTree(board, intl, { failedBoardIds });
        showNotification(
          intl.formatMessage(
            failedBoardIds.length
              ? messages.boardCopiedPartially
              : messages.boardAddedToCommunicator
          )
        );
      } catch (err) {
        console.log(err.message);
        showNotification(intl.formatMessage(messages.boardCopyError));
      }
    },
    [copyBoardTree, showNotification, intl]
  );

  const cloneBoard = useCallback(
    async (board) => {
      try {
        await copyBoardTree(board, intl, {
          addToCommunicator: false,
          formatClonedName: (name) =>
            intl.formatMessage(messages.copyOfBoard, { name })
        });
        refetch?.();
        showNotification(intl.formatMessage(messages.boardCloned));
      } catch (err) {
        console.log(err.message);
        const displayName = board.name || intl.formatMessage(messages.noTitle);
        showNotification(
          intl.formatMessage(messages.boardCloneError, { name: displayName })
        );
      }
    },
    [copyBoardTree, refetch, showNotification, intl]
  );

  const deleteMyBoard = useCallback(
    async (board) => {
      deleteBoard(board.id);

      if (isLoggedIn(userData)) {
        try {
          await deleteApiBoard(board.id);
        } catch (err) {}
      }

      await removeBoardFromCommunicators(board.id);

      removeBoardFromList(board.id);
      showNotification(intl.formatMessage(messages.boardDeleted));
    },
    [
      userData,
      deleteBoard,
      deleteApiBoard,
      removeBoardFromCommunicators,
      removeBoardFromList,
      showNotification,
      intl
    ]
  );

  const updateMyBoard = useCallback(
    async (board) => {
      updateBoard(board);
      replaceBoardInList(board);
      if (isLoggedIn(userData)) {
        try {
          const savedBoard = await updateApiBoard(board);
          replaceBoardInList(savedBoard);
        } catch (err) {}
      }
    },
    [userData, updateBoard, updateApiBoard, replaceBoardInList]
  );

  const publishBoard = useCallback(
    async (board) => {
      const boardData = { ...board, isPublic: !board.isPublic };
      showNotification(
        intl.formatMessage(
          boardData.isPublic
            ? messages.boardPublished
            : messages.boardUnpublished
        )
      );
      await updateMyBoard(boardData);
    },
    [updateMyBoard, showNotification, intl]
  );

  const boardReport = useCallback(
    async (reportedBoardData) => {
      reportedBoardData.whistleblower.language = language.lang;
      await API.boardReport(reportedBoardData);
    },
    [language]
  );

  return {
    copyBoard,
    cloneBoard,
    publishBoard,
    deleteMyBoard,
    updateMyBoard,
    boardReport
  };
};

export default useBoardCrud;

import { useCallback } from 'react';
import API from '../../../../api';
import messages from '../CommunicatorDialog.messages';

/**
 * Lifecycle of the boards themselves: copying (which walks the whole linked
 * board tree), publishing, deleting, updating and reporting. Communicator
 * membership lives in useCommunicatorBoards; the only overlap is that copying a
 * board also drops the copy into the active communicator.
 */
const useBoardCrud = ({
  intl,
  language,
  communicators,
  copyBoardTree,
  updateBoard,
  deleteBoard,
  pushCommunicator,
  showNotification,
  removeBoardFromList,
  replaceBoardInList
}) => {
  const copyBoard = useCallback(
    async (board) => {
      try {
        await copyBoardTree(board, intl);
        showNotification(intl.formatMessage(messages.boardAddedToCommunicator));
      } catch (err) {
        console.log(err.message);
        showNotification(intl.formatMessage(messages.boardCopyError));
      }
    },
    [copyBoardTree, showNotification, intl]
  );

  const deleteMyBoard = useCallback(
    async (board) => {
      deleteBoard(board.id);

      for await (const comm of communicators) {
        if (comm.boards.includes(board.id)) {
          const filteredCommunicator = {
            ...comm,
            boards: comm.boards.filter((b) => b !== board.id)
          };
          try {
            await pushCommunicator(filteredCommunicator);
          } catch (err) {
            console.error('Error upserting communicator', err);
          }
        }
      }

      removeBoardFromList(board.id);
      showNotification(intl.formatMessage(messages.boardDeleted));
    },
    [
      communicators,
      deleteBoard,
      pushCommunicator,
      removeBoardFromList,
      showNotification,
      intl
    ]
  );

  const updateMyBoard = useCallback(
    async (board) => {
      updateBoard(board);
      replaceBoardInList(board);
    },
    [updateBoard, replaceBoardInList]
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
    publishBoard,
    deleteMyBoard,
    updateMyBoard,
    boardReport
  };
};

export default useBoardCrud;

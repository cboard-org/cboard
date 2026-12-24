import { useCallback } from 'react';
import API from '../../../../api';
import messages from '../CommunicatorDialog.messages';
import { isLoggedIn } from '../utils/userData';

/**
 * Lifecycle of the boards themselves: copying (which walks the whole linked
 * board tree), publishing, deleting, updating and reporting. Communicator
 * membership lives in useCommunicatorBoards; the only overlap is that copying a
 * board also drops the copy into the active communicator.
 */
const useBoardCrud = ({
  intl,
  userData,
  language,
  communicators,
  copyBoardTree,
  updateBoard,
  deleteBoard,
  deleteApiBoard,
  updateApiBoard,
  withCurrentIds,
  pushCommunicator,
  showNotification,
  refetch,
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
      const { id } = withCurrentIds(board);
      deleteBoard(id);

      if (isLoggedIn(userData)) {
        try {
          await deleteApiBoard(id);
        } catch (err) {}
      }

      for await (const comm of communicators) {
        const hasDefaultBoardIncluded = comm.defaultBoardsIncluded?.some(
          ({ homeBoard }) => homeBoard === id
        );
        if (comm.boards.includes(id) || hasDefaultBoardIncluded) {
          const filteredCommunicator = {
            ...comm,
            boards: comm.boards.filter((b) => b !== id),
            ...(comm.defaultBoardsIncluded && {
              defaultBoardsIncluded: comm.defaultBoardsIncluded.filter(
                ({ homeBoard }) => homeBoard !== id
              )
            })
          };
          try {
            await pushCommunicator(filteredCommunicator, {
              changeActive: false
            });
          } catch (err) {
            console.error('Error upserting communicator', err);
          }
        }
      }

      removeBoardFromList(board.id);
      showNotification(intl.formatMessage(messages.boardDeleted));
    },
    [
      userData,
      communicators,
      deleteBoard,
      deleteApiBoard,
      withCurrentIds,
      pushCommunicator,
      removeBoardFromList,
      showNotification,
      intl
    ]
  );

  const updateMyBoard = useCallback(
    async (board) => {
      const currentBoard = withCurrentIds(board);
      // The list still has the board under the ID it was opened with.
      const replaceInList = (updated) =>
        replaceBoardInList({ ...updated, id: board.id });

      updateBoard(currentBoard);
      replaceInList(currentBoard);
      if (isLoggedIn(userData)) {
        try {
          replaceInList(await updateApiBoard(currentBoard));
        } catch (err) {}
      }
    },
    [userData, updateBoard, updateApiBoard, withCurrentIds, replaceBoardInList]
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

import defaultBoardSets from './defaultBoards';

const defaultCommunicators = [
  {
    id: 'cboard_default',
    name: "Cboard's Communicator",
    description: "Cboard's default communicator",
    author: 'Cboard Team',
    email: 'support@cboard.io',
    rootBoard: 'root',
    boards: ['root'],
    defaultBoardsIncluded: Object.entries(defaultBoardSets).map(
      ([nameOnJSON, { boards }]) => ({ nameOnJSON, homeBoard: boards[0].id })
    )
  }
];

export default defaultCommunicators;

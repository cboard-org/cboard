import React from 'react';
import { mount } from 'enzyme';
import IconButton from '@material-ui/core/IconButton';
import QuickAccessTray from './QuickAccessTray';

jest.mock('../CommunicatorDialog.messages', () => ({
  __esModule: true,
  default: new Proxy(
    {},
    {
      get: (target, prop) => ({
        id: String(prop),
        defaultMessage: String(prop)
      })
    }
  )
}));

jest.mock('../../../UI/Dashboard/ItemThumb', () => ({
  __esModule: true,
  default: () => null
}));

const intl = {
  formatMessage: ({ defaultMessage }) => defaultMessage
};

// Already in communicator order, as getCommunicatorBoards returns them.
const boards = [
  { id: 'b3', name: 'Escuela', tiles: [] },
  { id: 'b1', name: 'General', tiles: [] },
  { id: 'b2', name: 'Comidas', tiles: [] }
];

const render = (props = {}) =>
  mount(
    <QuickAccessTray
      intl={intl}
      boards={boards}
      communicator={{ rootBoard: 'b1', boards: ['b3', 'b1', 'b2'] }}
      activeBoardId={null}
      busyBoardId={null}
      hasAuth={true}
      onSetRoot={jest.fn()}
      onRemove={jest.fn()}
      onMove={jest.fn()}
      onGoToMyBoards={jest.fn()}
      {...props}
    />
  );

const namesOf = (wrapper) =>
  wrapper.find('QuickAccessRow').map((row) => row.prop('board').name);

const moveButtons = (wrapper, index) =>
  wrapper.find('QuickAccessRow').at(index).find(IconButton);

describe('QuickAccessTray', () => {
  it('renders rows in the order it receives the boards', () => {
    const wrapper = render({
      communicator: { rootBoard: 'b1', boards: ['b1', 'b2', 'b3'] }
    });
    expect(namesOf(wrapper)).toEqual(['Escuela', 'General', 'Comidas']);
  });

  it('renders the empty state when nothing is in quick access', () => {
    const wrapper = render({
      boards: [],
      communicator: { rootBoard: null, boards: [] }
    });
    expect(wrapper.text()).toContain('quickAccessEmpty');
    expect(wrapper.find('QuickAccessRow')).toHaveLength(0);
  });

  it('disables Move up on the first row', () => {
    const up = moveButtons(render(), 0).filterWhere(
      (node) => node.prop('data-testid') === 'move-up'
    );
    expect(up.first().prop('disabled')).toBe(true);
  });

  it('disables Move down on the last row', () => {
    const down = moveButtons(render(), 2).filterWhere(
      (node) => node.prop('data-testid') === 'move-down'
    );
    expect(down.first().prop('disabled')).toBe(true);
  });

  it('reports a move with the id, the direction and the visible ids', () => {
    const onMove = jest.fn();
    moveButtons(render({ onMove }), 1)
      .filterWhere((node) => node.prop('data-testid') === 'move-up')
      .first()
      .simulate('click');

    expect(onMove).toHaveBeenCalledWith('b1', -1, ['b3', 'b1', 'b2']);
  });

  it('offers a jump to My Boards', () => {
    const onGoToMyBoards = jest.fn();
    const wrapper = render({ onGoToMyBoards });
    wrapper
      .find('button')
      .filterWhere((node) => node.prop('data-testid') === 'go-to-my-boards')
      .first()
      .simulate('click');
    expect(onGoToMyBoards).toHaveBeenCalled();
  });

  it('disables set as home board when the user is not logged in', () => {
    const setRoot = render({ hasAuth: false })
      .find(IconButton)
      .filterWhere((node) => node.prop('data-testid') === 'set-root');

    expect(setRoot.length).toBe(3);
    setRoot.forEach((node) => expect(node.prop('disabled')).toBe(true));
  });

  it('enables set as home board for non-root rows when logged in', () => {
    const setRoot = render()
      .find(IconButton)
      .filterWhere((node) => node.prop('data-testid') === 'set-root');

    expect(setRoot.at(0).prop('disabled')).toBe(false);
  });
});

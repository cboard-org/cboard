import React from 'react';
import { render, screen } from '@testing-library/react';
import userEvent from '@testing-library/user-event';
import { IntlProvider, injectIntl } from 'react-intl';
import QuickAccessTray from './QuickAccessTray';

const QuickAccessTrayWithIntl = injectIntl(QuickAccessTray);

// Already in communicator order, as getCommunicatorBoards returns them.
const boards = [
  { id: 'b3', name: 'Escuela', tiles: [] },
  { id: 'b1', name: 'General', tiles: [] },
  { id: 'b2', name: 'Comidas', tiles: [] }
];

function renderTray(props) {
  render(
    <IntlProvider locale="en">
      <QuickAccessTrayWithIntl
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
    </IntlProvider>
  );
}

describe('QuickAccessTray', () => {
  it('renders rows in the order it receives the boards', () => {
    renderTray({
      communicator: { rootBoard: 'b1', boards: ['b1', 'b2', 'b3'] }
    });

    const rows = screen.getAllByRole('listitem');
    expect(rows).toHaveLength(3);
    expect(rows[0]).toHaveTextContent('Escuela');
    expect(rows[1]).toHaveTextContent('General');
    expect(rows[2]).toHaveTextContent('Comidas');
  });

  it('renders the empty state when nothing is in quick access', () => {
    renderTray({
      boards: [],
      communicator: { rootBoard: null, boards: [] }
    });

    expect(
      screen.getByText('Your communicator bar is empty.')
    ).toBeInTheDocument();
    expect(screen.queryByRole('listitem')).not.toBeInTheDocument();
  });

  it('disables Move up on the first row', () => {
    renderTray();

    expect(
      screen.getByRole('button', { name: 'Move up: Escuela' })
    ).toBeDisabled();
  });

  it('disables Move down on the last row', () => {
    renderTray();

    expect(
      screen.getByRole('button', { name: 'Move down: Comidas' })
    ).toBeDisabled();
  });

  it('reports a move with the id, the direction and the visible ids', async () => {
    const user = userEvent.setup();
    const onMove = jest.fn();
    renderTray({ onMove });

    await user.click(screen.getByRole('button', { name: 'Move up: General' }));

    expect(onMove).toHaveBeenCalledWith('b1', -1, ['b3', 'b1', 'b2']);
  });

  it('reports a move down with direction 1', async () => {
    const user = userEvent.setup();
    const onMove = jest.fn();
    renderTray({ onMove });

    await user.click(
      screen.getByRole('button', { name: 'Move down: General' })
    );

    expect(onMove).toHaveBeenCalledWith('b1', 1, ['b3', 'b1', 'b2']);
  });

  it('removes the clicked board from quick access', async () => {
    const user = userEvent.setup();
    const onRemove = jest.fn();
    renderTray({ onRemove });

    await user.click(
      screen.getByRole('button', { name: 'Remove from quick access: Escuela' })
    );

    expect(onRemove).toHaveBeenCalledWith(boards[0]);
  });

  it('disables Remove for the root board', () => {
    renderTray();

    expect(
      screen.getByRole('button', { name: 'Remove from quick access: General' })
    ).toBeDisabled();
  });

  it('sets the clicked board as the root board', async () => {
    const user = userEvent.setup();
    const onSetRoot = jest.fn();
    renderTray({ onSetRoot });

    await user.click(
      screen.getByRole('button', { name: 'Set as Root Board: Comidas' })
    );

    expect(onSetRoot).toHaveBeenCalledWith(boards[2]);
  });

  it('offers a jump to My Boards', async () => {
    const user = userEvent.setup();
    const onGoToMyBoards = jest.fn();
    renderTray({ onGoToMyBoards });

    await user.click(
      screen.getByRole('button', { name: 'Add a board from My Boards' })
    );

    expect(onGoToMyBoards).toHaveBeenCalled();
  });

  it('disables set as home board when the user is not logged in', () => {
    renderTray({ hasAuth: false });

    const setRoot = screen.getAllByRole('button', {
      name: /^Set as Root Board: /
    });
    expect(setRoot).toHaveLength(3);
    setRoot.forEach((button) => expect(button).toBeDisabled());
  });

  it('enables set as home board for non-root rows when logged in', () => {
    renderTray();

    expect(
      screen.getByRole('button', { name: 'Set as Root Board: Escuela' })
    ).toBeEnabled();
  });
});

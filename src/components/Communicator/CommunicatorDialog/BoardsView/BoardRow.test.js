import React from 'react';
import { render, screen } from '@testing-library/react';
import userEvent from '@testing-library/user-event';
import { IntlProvider, injectIntl } from 'react-intl';
import BoardRow from './BoardRow';

const BoardRowWithIntl = injectIntl(BoardRow);

const board = {
  id: 'b2',
  name: 'Comidas',
  tiles: [],
  author: 'Tester',
  lastEdited: '2026-01-01T00:00:00.000Z'
};

function renderRow(props) {
  render(
    <IntlProvider locale="en">
      <BoardRowWithIntl
        board={board}
        communicator={{ rootBoard: 'b1', boards: ['b1'] }}
        activeBoardId="b1"
        selected={false}
        busy={false}
        onSelect={jest.fn()}
        onToggleQuickAccess={jest.fn()}
        registerTrigger={jest.fn()}
        {...props}
      />
    </IntlProvider>
  );
}

describe('BoardRow', () => {
  it('calls onSelect when activated', async () => {
    const user = userEvent.setup();
    const onSelect = jest.fn();
    renderRow({ onSelect });

    await user.click(screen.getByRole('button', { name: /Comidas/ }));

    expect(onSelect).toHaveBeenCalledWith('b2');
  });

  it('toggles quick access without selecting the row', async () => {
    const user = userEvent.setup();
    const onSelect = jest.fn();
    const onToggleQuickAccess = jest.fn();
    renderRow({ onSelect, onToggleQuickAccess });

    await user.click(
      screen.getByRole('button', { name: 'Add to quick access' })
    );

    expect(onToggleQuickAccess).toHaveBeenCalledWith(board);
    expect(onSelect).not.toHaveBeenCalled();
  });

  it('disables the quick access star on the root board', () => {
    renderRow({ communicator: { rootBoard: 'b2', boards: ['b2'] } });

    expect(
      screen.getByRole('button', { name: 'Remove from quick access' })
    ).toBeDisabled();
  });

  it('keeps the star enabled for a non-root member', () => {
    renderRow({ communicator: { rootBoard: 'zzz', boards: ['b2'] } });

    expect(
      screen.getByRole('button', { name: 'Remove from quick access' })
    ).toBeEnabled();
  });
});

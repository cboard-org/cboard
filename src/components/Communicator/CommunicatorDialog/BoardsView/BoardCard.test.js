import React from 'react';
import { render, screen } from '@testing-library/react';
import userEvent from '@testing-library/user-event';
import { IntlProvider, injectIntl } from 'react-intl';
import BoardCard from './BoardCard';

// The star icons are aria-hidden SVGs with no accessible handle, so stand
// them in with text that tells them apart.
jest.mock('@material-ui/icons/Star', () => ({
  __esModule: true,
  default: () => 'filled-star'
}));
jest.mock('@material-ui/icons/StarBorder', () => ({
  __esModule: true,
  default: () => 'empty-star'
}));

const BoardCardWithIntl = injectIntl(BoardCard);

const board = {
  id: 'b2',
  name: 'Comidas',
  tiles: [],
  lastEdited: '2026-01-01T00:00:00.000Z'
};

function renderCard(props) {
  render(
    <IntlProvider locale="en">
      <BoardCardWithIntl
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

const card = () => screen.getByRole('button', { name: /Comidas/ });

describe('BoardCard', () => {
  it('calls onSelect when activated', async () => {
    const user = userEvent.setup();
    const onSelect = jest.fn();
    renderCard({ onSelect });

    await user.click(card());

    expect(onSelect).toHaveBeenCalledWith('b2');
  });

  it('marks the selected card with aria-current', () => {
    renderCard({ selected: true });

    expect(card()).toHaveAttribute('aria-current', 'true');
  });

  it('leaves aria-current off unselected cards', () => {
    renderCard();

    expect(card()).not.toHaveAttribute('aria-current');
  });

  it('toggles quick access without selecting the board', async () => {
    const user = userEvent.setup();
    const onSelect = jest.fn();
    const onToggleQuickAccess = jest.fn();
    renderCard({ onSelect, onToggleQuickAccess });

    await user.click(
      screen.getByRole('button', { name: 'Add to quick access' })
    );

    expect(onToggleQuickAccess).toHaveBeenCalledWith(board);
    expect(onSelect).not.toHaveBeenCalled();
  });

  it('labels the toggle Add when the board is not in quick access', () => {
    renderCard();

    expect(
      screen.getByRole('button', { name: 'Add to quick access' })
    ).toBeInTheDocument();
  });

  it('marks members with a filled star and a pressed toggle, not colour alone', () => {
    renderCard({ communicator: { rootBoard: 'zzz', boards: ['b2'] } });

    const toggle = screen.getByRole('button', {
      name: 'Remove from quick access'
    });
    expect(toggle).toHaveAttribute('aria-pressed', 'true');
    expect(toggle).toHaveTextContent('filled-star');
    expect(toggle).not.toHaveTextContent('empty-star');
  });

  it('renders no overflow action menu', () => {
    renderCard();

    screen
      .getAllByRole('button')
      .forEach((button) => expect(button).not.toHaveAttribute('aria-haspopup'));
  });

  it('disables the quick access star on the root board', () => {
    renderCard({ communicator: { rootBoard: 'b2', boards: ['b2'] } });

    expect(
      screen.getByRole('button', { name: 'Remove from quick access' })
    ).toBeDisabled();
  });

  it('keeps the star enabled for a non-root member', () => {
    renderCard({ communicator: { rootBoard: 'zzz', boards: ['b2'] } });

    expect(
      screen.getByRole('button', { name: 'Remove from quick access' })
    ).toBeEnabled();
  });
});

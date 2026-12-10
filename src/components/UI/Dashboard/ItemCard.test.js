import React from 'react';
import { render, screen, within } from '@testing-library/react';
import userEvent from '@testing-library/user-event';
import IconButton from '@material-ui/core/IconButton';
import ItemCard from './ItemCard';

jest.mock('./ItemThumb', () => ({
  __esModule: true,
  default: () => null
}));

function renderCard(props) {
  render(
    <ItemCard
      title="Comidas"
      meta={['12 Tiles', 'English']}
      caption="01/01/2026"
      onSelect={jest.fn()}
      {...props}
    />
  );
}

describe('ItemCard', () => {
  it('renders the title, meta and caption', () => {
    renderCard();

    expect(screen.getByText('Comidas')).toBeInTheDocument();
    expect(screen.getByText('12 Tiles · English')).toBeInTheDocument();
    expect(screen.getByText('01/01/2026')).toBeInTheDocument();
  });

  it('calls onSelect when activated', async () => {
    const user = userEvent.setup();
    const onSelect = jest.fn();
    renderCard({ onSelect });

    await user.click(screen.getByRole('button', { name: /Comidas/ }));

    expect(onSelect).toHaveBeenCalled();
  });

  it('marks the selected card with aria-current', () => {
    renderCard({ selected: true });

    expect(screen.getByRole('button', { name: /Comidas/ })).toHaveAttribute(
      'aria-current',
      'true'
    );
  });

  it('leaves aria-current off unselected cards', () => {
    renderCard();

    expect(screen.getByRole('button', { name: /Comidas/ })).not.toHaveAttribute(
      'aria-current'
    );
  });

  it('hands the activation button to buttonRef', () => {
    const buttonRef = jest.fn();
    renderCard({ buttonRef });

    expect(buttonRef).toHaveBeenCalledWith(
      screen.getByRole('button', { name: /Comidas/ })
    );
  });

  it('renders the footer action outside the activation area', async () => {
    const user = userEvent.setup();
    const onSelect = jest.fn();
    const onAction = jest.fn();
    renderCard({
      onSelect,
      action: (
        <IconButton aria-label="Favourite" onClick={onAction}>
          ★
        </IconButton>
      )
    });

    expect(
      within(screen.getByRole('button', { name: /Comidas/ })).queryByRole(
        'button',
        { name: 'Favourite' }
      )
    ).not.toBeInTheDocument();
    await user.click(screen.getByRole('button', { name: 'Favourite' }));
    expect(onAction).toHaveBeenCalled();
    expect(onSelect).not.toHaveBeenCalled();
  });

  it('renders only the activation button without a status or action', () => {
    renderCard();

    expect(screen.getAllByRole('button')).toHaveLength(1);
  });

  it('renders the status in the footer', () => {
    renderCard({ status: <span>Root</span> });

    expect(screen.getByText('Root')).toBeInTheDocument();
    expect(
      within(screen.getByRole('button', { name: /Comidas/ })).queryByText(
        'Root'
      )
    ).not.toBeInTheDocument();
  });

  it('shows a progress indicator while busy', () => {
    renderCard({ busy: true });

    expect(screen.getByRole('progressbar')).toBeInTheDocument();
  });

  it('shows no progress indicator when idle', () => {
    renderCard();

    expect(screen.queryByRole('progressbar')).not.toBeInTheDocument();
  });
});

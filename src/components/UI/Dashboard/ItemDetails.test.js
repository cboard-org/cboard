import React from 'react';
import { render, screen } from '@testing-library/react';
import userEvent from '@testing-library/user-event';
import ItemDetails from './ItemDetails';

jest.mock('./ItemThumb', () => ({
  __esModule: true,
  default: () => null
}));

const actions = [
  { key: 'show', label: 'Show', icon: null, onClick: jest.fn() },
  {
    key: 'clone',
    label: 'Clone',
    icon: null,
    disabled: true,
    onClick: jest.fn()
  },
  {
    key: 'delete',
    label: 'Delete',
    icon: null,
    destructive: true,
    onClick: jest.fn()
  }
];

function renderDetails(props) {
  return render(
    <ItemDetails
      title="Comidas"
      meta={['2 Tiles', '01/01/2026']}
      actions={actions}
      busy={false}
      emptyMessage="Select an item"
      {...props}
    />
  );
}

describe('ItemDetails', () => {
  it('renders the title and meta', () => {
    renderDetails();

    expect(
      screen.getByRole('heading', { level: 2, name: 'Comidas' })
    ).toBeInTheDocument();
    expect(screen.getByText(/2 Tiles/)).toHaveTextContent('2 Tiles·01/01/2026');
  });

  it('hides the title when asked to', () => {
    renderDetails({ hideTitle: true });

    expect(screen.queryByRole('heading')).not.toBeInTheDocument();
  });

  it('renders the chips slot', () => {
    renderDetails({ chips: <span>Root</span> });

    expect(screen.getByText('Root')).toBeInTheDocument();
  });

  it('renders one button per action with a visible label', () => {
    renderDetails();

    expect(
      screen.getAllByRole('button').map((button) => button.textContent)
    ).toEqual(['Show', 'Clone', 'Delete']);
  });

  it('disables an action marked disabled', () => {
    renderDetails();

    expect(screen.getByRole('button', { name: 'Clone' })).toBeDisabled();
    expect(screen.getByRole('button', { name: 'Show' })).toBeEnabled();
  });

  it('disables every action while busy', () => {
    renderDetails({ busy: true });

    expect(screen.getByRole('button', { name: 'Show' })).toBeDisabled();
  });

  it('calls the action handler on click', async () => {
    const user = userEvent.setup();
    const onClick = jest.fn();
    renderDetails({
      actions: [{ key: 'show', label: 'Show', icon: null, onClick }]
    });

    await user.click(screen.getByRole('button', { name: 'Show' }));

    expect(onClick).toHaveBeenCalled();
  });

  it('renders the empty message when nothing is selected', () => {
    const { container } = renderDetails({ empty: true });

    // Nothing but the message renders.
    expect(container).toHaveTextContent(/^Select an item$/);
    expect(screen.queryByRole('heading')).not.toBeInTheDocument();
    expect(screen.queryByRole('button')).not.toBeInTheDocument();
  });
});

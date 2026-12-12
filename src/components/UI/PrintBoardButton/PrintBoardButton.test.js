import React from 'react';
import { render, screen } from '@testing-library/react';
import userEvent from '@testing-library/user-event';

import PrintBoardButton from './PrintBoardButton.component';

describe('PrintBoardButton', () => {
  it('shows a button named by its label and calls onClick when clicked', async () => {
    const user = userEvent.setup();
    const onClick = jest.fn();
    render(<PrintBoardButton label="Print board" onClick={onClick} />);

    const button = screen.getByRole('button', { name: 'Print board' });
    expect(button).toBeEnabled();

    await user.click(button);
    expect(onClick).toHaveBeenCalledTimes(1);
  });

  it('is disabled when disabled is set', () => {
    render(
      <PrintBoardButton label="Print board" onClick={jest.fn()} disabled />
    );

    expect(screen.getByRole('button', { name: 'Print board' })).toBeDisabled();
  });
});

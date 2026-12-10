import React from 'react';
import { render, screen } from '@testing-library/react';
import userEvent from '@testing-library/user-event';

import IconButton from './IconButton';

describe('IconButton', () => {
  test('calls onClick when clicked', async () => {
    const user = userEvent.setup();
    const handleClick = jest.fn();

    render(
      <IconButton label="Go back" onClick={handleClick}>
        <span>icon</span>
      </IconButton>
    );

    const button = screen.getByRole('button', { name: 'Go back' });
    expect(button).toBeEnabled();

    await user.click(button);

    expect(handleClick).toHaveBeenCalledTimes(1);
  });

  test('disables the button when disabled is true', () => {
    render(
      <IconButton label="Go back" disabled>
        <span>icon</span>
      </IconButton>
    );

    expect(screen.getByRole('button', { name: 'Go back' })).toBeDisabled();
  });
});

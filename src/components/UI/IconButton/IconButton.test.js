import React from 'react';
import { render, screen } from '@testing-library/react';
import userEvent from '@testing-library/user-event';

import IconButton from './IconButton';

describe('IconButton', () => {
  it('calls onClick when clicked', async () => {
    const user = userEvent.setup();
    const onClick = jest.fn();
    render(
      <IconButton label="Go back" onClick={onClick}>
        <span>icon</span>
      </IconButton>
    );

    await user.click(screen.getByRole('button', { name: 'Go back' }));

    expect(onClick).toHaveBeenCalledTimes(1);
  });

  it('is disabled when disabled is set', () => {
    render(
      <IconButton label="Go back" disabled>
        <span>icon</span>
      </IconButton>
    );

    expect(screen.getByRole('button', { name: 'Go back' })).toBeDisabled();
  });
});

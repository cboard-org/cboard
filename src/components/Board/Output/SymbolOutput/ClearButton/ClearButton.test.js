import React from 'react';
import { render, screen } from '@testing-library/react';
import userEvent from '@testing-library/user-event';

import ClearButton from './ClearButton';

describe('ClearButton', () => {
  it('calls onClick when the user presses Clear', async () => {
    const user = userEvent.setup();
    const onClick = jest.fn();
    render(<ClearButton onClick={onClick} />);

    await user.click(screen.getByRole('button', { name: 'Clear' }));

    expect(onClick).toHaveBeenCalledTimes(1);
  });

  it('uses the small size by default', () => {
    render(<ClearButton />);

    expect(screen.getByRole('button', { name: 'Clear' })).toHaveClass(
      'Output__button__sm'
    );
  });

  it('uses the large size when output buttons are increased', () => {
    render(<ClearButton increaseOutputButtons />);

    const button = screen.getByRole('button', { name: 'Clear' });
    expect(button).toHaveClass('Output__button__lg');
    expect(button).not.toHaveClass('Output__button__sm');
  });

  it('passes other props such as disabled through to the button', () => {
    render(<ClearButton disabled />);

    expect(screen.getByRole('button', { name: 'Clear' })).toBeDisabled();
  });
});

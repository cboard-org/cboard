import React from 'react';
import { render, screen } from '@testing-library/react';
import userEvent from '@testing-library/user-event';

import TextField from './TextField';

describe('TextField', () => {
  it('shows a labelled text box that reports what the user types', async () => {
    const user = userEvent.setup();
    const onChange = jest.fn();
    render(<TextField id="name" label="Name" onChange={onChange} />);

    const input = screen.getByRole('textbox', { name: 'Name' });
    await user.type(input, 'Ada');

    expect(input).toHaveValue('Ada');
    expect(onChange).toHaveBeenCalledTimes(3);
    expect(input).toBeValid();
  });

  it('marks the text box invalid and shows the error message', () => {
    render(<TextField id="email" label="Email" error="Email is required" />);

    expect(screen.getByRole('textbox', { name: 'Email' })).toBeInvalid();
    expect(screen.getByText('Email is required')).toBeInTheDocument();
  });

  it('renders the adornment passed through InputProps', () => {
    render(
      <TextField
        id="pw"
        label="Password"
        InputProps={{
          endAdornment: <button type="button">Show password</button>
        }}
      />
    );

    expect(
      screen.getByRole('button', { name: 'Show password' })
    ).toBeInTheDocument();
  });
});

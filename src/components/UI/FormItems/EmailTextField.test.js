import React from 'react';
import { render, screen } from '@testing-library/react';

import EmailTextField from './EmailTextField';

describe('EmailTextField', () => {
  it('tells the keyboard to leave the email as typed', () => {
    render(<EmailTextField id="email" label="Email" name="email" />);

    const input = screen.getByRole('textbox', { name: 'Email' });
    expect(input).toHaveAttribute('type', 'text');
    expect(input).toHaveAttribute('inputmode', 'email');
    expect(input).toHaveAttribute('autocapitalize', 'none');
    expect(input).toHaveAttribute('autocorrect', 'off');
    expect(input).toHaveAttribute('spellcheck', 'false');
  });
});

import React from 'react';
import { render, screen } from '@testing-library/react';

import CboardLogo from './CboardLogo.component';

describe('CboardLogo', () => {
  it('shows the white logo with the slogan by default', () => {
    render(<CboardLogo />);

    expect(screen.getByRole('img', { name: 'Cboard Logo' })).toHaveAttribute(
      'src',
      '/images/logo-white-slogan.png'
    );
  });

  it('shows the violet logo when isViolet is set', () => {
    render(<CboardLogo isViolet />);

    expect(screen.getByRole('img', { name: 'Cboard Logo' })).toHaveAttribute(
      'src',
      '/images/logo-violet.svg'
    );
  });

  it('switches to the violet logo when isViolet turns on', () => {
    const { rerender } = render(<CboardLogo />);

    rerender(<CboardLogo isViolet />);

    expect(screen.getByRole('img', { name: 'Cboard Logo' })).toHaveAttribute(
      'src',
      '/images/logo-violet.svg'
    );
  });
});

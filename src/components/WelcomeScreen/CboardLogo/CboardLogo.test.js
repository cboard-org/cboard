import React from 'react';
import { render, screen } from '@testing-library/react';

import CboardLogo from './CboardLogo.component';

describe('CboardLogo', () => {
  it('shows the white logo with the slogan', () => {
    render(<CboardLogo />);

    expect(screen.getByRole('img', { name: 'Cboard Logo' })).toHaveAttribute(
      'src',
      '/images/logo-white-slogan.png'
    );
  });
});

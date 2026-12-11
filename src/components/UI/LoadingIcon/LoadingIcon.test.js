import React from 'react';
import { render, screen } from '@testing-library/react';

import LoadingIcon from './LoadingIcon';

describe('LoadingIcon', () => {
  it('shows a small progress indicator', () => {
    render(<LoadingIcon />);

    const progress = screen.getByRole('progressbar');
    expect(progress).toHaveClass('LoadingIcon');
    expect(progress).toHaveStyle({ width: '14px', height: '14px' });
  });
});

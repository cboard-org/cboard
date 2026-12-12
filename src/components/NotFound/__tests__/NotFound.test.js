import React from 'react';
import { render, screen } from '@testing-library/react';

import NotFound from '../NotFound';

describe('NotFound', () => {
  it('shows the 404 code and says the page does not exist', () => {
    render(<NotFound />);

    expect(screen.getByText('404')).toBeInTheDocument();
    expect(screen.getByText("This page doesn't exist")).toBeInTheDocument();
  });
});

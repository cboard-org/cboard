import React from 'react';
import { render } from '@testing-library/react';

import Circle from './Circle';

// Circle is a decorative SVG swatch with no text, role or label, so no
// accessible query can reach it; query the circle element directly.
function renderCircle(props) {
  const { container } = render(<Circle {...props} />);
  return container.querySelector('circle');
}

describe('Circle', () => {
  it('draws an empty grey outline by default', () => {
    const circle = renderCircle();

    expect(circle).toHaveAttribute('r', '15');
    expect(circle).toHaveAttribute('fill', 'transparent');
    expect(circle).toHaveAttribute('color', 'grey');
    expect(circle).toHaveAttribute('stroke', 'currentColor');
    expect(circle).toHaveAttribute('stroke-width', '1');
  });

  it('draws the given fill, outline color and stroke width', () => {
    const circle = renderCircle({
      fill: 'red',
      color: 'blue',
      strokeWidth: 3
    });

    expect(circle).toHaveAttribute('fill', 'red');
    expect(circle).toHaveAttribute('color', 'blue');
    expect(circle).toHaveAttribute('stroke-width', '3');
  });
});

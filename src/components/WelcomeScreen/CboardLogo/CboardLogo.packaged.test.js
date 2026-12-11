import React from 'react';
import { render, screen } from '@testing-library/react';

import CboardLogo from './CboardLogo.component';

// The image paths are picked when the module loads, so this check lives in
// its own file, where the packaged-app check is mocked from the start.
jest.mock('../../../cordova-util', () => ({ isPackagedApp: () => true }));

describe('CboardLogo in the packaged app', () => {
  it('uses relative image paths', () => {
    const { rerender } = render(<CboardLogo />);
    expect(screen.getByRole('img', { name: 'Cboard Logo' })).toHaveAttribute(
      'src',
      './images/logo-white-slogan.png'
    );

    rerender(<CboardLogo isViolet />);
    expect(screen.getByRole('img', { name: 'Cboard Logo' })).toHaveAttribute(
      'src',
      './images/logo-violet.svg'
    );
  });
});

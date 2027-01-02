import React from 'react';
import { render, screen } from '@testing-library/react';

import CboardLogo from './CboardLogo.component';

// The image path is picked when the module loads, so this check lives in
// its own file, where the packaged-app check is mocked from the start.
rs.mock('../../../cordova-util', () => ({ isPackagedApp: () => true }));

describe('CboardLogo in the packaged app', () => {
  it('uses a relative image path', () => {
    render(<CboardLogo />);
    expect(screen.getByRole('img', { name: 'Cboard Logo' })).toHaveAttribute(
      'src',
      './images/logo-white-slogan.png'
    );
  });
});

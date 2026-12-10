import React from 'react';
import { render, screen, waitFor } from '@testing-library/react';
import userEvent from '@testing-library/user-event';
import { IntlProvider } from 'react-intl';
import { readAndCompressImage } from 'browser-image-resizer';

import InputImage from './InputImage.component';

// src/__mocks__/react-intl.js replaces react-intl in every test.
jest.unmock('react-intl');
// jsdom has no canvas to resize with.
jest.mock('browser-image-resizer', () => ({ readAndCompressImage: jest.fn() }));

describe('InputImage', () => {
  it('hands the resized image and its name to onChange', async () => {
    const user = userEvent.setup();
    const onChange = jest.fn();
    const setIsLoadingImage = jest.fn();
    readAndCompressImage
      .mockResolvedValueOnce('small image')
      .mockResolvedValueOnce('large image');
    render(
      <IntlProvider locale="en">
        <InputImage onChange={onChange} setIsLoadingImage={setIsLoadingImage} />
      </IntlProvider>
    );

    await user.upload(
      screen.getByLabelText('Upload image'),
      new File(['photo'], 'photo.png', { type: 'image/png' })
    );

    await waitFor(() =>
      expect(onChange).toHaveBeenCalledWith(
        'small image',
        'photo.png',
        'large image'
      )
    );
    expect(setIsLoadingImage.mock.calls).toEqual([[true], [false]]);
  });
});

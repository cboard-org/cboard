import React from 'react';
import { render, screen, waitFor } from '@testing-library/react';
import userEvent from '@testing-library/user-event';
import { IntlProvider, injectIntl } from 'react-intl';
import { readAndCompressImage } from 'browser-image-resizer';

import EditBoardDialog from './EditBoardDialog';
import { isCordova } from '../../../../cordova-util';

// jsdom has no canvas to resize with.
jest.mock('browser-image-resizer', () => ({ readAndCompressImage: jest.fn() }));
// Closed, but it still translates every symbol on mount.
jest.mock('../../../Board/SymbolSearch', () => () => null);
jest.mock('../../../../cordova-util', () => ({
  ...jest.requireActual('../../../../cordova-util'),
  isCordova: jest.fn()
}));

const EditBoardDialogWithIntl = injectIntl(EditBoardDialog);

const renderDialog = (board, onUpdateBoard = jest.fn()) =>
  render(
    <IntlProvider locale="en">
      <EditBoardDialogWithIntl
        open
        board={board}
        onUpdateBoard={onUpdateBoard}
        onClose={jest.fn()}
      />
    </IntlProvider>
  );

describe('EditBoardDialog', () => {
  it('saves only the fields the user changed', async () => {
    const user = userEvent.setup();
    const board = { id: 'b1', name: 'Food', description: 'Meals', tiles: [] };
    const onUpdateBoard = jest.fn();
    renderDialog(board, onUpdateBoard);

    await user.type(screen.getByDisplayValue('Food'), ' 2');
    await user.click(screen.getByRole('button', { name: 'Accept' }));

    expect(onUpdateBoard).toHaveBeenCalledWith(board, { name: 'Food 2' });
  });

  it.each([
    ['web', false],
    ['iOS and Windows', true]
  ])('saves a device photo as a data URL caption on %s', async (_, cordova) => {
    isCordova.mockReturnValue(cordova);
    readAndCompressImage.mockResolvedValue(
      new Blob(['photo'], { type: 'image/png' })
    );
    const user = userEvent.setup();
    const onUpdateBoard = jest.fn();
    const board = { id: 'b1', name: 'Food', tiles: [] };
    renderDialog(board, onUpdateBoard);

    await user.upload(
      screen.getByLabelText('Upload image'),
      new File(['photo'], 'photo.png', { type: 'image/png' })
    );
    await waitFor(() =>
      expect(screen.getByRole('img', { name: 'Food' })).toHaveAttribute(
        'src',
        expect.stringMatching(/^data:image\/png;base64,/)
      )
    );
    await user.click(screen.getByRole('button', { name: 'Accept' }));

    expect(onUpdateBoard).toHaveBeenCalledWith(board, {
      caption: expect.stringMatching(/^data:image\/png;base64,/)
    });
  });

  it('shows a bundled caption relative to the app on native apps', () => {
    isCordova.mockReturnValue(true);
    renderDialog({
      id: 'b1',
      name: 'Food',
      tiles: [],
      caption: '/symbols/food.svg'
    });

    expect(screen.getByRole('img', { name: 'Food' })).toHaveAttribute(
      'src',
      './symbols/food.svg'
    );
  });
});

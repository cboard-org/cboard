import React from 'react';
import { IntlProvider } from 'react-intl';
import { act, render, screen } from '@testing-library/react';
import userEvent from '@testing-library/user-event';

import API from '../../../api';
import TileEditor from './TileEditor.component';

let mockInputImageProps = {};
let mockColorSelectProps = {};
let mockImageEditorProps = {};

jest.mock('../../UI/InputImage', () => (props) => {
  mockInputImageProps = props;
  return <div data-testid="input-image" />;
});

jest.mock('../ImageEditor', () => (props) => {
  mockImageEditorProps = props;
  return <div data-testid="image-editor" data-image={props.image} />;
});

jest.mock('../SymbolSearch', () => () => null);
jest.mock('../Symbol', () => () => null);
jest.mock('../Tile', () => ({ children }) => <div>{children}</div>);
jest.mock('../../UI/ColorSelect', () => (props) => {
  mockColorSelectProps = props;
  return null;
});
jest.mock('../../VoiceRecorder', () => () => null);
jest.mock('../../PremiumFeature', () => ({ children }) => <>{children}</>);
jest.mock('./LoadBoardEditor/LoadBoardEditor', () => () => null);
jest.mock('./LostedFolderForLoadBoardAlert', () => ({
  LostedFolderForLoadBoardAlert: () => null
}));

describe('TileEditor Blob URL lifecycle', () => {
  const originalCreateObjectURL = URL.createObjectURL;
  const originalRevokeObjectURL = URL.revokeObjectURL;

  beforeEach(() => {
    let seq = 0;
    URL.createObjectURL = jest.fn(() => `blob:mock-${++seq}`);
    URL.revokeObjectURL = jest.fn();
    mockInputImageProps = {};
    mockImageEditorProps = {};
  });

  afterEach(() => {
    URL.createObjectURL = originalCreateObjectURL;
    URL.revokeObjectURL = originalRevokeObjectURL;
    jest.restoreAllMocks();
  });

  it('reuses Blob URLs across re-renders, revokes replaced blobs, and revokes all URLs on unmount', async () => {
    const user = userEvent.setup();
    const editingTile = {
      id: 't1',
      label: 'Water',
      image: '',
      type: 'button'
    };

    const { unmount } = render(
      <IntlProvider locale="en">
        <TileEditor
          open
          editingTiles={[editingTile]}
          boards={[]}
          folders={[]}
          onClose={jest.fn()}
          onEditSubmit={jest.fn()}
          onAddSubmit={jest.fn()}
        />
      </IntlProvider>
    );

    const blob1 = new Blob(['img-1'], { type: 'image/png' });
    const blobHQ1 = new Blob(['img-hq-1'], { type: 'image/png' });

    act(() => {
      mockInputImageProps.onChange(blob1, 'photo1.png', blobHQ1);
    });

    expect(URL.createObjectURL).toHaveBeenCalledTimes(2);
    const createdBeforeTyping = URL.createObjectURL.mock.calls.length;
    expect(screen.getByTestId('image-editor')).toHaveAttribute(
      'data-image',
      'blob:mock-2'
    );

    const labelInput = screen.getByLabelText(/Label/i);
    await user.type(labelInput, ' cold');

    // Re-rendering on every keystroke must NOT create new Blob URLs.
    expect(URL.createObjectURL).toHaveBeenCalledTimes(createdBeforeTyping);
    expect(screen.getByTestId('image-editor')).toHaveAttribute(
      'data-image',
      'blob:mock-2'
    );

    // Replacing the edited blob revokes the previous edited blob URL.
    const editedBlob = new Blob(['edited-img'], { type: 'image/png' });
    act(() => {
      mockImageEditorProps.onImageEditorDone(editedBlob);
    });

    expect(URL.revokeObjectURL).toHaveBeenCalledWith('blob:mock-1');
    expect(URL.createObjectURL).toHaveBeenCalledTimes(3);

    // Unmounting revokes every remaining active Blob URL.
    unmount();

    expect(URL.revokeObjectURL).toHaveBeenCalledWith('blob:mock-2');
    expect(URL.revokeObjectURL).toHaveBeenCalledWith('blob:mock-3');
  });
});

describe('TileEditor while a photo is still uploading', () => {
  const originalCreateObjectURL = URL.createObjectURL;
  const originalRevokeObjectURL = URL.revokeObjectURL;

  beforeEach(() => {
    let seq = 0;
    URL.createObjectURL = jest.fn(() => `blob:mock-${++seq}`);
    URL.revokeObjectURL = jest.fn();
  });

  afterEach(() => {
    URL.createObjectURL = originalCreateObjectURL;
    URL.revokeObjectURL = originalRevokeObjectURL;
    jest.restoreAllMocks();
  });

  it('keeps the next new tile when the upload of the previous one finishes', async () => {
    const user = userEvent.setup();
    const onAddSubmit = jest.fn();
    const uploads = [];
    jest
      .spyOn(API, 'uploadFile')
      .mockImplementation(
        () => new Promise((resolve) => uploads.push(resolve))
      );
    const pickPhoto = (name) => {
      const photo = new Blob([name], { type: 'image/png' });
      act(() => {
        mockInputImageProps.onChange(photo, name, photo);
      });
      return photo;
    };
    const save = () =>
      user.click(screen.getByRole('button', { name: /save/i }));

    render(
      <IntlProvider locale="en">
        <TileEditor
          open
          boards={[]}
          folders={[]}
          userData={{ email: 'user@example.com' }}
          onClose={jest.fn()}
          onEditSubmit={jest.fn()}
          onAddSubmit={onAddSubmit}
        />
      </IntlProvider>
    );
    const label = screen.getByLabelText(/Label/i);

    await user.type(label, 'Apple');
    pickPhoto('apple.png');
    await save();
    expect(label).toHaveValue('');

    await user.type(label, 'Bread');
    const breadPhoto = pickPhoto('bread.png');
    act(() => {
      mockColorSelectProps.onChange({ target: { value: '#ff0000' } });
    });

    await act(async () => uploads[0]('https://example.com/apple.png'));

    expect(onAddSubmit).toHaveBeenCalledTimes(1);
    expect(onAddSubmit.mock.calls[0][0]).toMatchObject({
      label: 'Apple',
      image: 'https://example.com/apple.png',
      backgroundColor: '#fff176'
    });
    expect(label).toHaveValue('Bread');

    await save();
    expect(API.uploadFile).toHaveBeenLastCalledWith(breadPhoto, 'bread.png');
    await act(async () => uploads[1]('https://example.com/bread.png'));

    expect(onAddSubmit).toHaveBeenCalledTimes(2);
    expect(onAddSubmit.mock.calls[1][0]).toMatchObject({
      label: 'Bread',
      image: 'https://example.com/bread.png',
      backgroundColor: '#ff0000'
    });
  });
});

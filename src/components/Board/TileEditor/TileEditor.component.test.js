import React from 'react';
import { IntlProvider } from 'react-intl';
import { act, render, screen } from '@testing-library/react';
import userEvent from '@testing-library/user-event';

import API from '../../../api';
import TileEditor from './TileEditor.component';

let mockInputImageProps = {};
let mockColorSelectProps = {};
let mockImageEditorProps = {};

rs.mock('../../UI/InputImage', () => (props) => {
  mockInputImageProps = props;
  return <div data-testid="input-image" />;
});

rs.mock('../ImageEditor', () => (props) => {
  mockImageEditorProps = props;
  return <div data-testid="image-editor" data-image={props.image} />;
});

rs.mock('../SymbolSearch', () => () => null);
rs.mock('../Symbol', () => () => null);
rs.mock('../Tile', () => ({ children }) => <div>{children}</div>);
rs.mock('../../UI/ColorSelect', () => (props) => {
  mockColorSelectProps = props;
  return null;
});
rs.mock('../../VoiceRecorder', () => () => null);
rs.mock('../../PremiumFeature', () => ({ children }) => <>{children}</>);
rs.mock('./LoadBoardEditor/LoadBoardEditor', () => () => null);
rs.mock('./LostedFolderForLoadBoardAlert', () => ({
  LostedFolderForLoadBoardAlert: () => null
}));

describe('TileEditor Blob URL lifecycle', () => {
  const originalCreateObjectURL = URL.createObjectURL;
  const originalRevokeObjectURL = URL.revokeObjectURL;

  beforeEach(() => {
    let seq = 0;
    URL.createObjectURL = rs.fn(() => `blob:mock-${++seq}`);
    URL.revokeObjectURL = rs.fn();
    mockInputImageProps = {};
    mockImageEditorProps = {};
  });

  afterEach(() => {
    URL.createObjectURL = originalCreateObjectURL;
    URL.revokeObjectURL = originalRevokeObjectURL;
    rs.restoreAllMocks();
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
          onClose={rs.fn()}
          onEditSubmit={rs.fn()}
          onAddSubmit={rs.fn()}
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
    URL.createObjectURL = rs.fn(() => `blob:mock-${++seq}`);
    URL.revokeObjectURL = rs.fn();
  });

  afterEach(() => {
    URL.createObjectURL = originalCreateObjectURL;
    URL.revokeObjectURL = originalRevokeObjectURL;
    rs.restoreAllMocks();
  });

  it('keeps the next new tile when the upload of the previous one finishes', async () => {
    const user = userEvent.setup();
    const onAddSubmit = rs.fn();
    const uploads = [];
    rs.spyOn(API, 'uploadFile').mockImplementation(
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
          onClose={rs.fn()}
          onEditSubmit={rs.fn()}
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

describe('TileEditor when the board changes while editing a tile', () => {
  const water = {
    id: 't1',
    label: 'Water',
    vocalization: '',
    image: '/old.png',
    loadBoard: 'shortId',
    type: 'folder'
  };

  it.each([
    ['the same tile in a new array', [water], {}],
    ['a new copy of the tile', [{ ...water }], {}],
    [
      'a tile with a new photo and folder ID',
      [{ ...water, image: '/new.png', loadBoard: 'longId' }],
      { image: '/new.png', loadBoard: 'longId' }
    ],
    ['no tiles, because the selection was cleared', [], {}]
  ])('keeps the edits when it gets %s', async (_, nextTiles, updates) => {
    const user = userEvent.setup();
    const onEditSubmit = rs.fn();
    const onAddSubmit = rs.fn();
    const editor = (editingTiles) => (
      <IntlProvider locale="en">
        <TileEditor
          open
          editingTiles={editingTiles}
          boards={[]}
          folders={[]}
          userData={{}}
          onClose={rs.fn()}
          onEditSubmit={onEditSubmit}
          onAddSubmit={onAddSubmit}
        />
      </IntlProvider>
    );
    const { rerender } = render(editor([water]));
    const vocalization = screen.getByLabelText(/Vocalization/i);

    await user.type(vocalization, 'I need water');
    rerender(editor(nextTiles));
    expect(vocalization).toHaveValue('I need water');

    await user.click(screen.getByRole('button', { name: /save/i }));
    expect(onAddSubmit).not.toHaveBeenCalled();
    expect(onEditSubmit).toHaveBeenCalledWith([
      { ...water, ...updates, vocalization: 'I need water' }
    ]);
  });

  it('loads the current tile each time it opens', () => {
    const editor = (open, editingTiles) => (
      <IntlProvider locale="en">
        <TileEditor
          open={open}
          editingTiles={editingTiles}
          boards={[]}
          folders={[]}
          userData={{}}
          onClose={rs.fn()}
          onEditSubmit={rs.fn()}
          onAddSubmit={rs.fn()}
        />
      </IntlProvider>
    );
    const { rerender } = render(editor(true, [water]));
    rerender(editor(false, []));
    rerender(editor(true, [{ ...water, label: 'Juice' }]));

    expect(screen.getByLabelText(/Label/i)).toHaveValue('Juice');
  });
});

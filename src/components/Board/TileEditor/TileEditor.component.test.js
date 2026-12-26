import React from 'react';
import { IntlProvider } from 'react-intl';
import { act, render, screen } from '@testing-library/react';
import userEvent from '@testing-library/user-event';

import TileEditor from './TileEditor.component';

let mockInputImageProps = {};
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
rs.mock('../../UI/ColorSelect', () => () => null);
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

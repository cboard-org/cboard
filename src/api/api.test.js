import API from './api';
import { isAndroid } from '../cordova-util';

jest.mock('../store');
jest.mock('../cordova-util', () => ({
  ...jest.requireActual('../cordova-util'),
  isAndroid: jest.fn(() => false)
}));

describe('Cboard API calls', () => {
  describe('uploadBoardLocalMedia', () => {
    afterEach(() => {
      jest.restoreAllMocks();
      isAndroid.mockReturnValue(false);
    });

    it('returns the board untouched when no tiles have local images', async () => {
      const board = {
        id: 'b1',
        tiles: [
          { id: 't1', image: 'https://cdn.example.com/a.png' },
          { id: 't2' }
        ]
      };
      const uploadFromDataURL = jest.spyOn(API, 'uploadFromDataURL');
      const uploadFile = jest.spyOn(API, 'uploadFile');

      const result = await API.uploadBoardLocalMedia(board);

      expect(result).toEqual({ board, hadFailure: false });
      expect(uploadFromDataURL).not.toHaveBeenCalled();
      expect(uploadFile).not.toHaveBeenCalled();
    });

    it('replaces base64 and file images with uploaded urls on success', async () => {
      isAndroid.mockReturnValue(true);
      const file = new File(['x'], 'img.png');
      window.resolveLocalFileSystemURL = jest.fn((url, success) =>
        success({ file: (cb) => cb(file) })
      );
      jest.spyOn(API, 'tryUploadDataURL').mockResolvedValue({
        url: 'https://cdn.example.com/base64.png',
        unrecoverable: false
      });
      jest
        .spyOn(API, 'uploadFile')
        .mockResolvedValue('https://cdn.example.com/file.png');

      const board = {
        id: 'b1',
        tiles: [
          { id: 't1', image: 'data:image/png;base64,iVBORw0KGgo=' },
          { id: 't2', image: 'file:///storage/emulated/0/img.png' },
          { id: 't3', image: 'https://cdn.example.com/keep.png' }
        ]
      };

      const { board: sanitized, hadFailure } =
        await API.uploadBoardLocalMedia(board);

      expect(hadFailure).toBe(false);
      expect(sanitized.tiles[0].image).toBe(
        'https://cdn.example.com/base64.png'
      );
      expect(sanitized.tiles[1].image).toBe('https://cdn.example.com/file.png');
      expect(sanitized.tiles[2].image).toBe('https://cdn.example.com/keep.png');
    });

    it('commits successes and flags hadFailure on partial failure', async () => {
      jest
        .spyOn(API, 'tryUploadDataURL')
        .mockResolvedValueOnce({
          url: 'https://cdn.example.com/ok.png',
          unrecoverable: false
        })
        .mockResolvedValueOnce({ url: null, unrecoverable: false });

      const board = {
        id: 'b1',
        tiles: [
          { id: 't1', image: 'data:image/png;base64,AAAA' },
          { id: 't2', image: 'data:image/png;base64,BBBB' }
        ]
      };

      const { board: sanitized, hadFailure } =
        await API.uploadBoardLocalMedia(board);

      expect(hadFailure).toBe(true);
      expect(sanitized.tiles[0].image).toBe('https://cdn.example.com/ok.png');
      expect(sanitized.tiles[1].image).toBe('data:image/png;base64,BBBB');
    });

    it('leaves file images untouched on non-android platforms', async () => {
      isAndroid.mockReturnValue(false);
      const uploadFile = jest.spyOn(API, 'uploadFile');

      const board = {
        id: 'b1',
        tiles: [{ id: 't1', image: 'file:///storage/emulated/0/img.png' }]
      };

      const { board: sanitized, hadFailure } =
        await API.uploadBoardLocalMedia(board);

      expect(hadFailure).toBe(false);
      expect(uploadFile).not.toHaveBeenCalled();
      expect(sanitized.tiles[0].image).toBe(
        'file:///storage/emulated/0/img.png'
      );
    });

    it('replaces base64 sounds with uploaded urls on success', async () => {
      jest.spyOn(API, 'tryUploadDataURL').mockResolvedValue({
        url: 'https://cdn.example.com/sound.mp3',
        unrecoverable: false
      });

      const board = {
        id: 'b1',
        tiles: [
          { id: 't1', sound: 'data:audio/mp3;base64,AAAA' },
          { id: 't2', sound: 'https://cdn.example.com/keep.mp3' }
        ]
      };

      const { board: sanitized, hadFailure } =
        await API.uploadBoardLocalMedia(board);

      expect(hadFailure).toBe(false);
      expect(API.tryUploadDataURL).toHaveBeenCalledWith(
        'data:audio/mp3;base64,AAAA',
        't1.mp3'
      );
      expect(sanitized.tiles[0].sound).toBe(
        'https://cdn.example.com/sound.mp3'
      );
      expect(sanitized.tiles[1].sound).toBe('https://cdn.example.com/keep.mp3');
    });

    it('replaces both image and sound on the same tile', async () => {
      jest
        .spyOn(API, 'tryUploadDataURL')
        .mockResolvedValueOnce({
          url: 'https://cdn.example.com/img.png',
          unrecoverable: false
        })
        .mockResolvedValueOnce({
          url: 'https://cdn.example.com/sound.mp3',
          unrecoverable: false
        });

      const board = {
        id: 'b1',
        tiles: [
          {
            id: 't1',
            image: 'data:image/png;base64,AAAA',
            sound: 'data:audio/mp3;base64,BBBB'
          }
        ]
      };

      const { board: sanitized, hadFailure } =
        await API.uploadBoardLocalMedia(board);

      expect(hadFailure).toBe(false);
      expect(sanitized.tiles[0].image).toBe('https://cdn.example.com/img.png');
      expect(sanitized.tiles[0].sound).toBe(
        'https://cdn.example.com/sound.mp3'
      );
    });

    it('commits successes and flags hadFailure when a sound upload fails', async () => {
      jest
        .spyOn(API, 'tryUploadDataURL')
        .mockResolvedValue({ url: null, unrecoverable: false });

      const board = {
        id: 'b1',
        tiles: [{ id: 't1', sound: 'data:audio/mp3;base64,AAAA' }]
      };

      const { board: sanitized, hadFailure } =
        await API.uploadBoardLocalMedia(board);

      expect(hadFailure).toBe(true);
      expect(sanitized.tiles[0].sound).toBe('data:audio/mp3;base64,AAAA');
    });

    it('clears media and does not flag failure when it cannot be retrieved', async () => {
      jest
        .spyOn(API, 'tryUploadDataURL')
        .mockResolvedValue({ url: null, unrecoverable: true });

      const board = {
        id: 'b1',
        tiles: [
          { id: 't1', image: 'data:image/png;base64,@@@' },
          { id: 't2', sound: 'data:audio/mp3;base64,@@@' }
        ]
      };

      const { board: sanitized, hadFailure } =
        await API.uploadBoardLocalMedia(board);

      expect(hadFailure).toBe(false);
      expect(sanitized.tiles[0].image).toBe('');
      expect(sanitized.tiles[1].sound).toBe('');
    });

    it('clears a not-found file image and does not flag failure', async () => {
      isAndroid.mockReturnValue(true);
      window.resolveLocalFileSystemURL = jest.fn((url, success, error) =>
        error({ code: 1 })
      );
      const uploadFile = jest.spyOn(API, 'uploadFile');

      const board = {
        id: 'b1',
        tiles: [{ id: 't1', image: 'file:///storage/emulated/0/gone.png' }]
      };

      const { board: sanitized, hadFailure } =
        await API.uploadBoardLocalMedia(board);

      expect(hadFailure).toBe(false);
      expect(uploadFile).not.toHaveBeenCalled();
      expect(sanitized.tiles[0].image).toBe('');
    });

    it('keeps a file image and flags failure on a transient resolve error', async () => {
      isAndroid.mockReturnValue(true);
      window.resolveLocalFileSystemURL = jest.fn((url, success, error) =>
        error({ code: 2 })
      );
      const uploadFile = jest.spyOn(API, 'uploadFile');

      const board = {
        id: 'b1',
        tiles: [{ id: 't1', image: 'file:///storage/emulated/0/img.png' }]
      };

      const { board: sanitized, hadFailure } =
        await API.uploadBoardLocalMedia(board);

      expect(hadFailure).toBe(true);
      expect(uploadFile).not.toHaveBeenCalled();
      expect(sanitized.tiles[0].image).toBe(
        'file:///storage/emulated/0/img.png'
      );
    });

    it('uploads a base64 caption and rewrites it to the url on success', async () => {
      jest.spyOn(API, 'tryUploadDataURL').mockResolvedValue({
        url: 'https://cdn.example.com/caption.png',
        unrecoverable: false
      });

      const board = {
        id: 'b1',
        tiles: [],
        caption: 'data:image/png;base64,iVBORw0KGgo='
      };

      const { board: sanitized, hadFailure } =
        await API.uploadBoardLocalMedia(board);

      expect(hadFailure).toBe(false);
      expect(API.tryUploadDataURL).toHaveBeenCalledWith(
        'data:image/png;base64,iVBORw0KGgo=',
        'b1',
        true
      );
      expect(sanitized.caption).toBe('https://cdn.example.com/caption.png');
    });

    it('leaves a non-data-url caption untouched and does not upload', async () => {
      const uploadFile = jest.spyOn(API, 'uploadFile');
      const tryUploadDataURL = jest.spyOn(API, 'tryUploadDataURL');

      const board = {
        id: 'b1',
        tiles: [],
        caption: 'https://cdn.example.com/existing.png'
      };

      const { board: sanitized, hadFailure } =
        await API.uploadBoardLocalMedia(board);

      expect(hadFailure).toBe(false);
      expect(uploadFile).not.toHaveBeenCalled();
      expect(tryUploadDataURL).not.toHaveBeenCalled();
      expect(sanitized.caption).toBe('https://cdn.example.com/existing.png');
    });

    it('clears a caption and does not flag failure when it is unrecoverable', async () => {
      jest
        .spyOn(API, 'tryUploadDataURL')
        .mockResolvedValue({ url: null, unrecoverable: true });

      const board = {
        id: 'b1',
        tiles: [],
        caption: 'data:image/png;base64,@@@'
      };

      const { board: sanitized, hadFailure } =
        await API.uploadBoardLocalMedia(board);

      expect(hadFailure).toBe(false);
      expect(sanitized.caption).toBe('');
    });

    it('keeps the caption and flags hadFailure on a transient caption upload failure', async () => {
      jest
        .spyOn(API, 'tryUploadDataURL')
        .mockResolvedValue({ url: null, unrecoverable: false });

      const board = {
        id: 'b1',
        tiles: [],
        caption: 'data:image/png;base64,AAAA'
      };

      const { board: sanitized, hadFailure } =
        await API.uploadBoardLocalMedia(board);

      expect(hadFailure).toBe(true);
      expect(sanitized.caption).toBe('data:image/png;base64,AAAA');
    });

    it('uploads both a base64 tile image and a base64 caption', async () => {
      jest
        .spyOn(API, 'tryUploadDataURL')
        .mockImplementation(async (dataURL) => ({
          url:
            dataURL === 'data:image/png;base64,AAAA'
              ? 'https://cdn.example.com/tile.png'
              : 'https://cdn.example.com/caption.png',
          unrecoverable: false
        }));

      const board = {
        id: 'b1',
        tiles: [{ id: 't1', image: 'data:image/png;base64,AAAA' }],
        caption: 'data:image/png;base64,BBBB'
      };

      const { board: sanitized, hadFailure } =
        await API.uploadBoardLocalMedia(board);

      expect(hadFailure).toBe(false);
      expect(API.tryUploadDataURL).toHaveBeenCalledTimes(2);
      expect(sanitized.tiles[0].image).toBe('https://cdn.example.com/tile.png');
      expect(sanitized.caption).toBe('https://cdn.example.com/caption.png');
    });
  });

  describe('uploadTileSoundMedia', () => {
    afterEach(() => {
      jest.restoreAllMocks();
    });

    it.each([
      ['data:audio/webm;base64,AAAA', 't1.webm'],
      ['data:audio/ogg;codecs=opus;base64,AAAA', 't1.ogg'],
      ['data:audio/mp4;base64,AAAA', 't1.mp4'],
      ['data:audio/mpeg;base64,AAAA', 't1.mp3']
    ])(
      'derives filename extension from %s as %s',
      async (sound, expectedFilename) => {
        const tryUpload = jest
          .spyOn(API, 'tryUploadDataURL')
          .mockResolvedValue({
            url: `https://cdn.example.com/${expectedFilename}`,
            unrecoverable: false
          });

        const result = await API.uploadTileSoundMedia({ id: 't1', sound });

        expect(tryUpload).toHaveBeenCalledWith(sound, expectedFilename);
        expect(result).toEqual({
          attempted: true,
          url: `https://cdn.example.com/${expectedFilename}`,
          unrecoverable: false
        });
      }
    );

    it('skips upload when tile sound is not a data URL', async () => {
      const tryUpload = jest.spyOn(API, 'tryUploadDataURL');

      const result = await API.uploadTileSoundMedia({
        id: 't1',
        sound: 'https://cdn.example.com/sound.webm'
      });

      expect(tryUpload).not.toHaveBeenCalled();
      expect(result).toEqual({
        attempted: false,
        url: null,
        unrecoverable: false
      });
    });
  });

  describe('tryUploadDataURL', () => {
    const png = 'data:image/png;base64,iVBORw0KGgo=';

    afterEach(() => {
      jest.restoreAllMocks();
    });

    it('returns the uploaded url', async () => {
      jest.spyOn(API, 'uploadFile').mockResolvedValue('https://cdn/a.png');

      const result = await API.tryUploadDataURL(png, 'tile1');

      expect(result).toEqual({
        url: 'https://cdn/a.png',
        unrecoverable: false
      });
    });

    it('reports a failed upload as recoverable', async () => {
      jest.spyOn(API, 'uploadFile').mockRejectedValue(new Error('offline'));

      const result = await API.tryUploadDataURL(png, 'tile1');

      expect(result).toEqual({ url: null, unrecoverable: false });
    });

    it('reports unreadable data as unrecoverable without uploading', async () => {
      const uploadFile = jest.spyOn(API, 'uploadFile');

      const result = await API.tryUploadDataURL('not a data url', 'tile1');

      expect(result).toEqual({ url: null, unrecoverable: true });
      expect(uploadFile).not.toHaveBeenCalled();
    });

    it('adds the file extension from the data type when asked', async () => {
      const uploadFile = jest
        .spyOn(API, 'uploadFile')
        .mockResolvedValue('https://cdn/a.png');

      await API.tryUploadDataURL(png, 'tile1', true);
      expect(uploadFile).toHaveBeenLastCalledWith(
        expect.any(Blob),
        'tile1.png'
      );

      await API.tryUploadDataURL(png, 'tile1');
      expect(uploadFile).toHaveBeenLastCalledWith(expect.any(Blob), 'tile1');
    });
  });
});

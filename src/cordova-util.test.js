import {
  isAndroid,
  isCordova,
  isElectron,
  isIOS,
  isPackagedApp,
  writeCvaFile
} from './cordova-util';

// These five predicates are called from about 45 files. The tests pin that
// they are evaluated at call time (window.cordova is set by the wrapper after
// the bundle loads) and which globals each one depends on.
describe('cordova-util platform predicates', () => {
  const originalLocation = window.location;

  let locationReplaced = false;

  // jsdom cannot navigate to another scheme, so the location object is
  // replaced. This works on the jsdom that Jest 27 ships; newer jsdom makes
  // window.location non-configurable. The assertion makes that upgrade fail
  // here, with a clear cause, instead of in the predicates below.
  const setProtocol = (protocol) => {
    delete window.location;
    window.location = { protocol };
    locationReplaced = true;
    expect(window.location.protocol).toBe(protocol);
  };

  afterEach(() => {
    delete window.cordova;
    if (locationReplaced) {
      window.location = originalLocation;
      locationReplaced = false;
    }
  });

  it('reports a plain browser when there is no cordova global', () => {
    expect(isCordova()).toBe(false);
    expect(isElectron()).toBe(false);
    expect(isIOS()).toBe(false);
    expect(isAndroid()).toBe(false);
    expect(isPackagedApp()).toBe(false);
  });

  it('reads window.cordova when called, not when imported', () => {
    expect(isCordova()).toBe(false);

    window.cordova = { platformId: 'ios' };
    expect(isCordova()).toBe(true);
    expect(isIOS()).toBe(true);
    expect(isElectron()).toBe(false);

    window.cordova = { platformId: 'electron' };
    expect(isElectron()).toBe(true);
    expect(isIOS()).toBe(false);
  });

  it('treats any scheme other than http and https as a packaged app', () => {
    setProtocol('https:');
    expect(isPackagedApp()).toBe(false);

    setProtocol('file:');
    expect(isPackagedApp()).toBe(true);

    setProtocol('app:');
    expect(isPackagedApp()).toBe(true);
  });

  it('requires both a packaged scheme and the android platform id for isAndroid', () => {
    window.cordova = { platformId: 'android' };
    expect(isAndroid()).toBe(false);

    setProtocol('file:');
    expect(isAndroid()).toBe(true);

    window.cordova = { platformId: 'ios' };
    expect(isAndroid()).toBe(false);

    delete window.cordova;
    expect(isAndroid()).toBe(false);
  });
});

describe('writeCvaFile', () => {
  const blob = new Blob(['board'], { type: 'application/json' });

  // A stand-in for cordova-plugin-file. Each step can be told to fail.
  const installFileSystem = ({
    fileSystemError,
    getFileError,
    createWriterError
  } = {}) => {
    const fileWriter = { write: jest.fn() };
    const fileEntry = {
      nativeURL: 'file:///board.obf',
      createWriter: jest.fn((onSuccess, onError) =>
        createWriterError ? onError(createWriterError) : onSuccess(fileWriter)
      )
    };
    const getFile = jest.fn((name, options, onSuccess, onError) =>
      getFileError ? onError(getFileError) : onSuccess(fileEntry)
    );
    window.LocalFileSystem = { PERSISTENT: 1 };
    window.requestFileSystem = jest.fn((type, size, onSuccess, onError) =>
      fileSystemError
        ? onError(fileSystemError)
        : onSuccess({ root: { getFile } })
    );
    return { fileWriter, fileEntry, getFile };
  };

  beforeEach(() => {
    jest.spyOn(console, 'log').mockImplementation(() => {});
  });

  afterEach(() => {
    console.log.mockRestore();
    delete window.cordova;
    delete window.requestFileSystem;
    delete window.LocalFileSystem;
  });

  it('does nothing outside Cordova', async () => {
    await expect(writeCvaFile('Download/board.obf', blob)).resolves.toBe(
      undefined
    );
  });

  it('resolves with the file entry only once the write has ended', async () => {
    window.cordova = { platformId: 'android' };
    const { fileWriter, fileEntry, getFile } = installFileSystem();
    let settled = false;

    const result = writeCvaFile('Download/board.obf', blob);
    result.then(() => {
      settled = true;
    });
    await Promise.resolve();

    expect(getFile.mock.calls[0][0]).toBe('Download/board.obf');
    expect(fileWriter.write).toHaveBeenCalledWith(blob);
    expect(settled).toBe(false);

    fileWriter.onwriteend();
    await expect(result).resolves.toBe(fileEntry);
  });

  it('drops the directory on iOS', async () => {
    window.cordova = { platformId: 'ios' };
    const { fileWriter, getFile } = installFileSystem();

    const result = writeCvaFile('Download/board.obf', blob);
    fileWriter.onwriteend();
    await result;

    expect(getFile.mock.calls[0][0]).toBe('board.obf');
  });

  it('rejects when the write fails', async () => {
    window.cordova = { platformId: 'android' };
    const { fileWriter } = installFileSystem();
    const error = new Error('disk full');

    const result = writeCvaFile('Download/board.obf', blob);
    fileWriter.onerror(error);

    await expect(result).rejects.toBe(error);
  });

  it.each([
    ['the file system cannot be opened', 'fileSystemError'],
    ['the file cannot be created', 'getFileError'],
    ['the writer cannot be created', 'createWriterError']
  ])('rejects when %s', async (_, step) => {
    window.cordova = { platformId: 'android' };
    const error = new Error(step);
    installFileSystem({ [step]: error });

    await expect(writeCvaFile('Download/board.obf', blob)).rejects.toBe(error);
  });
});

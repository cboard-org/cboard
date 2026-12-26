import { FaceLandmarker, FilesetResolver } from '@mediapipe/tasks-vision';
import { isPackagedApp } from '../../../cordova-util';
import GazeController, { GAZE_STATUS } from '../GazeController';

rs.mock('@mediapipe/tasks-vision', () => ({
  FilesetResolver: { forVisionTasks: rs.fn() },
  FaceLandmarker: { createFromOptions: rs.fn() }
}));
rs.mock('../../../cordova-util', () => ({ isPackagedApp: rs.fn() }));

// A promise the test settles by hand, to stop start() between two steps.
const deferred = () => {
  let resolve;
  let reject;
  const promise = new Promise((res, rej) => {
    resolve = res;
    reject = rej;
  });
  return { promise, resolve, reject };
};

const flush = () => new Promise((resolve) => setTimeout(resolve, 0));

const makeStream = () => {
  const track = { stop: rs.fn() };
  return { track, getTracks: () => [track] };
};

// Sees a face with its eyes open on every frame.
const makeLandmarker = () => ({
  close: rs.fn(),
  detectForVideo: rs.fn(() => ({ faceBlendshapes: [{ categories: [] }] }))
});

const makeVideo = () => ({
  srcObject: null,
  currentTime: 0,
  play: rs.fn(() => Promise.resolve())
});

describe('GazeController', () => {
  let fileset;
  let landmarker;
  let camera;
  let getUserMedia;

  beforeEach(() => {
    isPackagedApp.mockReturnValue(false);

    fileset = [];
    FilesetResolver.forVisionTasks.mockImplementation(() => {
      const next = deferred();
      fileset.push(next);
      return next.promise;
    });

    landmarker = [];
    FaceLandmarker.createFromOptions.mockImplementation(() => {
      const next = deferred();
      landmarker.push(next);
      return next.promise;
    });

    camera = [];
    getUserMedia = rs
      .spyOn(navigator.mediaDevices, 'getUserMedia')
      .mockImplementation(() => {
        const next = deferred();
        camera.push(next);
        return next.promise;
      });

    rs.spyOn(window, 'requestAnimationFrame').mockReturnValue(1);
    rs.spyOn(window, 'cancelAnimationFrame').mockImplementation(() => {});
  });

  afterEach(() => {
    rs.restoreAllMocks();
  });

  it('opens the camera and reports ready', async () => {
    const controller = new GazeController();
    const video = makeVideo();
    const stream = makeStream();
    const faceLandmarker = makeLandmarker();

    controller.start(video);
    fileset[0].resolve({});
    await flush();
    landmarker[0].resolve(faceLandmarker);
    await flush();
    camera[0].resolve(stream);
    await flush();

    expect(controller.status).toBe(GAZE_STATUS.READY);
    expect(video.srcObject).toBe(stream);
    expect(window.requestAnimationFrame).toHaveBeenCalledTimes(1);

    controller.stop();

    expect(stream.track.stop).toHaveBeenCalledTimes(1);
    expect(faceLandmarker.close).toHaveBeenCalledTimes(1);
    expect(controller.status).toBe(GAZE_STATUS.IDLE);
  });

  it('does not load the model or open the camera when stopped first', async () => {
    const controller = new GazeController();

    controller.start(makeVideo());
    controller.stop();
    fileset[0].resolve({});
    await flush();

    expect(FaceLandmarker.createFromOptions).not.toHaveBeenCalled();
    expect(getUserMedia).not.toHaveBeenCalled();
    expect(controller.status).toBe(GAZE_STATUS.IDLE);
  });

  it('closes the model when stopped while the model loads', async () => {
    const controller = new GazeController();
    const faceLandmarker = makeLandmarker();

    controller.start(makeVideo());
    fileset[0].resolve({});
    await flush();
    controller.stop();
    landmarker[0].resolve(faceLandmarker);
    await flush();

    expect(faceLandmarker.close).toHaveBeenCalledTimes(1);
    expect(getUserMedia).not.toHaveBeenCalled();
    expect(controller.faceLandmarker).toBeNull();
    expect(controller.status).toBe(GAZE_STATUS.IDLE);
  });

  it('releases the camera when stopped while the camera opens', async () => {
    const controller = new GazeController();
    const video = makeVideo();
    const stream = makeStream();
    const faceLandmarker = makeLandmarker();

    controller.start(video);
    fileset[0].resolve({});
    await flush();
    landmarker[0].resolve(faceLandmarker);
    await flush();
    controller.stop();
    camera[0].resolve(stream);
    await flush();

    expect(stream.track.stop).toHaveBeenCalledTimes(1);
    expect(faceLandmarker.close).toHaveBeenCalledTimes(1);
    expect(video.srcObject).toBeNull();
    expect(video.play).not.toHaveBeenCalled();
    expect(window.requestAnimationFrame).not.toHaveBeenCalled();
    expect(controller.status).toBe(GAZE_STATUS.IDLE);
  });

  it('does not start watching when stopped while the video starts', async () => {
    const controller = new GazeController();
    const video = makeVideo();
    const playing = deferred();
    video.play.mockReturnValue(playing.promise);
    const stream = makeStream();

    controller.start(video);
    fileset[0].resolve({});
    await flush();
    landmarker[0].resolve(makeLandmarker());
    await flush();
    camera[0].resolve(stream);
    await flush();
    controller.stop();
    playing.resolve();
    await flush();

    expect(stream.track.stop).toHaveBeenCalledTimes(1);
    expect(window.requestAnimationFrame).not.toHaveBeenCalled();
    expect(controller.status).toBe(GAZE_STATUS.IDLE);
  });

  it('runs one camera when stopped and started again while loading', async () => {
    const controller = new GazeController();
    const video = makeVideo();
    const firstStream = makeStream();
    const secondStream = makeStream();
    const firstLandmarker = makeLandmarker();
    const secondLandmarker = makeLandmarker();

    controller.start(video);
    fileset[0].resolve({});
    await flush();
    landmarker[0].resolve(firstLandmarker);
    await flush();
    controller.stop();
    controller.start(video);
    camera[0].resolve(firstStream);
    fileset[1].resolve({});
    await flush();
    landmarker[1].resolve(secondLandmarker);
    await flush();
    camera[1].resolve(secondStream);
    await flush();

    expect(firstStream.track.stop).toHaveBeenCalledTimes(1);
    expect(firstLandmarker.close).toHaveBeenCalledTimes(1);
    expect(secondStream.track.stop).not.toHaveBeenCalled();
    expect(secondLandmarker.close).not.toHaveBeenCalled();
    expect(video.srcObject).toBe(secondStream);
    expect(controller.status).toBe(GAZE_STATUS.READY);
  });

  it('keeps a newer start running when a stopped one fails', async () => {
    const controller = new GazeController();
    const video = makeVideo();
    const stream = makeStream();
    const statuses = [];
    controller.onStatus = (status) => statuses.push(status);

    controller.start(video);
    controller.stop();
    controller.start(video);
    fileset[0].reject(new Error('failed to load'));
    fileset[1].resolve({});
    await flush();
    landmarker[0].resolve(makeLandmarker());
    await flush();
    camera[0].resolve(stream);
    await flush();

    expect(statuses).not.toContain(GAZE_STATUS.ERROR);
    expect(stream.track.stop).not.toHaveBeenCalled();
    expect(controller.status).toBe(GAZE_STATUS.READY);
  });

  it('reports an error and releases the camera when the video fails', async () => {
    const controller = new GazeController();
    const video = makeVideo();
    video.play.mockImplementation(() =>
      Promise.reject(new Error('not allowed'))
    );
    const stream = makeStream();
    const statuses = [];
    controller.onStatus = (status) => statuses.push(status);

    controller.start(video);
    fileset[0].resolve({});
    await flush();
    landmarker[0].resolve(makeLandmarker());
    await flush();
    camera[0].resolve(stream);
    await flush();

    expect(statuses).toContain(GAZE_STATUS.ERROR);
    expect(stream.track.stop).toHaveBeenCalledTimes(1);
  });

  describe('in a packaged app', () => {
    let requests;
    let originalXhr;

    // The files inside the app are read with XMLHttpRequest, not fetch.
    const respond = (request) => {
      request.status = 0;
      request.response = new ArrayBuffer(8);
      request.onload();
    };

    beforeEach(() => {
      isPackagedApp.mockReturnValue(true);
      requests = [];
      originalXhr = global.XMLHttpRequest;
      global.XMLHttpRequest = class {
        open(method, url) {
          this.url = url;
        }
        send() {
          requests.push(this);
        }
      };
      URL.createObjectURL = rs.fn(() => 'blob:wasm');
      URL.revokeObjectURL = rs.fn();
    });

    afterEach(() => {
      global.XMLHttpRequest = originalXhr;
      delete URL.createObjectURL;
      delete URL.revokeObjectURL;
    });

    it('reads the model files itself and frees them on stop', async () => {
      const controller = new GazeController();
      const stream = makeStream();

      controller.start(makeVideo());
      fileset[0].resolve({ wasmBinaryPath: '/mediapipe/wasm/vision.wasm' });
      await flush();
      expect(requests[0].url).toBe('/mediapipe/wasm/vision.wasm');
      respond(requests[0]);
      await flush();
      expect(requests[1].url).toBe('/mediapipe/face_landmarker.task');
      respond(requests[1]);
      await flush();

      const [filesetResolver, options] =
        FaceLandmarker.createFromOptions.mock.calls[0];
      expect(filesetResolver.wasmBinaryPath).toBe('blob:wasm');
      expect(options.baseOptions.modelAssetBuffer).toHaveLength(8);

      landmarker[0].resolve(makeLandmarker());
      await flush();
      camera[0].resolve(stream);
      await flush();
      expect(controller.status).toBe(GAZE_STATUS.READY);

      controller.stop();
      expect(URL.revokeObjectURL).toHaveBeenCalledWith('blob:wasm');
    });

    it('stops reading files when stopped while the first one loads', async () => {
      const controller = new GazeController();

      controller.start(makeVideo());
      fileset[0].resolve({ wasmBinaryPath: '/mediapipe/wasm/vision.wasm' });
      await flush();
      controller.stop();
      respond(requests[0]);
      await flush();

      expect(URL.createObjectURL).not.toHaveBeenCalled();
      expect(requests).toHaveLength(1);
      expect(FaceLandmarker.createFromOptions).not.toHaveBeenCalled();
    });

    it('does not load the model when stopped while its file loads', async () => {
      const controller = new GazeController();

      controller.start(makeVideo());
      fileset[0].resolve({ wasmBinaryPath: '/mediapipe/wasm/vision.wasm' });
      await flush();
      respond(requests[0]);
      await flush();
      controller.stop();
      respond(requests[1]);
      await flush();

      expect(URL.revokeObjectURL).toHaveBeenCalledWith('blob:wasm');
      expect(FaceLandmarker.createFromOptions).not.toHaveBeenCalled();
      expect(getUserMedia).not.toHaveBeenCalled();
    });
  });
});
